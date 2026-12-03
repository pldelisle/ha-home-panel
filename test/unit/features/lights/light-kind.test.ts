// The light item kind (src/features/lights/light-kind.ts): a `light:<key>` key is one tile of the Lights page, small or wide, for any tile the house has (spec 40, ticket C10).
import {describe, expect, test} from 'vitest';
import {lightsFeature} from '../../../../src/features/lights/index.ts';
import {houseLightTiles, lightItemIds} from '../../../../src/features/lights/inputs.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';
import {FULL_CFG, LINK_CFG} from '../../../e2e/houses.ts';
import {fullHouse, houseOf, storeOf} from '../media/support.ts';

const envOf = (store: ReturnType<typeof storeOf>) =>
  ({store, rooms: [], roomCards: true, room: null, features: [lightsFeature]}) as unknown as FeatureEnv;
const kind = lightsFeature.items![0];
const env = envOf(storeOf(fullHouse, FULL_CFG));

describe('the light kind', () => {
  test('is a tile of the Lights page, small, wide or large, small to begin with, in the library’s Devices group', () => {
    expect(kind).toMatchObject({prefix: 'light:', group: 'devices', sizes: ['s', 'w', 'l'], default: 's'});
  });

  test('lists the tiles of the Lights page by their key: an area’s, or a split area’s group', () => {
    expect(kind.keys(env, 'tablet')).toEqual(['light:kitchen', 'light:living_room', 'light:office']);
    const split = envOf(storeOf(fullHouse, LINK_CFG));
    expect(kind.keys(split, 'tablet')).toEqual([
      'light:light.kitchen_island',
      'light:light.kitchen_sink',
      'light:office',
      'light:living_room',
    ]);
  });

  test('knows a tile the house has, and not one that is gone', () => {
    expect(kind.known('light:kitchen', env, 'tablet')).toBe(true);
    expect(kind.known('light:kitchen', env, 'phone')).toBe(true);
    expect(kind.known('light:attic', env, 'tablet')).toBe(false);
    expect(kind.known('light:light.kitchen_island', env, 'tablet')).toBe(false);
  });

  test('has no tile for the lights that have no area: the Other tile has no key to be an item by', () => {
    const house = houseOf([['light.loose', 'on', {friendly_name: 'Loose'}]], []);
    const loose = envOf(storeOf(house, {}));
    expect(kind.keys(loose, 'tablet')).toEqual([]);
    expect(kind.known('light:', loose, 'tablet')).toBe(false);
  });

  test('is named as the tile’s bulb is: the area and its lights', () => {
    expect(kind.name('light:kitchen', env)).toBe('Kitchen lights');
    expect(kind.name('light:living_room', env)).toBe('Living room lights');
    expect(kind.name('light:attic', env)).toBe(env.store.names.name('attic'));
  });

  test('sits in the tile’s area, and in none for a key the house does not have', () => {
    expect(kind.area!('light:kitchen', env)).toBe('kitchen');
    expect(kind.area!('light:light.kitchen_island', envOf(storeOf(fullHouse, LINK_CFG)))).toBe('kitchen');
    expect(kind.area!('light:attic', env)).toBeNull();
  });

  test('draws the tile’s own element, keyed and sized for the page grid, handed the tile and whether the page is on screen', () => {
    const drawn = kind.template('light:kitchen', 'w', env, {active: true} as never);
    expect(drawn.strings.join('')).toContain('<hp-light-item');
    expect(drawn.values).toEqual(['light:kitchen', 'w', 'kitchen', true, undefined, undefined]);
  });

  test('has no tile before the house has answered, and in a house with no light', () => {
    const early = {store: {hass: null}, rooms: [], features: []} as unknown as FeatureEnv;
    expect(kind.keys(early, 'tablet')).toEqual([]);
    expect(kind.known('light:kitchen', early, 'tablet')).toBe(false);
    expect(kind.area!('light:kitchen', early)).toBeNull();
    expect(kind.keys(envOf(storeOf(houseOf([], []), {})), 'tablet')).toEqual([]);
  });
});

describe('the ids a light item listens to', () => {
  const store = storeOf(fullHouse, FULL_CFG);

  test('are the tile’s own lights and groups, and the Adaptive Lighting switches that colour it, and no light of another room', () => {
    expect(lightItemIds(store, 'kitchen').sort()).toEqual([
      'light.kitchen_island',
      'light.kitchen_island_1',
      'light.kitchen_island_2',
      'light.kitchen_sink',
      'light.kitchen_sink_1',
    ]);
    expect(lightItemIds(store, 'office').sort()).toEqual([
      'light.office_1',
      'switch.adaptive_lighting_office',
      'switch.adaptive_lighting_office_adapt_brightness',
      'switch.adaptive_lighting_office_adapt_color',
      'switch.adaptive_lighting_office_sleep_mode',
    ]);
  });

  test('take in the partner of a linked pair, which the bulb switches with it, and the switch of a link', () => {
    const linked = storeOf(fullHouse, LINK_CFG);
    expect(lightItemIds(linked, 'living_room')).toEqual(
      expect.arrayContaining(['light.living_room_1', 'light.office_1', 'switch.adaptive_lighting_office']),
    );
    expect(lightItemIds(linked, 'light.kitchen_sink')).toEqual(
      expect.arrayContaining(['light.kitchen_sink_1', 'light.kitchen_island_1', 'input_boolean.kitchen_lights_linked']),
    );
    expect(lightItemIds(linked, 'light.kitchen_sink')).not.toContain('light.office_1');
  });

  test('are none for a tile the house does not have, and before the house has answered', () => {
    expect(lightItemIds(store, 'attic')).toEqual([]);
    expect(lightItemIds(store, '')).toEqual([]);
    expect(houseLightTiles({hass: null, names: store.names, config: store.config})).toEqual([]);
  });

  test('read with the system data a page hands them, take the links saved in it, the same answer for the same data', () => {
    const data = {light_links: [['office', 'living_room']]};
    const tiles = houseLightTiles(store, data);
    expect(tiles.find(tile => tile.key === 'office')?.link).toMatchObject({other: 'living_room'});
    expect(houseLightTiles(store).find(tile => tile.key === 'office')?.link).toBeNull();
    expect(houseLightTiles(store, data)).toBe(tiles);
    expect(lightItemIds(store, 'office', data)).toEqual(expect.arrayContaining(['light.living_room_1']));
  });
});
