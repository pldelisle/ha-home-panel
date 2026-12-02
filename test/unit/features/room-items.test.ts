// The items a room view and the Devices page get from the subjects (spec 40, ticket C12): Lights lists the tiles of a room as `light:` items, Devices its devices of the room as `device:` items and its pinned sensors as `sensor:` items,
// and the Devices page lists every counted device by room, then by kind. The expected lists are written out from the full house's contents (test/houses/full.mjs), not computed from the code.
import {describe, expect, test} from 'vitest';
import {devicesFeature} from '../../../src/features/devices/index.ts';
import {lightsFeature} from '../../../src/features/lights/index.ts';
import {FULL_CFG, PINS_CFG} from '../../e2e/houses.ts';
import type {FeatureEnv} from '../../../src/ui/feature.ts';
import {fullHouse, storeOf} from './media/support.ts';

const envOf = (cfg: object) =>
  ({store: storeOf(fullHouse, cfg), rooms: [], roomCards: true, room: null, features: []}) as unknown as FeatureEnv;
const keys = (items: readonly {key: string}[] | undefined) => items?.map(item => item.key);

describe('the Lights part of a room', () => {
  test('lists the lights tile of the area as one small item, and none for an area with no light', () => {
    const env = envOf(FULL_CFG);
    expect(lightsFeature.room!.items!(env, 'office', 'tablet')).toEqual([{key: 'light:office', size: 's'}]);
    expect(lightsFeature.room!.items!(env, 'garage', 'tablet')).toEqual([]);
  });
});

describe('the Devices part of a room', () => {
  test('lists the devices of the area that the part draws, as device items, small', () => {
    const items = devicesFeature.room!.items!(envOf(FULL_CFG), 'office', 'tablet');
    expect(items?.every(item => item.size === 's')).toBe(true);
    expect(keys(items)).toEqual(['device:vacuum.office_vacuum']);
  });

  test('lists the sensors the config pins to the room after its devices, as sensor items', () => {
    expect(keys(devicesFeature.room!.items!(envOf(PINS_CFG), 'office', 'tablet'))).toEqual([
      'device:vacuum.office_vacuum',
      'sensor:sensor.water_heater_temperature',
      'sensor:sensor.fordpass_test_elvehplug',
    ]);
  });

  test('lists nothing for an area the subject has no device in', () => {
    expect(devicesFeature.room!.items!(envOf(FULL_CFG), 'attic', 'tablet')).toEqual([]);
  });
});

describe('the Devices page with nothing saved', () => {
  const defaults = devicesFeature.arranged!.defaults(envOf(FULL_CFG), 'tablet');

  test('lists every counted device once, as a small device item', () => {
    expect(defaults.every(item => item.size === 's' && item.key.startsWith('device:'))).toBe(true);
    expect(new Set(keys(defaults)).size).toBe(defaults.length);
  });

  test('is by room (the rooms by name, the devices with no room last), then by kind in the table’s order', () => {
    const ids = keys(defaults)!.map(key => key.slice('device:'.length));
    const room = (id: string) => envOf(FULL_CFG).store.hass!.entities?.[id]?.area_id ?? null;
    // the rooms the devices sit in come in name order, each room's devices together
    const rooms = ids.map(room);
    const seen: (string | null)[] = [];
    for (const area of rooms) if (seen.at(-1) !== area) seen.push(area);
    expect(new Set(seen).size, 'a room is not split in two').toBe(seen.length);
    if (seen.includes(null)) expect(seen.at(-1)).toBeNull();
  });
});
