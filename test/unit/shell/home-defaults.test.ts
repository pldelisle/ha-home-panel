// homeDefaults (src/shell/home-defaults.ts) and the item registry (src/shell/items.ts): today's Home as a list of items, for a tablet and for a phone,
// with only the items the house has; and the kinds the registry knows (spec 40, "The item registry and the page grid").
import {describe, expect, test} from 'vitest';
import {resolveLayout} from '../../../src/core/layout.ts';
import {homeDefaults} from '../../../src/shell/home-defaults.ts';
import {itemKnown, itemName} from '../../../src/shell/items.ts';
import type {FeatureEnv} from '../../../src/ui/feature.ts';
import * as bare from '../../houses/bare.mjs';
import {FULL_CFG} from '../../e2e/houses.ts';
import {fakeHass} from '../fake-hass.ts';
import {fullHouse, storeOf} from '../features/media/support.ts';

const rooms = [
  {areaId: 'kitchen', name: 'Kitchen'},
  {areaId: 'office', name: 'Office'},
];
const envOf = (store: ReturnType<typeof storeOf>, roomCards: boolean): FeatureEnv =>
  ({store, rooms, roomCards, room: null, features: []}) as unknown as FeatureEnv;
const full = (roomCards = true) => envOf(storeOf(fullHouse.next({}), FULL_CFG), roomCards);
const empty = (roomCards = true) => envOf(storeOf(fakeHass.fromHouse(bare), {}), roomCards);
const keys = (items: {key: string}[]) => items.map(i => i.key);

describe('the full house on a tablet', () => {
  const items = homeDefaults(full(), 'tablet');

  test('is today’s status view, in its order', () => {
    expect(items).toEqual([
      {key: 'card:weather', size: 'l'},
      {key: 'card:people', size: 'w'},
      {key: 'card:stack', size: 'w'},
      ...['lights', 'climate', 'car', 'energy', 'air', 'water'].map(s => ({key: `card:glance.${s}`, size: 's'})),
      {key: 'card:security', size: 'l'},
      {key: 'card:scenes', size: 'row'},
      {key: 'room:kitchen', size: 'w'},
      {key: 'room:office', size: 'w'},
    ]);
  });

  test('has no room cards where the rooms are chips', () => {
    expect(keys(homeDefaults(full(false), 'tablet')).filter(k => k.startsWith('room:'))).toEqual([]);
  });
});

describe('the full house on a phone', () => {
  test('puts the scenes first, has no smart stack and no room cards, and takes the full row for the cards', () => {
    expect(homeDefaults(full(false), 'phone')).toEqual([
      {key: 'card:scenes', size: 'row'},
      {key: 'card:weather', size: 'row'},
      {key: 'card:people', size: 'row'},
      ...['lights', 'climate', 'car', 'energy', 'air', 'water'].map(s => ({key: `card:glance.${s}`, size: 's'})),
      {key: 'card:security', size: 'row'},
    ]);
  });
});

describe('the bare house', () => {
  test('has the tiles it has: no car, no air, and the water heater only on a tablet', () => {
    const glance = (cls: 'tablet' | 'phone') =>
      keys(homeDefaults(empty(false), cls)).filter(k => k.startsWith('card:glance.'));
    expect(glance('tablet')).toEqual(['card:glance.lights', 'card:glance.energy', 'card:glance.water']);
    expect(glance('phone')).toEqual(['card:glance.lights', 'card:glance.energy']);
  });
});

describe('the registry', () => {
  test('knows the defaults, and not a car the house does not have', () => {
    const known = itemKnown(empty(), 'tablet');
    expect(known('card:glance.lights')).toEqual({sizes: ['s', 'w'], default: 's'});
    expect(known('card:glance.car')).toBeNull();
    expect(known('card:security')?.sizes).toEqual(['l', 'row']);
    expect(known('room:office')?.sizes).toEqual(['w', 'l']);
    expect(known('room:garage')).toBeNull();
    expect(known('device:light.hall')).toBeNull();
  });

  test('lays the defaults out as they are when nothing is saved', () => {
    const env = full();
    const defaults = homeDefaults(env, 'tablet');
    expect(resolveLayout(defaults, null, itemKnown(env, 'tablet'))).toEqual(defaults);
  });

  test('names an item for the library', () => {
    const env = full();
    expect(itemName('card:weather', env)).toBe('Weather');
    expect(itemName('card:glance.lights', env)).toBe('Lights');
    expect(itemName('room:office', env)).toBe('Office');
  });
});
