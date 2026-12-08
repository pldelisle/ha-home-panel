// homeHealth, healthIds and parseVector: the bridge package's four scope sensors and its issues sensor, read into HealthInputs.
// The vectors are what Prometheus's instant query returns, as Home Assistant keeps them in the `result` attribute. Only the four
// scopes of the panel (Internet, DNS, Pi-hole, UniFi) get through; any other scope's issue is dropped here. The internet block
// (the web checks, the response times, the speed, the two line vectors joined by their group, the speed test, the plan and the month's
// drops), `internetState`'s five steps and `activeLine` are pure functions of what the bridge and the UniFi integration gave.
import {describe, expect, test} from 'vitest';
import {entity} from '../fake-hass.ts';
import {houseOf, storeOf} from '../features/media/support.ts';
import {
  activeLine,
  apLoad,
  HEALTH_IDS,
  healthIds,
  homeHealth,
  internetOutages,
  internetState,
  internetStateIds,
  speedPlanIds,
  parseVector,
  scopeIds,
  scopeStateOf,
  type HealthInputs,
  type InternetInputs,
  type InternetLine,
} from '../../../src/providers/home-health.ts';

type State = ReturnType<typeof entity>;

const read = (states: State[], config: unknown = {}) => {
  const hass = houseOf([], states);
  return homeHealth(hass.states, storeOf(hass, config).config);
};

const row = (metric: Record<string, string>, value: string | number = '3600') => ({
  metric,
  value: [1_700_000_000, value],
});
const issue = (id: string, scope: string, phase: string, age: string | number = '60', component = 'Gateway') =>
  row({issue: id, scope, component, phase}, age);

const scope = (id: keyof typeof HEALTH_IDS, state: string, changed?: string): State => ({
  ...entity(HEALTH_IDS[id], state),
  ...(changed && {last_changed: changed}),
});
const issues = (...result: unknown[]) => entity(HEALTH_IDS.home_health_issues, String(result.length), {result});

const ALL_OK = [
  scope('home_health_internet', '0'),
  scope('home_health_dns', '0'),
  scope('home_health_pihole', '0'),
  scope('home_health_unifi', '0'),
];

describe('the scope sensors, as the 24-hour strip asks for them', () => {
  test('scopeIds are the four scope sensors, where the config puts them', () => {
    expect(scopeIds(storeOf(houseOf([], [])).config)).toEqual({
      internet: 'sensor.home_health_internet',
      dns: 'sensor.home_health_dns',
      pihole: 'sensor.home_health_pihole',
      unifi: 'sensor.home_health_unifi',
    });
    const {config} = storeOf(houseOf([], []), {entities: {home_health_unifi: 'sensor.my_unifi'}});
    expect(scopeIds(config).unifi).toBe('sensor.my_unifi');
  });

  test('scopeStateOf reads the rules’ number as the history keeps it (text), through the table homeHealth uses', () => {
    expect(['0', '1', '2', '3', '4'].map(scopeStateOf)).toEqual([
      'healthy',
      'checking',
      'warning',
      'unknown',
      'problem',
    ]);
    const hass = houseOf([], [entity('sensor.home_health_dns', '4')]);
    expect(homeHealth(hass.states, storeOf(hass).config)?.scopes.dns?.state).toBe(scopeStateOf('4'));
  });

  test('scopeStateOf reads text that is no number of the rules’ as null', () => {
    expect(['', 'unknown', 'unavailable', '5', '-1', '2.5'].map(scopeStateOf)).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });
});

describe('the ids', () => {
  test('are the contract defaults', () => {
    expect(healthIds(storeOf(houseOf([], [])).config)).toEqual(HEALTH_IDS);
  });

  test('take the entities: overrides under the key without the sensor prefix', () => {
    const {config} = storeOf(houseOf([], []), {
      entities: {home_health_issues: 'sensor.my_issues', home_health_unifi: 'sensor.my_unifi'},
    });
    expect(healthIds(config)).toEqual({
      ...HEALTH_IDS,
      home_health_issues: 'sensor.my_issues',
      home_health_unifi: 'sensor.my_unifi',
    });
  });

  test('every id of the internet block has an override of its own', () => {
    const keys = Object.keys(HEALTH_IDS);
    const {config} = storeOf(houseOf([], []), {entities: Object.fromEntries(keys.map(k => [k, `sensor.mine_${k}`]))});
    expect(healthIds(config)).toEqual(Object.fromEntries(keys.map(k => [k, `sensor.mine_${k}`])));
    expect(keys).toHaveLength(27);
  });

  test('an override is the sensor that is read', () => {
    const result = read([entity('sensor.my_unifi', '4')], {entities: {home_health_unifi: 'sensor.my_unifi'}});
    expect(result?.scopes).toEqual({unifi: {state: 'problem', since: Date.parse('2026-01-01T00:00:00+00:00')}});
  });
});

describe('internetStateIds', () => {
  test('are the sensors that decide internetState: the Internet scope, the issues, the web checks, the lines and the response times', () => {
    expect(internetStateIds(storeOf(houseOf([], [])).config)).toEqual([
      'sensor.home_health_internet',
      'sensor.home_health_issues',
      'sensor.network_web_v4',
      'sensor.network_web_v6',
      'sensor.network_lines',
      'sensor.network_lines_priority',
      'sensor.network_rtt_cloudflare',
      'sensor.network_rtt_google',
    ]);
  });

  test('follow the config’s overrides', () => {
    const {config} = storeOf(houseOf([], []), {
      entities: {home_health_internet: 'sensor.mine', network_web_v4: 'sensor.web4'},
    });
    expect(internetStateIds(config)).toContain('sensor.mine');
    expect(internetStateIds(config)).toContain('sensor.web4');
    expect(internetStateIds(config)).not.toContain('sensor.home_health_internet');
  });
});

