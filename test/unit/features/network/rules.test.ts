// The Network rules (spec 27, "The rules and the model"): each a named pure function, tested at a known instant; `healthTiles` (Network 9) is the four health tiles at the top of the page, each in both languages.
// The firmware count reads the integration's `update` entities (an `on` one is waiting, an installing one is still on); the uptime is a span cut from the instant the device came up.
// `watchList` is the config's watched devices as the Devices card lists them: expectations are literals over literal states; the names go through the real resolver, so a rename in the config is read as it is on the tablet.
// The inputs are literal `HealthInputs`, and one test reads the issues through `homeHealth`, so an issue of a scope the panel drops is proven never to reach a tile.
import {describe, expect, test} from 'vitest';
import {ISSUE_IDS} from '../../../../src/core/i18n/issue-words.ts';
import {createNames} from '../../../../src/core/i18n/names.ts';
import {
  adminHints,
  cannotCheck,
  dhcpPressure,
  downFor,
  firmwareCount,
  healthTiles,
  lineInUse,
  responseTime,
  uptimeSpan,
  watchList,
  weakSignal,
} from '../../../../src/features/network/rules.ts';
import type {UnifiDevice, UnifiInputs} from '../../../../src/providers/unifi-network.ts';
import {HEALTH_IDS, homeHealth, type HealthInputs, type HealthIssue} from '../../../../src/providers/home-health.ts';
import {entity} from '../../fake-hass.ts';
import {depsOf, fullHouse, houseOf, storeOf} from '../media/support.ts';

const update = (id: string, available: boolean, installing = false) => ({id, device: id, available, installing});
const withUpdates = (updates: UnifiInputs['updates']): UnifiInputs => ({
  devices: [],
  wlans: [],
  latency: [],
  clients: {connected: 0, total: 0},
  wired: [],
  updates,
});

describe('firmwareCount', () => {
  test('is the number of updates waiting, the access points’ among them', () => {
    expect(firmwareCount(withUpdates([update('gateway', true), update('switch', false), update('ap', true)]))).toBe(2);
  });

  test('is 0 when every device is up to date, and when the integration has no update entity', () => {
    expect(firmwareCount(withUpdates([update('gateway', false), update('switch', false)]))).toBe(0);
    expect(firmwareCount(withUpdates([]))).toBe(0);
  });

  test('still counts an update that is installing: Home Assistant keeps it on until it is done', () => {
    expect(firmwareCount(withUpdates([update('gateway', true, true), update('switch', true)]))).toBe(2);
  });

  test('is 0 for a house with no UniFi', () => {
    expect(firmwareCount(null)).toBe(0);
  });
});

describe('uptimeSpan', () => {
  const NOW = Date.parse('2026-11-07T14:00:00-05:00');
  const ago = (ms: number) => uptimeSpan(NOW - ms, NOW);
  const MINUTE = 60e3;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  test('is in days from a day up, whole days only', () => {
    expect(ago(12 * DAY)).toEqual({unit: 'days', n: 12});
    expect(ago(DAY)).toEqual({unit: 'days', n: 1});
    expect(ago(30 * DAY - MINUTE)).toEqual({unit: 'days', n: 29});
  });

  test('is in hours from an hour up to a day', () => {
    expect(ago(HOUR)).toEqual({unit: 'hours', n: 1});
    expect(ago(DAY - MINUTE)).toEqual({unit: 'hours', n: 23});
  });

  test('is in minutes under an hour, and never under one', () => {
    expect(ago(HOUR - MINUTE)).toEqual({unit: 'minutes', n: 59});
    expect(ago(5 * MINUTE)).toEqual({unit: 'minutes', n: 5});
    expect(ago(20e3)).toEqual({unit: 'minutes', n: 1});
  });

  test('is a minute for a device that came up after now (the two clocks differ)', () => {
    expect(uptimeSpan(NOW + 5 * MINUTE, NOW)).toEqual({unit: 'minutes', n: 1});
  });

  test('is null for a device with no known start', () => {
    expect(uptimeSpan(null, NOW)).toBeNull();
  });
});

