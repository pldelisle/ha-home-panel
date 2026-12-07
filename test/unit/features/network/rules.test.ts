// The Network rules (spec 27, "The rules and the model"): each a named pure function, tested at a known instant.
// The firmware count reads the integration's `update` entities (an `on` one is waiting, an installing one is still on); the uptime is a span cut from the instant the device came up.
// `watchList` is the config's watched devices as the Devices card lists them: expectations are literals over literal states; the names go through the real resolver, so a rename in the config is read as it is on the tablet.
import {describe, expect, test} from 'vitest';
import {createNames} from '../../../../src/core/i18n/names.ts';
import {adminHints, firmwareCount, uptimeSpan, watchList} from '../../../../src/features/network/rules.ts';
import type {UnifiDevice, UnifiInputs} from '../../../../src/providers/unifi-network.ts';
import {entity} from '../../fake-hass.ts';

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
