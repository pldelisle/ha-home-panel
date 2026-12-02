// pageLayout and dashboardDefaults (src/shell/page-layout.ts): what a dashboard page shows (spec 44, Dashboards 3): the feature's default layout, the kinds the house has, and what an admin saved under the feature's key on top.
// The kinds here are the test's own, contributed by a descriptor's `items` as a real feature's are; the house is the registry's `known`.
import {describe, expect, test} from 'vitest';
import type {Item, LayoutClass, SavedLayout} from '../../../src/core/layout.ts';
import {parseSystemData, withLayout, withoutLayout} from '../../../src/core/system-data.ts';
import {itemKnown} from '../../../src/shell/items.ts';
import {arrangedDefaults, dashboardDefaults, pageLayout} from '../../../src/shell/page-layout.ts';
import type {FeatureDescriptor, FeatureEnv, ItemKind} from '../../../src/ui/feature.ts';

// a house with a thermostat and no car: `known` says so for the keys of each kind (the car's are in `HAS` and refused: a kind decides by the house, not by a list)
const HAS = new Set(['car.hero', 'car.charger', 'climate.room', 'climate.history', 'climate.pump']);
const kind = (prefix: string, sizes: ItemKind['sizes'], def: ItemKind['default']): ItemKind => ({
  prefix,
  group: 'cards',
  sizes,
  default: def,
  keys: () => [...HAS].filter(k => k.startsWith(prefix)),
  known: key => HAS.has(key) && !key.startsWith('car.'),
  name: key => key,
  template: () => {
    throw new Error('not drawn here');
  },
});

const climateKinds = [kind('climate.', ['s', 'w', 'row'], 's')];
const carKinds = [kind('car.', ['s', 'l'], 's')];

const defaultLayout = (cls: LayoutClass): Item[] => [
  {key: 'climate.room', size: 's'},
  {key: 'climate.pump', size: 'w'},
  {key: 'car.hero', size: 'l'}, // a car the house does not have
  {key: 'climate.history', size: cls === 'phone' ? 'w' : 'row'},
];

const climate: FeatureDescriptor = {
  key: 'climate',
  title: 'climate.title',
  icon: 'therm',
  color: 'var(--m-orange)',
  phoneBar: false,
  items: climateKinds,
  pane: () => {
    throw new Error('not drawn here');
  },
  dashboard: {header: () => ({icon: 'therm', color: '', heading: 'Climate', chips: []}), defaultLayout},
};
const car: FeatureDescriptor = {...climate, key: 'car', items: carKinds, dashboard: undefined};
const env = {store: {}, features: [climate, car], rooms: [], roomCards: true, room: null} as unknown as FeatureEnv;

const layout = (...items: Array<[string, Item['size']]>): SavedLayout => ({
  items: items.map(([key, size]) => ({key, size})),
  hidden: [],
});
const keys = (items: Item[]) => items.map(i => i.key);

describe('dashboardDefaults', () => {
  test('is the descriptor’s default layout for the class, without the items the house has no kind for', () => {
    expect(dashboardDefaults(climate, env, 'tablet')).toEqual([
      {key: 'climate.room', size: 's'},
      {key: 'climate.pump', size: 'w'},
      {key: 'climate.history', size: 'row'},
    ]);
  });

  test('takes the order of the phone, with its own sizes', () => {
    expect(dashboardDefaults(climate, env, 'phone')).toEqual([
      {key: 'climate.room', size: 's'},
      {key: 'climate.pump', size: 'w'},
      {key: 'climate.history', size: 'w'},
    ]);
    expect(keys(dashboardDefaults(climate, env, 'wide'))).toEqual(keys(dashboardDefaults(climate, env, 'tablet')));
  });

  test('gives a size the kind does not allow the kind’s own', () => {
    const odd: FeatureDescriptor = {
      ...climate,
      dashboard: {...climate.dashboard!, defaultLayout: () => [{key: 'climate.room', size: 'l'}]},
    };
    expect(dashboardDefaults(odd, env, 'tablet')).toEqual([{key: 'climate.room', size: 's'}]);
  });

  test('is none for a feature with no dashboard, and for a house that has nothing of it', () => {
    expect(dashboardDefaults(car, env, 'tablet')).toEqual([]);
    const none = {...env, features: [{...climate, items: []}]} as FeatureEnv;
    expect(dashboardDefaults(climate, none, 'tablet')).toEqual([]);
  });
});