describe('adminHints', () => {
  const device = (id: string, kind: UnifiDevice['kind'], ports = 0): UnifiDevice => ({
    id,
    kind,
    name: id,
    mac: null,
    model: null,
    state: 'online',
    upSince: null,
    cpu: null,
    memory: null,
    temperature: null,
    clients: null,
    uplink: null,
    ports: Array.from({length: ports}, (_, i) => ({
      key: `p${i + 1}`,
      label: `Port ${i + 1}`,
      mbps: 1000,
      id: `${id}_${i}`,
    })),
  });
  const house = (devices: UnifiDevice[], latency: UnifiInputs['latency'] = []): UnifiInputs => ({
    ...withUpdates([]),
    devices,
    latency,
  });
  const ADMIN = {isAdmin: true};
  const MEMBER = {isAdmin: false};
  const line = {line: 'primary', target: 'google', id: 'sensor.line', ms: 12} as const;

  test('an admin is told which switch and which gateway has no port sensors, and the access points are not asked for any', () => {
    const unifi = house(
      [device('gw', 'gateway'), device('sw', 'switch'), device('sw2', 'switch', 8), device('ap', 'ap')],
      [line],
    );
    expect(adminHints(unifi, ADMIN)).toEqual([
      {hint: 'ports', device: 'gw'},
      {hint: 'ports', device: 'sw'},
    ]);
  });

  test('an admin is told the gateway has no latency sensors, and not when it has them', () => {
    const bare = house([device('gw', 'gateway', 4)]);
    expect(adminHints(bare, ADMIN)).toEqual([{hint: 'latency', device: 'gw'}]);
    expect(adminHints({...bare, latency: [line]}, ADMIN)).toEqual([]);
  });

  test('a house with no gateway has no latency hint', () => {
    expect(adminHints(house([device('sw', 'switch', 8)]), ADMIN)).toEqual([]);
  });

  test('nobody who is not an admin is told anything, and a house with no UniFi has nothing to say', () => {
    expect(adminHints(house([device('gw', 'gateway'), device('sw', 'switch')]), MEMBER)).toEqual([]);
    expect(adminHints(null, ADMIN)).toEqual([]);
  });
});

const states = (...rows: [string, string, Record<string, unknown>?][]) =>
  Object.fromEntries(rows.map(([id, state, attributes]) => [id, entity(id, state, attributes)]));
const namesOf = (house: ReturnType<typeof states>, names: Record<string, Record<string, string>> = {}) =>
  createNames({names}, 'en', {states: house, areas: {}, devices: {}});
const wiredOf = (...rows: [string, number | null][]): UnifiInputs =>
  ({wired: rows.map(([name, mbps]) => ({id: `sensor.${name}`, name, mbps}))}) as unknown as UnifiInputs;