describe('speedPlanIds', () => {
  test('are the last speed test’s four sensors and the plan’s two, which the speed card reads', () => {
    expect(speedPlanIds(storeOf(houseOf([], [])).config)).toEqual([
      'sensor.network_speedtest_download',
      'sensor.network_speedtest_upload',
      'sensor.network_speedtest_ping',
      'sensor.network_speedtest_at',
      'sensor.network_plan_download',
      'sensor.network_plan_upload',
    ]);
  });

  test('follow the config’s overrides', () => {
    const {config} = storeOf(houseOf([], []), {entities: {network_plan_download: 'sensor.plan'}});
    expect(speedPlanIds(config)).toContain('sensor.plan');
    expect(speedPlanIds(config)).not.toContain('sensor.network_plan_download');
  });
});

describe('internetOutages', () => {
  const T0 = Date.parse('2026-12-07T10:00:00+00:00');
  const MIN = 60_000;
  const at = (minutes: number, state: string) => ({
    state,
    lastUpdated: T0 + minutes * MIN,
    lastChanged: T0 + minutes * MIN,
  });
  const window = {start: T0 - 24 * 60 * MIN, end: T0 + 60 * MIN};

  test('a span at Problem (4) runs from its point to the next point that is not Problem', () => {
    expect(internetOutages([at(-60, '0'), at(0, '4'), at(12, '1'), at(15, '0')], window)).toEqual([
      {from: T0, to: T0 + 12 * MIN},
    ]);
  });

  test('a span still going has no end; one that began before the window starts at the window', () => {
    expect(internetOutages([at(-2000, '4')], window)).toEqual([{from: window.start, to: null}]);
    expect(internetOutages([at(-60, '0'), at(30, '4')], window)).toEqual([{from: T0 + 30 * MIN, to: null}]);
  });

  test('two outages come in order; points out of order are sorted; a gap or any other state ends the span', () => {
    expect(
      internetOutages([at(40, '0'), at(30, 'unavailable'), at(20, '4'), at(0, '4'), at(5, '0'), at(25, '4')], window),
    ).toEqual([
      {from: T0, to: T0 + 5 * MIN},
      {from: T0 + 20 * MIN, to: T0 + 30 * MIN},
    ]);
  });

  test('the state is read as a number, as the scope sensor is: `4.0` is Problem', () => {
    expect(internetOutages([at(0, '4.0'), at(12, '0.0')], window)).toEqual([{from: T0, to: T0 + 12 * MIN}]);
  });

  test('a point after the window’s end is not read, and no point is no outage', () => {
    expect(internetOutages([at(90, '4')], window)).toEqual([]);
    expect(internetOutages([], window)).toEqual([]);
  });
});

describe('parseVector', () => {
  test('types the rows of Prometheus, with the number read from its text', () => {
    expect(parseVector([row({scope: 'DNS'}, '2'), {metric: {}, value: [5, 7]}])).toEqual([
      {metric: {scope: 'DNS'}, value: 2, at: 1_700_000_000},
      {metric: {}, value: 7, at: 5},
    ]);
  });

  test('reads NaN, the infinities and empty text as no number', () => {
    const rows = parseVector(['NaN', '+Inf', '-Inf', 'Infinity', '', '  ', 'x', Infinity].map(v => row({}, v)));
    expect(rows).toHaveLength(8);
    expect(rows.every(r => r.value === null)).toBe(true);
  });

  test('drops a row that does not parse and answers an empty list for what is no list', () => {
    expect(
      parseVector([null, 'x', {metric: {a: 1}, value: [1, '2']}, {metric: {}, value: ['1', '2']}, {metric: {}}]),
    ).toEqual([]);
    expect(parseVector(undefined)).toEqual([]);
    expect(parseVector({metric: {}, value: [1, '2']})).toEqual([]);
  });
});

describe('homeHealth', () => {
  test('is null when the house has no bridge sensor', () => {
    expect(read([entity('sensor.other', '1')])).toBeNull();
  });

  test('maps the numbers 0 to 4 to Healthy, Checking, Warning, Unknown and Problem, with the time they changed', () => {
    const changed = '2026-12-01T12:00:00+00:00';
    const result = read([
      scope('home_health_internet', '0', changed),
      scope('home_health_dns', '1'),
      scope('home_health_pihole', '2'),
      scope('home_health_unifi', '4'),
      issues(issue('x', 'UniFi', 'Problem')),
    ]);
    expect(result?.scopes).toEqual({
      internet: {state: 'healthy', since: Date.parse(changed)},
      dns: {state: 'checking', since: Date.parse('2026-01-01T00:00:00Z')},
      pihole: {state: 'warning', since: Date.parse('2026-01-01T00:00:00Z')},
      unifi: {state: 'problem', since: Date.parse('2026-01-01T00:00:00Z')},
    });
    expect(read([scope('home_health_dns', '3')])?.scopes.dns?.state).toBe('unknown');
  });

  test('a number that is not 0 to 4 is no reading, and a time that is not one is no since', () => {
    const result = read([
      scope('home_health_internet', '7'),
      scope('home_health_dns', '1.5'),
      scope('home_health_pihole', '-1'),
      scope('home_health_unifi', '0', 'later'),
    ]);
    expect(result?.scopes).toEqual({unifi: {state: 'healthy', since: null}});
  });

  test('every scope sensor unknown or unavailable means the rules are stale: all unknown', () => {
    const result = read([
      scope('home_health_internet', 'unknown'),
      scope('home_health_dns', 'unavailable'),
      scope('home_health_pihole', 'unknown'),
      scope('home_health_unifi', 'unknown'),
    ]);
    expect(Object.entries(result?.scopes ?? {}).map(([k, v]) => [k, v.state])).toEqual([
      ['internet', 'unknown'],
      ['dns', 'unknown'],
      ['pihole', 'unknown'],
      ['unifi', 'unknown'],
    ]);
  });

  test('one scope unknown with an issue of its scope is unknown; with no issue it is absent from this house', () => {
    const states = [
      scope('home_health_internet', '0'),
      scope('home_health_dns', '0'),
      scope('home_health_pihole', 'unknown'),
      scope('home_health_unifi', 'unknown'),
    ];
    const result = read([...states, issues(issue('pihole_down', 'Pi-hole', 'Checking'))]);
    expect(Object.keys(result?.scopes ?? {})).toEqual(['internet', 'dns', 'pihole']);
    expect(result?.scopes.pihole?.state).toBe('unknown');
    expect(Object.keys(read(states)?.scopes ?? {})).toEqual(['internet', 'dns']);
  });

  test('a scope whose sensor does not exist is absent', () => {
    expect(Object.keys(read([scope('home_health_dns', '0')])?.scopes ?? {})).toEqual(['dns']);
  });

  test('the issues sensor alone is a bridge, and an empty or missing result is no issues', () => {
    expect(read([entity(HEALTH_IDS.home_health_issues, '0')])).toMatchObject({scopes: {}, issues: [], issueCount: 0});
    expect(read([issues()])).toMatchObject({scopes: {}, issues: [], issueCount: 0});
  });

  test('every block is null without its sensors: the internet, DNS, the Wi-Fi, the VPN and the DHCP pools', () => {
    expect(read(ALL_OK)).toMatchObject({internet: null, dns: null, wifi: null, vpnUsers: null, dhcp: null});
  });
});

