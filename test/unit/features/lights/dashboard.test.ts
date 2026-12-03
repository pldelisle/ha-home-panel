// lightsBar, lightsLayout and the descriptor's default layout of the Lights dashboard (spec 44, Dashboards 5): the bar's chips, the default items for a phone, a tablet and a wide screen, and the keys of a room's tile, its lamps and the cards.
// The house is the test house (a kitchen with two lamps, a living room, an office that Adaptive Lighting runs) and literal houses for the rooms the test house does not have: a room with no area, no switch, no light at all.
import {describe, expect, test} from 'vitest';
import type {LayoutClass} from '../../../../src/core/layout.ts';
import {
  OTHER_KEY,
  SCENES_KEY,
  groupKey,
  lampKey,
  lightsBar,
  lightsLayout,
  litCount,
  unitOfKey,
} from '../../../../src/features/lights/dashboard.ts';
import {lightsFeature} from '../../../../src/features/lights/index.ts';
import {adaptiveReading, houseLightTiles, readLights} from '../../../../src/features/lights/inputs.ts';
import {registriesOf} from '../../../../src/core/registry.ts';
import {dashboardDefaults, pageLayout} from '../../../../src/shell/page-layout.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {fullHouse, houseOf, storeOf} from '../media/support.ts';

const CLASSES: LayoutClass[] = ['phone', 'tablet', 'wide'];
const envOf = (hass: ReturnType<typeof houseOf>, config: object = {}, systemData: unknown = null) => {
  const store = storeOf(hass, config);
  return {
    store,
    env: {
      store,
      features: [lightsFeature],
      rooms: [],
      roomCards: true,
      room: null,
      systemData,
    } as unknown as FeatureEnv,
  };
};
const barOf = (hass: ReturnType<typeof houseOf>, config: object = FULL_CFG) => {
  const {store} = envOf(hass, config);
  const tiles = houseLightTiles(store);
  const states = store.hass!.states;
  return lightsBar({lit: litCount(tiles), adaptive: adaptiveReading(tiles, states)}, {t: store.t});
};

describe('lightsBar', () => {
  test('the Lights heading, how many lights are on and Adaptive Lighting', () => {
    const bar = barOf(fullHouse);
    expect(bar).toMatchObject({heading: 'Lights', icon: 'bulb'});
    expect(bar.chips.map(chip => chip.text)).toEqual(['4 on', 'Adaptive everywhere']);
    expect(bar.ranges).toBeUndefined();
  });

  test('"All off" says so when no light is on', () => {
    const off = houseOf([
      ['light.den', 'off', {friendly_name: 'Den'}],
      ['light.hall', 'off', {friendly_name: 'Hall'}],
    ]);
    expect(barOf(off, {}).chips.map(chip => chip.text)).toEqual(['All off']);
  });

  test('a house whose rooms have no Adaptive Lighting says nothing of it', () => {
    const plain = houseOf([['light.den', 'on', {friendly_name: 'Den'}]]);
    expect(barOf(plain, {}).chips.map(chip => chip.text)).toEqual(['1 on']);
  });

  test('Adaptive Lighting on in some of the rooms that have it, and in none', () => {
    const t = storeOf(fullHouse, FULL_CFG).t;
    const wording = (on: number) => lightsBar({lit: 1, adaptive: {on, switches: 3}}, {t}).chips[1].text;
    expect(wording(3)).toBe('Adaptive everywhere');
    expect(wording(1)).toBe('Adaptive in 1 of 3');
    expect(wording(0)).toBe('Adaptive off');
  });

  test('a light that is on counts once in the bar, whatever the rooms are', () => {
    const {store} = envOf(fullHouse, FULL_CFG);
    expect(litCount(houseLightTiles(store))).toBe(4);
    expect(litCount([])).toBe(0);
  });
});

describe('the keys', () => {
  test('a room tile is the `light:` kind’s, the Other tile has a key of its own, and a lamp’s is its button’s', () => {
    expect(groupKey('kitchen')).toBe('light:kitchen');
    expect(groupKey('')).toBe(OTHER_KEY);
    expect(lampKey('light.kitchen_island')).toBe('lamp:light.kitchen_island');
    expect(unitOfKey(lampKey('light.kitchen_island'))).toBe('light.kitchen_island');
  });
});