describe('watchList', () => {
  const house = states(
    ['device_tracker.printer', 'home', {friendly_name: 'Printer'}],
    ['device_tracker.camera', 'not_home', {friendly_name: 'Porch camera'}],
    ['binary_sensor.gateway_link', 'on', {friendly_name: 'Gateway link'}],
    ['binary_sensor.tv_ping', 'off', {friendly_name: 'TV'}],
  );

  test('a tracker is online when it is home and offline otherwise; a binary sensor is online when it is on', () => {
    const list = watchList(
      ['device_tracker.printer', 'device_tracker.camera', 'binary_sensor.gateway_link', 'binary_sensor.tv_ping'],
      house,
      namesOf(house),
      null,
    );
    expect(list.map(({id, name, state}) => [id, name, state])).toEqual([
      ['device_tracker.printer', 'Printer', 'online'],
      ['device_tracker.camera', 'Porch camera', 'offline'],
      ['binary_sensor.gateway_link', 'Gateway link', 'online'],
      ['binary_sensor.tv_ping', 'TV', 'offline'],
    ]);
  });

  test('the rows follow the config’s order', () => {
    const list = watchList(['binary_sensor.tv_ping', 'device_tracker.printer'], house, namesOf(house), null);
    expect(list.map(row => row.id)).toEqual(['binary_sensor.tv_ping', 'device_tracker.printer']);
  });

  test('a state that is neither answer is unknown, for a tracker and a binary sensor', () => {
    const odd = states(
      ['device_tracker.a', 'unavailable'],
      ['device_tracker.b', 'unknown'],
      ['binary_sensor.c', 'unavailable'],
      ['device_tracker.zone', 'work'],
    );
    const list = watchList(
      ['device_tracker.a', 'device_tracker.b', 'binary_sensor.c', 'device_tracker.zone'],
      odd,
      namesOf(odd),
      null,
    );
    // a tracker in a zone other than home is away: offline, as the tracker count reads it
    expect(list.map(row => row.state)).toEqual(['unknown', 'unknown', 'unknown', 'offline']);
  });

  test('an id of any other domain is unknown, whatever its state says', () => {
    const other = states(['switch.plug', 'on'], ['sensor.signal', 'home'], ['light.lamp', 'off']);
    expect(watchList(['switch.plug', 'sensor.signal', 'light.lamp'], other, namesOf(other), null)).toEqual([
      {id: 'switch.plug', name: 'switch.plug', state: 'unknown', mbps: null},
      {id: 'sensor.signal', name: 'sensor.signal', state: 'unknown', mbps: null},
      {id: 'light.lamp', name: 'light.lamp', state: 'unknown', mbps: null},
    ]);
  });

  test('an id the house does not have has no row (the config card names it)', () => {
    expect(
      watchList(['device_tracker.gone', 'device_tracker.printer', 'constructor'], house, namesOf(house), null),
    ).toEqual([{id: 'device_tracker.printer', name: 'Printer', state: 'online', mbps: null}]);
  });

  test('the name is the resolver’s: the household’s rename wins over the one Home Assistant gives', () => {
    const names = namesOf(house, {'device_tracker.printer': {en: 'Office printer'}});
    expect(watchList(['device_tracker.printer'], house, names, null)[0].name).toBe('Office printer');
  });

  test('a wired device that is online has its link speed, joined by name', () => {
    const wired = wiredOf(['Printer', 1000], ['Porch camera', 100]);
    expect(watchList(['device_tracker.printer', 'device_tracker.camera'], house, namesOf(house), wired)).toEqual([
      {id: 'device_tracker.printer', name: 'Printer', state: 'online', mbps: 1000},
      // offline: whatever the sensor last said is not a speed
      {id: 'device_tracker.camera', name: 'Porch camera', state: 'offline', mbps: null},
    ]);
  });

  test('no speed without a reading, with a link at zero, for a name nothing is wired under, or without UniFi', () => {
    const at = (wired: UnifiInputs | null) =>
      watchList(['device_tracker.printer'], house, namesOf(house), wired)[0].mbps;
    expect(at(wiredOf(['Printer', null]))).toBeNull();
    expect(at(wiredOf(['Printer', 0]))).toBeNull();
    expect(at(wiredOf(['Laptop', 1000]))).toBeNull();
    expect(at(wiredOf())).toBeNull();
    expect(at(null)).toBeNull();
  });

  test('the speed follows the display name, so a renamed device still joins', () => {
    const names = namesOf(house, {'device_tracker.printer': {en: 'Office printer'}, Printer: {en: 'Office printer'}});
    expect(watchList(['device_tracker.printer'], house, names, wiredOf(['Office printer', 940]))[0].mbps).toBe(940);
  });

  test('with the registries, the speed joins by the tracker’s device, so a rename of the tracker alone still joins', () => {
    const names = createNames({names: {'device_tracker.printer': {en: 'Office printer'}}}, 'en', {
      states: house,
      areas: {},
      devices: {u_printer: {id: 'u_printer', name: 'Printer'}},
    });
    const registries = {
      entities: {'device_tracker.printer': {entity_id: 'device_tracker.printer', device_id: 'u_printer'}},
      devices: {u_printer: {id: 'u_printer', name: 'Printer'}},
    } as never;
    expect(watchList(['device_tracker.printer'], house, names, wiredOf(['Printer', 940]), registries)).toEqual([
      {id: 'device_tracker.printer', name: 'Office printer', state: 'online', mbps: 940},
    ]);
    // without them, the tracker's own name, which the rename changed
    expect(watchList(['device_tracker.printer'], house, names, wiredOf(['Printer', 940]))[0].mbps).toBeNull();
  });

  test('nothing watched is an empty list', () => {
    expect(watchList([], house, namesOf(house), null)).toEqual([]);
  });
});

const NOW = Date.parse('2026-12-06T12:00:00Z');
const en = depsOf(fullHouse, 'en');
const fr = depsOf(fullHouse, 'fr');