describe('the issues', () => {
  test('drop any scope but the four, a Synology issue included, and the rows that are not issues', () => {
    const result = read([
      ...ALL_OK,
      issues(
        issue('wan_down', 'Internet', 'Problem'),
        issue('nas_unreachable', 'Synology', 'Problem'),
        issue('container_missing', 'Containers', 'Warning'),
        row({issue: 'no_scope', phase: 'Problem'}),
        row({scope: 'DNS', phase: 'Problem'}),
        {metric: {issue: 'bad'}},
      ),
    ]);
    expect(result?.issues.map(i => i.issue)).toEqual(['wan_down']);
    expect(JSON.stringify(result)).not.toMatch(/Synology|nas_|Containers|container_/);
  });

  test('keep the four scopes under their keys, with the component and the age', () => {
    const result = read([
      ...ALL_OK,
      issues(
        issue('a', 'Internet', 'Problem', '10', 'Line 1'),
        issue('b', 'DNS', 'Problem', '20'),
        issue('c', 'Pi-hole', 'Problem', '30'),
        issue('d', 'UniFi', 'Problem', '40'),
      ),
    ]);
    expect(result?.issues).toEqual([
      {issue: 'd', scope: 'unifi', component: 'Gateway', phase: 'problem', ageS: 40},
      {issue: 'c', scope: 'pihole', component: 'Gateway', phase: 'problem', ageS: 30},
      {issue: 'b', scope: 'dns', component: 'Gateway', phase: 'problem', ageS: 20},
      {issue: 'a', scope: 'internet', component: 'Line 1', phase: 'problem', ageS: 10},
    ]);
  });

  test('are sorted Problem, Unknown, Warning, Recovering, Checking, Maintenance, then the oldest first', () => {
    const result = read([
      ...ALL_OK,
      issues(
        issue('maint', 'DNS', 'Maintenance', '9000'),
        issue('check', 'DNS', 'Checking', '100'),
        issue('recover', 'DNS', 'Recovering', '100'),
        issue('warn_young', 'DNS', 'Warning', '10'),
        issue('warn_old', 'DNS', 'Warning', '500'),
        issue('unk', 'DNS', 'Unknown', '5'),
        issue('prob', 'DNS', 'Problem', '1'),
        issue('healthy', 'DNS', 'Healthy', '1'),
      ),
    ]);
    expect(result?.issues.map(i => i.issue)).toEqual([
      'prob',
      'unk',
      'warn_old',
      'warn_young',
      'recover',
      'check',
      'maint',
      'healthy',
    ]);
  });

  test('read Recovering and Maintenance from the phase label, and an unknown phase word as Unknown', () => {
    const result = read([
      ...ALL_OK,
      issues(issue('a', 'DNS', 'Recovering'), issue('b', 'DNS', 'Maintenance'), issue('c', 'DNS', 'Sleeping')),
    ]);
    expect(Object.fromEntries((result?.issues ?? []).map(i => [i.issue, i.phase]))).toEqual({
      a: 'recovering',
      b: 'maintenance',
      c: 'unknown',
    });
  });

  test('keep an issue whose age is no number, after the ones with an age, and a missing component as empty', () => {
    const result = read([
      ...ALL_OK,
      issues(issue('nan', 'DNS', 'Problem', 'NaN'), row({issue: 'old', scope: 'DNS', phase: 'Problem'}, '5')),
    ]);
    expect(result?.issues).toEqual([
      {issue: 'old', scope: 'dns', component: '', phase: 'problem', ageS: 5},
      {issue: 'nan', scope: 'dns', component: 'Gateway', phase: 'problem', ageS: null},
    ]);
  });

  test('are counted from the kept issues that are not in Maintenance, never from the sensor state', () => {
    const result = read([
      ...ALL_OK,
      {
        ...issues(
          issue('a', 'Internet', 'Problem'),
          issue('b', 'DNS', 'Maintenance'),
          issue('c', 'UniFi', 'Warning'),
          issue('d', 'Synology', 'Problem'),
          issue('e', 'Synology', 'Problem'),
        ),
        state: '4',
      },
    ]);
    expect(result?.issueCount).toBe(2);
  });
});

// the internet block: what the bridge's `network_*` sensors say of the line, and the two vectors of the lines
const net = (
  id: keyof typeof HEALTH_IDS,
  state: string,
  changed?: string,
  attributes: Record<string, unknown> = {},
) => ({
  ...entity(HEALTH_IDS[id], state, attributes),
  ...(changed && {last_changed: changed}),
});
const vector = (id: keyof typeof HEALTH_IDS, state: string, rows: unknown[], changed?: string) =>
  net(id, state, changed, {result: rows});
const wan = (group: string, value: string | number) => row({wan_networkgroup: group}, value);

