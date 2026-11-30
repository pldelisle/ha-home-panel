// The `supported_features` readers (spec 31): each domain's bits by name, one reader per domain, and nothing for an entity of another domain.
// Pattern: table tests over the bit tables (Meszaros, xUnit Test Patterns, parameterized test).
// Must not: hold a house; an entity here is a literal of one attribute.
import {describe, expect, test} from 'vitest';
import {FEATURES, featureBits, supports, type FeatureDomain} from '../../../src/providers/device-features.ts';
import {entity} from '../fake-hass';

const withBits = (id: string, bits: unknown) => entity(id, 'on', {supported_features: bits});

describe('featureBits', () => {
  test.each([
    [15, 15],
    [0, 0],
    [undefined, 0],
    ['15', 0],
    [-1, 0],
    [1.5, 0],
  ])('%s reads as %s', (bits, expected) => {
    expect(featureBits(withBits('cover.x', bits))).toBe(expected);
  });
  test('no entity has none', () => expect(featureBits(undefined)).toBe(0));
});

describe('supports, per domain', () => {
  // every bit of every domain: on alone it is supported, and every other bit of the domain is not
  const rows = (Object.keys(FEATURES) as FeatureDomain[]).flatMap(domain =>
    Object.entries(FEATURES[domain]).map(([name, bit]) => [domain, name, bit] as const),
  );
  test.each(rows)('%s.%s is bit %s', (domain, name, bit) => {
    const one = withBits(`${domain}.x`, bit);
    const read = supports[domain] as (e: typeof one, f: string) => boolean;
    expect(read(one, name)).toBe(true);
    for (const other of Object.keys(FEATURES[domain]).filter(n => n !== name))
      expect(read(one, other), other).toBe(false);
    expect(read(withBits(`${domain}.x`, 0), name)).toBe(false);
  });

  test('the bits are Home Assistant’s', () => {
    expect(FEATURES.lock).toEqual({open: 1});
    expect(FEATURES.cover.setTiltPosition).toBe(128);
    expect(FEATURES.fan).toMatchObject({setSpeed: 1, oscillate: 2, direction: 4, presetMode: 8});
    expect(FEATURES.vacuum).toMatchObject({pause: 4, returnHome: 16, fanSpeed: 32, locate: 512, start: 8192});
    expect(FEATURES.alarm_control_panel).toMatchObject({armHome: 1, armAway: 2, armNight: 4, armVacation: 32});
    expect(FEATURES.water_heater).toEqual({targetTemperature: 1, operationMode: 2, awayMode: 4, onOff: 8});
    expect(FEATURES.valve.setPosition).toBe(4);
    expect(FEATURES.todo).toMatchObject({createItem: 1, updateItem: 4});
  });

  test('an entity of another domain, or none, supports nothing', () => {
    expect(supports.cover(withBits('valve.x', 255), 'open')).toBe(false);
    expect(supports.lock(undefined, 'open')).toBe(false);
  });
});