type Scopes = HealthInputs['scopes'];
const health = (scopes: Scopes, issues: HealthIssue[] = []): HealthInputs => ({
  scopes,
  issues,
  issueCount: issues.filter(i => i.phase !== 'maintenance').length,
  internet: null,
  dns: null,
  wifi: null,
  vpnUsers: null,
  dhcp: null,
});
const at = (state: HealthIssue['phase'] | 'healthy', since: number | null = null) => ({state, since});
const ALL_OK: Scopes = {internet: at('healthy'), dns: at('healthy'), unifi: at('healthy'), pihole: at('healthy')};
const issue = (
  id: string,
  scope: HealthIssue['scope'],
  phase: HealthIssue['phase'],
  ageS: number | null = 240,
  component = 'Gateway',
): HealthIssue => ({issue: id, scope, phase, ageS, component});

describe('healthTiles', () => {
  test('is one tile for each of the four areas, in the order Internet, DNS, Network, Ad blocking', () => {
    const tiles = healthTiles(health(ALL_OK), NOW, en);
    expect(tiles.map(t => [t.scope, t.area])).toEqual([
      ['internet', 'Internet'],
      ['dns', 'DNS'],
      ['unifi', 'Network'],
      ['pihole', 'Ad blocking'],
    ]);
  });

  test('is the same four in French, in the same order', () => {
    expect(healthTiles(health(ALL_OK), NOW, fr).map(t => t.area)).toEqual([
      'Internet',
      'DNS',
      'Réseau',
      'Blocage des pubs',
    ]);
  });

  test('has no tile for a house with no bridge', () => {
    expect(healthTiles(null, NOW, en)).toEqual([]);
  });

  test('has no tile for an area the house’s rules lack, and no gap or merge in what remains', () => {
    const tiles = healthTiles(health({internet: at('problem'), pihole: at('healthy')}), NOW, en);
    expect(tiles.map(t => [t.scope, t.state])).toEqual([
      ['internet', 'problem'],
      ['pihole', 'healthy'],
    ]);
  });

  test.each([
    ['healthy', 'Good', 'var(--ok)'],
    ['checking', 'Checking', 'var(--fg3)'],
    ['warning', 'Warning', 'var(--warn)'],
    ['unknown', "Can't check", 'var(--warn)'],
    ['problem', 'Problem', 'var(--crit)'],
  ] as const)('a scope at %s says “%s” in %s', (state, word, color) => {
    const [tile] = healthTiles(health({internet: at(state)}), NOW, en);
    expect(tile).toMatchObject({state, word, color});
  });

  test.each([
    ['recovering', 'Recovering'],
    ['maintenance', 'Maintenance'],
  ] as const)(
    'a healthy scope whose top issue is %s takes that phase, which the scope’s number cannot say',
    (phase, word) => {
      const [tile] = healthTiles(health({dns: at('healthy')}, [issue('dns_slow', 'dns', phase)]), NOW, en);
      expect(tile).toMatchObject({state: phase, word, color: 'var(--fg3)'});
      expect(tile.line).toBe('Websites are slow to look up · 4 min');
    },
  );

  test('a scope at Warning keeps Warning when its top issue is recovering: the scope’s state is the tile’s', () => {
    const [tile] = healthTiles(health({dns: at('warning')}, [issue('dns_slow', 'dns', 'recovering')]), NOW, en);
    expect(tile.state).toBe('warning');
  });

  test('says the state’s word in French', () => {
    const words = (['healthy', 'checking', 'warning', 'unknown', 'problem'] as const).map(
      state => healthTiles(health({internet: at(state)}), NOW, fr)[0].word,
    );
    expect(words).toEqual(['Bon', 'Vérification', 'Attention', 'Non vérifiable', 'Problème']);
  });

  describe('the line', () => {
    test('is the top issue’s words and how long it has stood', () => {
      const [tile] = healthTiles(
        health({internet: at('problem')}, [issue('internet_both', 'internet', 'problem', 240)]),
        NOW,
        en,
      );
      expect(tile.line).toBe("The internet can't be reached · 4 min");
    });

    test('is in French with the same age', () => {
      const [tile] = healthTiles(
        health({internet: at('problem')}, [issue('wan_down', 'internet', 'problem', 5400)]),
        NOW,
        fr,
      );
      expect(tile.line).toBe('La ligne Internet est coupée · 1 h 30');
    });

    test('is empty for a scope with no issue', () => {
      expect(healthTiles(health(ALL_OK), NOW, en).map(t => t.line)).toEqual(['', '', '', '']);
    });

    test('is the scope’s own top issue by the severity order, never another scope’s', () => {
      const issues = [
        issue('wan_down', 'internet', 'problem', 600),
        issue('dns_slow', 'dns', 'warning', 120),
        issue('unifi_web', 'unifi', 'checking', 30),
        issue('https_google', 'internet', 'warning', 900),
      ];
      const tiles = healthTiles(
        health({internet: at('problem'), dns: at('warning'), unifi: at('checking'), pihole: at('healthy')}, issues),
        NOW,
        en,
      );
      expect(tiles.map(t => t.line)).toEqual([
        'The internet line is down · 10 min',
        'Websites are slow to look up · 2 min',
        "The network controller isn't answering · 1 min",
        '',
      ]);
    });

    test('is without an age when the rules give none and the scope has no time either', () => {
      const [tile] = healthTiles(health({dns: at('warning')}, [issue('dns_slow', 'dns', 'warning', null)]), NOW, en);
      expect(tile.line).toBe('Websites are slow to look up');
    });

    test('takes the age from when the scope changed when the rules give none', () => {
      const since = NOW - 7 * 60_000;
      const [tile] = healthTiles(
        health({dns: at('warning', since)}, [issue('dns_slow', 'dns', 'warning', null)]),
        NOW,
        en,
      );
      expect(tile.line).toBe('Websites are slow to look up · 7 min');
    });

    test('never counts a negative age, whatever the clocks say', () => {
      const [tile] = healthTiles(
        health({dns: at('warning', NOW + 60_000)}, [issue('dns_slow', 'dns', 'warning', null)]),
        NOW,
        en,
      );
      expect(tile.line).toBe('Websites are slow to look up · 1 min');
    });

    test('reads an issue the panel does not know as its component “needs a look”', () => {
      const [tile] = healthTiles(
        health({unifi: at('warning')}, [issue('brand_new_rule', 'unifi', 'warning', 180, 'Attic switch')]),
        NOW,
        en,
      );
      expect(tile.line).toBe('Attic switch needs a look · 3 min');
      expect(
        healthTiles(
          health({unifi: at('warning')}, [issue('brand_new_rule', 'unifi', 'warning', 180, 'Attic switch')]),
          NOW,
          fr,
        )[0].line,
      ).toBe('Attic switch demande un coup d’œil · 3 min');
    });

    test('names the area when an unknown issue has no component', () => {
      const [tile] = healthTiles(
        health({pihole: at('warning')}, [issue('brand_new_rule', 'pihole', 'warning', null, '')]),
        NOW,
        en,
      );
      expect(tile.line).toBe('Ad blocking needs a look');
    });

    test('words a coverage_ issue of any name with its component', () => {
      const [tile] = healthTiles(
        health({unifi: at('unknown')}, [issue('coverage_probe_mesh', 'unifi', 'unknown', 60, 'Garden AP')]),
        NOW,
        en,
      );
      expect(tile.line).toBe("Garden AP can't be checked · 1 min");
    });

    test('has no id of the catalog read as “needs a look”, in either language', () => {
      for (const deps of [en, fr]) {
        for (const id of ISSUE_IDS) {
          const [tile] = healthTiles(
            health({internet: at('warning')}, [issue(id, 'internet', 'warning', 60, 'Zed')]),
            NOW,
            deps,
          );
          const other = deps.t('network.issue.other', {component: 'Zed'});
          expect(tile.line, id).not.toBe(`${other} · 1 min`);
          expect(tile.line, id).not.toMatch(/network\.issue/);
        }
      }
    });

    test('has a string for every id the ticket names and for none of the dropped scopes’', () => {
      expect([...ISSUE_IDS].sort()).toEqual(
        [
          'dns_failure',
          'dns_failure_v6',
          'dns_ipv6_unverified',
          'dns_slow',
          'https_cloudflare',
          'https_google',
          'https_v6_cloudflare',
          'https_v6_google',
          'icmp_cloudflare',
          'icmp_google',
          'icmp_v6_cloudflare',
          'icmp_v6_google',
          'internet_both',
          'internet_v6',
          'pihole_api',
          'unifi_devices',
          'unifi_web',
          'wan_down',
        ].sort(),
      );
      expect(ISSUE_IDS.some(id => /^(nas_|disk|storage_|container_|app_)/.test(id))).toBe(false);
    });
  });

  test('an issue of a scope the provider drops never reaches a tile', () => {
    const row = (id: string, scope: string, phase: string) => ({
      metric: {issue: id, scope, component: 'Box', phase},
      value: [1_700_000_000, '600'],
    });
    const result = [row('nas_raid', 'Synology', 'Problem'), row('container_missing', 'Containers', 'Problem')];
    const hass = houseOf(
      [],
      [entity(HEALTH_IDS.home_health_internet, '0'), entity(HEALTH_IDS.home_health_issues, '2', {result})],
    );
    const inputs = homeHealth(hass.states, storeOf(hass).config)!;
    const tiles = healthTiles(inputs, NOW, en);
    expect(tiles).toHaveLength(1);
    expect(tiles[0]).toMatchObject({scope: 'internet', state: 'healthy', line: ''});
  });

  test('keeps the scope’s state when the issues disagree for a moment, and shows the issue’s line', () => {
    const [tile] = healthTiles(
      health({internet: at('healthy')}, [issue('wan_down', 'internet', 'problem', 20)]),
      NOW,
      en,
    );
    expect(tile).toMatchObject({state: 'healthy', color: 'var(--ok)', line: 'The internet line is down · 1 min'});
  });

  test('names its area and its state, and the line, for a screen reader', () => {
    const [tile] = healthTiles(
      health({internet: at('problem')}, [issue('internet_both', 'internet', 'problem', 240)]),
      NOW,
      en,
    );
    expect(tile.aria).toBe("Internet: Problem. The internet can't be reached · 4 min");
    expect(healthTiles(health(ALL_OK), NOW, en)[0].aria).toBe('Internet: Good');
    expect(healthTiles(health(ALL_OK), NOW, fr)[2].aria).toBe('Réseau\u00a0: Bon');
  });
});