/** Every sensor of the internet block, with good values: two lines up, WAN the primary. */
const GOOD_NET = [
  net('network_web_v4', '1', '2026-12-01T10:00:00+00:00'),
  net('network_web_v6', '1', '2026-12-01T11:00:00+00:00'),
  net('network_rtt_cloudflare', '11.5'),
  net('network_rtt_google', '14'),
  net('network_download', '412000000'),
  net('network_upload', '38000000'),
  vector('network_lines', '2', [wan('WAN', 1), wan('WAN2', 1)], '2026-12-02T08:00:00+00:00'),
  vector('network_lines_priority', '2', [wan('WAN', 1), wan('WAN2', 2)]),
  net('network_speedtest_download', '905.2'),
  net('network_speedtest_upload', '88.4'),
  net('network_speedtest_ping', '9'),
  net('network_speedtest_at', '2026-12-05T04:30:00+00:00'),
  net('network_plan_download', '1000'),
  net('network_plan_upload', '100'),
  net('network_drops_month', '3'),
];
const swap = (...replace: State[]) => [
  ...GOOD_NET.filter(s => !replace.some(r => r.entity_id === s.entity_id)),
  ...replace,
];
const internet = (states: State[]) => read(states)?.internet;

describe('the internet block', () => {
  test('is read from good vectors: the checks, the times, the speed, the lines, the speed test, the plan and the drops', () => {
    expect(internet(GOOD_NET)).toEqual({
      web: {v4: true, v6: true},
      rtt: [
        {target: 'cloudflare', ms: 11.5},
        {target: 'google', ms: 14},
      ],
      bps: {down: 412_000_000, up: 38_000_000},
      lines: [
        {group: 'WAN', up: true, priority: 1},
        {group: 'WAN2', up: true, priority: 2},
      ],
      speedtest: {downMbps: 905.2, upMbps: 88.4, pingMs: 9, at: Date.parse('2026-12-05T04:30:00+00:00')},
      plan: {downMbps: 1000, upMbps: 100},
      dropsMonth: 3,
      since: {web: Date.parse('2026-12-01T11:00:00+00:00'), lines: Date.parse('2026-12-02T08:00:00+00:00')},
    });
  });

  test('is null when the house has none of its sensors, and a bridge of the block alone is a bridge', () => {
    expect(internet([...ALL_OK, entity('sensor.other', '1')])).toBeNull();
    const only = read([net('network_download', '5')]);
    expect(only).toMatchObject({scopes: {}, issues: [], issueCount: 0});
    expect(only?.internet).toEqual({
      web: {v4: null, v6: null},
      rtt: [],
      bps: {down: 5, up: null},
      lines: [],
      speedtest: null,
      plan: null,
      dropsMonth: null,
      since: {web: null, lines: null},
    });
  });

  test('reads the ids the entities: map renames', () => {
    const states = [entity('sensor.my_down', '7'), entity('sensor.my_lines', '1', {result: [wan('WAN', 1)]})];
    const result = read(states, {entities: {network_download: 'sensor.my_down', network_lines: 'sensor.my_lines'}});
    expect(result?.internet).toMatchObject({bps: {down: 7, up: null}, lines: [{group: 'WAN', up: true}]});
  });

  test('a web check is true for 1, false for 0, and no reading for anything else', () => {
    const web = (v4: string, v6: string) => internet(swap(net('network_web_v4', v4), net('network_web_v6', v6)))?.web;
    expect(web('1', '0')).toEqual({v4: true, v6: false});
    expect(web('0.5', 'unknown')).toEqual({v4: null, v6: null});
    expect(web('2', 'unavailable')).toEqual({v4: null, v6: null});
  });

  test('a response time is a reading for each target whose sensor exists, null when it has no number', () => {
    expect(internet(swap(net('network_rtt_google', 'unknown')))?.rtt).toEqual([
      {target: 'cloudflare', ms: 11.5},
      {target: 'google', ms: null},
    ]);
    expect(internet(GOOD_NET.filter(s => s.entity_id !== HEALTH_IDS.network_rtt_cloudflare))?.rtt).toEqual([
      {target: 'google', ms: 14},
    ]);
  });

  test('a speed or a count that is no number is null', () => {
    const result = internet(
      swap(net('network_download', 'NaN'), net('network_upload', 'unavailable'), net('network_drops_month', 'x')),
    );
    expect(result).toMatchObject({bps: {down: null, up: null}, dropsMonth: null});
  });

  test('the web checks are since the later of their two changes, and one check alone is since its own', () => {
    expect(internet(GOOD_NET)?.since.web).toBe(Date.parse('2026-12-01T11:00:00+00:00'));
    expect(internet(GOOD_NET.filter(s => s.entity_id !== HEALTH_IDS.network_web_v6))?.since.web).toBe(
      Date.parse('2026-12-01T10:00:00+00:00'),
    );
  });

  test('the speed test needs its four sensors, and its time must be a date', () => {
    for (const id of ['download', 'upload', 'ping', 'at'] as const) {
      const without = GOOD_NET.filter(s => s.entity_id !== HEALTH_IDS[`network_speedtest_${id}`]);
      expect(internet(without)?.speedtest).toBeNull();
    }
    expect(internet(swap(net('network_speedtest_at', 'yesterday')))?.speedtest).toBeNull();
    expect(internet(swap(net('network_speedtest_ping', 'unknown')))?.speedtest).toBeNull();
  });

  test('the plan needs its two sensors', () => {
    expect(internet(GOOD_NET.filter(s => s.entity_id !== HEALTH_IDS.network_plan_upload))?.plan).toBeNull();
    expect(internet(swap(net('network_plan_download', 'unavailable')))?.plan).toBeNull();
  });
});