describe('lightsLayout', () => {
  const tile = (key: string, units: string[]) => ({key, units});

  test('a room tile large, its lamps small where it has more than one button, then the Scenes row', () => {
    expect(lightsLayout([tile('kitchen', ['light.a', 'light.b']), tile('office', ['light.c'])])).toEqual([
      {key: 'light:kitchen', size: 'l'},
      {key: 'lamp:light.a', size: 's'},
      {key: 'lamp:light.b', size: 's'},
      {key: 'light:office', size: 'l'},
      {key: SCENES_KEY, size: 'row'},
    ]);
  });

  test('the lights with no room are a tile of their own, in the order the house keeps', () => {
    expect(lightsLayout([tile('kitchen', ['light.a']), tile('', ['light.x', 'light.y'])])).toEqual([
      {key: 'light:kitchen', size: 'l'},
      {key: OTHER_KEY, size: 'l'},
      {key: 'lamp:light.x', size: 's'},
      {key: 'lamp:light.y', size: 's'},
      {key: SCENES_KEY, size: 'row'},
    ]);
  });

  test('a house with no light has no item, not even the Scenes row', () => {
    expect(lightsLayout([])).toEqual([]);
  });
});

describe('the descriptor’s default layout, for each class', () => {
  const FULL_KEYS = [
    'light:kitchen',
    'lamp:light.kitchen_island',
    'lamp:light.kitchen_sink',
    'light:living_room',
    'light:office',
    SCENES_KEY,
  ];

  test.each(CLASSES)('the test house, on a %s: each room, the kitchen’s lamps and the scenes', cls => {
    const {env} = envOf(fullHouse, FULL_CFG);
    const items = dashboardDefaults(lightsFeature, env, cls);
    expect(items.map(item => item.key)).toEqual(FULL_KEYS);
    expect(items.map(item => item.size)).toEqual(['l', 's', 's', 'l', 'l', 'row']);
  });

  test.each(CLASSES)('an empty house, on a %s, has no item', cls => {
    const {env} = envOf(houseOf([]));
    expect(dashboardDefaults(lightsFeature, env, cls)).toEqual([]);
  });

  test.each(CLASSES)(
    'a house with a loose light and no Adaptive Lighting, on a %s, has the Other tile and the scenes',
    cls => {
      const {env} = envOf(houseOf([['light.den', 'on', {friendly_name: 'Den'}]]));
      expect(dashboardDefaults(lightsFeature, env, cls).map(item => item.key)).toEqual([OTHER_KEY, SCENES_KEY]);
    },
  );

  test('a split kitchen has a tile for each of its groups, each with its lamps where it has more than one', () => {
    const {env} = envOf(fullHouse, {...FULL_CFG, split_light_areas: ['kitchen']});
    const keys = dashboardDefaults(lightsFeature, env, 'tablet').map(item => item.key);
    expect(keys.slice(0, 2)).toEqual(['light:light.kitchen_island', 'light:light.kitchen_sink']);
    expect(keys.at(-1)).toBe(SCENES_KEY);
  });

  test('the order the house saved (`light_order`) is the order of the rooms', () => {
    const {store} = envOf(fullHouse, FULL_CFG);
    const saved = {light_order: ['office', 'living_room', 'kitchen']};
    const {env} = envOf(fullHouse, FULL_CFG, saved);
    const keys = dashboardDefaults(lightsFeature, env, 'tablet').map(item => item.key);
    const rooms = keys.filter(key => key.startsWith('light:'));
    expect(rooms).toEqual(['light:office', 'light:living_room', 'light:kitchen']);
    const read = readLights(store.hass!.states, registriesOf(store.hass!), store.names, store.config, saved, 'tablet');
    expect(read.tiles.map(tile => tile.key)).toEqual(['office', 'living_room', 'kitchen']);
  });
});

describe('a layout saved before the Adaptive Lighting card was removed', () => {
  const saved = {
    items: [
      {key: 'lights:al', size: 'w' as const},
      {key: 'light:office', size: 'l' as const},
    ],
    hidden: ['lights:al'],
  };

  test.each(CLASSES)('on a %s still loads: the card’s key is dropped, every other saved item stays', cls => {
    const {env} = envOf(fullHouse, FULL_CFG);
    const defaults = dashboardDefaults(lightsFeature, env, cls);
    const page = pageLayout(defaults, {[cls]: saved}, env, cls);
    const keys = page.items.map(item => item.key);
    expect(keys).not.toContain('lights:al');
    expect(keys[0]).toBe('light:office');
    expect(keys).toEqual(expect.arrayContaining(defaults.map(item => item.key)));
  });

  test('the library offers no such item', () => {
    const {env} = envOf(fullHouse, FULL_CFG);
    expect(lightsFeature.items?.flatMap(kind => kind.keys(env, 'tablet'))).not.toContain('lights:al');
  });
});