describe('cannotCheck', () => {
  test('is true when every scope is unknown', () => {
    expect(
      cannotCheck(health({internet: at('unknown'), dns: at('unknown'), pihole: at('unknown'), unifi: at('unknown')})),
    ).toBe(true);
  });

  test('is false when any scope reads a state', () => {
    expect(cannotCheck(health({internet: at('unknown'), dns: at('healthy')}))).toBe(false);
  });

  test('is false with no bridge and with no scope at all', () => {
    expect(cannotCheck(null)).toBe(false);
    expect(cannotCheck(health({}))).toBe(false);
  });
});

// the Internet card's rules (spec 27, Network 11): which line the house is on, how fast it answers, how long it has been down
describe('lineInUse', () => {
  const line = (group: string, up: boolean, priority: number | null) => ({group, up, priority});

  test('is the primary while the lowest-priority line is up, even with the backup up too', () => {
    expect(lineInUse([line('WAN', true, 1), line('WAN2', true, 2)])).toBe('primary');
    expect(lineInUse([line('WAN', true, 1), line('WAN2', false, 2)])).toBe('primary');
  });

  test('is the backup when the primary is down and another line is up', () => {
    expect(lineInUse([line('WAN', false, 1), line('WAN2', true, 2)])).toBe('backup');
  });

  test('is null when no line is up, and when the house has none', () => {
    expect(lineInUse([line('WAN', false, 1), line('WAN2', false, 2)])).toBeNull();
    expect(lineInUse([])).toBeNull();
  });

  test('is the primary for a house with one line, whatever its priority', () => {
    expect(lineInUse([line('WAN', true, null)])).toBe('primary');
    expect(lineInUse([line('WAN', true, 3)])).toBe('primary');
  });
});