describe('pageLayout of a dashboard key', () => {
  const defaults = dashboardDefaults(climate, env, 'tablet');
  const sys = (byClass: Record<string, SavedLayout>) => parseSystemData({layouts: {climate: byClass}});

  test('with nothing saved is the defaults', () => {
    const page = pageLayout(defaults, undefined, env, 'tablet');
    expect(page.saved).toBeNull();
    expect(page.items).toEqual(defaults);
  });

  test('puts the saved order first, keeps the saved size, and appends the defaults it does not mention', () => {
    const saved = layout(['climate.history', 'w'], ['climate.room', 's']);
    const page = pageLayout(defaults, sys({tablet: saved}).layouts!.climate, env, 'tablet');
    expect(page.items).toEqual([
      {key: 'climate.history', size: 'w'},
      {key: 'climate.room', size: 's'},
      {key: 'climate.pump', size: 'w'},
    ]);
  });

  test('drops a saved key no kind knows (a car the house has not), and a hidden default stays hidden', () => {
    const saved = {...layout(['car.hero', 'l'], ['climate.room', 's']), hidden: ['climate.pump']};
    const page = pageLayout(defaults, sys({tablet: saved}).layouts!.climate, env, 'tablet');
    expect(keys(page.items)).toEqual(['climate.room', 'climate.history']);
  });

  test('gives a saved size the kind no longer allows the kind’s default', () => {
    const saved = layout(['climate.room', 'l']);
    const page = pageLayout(defaults, sys({tablet: saved}).layouts!.climate, env, 'tablet');
    expect(page.items[0]).toEqual({key: 'climate.room', size: 's'});
  });

  test('a phone reads its own class only, and a wide screen the tablet’s until it has its own, at the wide defaults’ sizes', () => {
    const byClass = sys({tablet: layout(['climate.history', 'row'], ['climate.room', 's'])}).layouts!.climate;
    expect(pageLayout(dashboardDefaults(climate, env, 'phone'), byClass, env, 'phone').saved).toBeNull();
    const wide = pageLayout(dashboardDefaults(climate, env, 'wide'), byClass, env, 'wide');
    expect(keys(wide.items)).toEqual(['climate.history', 'climate.room', 'climate.pump']);
  });

  test('the `known` it returns is the registry’s for the class', () => {
    const page = pageLayout(defaults, undefined, env, 'tablet');
    expect(page.known('climate.pump')).toEqual({sizes: ['s', 'w', 'row'], default: 's'});
    expect(page.known('car.hero')).toBeNull();
    expect(itemKnown(env, 'tablet')('nothing.here')).toBeNull();
  });
});

describe('pageLayout with units', () => {
  const defaults = dashboardDefaults(climate, env, 'tablet');

  test('a unit’s items are drawn right after its first, and a unit with both items on the page is returned', () => {
    const saved = layout(['climate.pump', 'w'], ['climate.history', 'w'], ['climate.room', 's']);
    const page = pageLayout(defaults, {tablet: saved}, env, 'tablet', [['climate.room', 'climate.pump']]);
    expect(keys(page.items)).toEqual(['climate.history', 'climate.room', 'climate.pump']);
    expect(page.units).toEqual([['climate.room', 'climate.pump']]);
  });

  test('a unit with an item the page does not show is no unit of it, and its item stands alone', () => {
    const saved = {...layout(['climate.pump', 'w'], ['climate.room', 's']), hidden: ['climate.history']};
    const page = pageLayout(defaults, {tablet: saved}, env, 'tablet', [['climate.room', 'climate.history']]);
    expect(page.units).toEqual([]);
    expect(keys(page.items)).toEqual(['climate.pump', 'climate.room']);
  });

  test('a page with no units has none', () => {
    expect(pageLayout(defaults, undefined, env, 'tablet').units).toEqual([]);
  });
});

describe('arrangedDefaults', () => {
  const devices: FeatureDescriptor = {
    ...climate,
    key: 'devices',
    dashboard: undefined,
    arranged: {
      defaults: () => [
        {key: 'climate.room', size: 's'},
        {key: 'car.hero', size: 'l'},
        {key: 'climate.pump', size: 'l'},
      ],
    },
  };

  test('are the subject’s own, those the house has, each at a size its kind allows', () => {
    expect(arrangedDefaults(devices, env, 'tablet')).toEqual([
      {key: 'climate.room', size: 's'},
      {key: 'climate.pump', size: 's'},
    ]);
  });

  test('are none for a subject that is not arranged', () => {
    expect(arrangedDefaults(climate, env, 'tablet')).toEqual([]);
  });
});

describe('saving a dashboard key', () => {
  const raw = {
    layouts: {home: {phone: layout(['card:people', 's'])}},
    dock: {order: ['climate'], hidden: []},
    newer: {keep: 1},
  };

  test('is a patch of the layouts only, under the feature’s key, and keeps what other pages and keys held', () => {
    const next = layout(['climate.pump', 'w']);
    const patch = withLayout(raw, 'climate', 'tablet', next);
    expect(Object.keys(patch)).toEqual(['layouts']);
    expect(patch.layouts).toEqual({...raw.layouts, climate: {tablet: next}});
    // the argument is not changed, and the other page's layout is the same value
    expect(raw.layouts).toEqual({home: {phone: layout(['card:people', 's'])}});
  });

  test('keeps another class of the same page, and a key is taken away whole (never an empty list)', () => {
    const both = {layouts: {car: {phone: layout(['car.hero', 'l']), tablet: layout(['car.charger', 's'])}}};
    expect(withoutLayout(both, 'car', 'tablet').layouts).toEqual({car: {phone: layout(['car.hero', 'l'])}});
    expect(withoutLayout({layouts: {car: {tablet: layout(['car.charger', 's'])}}}, 'car', 'tablet').layouts).toEqual(
      {},
    );
  });
});