describe('the DNS block', () => {
  const dns = (...states: State[]) => read(states)?.dns;

  test('reads both sensors: the response time in milliseconds and the share of lookups blocked in percent', () => {
    expect(dns(net('network_dns_response', '9.4'), net('network_dns_blocked', '18.2'))).toEqual({
      responseMs: 9.4,
      blockedShare: 18.2,
    });
  });

  test('is null when the house has neither sensor, and a block of one sensor is a bridge', () => {
    expect(dns(...ALL_OK, entity('sensor.other', '1'))).toBeNull();
    expect(read([net('network_dns_blocked', '18')])).toMatchObject({
      scopes: {},
      issues: [],
      internet: null,
      dns: {responseMs: null, blockedShare: 18},
    });
  });

  test('a missing sensor reads null, and so does one that is no number', () => {
    expect(dns(net('network_dns_response', '9'))).toEqual({responseMs: 9, blockedShare: null});
    expect(dns(net('network_dns_blocked', '0'))).toEqual({responseMs: null, blockedShare: 0});
    for (const bad of ['unknown', 'unavailable', 'NaN', 'x', '']) {
      expect(dns(net('network_dns_response', bad), net('network_dns_blocked', bad))).toEqual({
        responseMs: null,
        blockedShare: null,
      });
    }
    expect(dns(net('network_dns_response', '7'), net('network_dns_blocked', 'unknown'))).toEqual({
      responseMs: 7,
      blockedShare: null,
    });
  });

  test('a sensor that exists but reads nothing still makes the block, so the house is known to have DNS sensors', () => {
    expect(dns(net('network_dns_response', 'unknown'))).toEqual({responseMs: null, blockedShare: null});
  });

  test('is no part of the internet block: a DNS sensor alone makes no Internet card', () => {
    expect(read([net('network_dns_response', '9')])?.internet).toBeNull();
    expect(internet([...GOOD_NET, net('network_dns_response', '9')])).toEqual(internet(GOOD_NET));
  });

  test('reads the ids the entities: map renames', () => {
    const states = [entity('sensor.my_dns', '12'), entity('sensor.my_blocked', '30')];
    expect(
      read(states, {entities: {network_dns_response: 'sensor.my_dns', network_dns_blocked: 'sensor.my_blocked'}})?.dns,
    ).toEqual({responseMs: 12, blockedShare: 30});
  });
});

describe('the Wi-Fi block', () => {
  const wifi = (...states: State[]) => read(states)?.wifi;
  const airtime = (...rows: unknown[]) => vector('network_ap_airtime', '35', rows);
  const retries = (...rows: unknown[]) => vector('network_ap_retries', '14', rows);
  const ap = (name: string, mac: string | undefined, value: string | number) =>
    row(mac === undefined ? {name} : {name, mac}, value);

  test('joins the airtime rows and the retries rows into one access point each, by MAC when both carry one', () => {
    expect(
      wifi(
        airtime(ap('Hall AP', 'AA:BB:CC:00:00:03', '22.4'), ap('Upstairs AP', 'aa-bb-cc-00-00-04', 35)),
        retries(ap('Upstairs AP', 'aa:bb:cc:00:00:04', '14'), ap('Hall AP', 'aa:bb:cc:00:00:03', 8)),
        net('network_weak_signal', '4'),
      ),
    ).toEqual({
      aps: [
        {mac: 'aa:bb:cc:00:00:03', name: 'Hall AP', airtimePct: 22.4, retriesPer100: 8},
        {mac: 'aa:bb:cc:00:00:04', name: 'Upstairs AP', airtimePct: 35, retriesPer100: 14},
      ],
      weakSignal: 4,
    });
  });

  test('joins by name when the retries rows (the radios’ series) carry no MAC, and keeps the MAC the airtime rows know', () => {
    expect(
      wifi(
        airtime(ap('Hall AP', 'aa:bb:cc:00:00:03', 22)),
        retries(ap('Hall AP', undefined, 9), ap('Garden AP', undefined, 120)),
      )?.aps,
    ).toEqual([
      {mac: 'aa:bb:cc:00:00:03', name: 'Hall AP', airtimePct: 22, retriesPer100: 9},
      {mac: null, name: 'Garden AP', airtimePct: null, retriesPer100: 120},
    ]);
  });

  test('two MACs are two access points even under one name, and a row with neither a name nor a MAC is dropped', () => {
    expect(
      wifi(
        airtime(
          ap('Hall AP', 'aa:bb:cc:00:00:03', 22),
          ap('Hall AP', 'aa:bb:cc:00:00:04', 40),
          row({}, 50),
          row({name: '  '}, 60),
        ),
      )?.aps,
    ).toEqual([
      {mac: 'aa:bb:cc:00:00:03', name: 'Hall AP', airtimePct: 22, retriesPer100: null},
      {mac: 'aa:bb:cc:00:00:04', name: 'Hall AP', airtimePct: 40, retriesPer100: null},
    ]);
  });

  test('a value that is no number reads null, and a retry rate above 100 is kept: it is a clue, not a fault', () => {
    expect(wifi(airtime(ap('Hall AP', undefined, 'NaN')), retries(ap('Hall AP', undefined, '240')))?.aps).toEqual([
      {mac: null, name: 'Hall AP', airtimePct: null, retriesPer100: 240},
    ]);
  });

  test('any of the three sensors makes the block, and a sensor with no rows is no access point', () => {
    expect(wifi(net('network_weak_signal', '2'))).toEqual({aps: [], weakSignal: 2});
    expect(wifi(airtime())).toEqual({aps: [], weakSignal: null});
    expect(wifi(retries(ap('Hall AP', undefined, 5)))?.aps).toHaveLength(1);
    expect(wifi(...ALL_OK)).toBeNull();
    expect(read([net('network_weak_signal', '2')])).toMatchObject({scopes: {}, internet: null, dns: null});
  });

  test('the weak-signal count is a count: a negative or a state that is no number reads null', () => {
    for (const bad of ['-1', 'unknown', 'unavailable', 'x']) {
      expect(wifi(net('network_weak_signal', bad))?.weakSignal).toBeNull();
    }
    expect(wifi(net('network_weak_signal', '0'))?.weakSignal).toBe(0);
  });

  test('is no part of the internet block, and reads the ids the entities: map renames', () => {
    expect(read([airtime(), net('network_weak_signal', '1')])?.internet).toBeNull();
    const states = [entity('sensor.my_air', '20', {result: [ap('Hall AP', undefined, 20)]})];
    expect(read(states, {entities: {network_ap_airtime: 'sensor.my_air'}})?.wifi?.aps).toHaveLength(1);
  });
});