describe('responseTime', () => {
  const rtt = (...ms: (number | null)[]) =>
    ms.map((value, i) => ({target: i ? ('google' as const) : ('cloudflare' as const), ms: value}));
  const bridge = (...ms: (number | null)[]) => ({internet: {rtt: rtt(...ms)}}) as unknown as HealthInputs;
  const latency = (line: 'primary' | 'backup', ms: number | null) => ({line, ms});

  test('is the quickest answer of the bridge’s two web targets', () => {
    expect(responseTime(bridge(14, 12), [], 'primary')).toBe(12);
  });

  test('skips a target that has no reading', () => {
    expect(responseTime(bridge(null, 14), [], 'primary')).toBe(14);
  });

  test('falls back to the integration’s latency on the line in use when the bridge has none', () => {
    const lines = [latency('primary', 11), latency('primary', 13), latency('backup', 38)];
    expect(responseTime(null, lines, 'primary')).toBe(11);
    expect(responseTime(bridge(null, null), lines, 'primary')).toBe(11);
    expect(responseTime(null, lines, 'backup')).toBe(38);
  });

  test('uses the primary’s latency when no line is known to be in use', () => {
    expect(responseTime(null, [latency('primary', 11), latency('backup', 38)], null)).toBe(11);
  });

  test('uses any reading there is when the line in use has none', () => {
    expect(responseTime(null, [latency('primary', null), latency('backup', 38)], 'primary')).toBe(38);
  });

  test('is null when nothing reads a number', () => {
    expect(responseTime(null, [], 'primary')).toBeNull();
    expect(responseTime(bridge(null), [latency('primary', null)], 'primary')).toBeNull();
  });
});

