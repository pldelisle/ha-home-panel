// The Network rules (spec 27, "The rules and the model"): each a named pure function, tested at a known instant.
// The firmware count reads the integration's `update` entities (an `on` one is waiting, an installing one is still on); the uptime is a span cut from the instant the device came up.
import {describe, expect, test} from 'vitest';
import {adminHints, firmwareCount, uptimeSpan} from '../../../../src/features/network/rules.ts';
import type {UnifiDevice, UnifiInputs} from '../../../../src/providers/unifi-network.ts';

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
