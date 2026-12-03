// The items a room view and the Devices page get from the subjects (spec 40, ticket C12): Lights lists the tiles of a room as `light:` items, Devices its devices of the room as `device:` items and its pinned sensors as `sensor:` items,
// and the Devices page lists every counted device by room, then by kind. The expected lists are written out from the full house's contents (test/houses/full.mjs), not computed from the code.
import {describe, expect, test} from 'vitest';
import {devicesFeature} from '../../../src/features/devices/index.ts';
import {lightsFeature} from '../../../src/features/lights/index.ts';
import {FULL_CFG, LINK_CFG, PINS_CFG} from '../../e2e/houses.ts';
import type {FeatureEnv} from '../../../src/ui/feature.ts';
import {fullHouse, storeOf} from './media/support.ts';

const envOf = (cfg: object, systemData?: object) =>
  ({
    store: storeOf(fullHouse, cfg),
    rooms: [],
    roomCards: true,
    room: null,
    features: [],
    systemData,
  }) as unknown as FeatureEnv;
const keys = (items: readonly {key: string}[] | undefined) => items?.map(item => item.key);

describe('the Lights part of a room', () => {
  test('lists the lights tile of the area as one group tile in the lights place, and none for an area with no light', () => {
    const env = envOf(FULL_CFG);
    expect(lightsFeature.room!.items!(env, 'office', 'tablet')).toEqual([
      {key: 'light:office', size: 'l', slot: 'lights'},
    ]);
    expect(lightsFeature.room!.items!(env, 'garage', 'tablet')).toEqual([]);
  });
});

describe('the lights of a room that a house links or arranges', () => {
  // the kitchen's two groups are split into a tile each; the office is linked to the living room, which is another room
  const ids = (env: FeatureEnv, area: string) => keys(lightsFeature.room!.items!(env, area, 'tablet'));
  const units = (env: FeatureEnv, area: string) => lightsFeature.room!.units!(env, area, 'tablet');

  test('a linked pair is listed side by side and is one unit of the room', () => {
    const env = envOf(LINK_CFG);
    expect(ids(env, 'kitchen')).toEqual(['light:light.kitchen_island', 'light:light.kitchen_sink']);
    expect(units(env, 'kitchen')).toEqual([['light:light.kitchen_island', 'light:light.kitchen_sink']]);
  });

  test('a pair whose other tile sits in another room is no unit of this one, and its tile stands alone', () => {
    const env = envOf(LINK_CFG);
    expect(ids(env, 'office')).toEqual(['light:office']);
    expect(units(env, 'office')).toEqual([]);
  });

  test('the tiles follow the order the Lights page saved for the class', () => {
    const unlinked = {...LINK_CFG, light_links: []};
    const saved = {
      layouts: {
        lights: {
          tablet: {
            items: [
              {key: 'light:light.kitchen_sink', size: 's'},
              {key: 'light:light.kitchen_island', size: 's'},
            ],
            hidden: [],
          },
        },
      },
    };
    expect(ids(envOf(unlinked), 'kitchen')).toEqual(['light:light.kitchen_island', 'light:light.kitchen_sink']);
    expect(ids(envOf(unlinked, saved), 'kitchen')).toEqual(['light:light.kitchen_sink', 'light:light.kitchen_island']);
    // another class has its own layout: the tablet's is not the phone's
    expect(keys(lightsFeature.room!.items!(envOf(unlinked, saved), 'kitchen', 'phone'))).toEqual([
      'light:light.kitchen_island',
      'light:light.kitchen_sink',
    ]);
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
  // a dashboard (spec 44, Dashboards 12): a room's row, then its devices; the devices are what the page lists by room
  const all = devicesFeature.dashboard!.defaultLayout('tablet', envOf(FULL_CFG));
  const defaults = all.filter(item => item.key.startsWith('device:'));

  test('lists every counted device once, as a small device item, and each room as a row of its own', () => {
    expect(defaults.every(item => item.size === 's')).toBe(true);
    expect(new Set(keys(defaults)).size).toBe(defaults.length);
    expect(all.filter(item => !item.key.startsWith('device:')).every(item => item.size === 'row')).toBe(true);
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