describe('downFor', () => {
  const NOW = Date.parse('2026-12-06T12:00:00Z');

  test('is how long the internet has been down, for a down state', () => {
    expect(downFor({state: 'down', since: NOW - 4 * 60e3}, NOW)).toBe(4 * 60e3);
  });

  test('is null when the internet is not down, or when no sensor says since when', () => {
    expect(downFor({state: 'online', since: NOW - 4 * 60e3}, NOW)).toBeNull();
    expect(downFor({state: 'backup', since: NOW - 4 * 60e3}, NOW)).toBeNull();
    expect(downFor({state: 'down', since: null}, NOW)).toBeNull();
  });

  test('is never negative: a sensor ahead of the tablet’s clock reads as now', () => {
    expect(downFor({state: 'down', since: NOW + 5000}, NOW)).toBe(0);
  });
});

const bridge = (over: Partial<HealthInputs>): HealthInputs => ({
  scopes: {},
  issues: [],
  issueCount: 0,
  internet: null,
  dns: null,
  wifi: null,
  vpnUsers: null,
  dhcp: null,
  ...over,
});

describe('weakSignal', () => {
  test('is the bridge’s count of devices with a weak signal', () => {
    expect(weakSignal(bridge({wifi: {aps: [], weakSignal: 4}}))).toBe(4);
  });

  test('is 0 when none has one: a count, not an absence', () => {
    expect(weakSignal(bridge({wifi: {aps: [], weakSignal: 0}}))).toBe(0);
  });

  test('is null with no bridge, no Wi-Fi block, or a sensor that reads no count', () => {
    expect(weakSignal(null)).toBeNull();
    expect(weakSignal(bridge({}))).toBeNull();
    expect(weakSignal(bridge({wifi: {aps: [], weakSignal: null}}))).toBeNull();
  });
});

describe('dhcpPressure', () => {
  const pools = (...rows: [string, number][]) => bridge({dhcp: rows.map(([network, pct]) => ({network, pct}))});

  test('is the pools at 80 percent or more, the fullest first', () => {
    expect(dhcpPressure(pools(['Home', 42], ['Guests', 85], ['Cameras', 97.5]))).toEqual([
      {network: 'Cameras', pct: 97.5},
      {network: 'Guests', pct: 85},
    ]);
  });

  test('counts 80 percent in, and 79.9 out', () => {
    expect(dhcpPressure(pools(['Home', 80]))).toEqual([{network: 'Home', pct: 80}]);
    expect(dhcpPressure(pools(['Home', 79.9]))).toEqual([]);
  });

  test('keeps the bridge’s order among pools as full as each other', () => {
    expect(dhcpPressure(pools(['B', 90], ['A', 90]))).toEqual([
      {network: 'B', pct: 90},
      {network: 'A', pct: 90},
    ]);
  });

  test('is empty with no pools, no sensor and no bridge', () => {
    expect(dhcpPressure(pools())).toEqual([]);
    expect(dhcpPressure(bridge({}))).toEqual([]);
    expect(dhcpPressure(null)).toEqual([]);
  });
});
