// The Network rules (spec 27, "The rules and the model"): each a named pure function, tested at a known instant.
// The firmware count reads the integration's `update` entities (an `on` one is waiting, an installing one is still on); the uptime is a span cut from the instant the device came up.
import {describe, expect, test} from 'vitest';
import {firmwareCount, uptimeSpan} from '../../../../src/features/network/rules.ts';
import type {UnifiInputs} from '../../../../src/providers/unifi-network.ts';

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