describe('the VPN count and the DHCP pools', () => {
  const pools = (...rows: unknown[]) => read([vector('network_dhcp', '42', rows)])?.dhcp;

  test('the VPN count is the sensor’s number, 0 included, and null when it reads none', () => {
    expect(read([net('network_vpn_users', '1')])?.vpnUsers).toBe(1);
    expect(read([net('network_vpn_users', '0')])?.vpnUsers).toBe(0);
    for (const bad of ['unknown', 'unavailable', '-2', 'x'])
      expect(read([net('network_vpn_users', bad)])?.vpnUsers).toBeNull();
    expect(read(ALL_OK)?.vpnUsers).toBeNull();
  });

  test('a VPN sensor alone is a bridge', () => {
    expect(read([net('network_vpn_users', '0')])).toMatchObject({scopes: {}, issues: [], internet: null, vpnUsers: 0});
  });

  test('the pools are one row for each network, the pools under 80 percent too', () => {
    expect(pools(row({network: 'Home'}, '42.5'), row({network: 'Guests'}, 85))).toEqual([
      {network: 'Home', pct: 42.5},
      {network: 'Guests', pct: 85},
    ]);
  });

  test('drops a row with no network or no number, and a sensor with no rows is no pool', () => {
    expect(
      pools(row({network: 'Home'}, 'NaN'), row({}, 90), row({network: ' '}, 90), row({network: 'Guests'}, 90)),
    ).toEqual([{network: 'Guests', pct: 90}]);
    expect(pools()).toEqual([]);
  });

  test('is null without the sensor, and a pool sensor alone is a bridge', () => {
    expect(read(ALL_OK)?.dhcp).toBeNull();
    expect(read([vector('network_dhcp', '10', [row({network: 'Home'}, 10)])])).toMatchObject({
      scopes: {},
      dhcp: [{network: 'Home', pct: 10}],
    });
  });
});

describe('apLoad', () => {
  const aps = [
    {mac: 'aa:bb:cc:00:00:03', name: 'Hall AP', airtimePct: 22, retriesPer100: 8},
    {mac: null, name: 'Garden AP', airtimePct: 12, retriesPer100: null},
    {mac: 'aa:bb:cc:00:00:06', name: 'Cellar AP', airtimePct: 5, retriesPer100: 1},
  ];
  const wifi = {aps, weakSignal: null};

  test('joins by MAC, whatever the device is called', () => {
    expect(apLoad(wifi, {mac: 'AA:BB:CC:00:00:03', controllerName: 'Renamed in the controller'})).toBe(aps[0]);
  });

  test('joins by the controller’s name when the row has no MAC, or the device has none', () => {
    expect(apLoad(wifi, {mac: 'aa:bb:cc:00:00:05', controllerName: 'Garden AP'})).toBe(aps[1]);
    expect(apLoad(wifi, {mac: null, controllerName: 'Hall AP'})).toBe(aps[0]);
  });

  test('two MACs that differ are two devices, even under one name', () => {
    expect(apLoad(wifi, {mac: 'aa:bb:cc:00:00:09', controllerName: 'Hall AP'})).toBeNull();
  });

  test('is null for an access point the bridge does not see, for one with no name and no MAC, and for a house with no Wi-Fi block', () => {
    expect(apLoad(wifi, {mac: 'aa:bb:cc:00:00:07', controllerName: 'Roof AP'})).toBeNull();
    expect(apLoad(wifi, {mac: null, controllerName: ''})).toBeNull();
    expect(apLoad(wifi, {mac: 'not a mac', controllerName: '  '})).toBeNull();
    expect(apLoad(null, {mac: 'aa:bb:cc:00:00:03', controllerName: 'Hall AP'})).toBeNull();
  });
});

describe('the lines', () => {
  const lines = (states: State[]) => internet(states)?.lines;

  test('join the two vectors by their wan_networkgroup, in the order of priority', () => {
    const states = swap(
      vector('network_lines', '2', [wan('WAN2', 1), wan('WAN', 1)]),
      vector('network_lines_priority', '2', [wan('WAN2', 2), wan('WAN', 1)]),
    );
    expect(lines(states)).toEqual([
      {group: 'WAN', up: true, priority: 1},
      {group: 'WAN2', up: true, priority: 2},
    ]);
  });

  test('a line the priority vector lacks has no priority, and comes last by its name', () => {
    const states = swap(
      vector('network_lines', '3', [wan('WAN3', 1), wan('WAN2', 1), wan('WAN', 1)]),
      vector('network_lines_priority', '1', [wan('WAN', 1)]),
    );
    expect(lines(states)).toEqual([
      {group: 'WAN', up: true, priority: 1},
      {group: 'WAN2', up: true, priority: null},
      {group: 'WAN3', up: true, priority: null},
    ]);
  });

  test('a missing line is no line: one that only the priority vector names is dropped', () => {
    const states = swap(
      vector('network_lines', '1', [wan('WAN', 1)]),
      vector('network_lines_priority', '2', [wan('WAN', 1), wan('WAN2', 2)]),
    );
    expect(lines(states)).toEqual([{group: 'WAN', up: true, priority: 1}]);
  });

  test('an unconnected backup (state 0) is a line that is not up, not a line in use', () => {
    const states = swap(vector('network_lines', '1', [wan('WAN', 1), wan('WAN2', 0)]));
    expect(lines(states)).toEqual([
      {group: 'WAN', up: true, priority: 1},
      {group: 'WAN2', up: false, priority: 2},
    ]);
  });

  test('without the priority sensor the lines have no priority', () => {
    const states = GOOD_NET.filter(s => s.entity_id !== HEALTH_IDS.network_lines_priority);
    expect(lines(states)).toEqual([
      {group: 'WAN', up: true, priority: null},
      {group: 'WAN2', up: true, priority: null},
    ]);
  });

  test('without the lines sensor there are no lines, and a vector that is no list is none', () => {
    expect(lines(GOOD_NET.filter(s => s.entity_id !== HEALTH_IDS.network_lines))).toEqual([]);
    expect(lines(swap(net('network_lines', '0')))).toEqual([]);
  });

  test('drop a row with no group or with no number, and a priority with no number is no priority', () => {
    const states = swap(
      vector('network_lines', '3', [row({}, 1), wan('WAN', 'NaN'), wan('WAN2', 1)]),
      vector('network_lines_priority', '2', [wan('WAN2', 'NaN'), row({}, 1)]),
    );
    expect(lines(states)).toEqual([{group: 'WAN2', up: true, priority: null}]);
  });

  test('keep one line for a group that two gateways report: up if either is, the lowest priority', () => {
    const states = swap(
      vector('network_lines', '2', [wan('WAN', 0), wan('WAN', 1), wan('WAN', 0)]),
      vector('network_lines_priority', '2', [wan('WAN', 3), wan('WAN', 1), wan('WAN', 'NaN')]),
    );
    expect(lines(states)).toEqual([{group: 'WAN', up: true, priority: 1}]);
  });

  test('are since the change of the lines sensor', () => {
    expect(internet(GOOD_NET)?.since.lines).toBe(Date.parse('2026-12-02T08:00:00+00:00'));
    expect(
      internet(swap(net('network_download', '1'), vector('network_lines', '1', [], 'soon')))?.since.lines,
    ).toBeNull();
  });
});

