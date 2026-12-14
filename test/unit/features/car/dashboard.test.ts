// carBar, carLayout and the kinds of the Car dashboard (spec 44, Dashboards 7): the bar's chips, the default items for a phone, a tablet and a wide screen, and the kinds that know what the house has.
// The house is the test house (a FordPass car at 64 %, its Wallbox, a door lock, tires and an odometer) and literal houses for none of them; every word is the panel's own, through the store's `t`.
import {describe, expect, test} from 'vitest';
import type {LayoutClass} from '../../../../src/core/layout.ts';
import {carBar, carLayout, hasPart, partKey, partOf, PARTS} from '../../../../src/features/car/dashboard.ts';
import {carFeature} from '../../../../src/features/car/index.ts';
import {carOf} from '../../../../src/features/car/inputs.ts';
import {carKinds} from '../../../../src/features/car/kinds.ts';
import {dashboardDefaults} from '../../../../src/shell/page-layout.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {fullHouse, houseOf, storeOf} from '../media/support.ts';

const CLASSES: LayoutClass[] = ['phone', 'tablet', 'wide'];
const envOf = (hass: ReturnType<typeof houseOf>, config: object = FULL_CFG) => {
  const store = storeOf(hass, config);
  return {
    store,
    env: {store, features: [carFeature], rooms: [], roomCards: true, room: null} as unknown as FeatureEnv,
  };
};

describe('carBar', () => {
  test('the Car heading, the car’s name and the chips of the house', () => {
    const {store} = envOf(fullHouse);
    const inputs = carOf(store)!;
    const bar = carBar(inputs, store);
    expect(bar.heading).toBe('Car');
    expect(bar.ranges).toBeUndefined();
    // the lock is the hero's chip: the page says "Locked" once
    expect(bar.chips.map(chip => chip.text)).not.toContain('Locked');
    expect(bar.chips.some(chip => /^checked /.test(chip.text))).toBe(true);
  });

  test('a house with no car has the heading and no chip', () => {
    const {store} = envOf(houseOf([]));
    const bar = carBar(carOf(store)!, store);
    expect(bar.heading).toBe('Car');
    expect(bar.chips).toEqual([]);
    expect(bar.sub).toBeUndefined();
  });
});

describe('carLayout', () => {
  test('the test house: the car, the charger, this charge, the car’s numbers, the map, the tires and the history; the lock, the charging switch and the odometer are not drawn twice', () => {
    const {store} = envOf(fullHouse);
    expect(carLayout(carOf(store)!)).toEqual([
      {key: 'car:hero', size: 'l'},
      {key: 'car:charger', size: 'w'},
      {key: 'car:session', size: 's'},
      {key: 'car:numbers', size: 's'},
      {key: 'car:map', size: 'w'},
      {key: 'car:tires', size: 'w'},
      {key: 'car:history', size: 'w'},
    ]);
  });

  test('this charge is there only while the cable is in, and only with a Wallbox', () => {
    const {store} = envOf(fullHouse);
    const inputs = carOf(store)!;
    expect(hasPart('session', inputs)).toBe(true);
    expect(hasPart('session', {...inputs, car: {...inputs.car!, plugged: false}})).toBe(false);
    expect(hasPart('session', {...inputs, charger: {...inputs.charger, present: false}})).toBe(false);
  });

  test('the lock, the charging switch and the odometer stay kinds a person can add back', () => {
    const {store} = envOf(fullHouse);
    const inputs = carOf(store)!;
    for (const part of ['lock', 'charging', 'odometer'] as const) expect(hasPart(part, inputs), part).toBe(true);
  });

  test('Charge now is a tile after the charger only where the house has the helper and it answers', () => {
    const {store} = envOf(fullHouse);
    const inputs = carOf(store)!;
    const helper = {id: 'input_boolean.ev_charge_now', on: false, available: true};
    expect(hasPart('chargeNow', inputs)).toBe(false);
    const withHelper = {...inputs, charger: {...inputs.charger, chargeNow: helper}};
    expect(hasPart('chargeNow', withHelper)).toBe(true);
    expect(
      carLayout(withHelper)
        .map(item => item.key)
        .slice(1, 3),
    ).toEqual(['car:charger', 'car:chargeNow']);
    expect(carLayout(withHelper)[2].size).toBe('s');
    expect(
      hasPart('chargeNow', {...inputs, charger: {...inputs.charger, chargeNow: {...helper, available: false}}}),
    ).toBe(false);
  });

  test('a car whose tracker gives no coordinates has no map', () => {
    const {store} = envOf(fullHouse);
    const inputs = carOf(store)!;
    expect(hasPart('map', inputs)).toBe(true);
    expect(hasPart('map', {...inputs, car: {...inputs.car!, position: null}})).toBe(false);
  });

  test('a house with no car has no item', () => {
    const {store} = envOf(houseOf([]));
    expect(carLayout(carOf(store)!)).toEqual([]);
  });

  test('a key names its part, and only its part', () => {
    for (const part of PARTS) expect(partOf(partKey(part))).toBe(part);
    expect(partOf('car:wheel')).toBeUndefined();
  });
});

describe('the descriptor’s default layout, for each class', () => {
  test.each(CLASSES)('the test house, on a %s, is the same page', cls => {
    const {env, store} = envOf(fullHouse);
    const keys = dashboardDefaults(carFeature, env, cls).map(item => item.key);
    expect(keys).toEqual(carLayout(carOf(store)!).map(item => item.key));
    expect(keys[0]).toBe('car:hero');
    expect(keys.at(-1)).toBe('car:history');
  });

  test.each(CLASSES)('an empty house, on a %s, has no item', cls => {
    const {env} = envOf(houseOf([]));
    expect(dashboardDefaults(carFeature, env, cls)).toEqual([]);
  });
});

describe('the kinds', () => {
  test('each key the test house has is known by exactly its kind and is named', () => {
    const {env, store} = envOf(fullHouse);
    for (const kind of carKinds) {
      for (const key of kind.keys(env)) {
        expect(kind.known(key, env), key).toBe(true);
        expect(kind.name(key, env), key).not.toBe('');
        for (const other of carKinds) if (other !== kind) expect(other.known(key, env), key).toBe(false);
      }
    }
    const all = carKinds.flatMap(kind => kind.keys(env));
    expect(new Set(all).size).toBe(all.length);
    // the page's items, and the three it leaves to the library: the lock, the charging switch and the odometer
    expect(all).toHaveLength(carLayout(carOf(store)!).length + 3);
  });

  test('a house with no car has none of them', () => {
    const {env} = envOf(houseOf([]));
    expect(carKinds.flatMap(kind => kind.keys(env))).toEqual([]);
    expect(hasPart('hero', carOf(env.store)!)).toBe(false);
  });

  test('every kind is a Card of the car’s own prefix', () => {
    expect(carKinds.map(kind => [kind.prefix, kind.group])).toEqual(PARTS.map(part => [partKey(part), 'cards']));
  });

  test('the sizes each part allows hold the size it takes by default', () => {
    for (const kind of carKinds) expect(kind.sizes).toContain(kind.default);
  });
});