describe('activeLine', () => {
  const line = (group: string, up: boolean, priority: number | null): InternetLine => ({group, up, priority});

  test('is the line with the lowest priority that is up', () => {
    expect(activeLine([line('WAN2', true, 2), line('WAN', true, 1)])?.group).toBe('WAN');
    expect(activeLine([line('WAN', false, 1), line('WAN2', true, 2), line('WAN3', true, 3)])?.group).toBe('WAN2');
  });

  test('is none when no line is up, or there are no lines', () => {
    expect(activeLine([line('WAN', false, 1), line('WAN2', false, 2)])).toBeNull();
    expect(activeLine([])).toBeNull();
  });

  test('puts a line with no priority after the ones that have one, and breaks a tie by the name', () => {
    expect(activeLine([line('A', true, null), line('B', true, 5)])?.group).toBe('B');
    expect(activeLine([line('B', true, null), line('A', true, null)])?.group).toBe('A');
    expect(activeLine([line('B', true, 2), line('A', true, 2)])?.group).toBe('A');
  });
});

// internetState: the five steps, at a known instant
const NOW = Date.parse('2026-12-06T12:00:00+00:00');
const SINCE = {
  scope: Date.parse('2026-12-06T11:00:00+00:00'),
  web: Date.parse('2026-12-06T11:30:00+00:00'),
  lines: Date.parse('2026-12-06T11:40:00+00:00'),
};
const GOOD_LINES: InternetLine[] = [
  {group: 'WAN', up: true, priority: 1},
  {group: 'WAN2', up: true, priority: 2},
];
const block = (over: Partial<InternetInputs> = {}): InternetInputs => ({
  web: {v4: true, v6: true},
  rtt: [],
  bps: {down: null, up: null},
  lines: GOOD_LINES,
  speedtest: null,
  plan: null,
  dropsMonth: null,
  since: {web: SINCE.web, lines: SINCE.lines},
  ...over,
});
const health = (
  state: HealthInputs['scopes']['internet'] | null = {state: 'healthy', since: SINCE.scope},
  over: Partial<HealthInputs> = {},
): HealthInputs => ({
  scopes: state ? {internet: state} : {},
  issues: [],
  issueCount: 0,
  internet: block(),
  dns: null,
  wifi: null,
  vpnUsers: null,
  dhcp: null,
  ...over,
});
const scopeOf = (state: NonNullable<HealthInputs['scopes']['internet']>['state']) => ({state, since: SINCE.scope});
const wanIssue = (issue: string, scope: 'internet' | 'dns' = 'internet') => ({
  issue,
  scope,
  component: 'Line',
  phase: 'problem' as const,
  ageS: 60,
});
const MS = (...ms: (number | null)[]) => ms.map(v => ({ms: v}));

describe('internetState, step 1: unknown', () => {
  test('is unknown with no bridge and no latency, since nothing', () => {
    expect(internetState(null, [], NOW)).toEqual({state: 'unknown', since: null});
  });

  test('is unknown when the Internet scope is Unknown, since the scope changed', () => {
    expect(internetState(health(scopeOf('unknown')), MS(10), NOW)).toEqual({state: 'unknown', since: SINCE.scope});
  });

  test('comes before every other step: an Unknown scope with both web checks false and a backup in use is unknown', () => {
    const h = health(scopeOf('unknown'), {
      internet: block({
        web: {v4: false, v6: false},
        lines: [{group: 'WAN', up: false, priority: 1}, ...GOOD_LINES.slice(1)],
      }),
    });
    expect(internetState(h, [], NOW).state).toBe('unknown');
  });

  test('is unknown when the bridge has no Internet scope and nothing else to go on', () => {
    expect(internetState(health(null, {internet: null}), [], NOW)).toEqual({state: 'unknown', since: null});
  });
});

describe('internetState, step 2: down', () => {
  test('is down when both web checks are false, since the web checks changed', () => {
    const h = health(scopeOf('healthy'), {internet: block({web: {v4: false, v6: false}})});
    expect(internetState(h, MS(10), NOW)).toEqual({state: 'down', since: SINCE.web});
  });

  test('is not down when only one web check is false, or the other has no reading', () => {
    expect(
      internetState(health(scopeOf('healthy'), {internet: block({web: {v4: false, v6: true}})}), [], NOW).state,
    ).toBe('online');
    expect(
      internetState(health(scopeOf('healthy'), {internet: block({web: {v4: false, v6: null}})}), [], NOW).state,
    ).toBe('online');
    expect(
      internetState(health(scopeOf('healthy'), {internet: block({web: {v4: null, v6: null}})}), [], NOW).state,
    ).toBe('online');
  });

  test.each(['wan_down', 'internet_both'])(
    'is down when the scope is Problem with the issue %s, since the scope changed',
    id => {
      const h = health(scopeOf('problem'), {issues: [wanIssue(id)]});
      expect(internetState(h, [], NOW)).toEqual({state: 'down', since: SINCE.scope});
    },
  );

  test('is not down for a Problem with another issue, or for the issue of another scope, or when the scope is not Problem', () => {
    expect(internetState(health(scopeOf('problem'), {issues: [wanIssue('wan_slow')]}), [], NOW).state).toBe('online');
    expect(internetState(health(scopeOf('problem'), {issues: [wanIssue('wan_down', 'dns')]}), [], NOW).state).toBe(
      'online',
    );
    expect(internetState(health(scopeOf('warning'), {issues: [wanIssue('wan_down')]}), [], NOW).state).toBe('degraded');
  });

  test('comes before the backup: both web checks false while the lines are down is down', () => {
    const lines = [
      {group: 'WAN', up: false, priority: 1},
      {group: 'WAN2', up: true, priority: 2},
    ];
    const h = health(scopeOf('healthy'), {internet: block({web: {v4: false, v6: false}, lines})});
    expect(internetState(h, [], NOW).state).toBe('down');
  });

  test('is down by the web checks even where the bridge has no Internet scope', () => {
    const h = health(null, {internet: block({web: {v4: false, v6: false}})});
    expect(internetState(h, [], NOW)).toEqual({state: 'down', since: SINCE.web});
  });

  test('has no since when the web checks have none', () => {
    const h = health(scopeOf('healthy'), {
      internet: block({web: {v4: false, v6: false}, since: {web: null, lines: null}}),
    });
    expect(internetState(h, [], NOW)).toEqual({state: 'down', since: null});
  });
});

describe('internetState, step 3: backup', () => {
  const lines = (primaryUp: boolean, backupUp: boolean): InternetLine[] => [
    {group: 'WAN2', up: backupUp, priority: 2},
    {group: 'WAN', up: primaryUp, priority: 1},
  ];
  const of = (l: InternetLine[], state: 'healthy' | 'warning' = 'healthy') =>
    internetState(health(scopeOf(state), {internet: block({lines: l})}), [], NOW);

  test('is backup when the primary line is down and a backup line is up, since the lines changed', () => {
    expect(of(lines(false, true))).toEqual({state: 'backup', since: SINCE.lines});
  });

  test('is not backup while the primary is up, an unconnected backup is no backup in use, and two lines down are not either', () => {
    expect(of(lines(true, true)).state).toBe('online');
    expect(of(lines(true, false)).state).toBe('online');
    expect(of(lines(false, false)).state).toBe('online');
  });

  test('takes the primary to be the lowest priority, whatever the order of the lines or their names', () => {
    const swapped: InternetLine[] = [
      {group: 'A', up: true, priority: 2},
      {group: 'B', up: false, priority: 1},
    ];
    expect(of(swapped).state).toBe('backup');
  });

  test('cannot tell a backup without priorities', () => {
    const none: InternetLine[] = [
      {group: 'WAN', up: false, priority: null},
      {group: 'WAN2', up: true, priority: null},
    ];
    expect(of(none).state).toBe('online');
    expect(of([]).state).toBe('online');
    expect(of([{group: 'WAN', up: false, priority: 1}]).state).toBe('online');
  });

  test('comes before a Warning scope', () => {
    expect(of(lines(false, true), 'warning').state).toBe('backup');
  });

  test('is not read from lines the house has not: no Internet block is no backup', () => {
    expect(internetState(health(scopeOf('healthy'), {internet: null}), [], NOW).state).toBe('online');
  });
});

describe('internetState, step 4: degraded', () => {
  test('is degraded when the scope is Warning, since the scope changed', () => {
    expect(internetState(health(scopeOf('warning')), MS(null), NOW)).toEqual({state: 'degraded', since: SINCE.scope});
  });
});

describe('internetState, step 5: online', () => {
  test.each(['healthy', 'checking'] as const)('is online when the scope is %s, since the scope changed', state => {
    expect(internetState(health(scopeOf(state)), [], NOW)).toEqual({state: 'online', since: SINCE.scope});
  });

  test('is online for a Problem that is not a lost line, as the rules decided', () => {
    expect(internetState(health(scopeOf('problem')), [], NOW).state).toBe('online');
  });

  test('has no since when the scope has none', () => {
    expect(internetState(health({state: 'healthy', since: null}), [], NOW)).toEqual({state: 'online', since: null});
  });

  test('without the bridge is online if any latency reads a number, since nothing', () => {
    expect(internetState(null, MS(null, 12), NOW)).toEqual({state: 'online', since: null});
    expect(internetState(null, MS(0), NOW).state).toBe('online');
  });

  test('without the bridge is unknown when no latency reads a number', () => {
    expect(internetState(null, MS(null, null), NOW)).toEqual({state: 'unknown', since: null});
  });

  test('with a bridge that has no Internet scope, a web check that reads true is online, since the web checks changed', () => {
    expect(internetState(health(null), [], NOW)).toEqual({state: 'online', since: SINCE.web});
    const v6Only = block({web: {v4: null, v6: true}});
    expect(internetState(health(null, {internet: v6Only}), MS(null), NOW)).toEqual({state: 'online', since: SINCE.web});
  });

  test('with a bridge that has no Internet scope and no web check that reads true, reads the latency and the response times', () => {
    const noWeb = (rtt: InternetInputs['rtt'] = []) =>
      health(null, {internet: block({web: {v4: false, v6: null}, rtt})});
    expect(internetState(noWeb(), MS(12), NOW)).toEqual({state: 'online', since: null});
    expect(internetState(noWeb([{target: 'google', ms: 14}]), [], NOW)).toEqual({state: 'online', since: null});
    expect(internetState(noWeb([{target: 'google', ms: null}]), MS(null), NOW)).toEqual({
      state: 'unknown',
      since: null,
    });
  });

  test('a scope verdict wins over a latency that reads nothing', () => {
    expect(internetState(health(scopeOf('healthy')), MS(null), NOW).state).toBe('online');
  });
});

describe('internetState, the clock', () => {
  test('never says a since after now: a sensor ahead of the tablet is since now', () => {
    const ahead = {state: 'warning' as const, since: NOW + 90_000};
    expect(internetState(health(ahead), [], NOW)).toEqual({state: 'degraded', since: NOW});
    expect(internetState(health({state: 'warning', since: NOW}), [], NOW).since).toBe(NOW);
  });

  test('reads from what homeHealth built', () => {
    const result = read([...ALL_OK, scope('home_health_internet', '2', '2026-12-06T11:00:00+00:00'), ...GOOD_NET]);
    expect(internetState(result, [], NOW)).toEqual({state: 'degraded', since: SINCE.scope});
  });
});
