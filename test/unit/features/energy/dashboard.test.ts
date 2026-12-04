// energyBar, energyLayout and the kinds of the Energy dashboard (spec 44, Dashboards 6): the bar's chips, the default items for a phone, a tablet and a wide screen, and the kinds that know what the house has.
// The house is the test house (a 3.24 kW meter, a water heater at 50 degrees, a charger at 7.1 kW, four thermostats) and literal houses for Hilo, a meter with nothing else and no meter at all; every word is the panel's own, through the store's `t`.
import {describe, expect, test} from 'vitest';
import type {LayoutClass} from '../../../../src/core/layout.ts';
import {
  LOADS,
  PERIOD_WORDS,
  energyBar,
  energyLayout,
  hasLoad,
  loadKey,
  loadOf,
} from '../../../../src/features/energy/dashboard.ts';
import {energyFeature} from '../../../../src/features/energy/index.ts';
import {energyOf, readEnergy} from '../../../../src/features/energy/inputs.ts';
import {energyKinds} from '../../../../src/features/energy/kinds.ts';
import {dashboardDefaults} from '../../../../src/shell/page-layout.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {entity, fakeHass} from '../../fake-hass.ts';
import {fullHouse, houseOf, storeOf} from '../media/support.ts';

const CLASSES: LayoutClass[] = ['phone', 'tablet', 'wide'];
const HILO = {
  hilo_rate: 'sensor.rate',
  hilo_rate_low: 'sensor.low',
  hilo_rate_medium: 'sensor.medium',
  hilo_challenge: 'sensor.challenge',
};
const hilo = [
  entity('sensor.rate', '0.0732'),
  entity('sensor.low', '0.0732'),
  entity('sensor.medium', '0.1'),
  entity('sensor.challenge', 'pre_heat'),
];
const METER = {entities: {grid: 'sensor.meter'}};
const meter = entity('sensor.meter', '1500', {unit_of_measurement: 'W'});

const envOf = (hass: ReturnType<typeof fakeHass>, config: object = {}) => {
  const store = storeOf(hass, config);
  return {
    store,
    env: {store, features: [energyFeature], rooms: [], roomCards: true, room: null} as unknown as FeatureEnv,
  };
};
const inputsOf = (hass: ReturnType<typeof fakeHass>, config: object = {}) => {
  const {store} = envOf(hass, config);
  return {inputs: energyOf(store)!, store};
};
const keysOf = (hass: ReturnType<typeof fakeHass>, config: object = {}) =>
  energyLayout(inputsOf(hass, config).inputs).map(item => item.key);

describe('energyBar', () => {
  test('the Energy heading and the grid’s power, with no Hilo chip for a house with none', () => {
    const {inputs, store} = inputsOf(fullHouse, FULL_CFG);
    const bar = energyBar(inputs, store);
    expect(bar.heading).toBe('Energy');
    expect(bar.chips.map(chip => chip.text)).toEqual(['3.2 kW']);
    expect(bar.ranges).toBeUndefined();
    expect(bar.covers).toBeUndefined();
  });

  test('Hilo’s rate and its tier, after the power', () => {
    const {inputs, store} = inputsOf(houseOf([], [meter, ...hilo]), {...METER, entities: {...METER.entities, ...HILO}});
    expect(energyBar(inputs, store).chips.map(chip => chip.text)).toEqual(['1.5 kW', '7.32 ¢/kWh · low rate']);
  });

  test('a chip is left out when the house has no reading for it', () => {
    const rateOnly = inputsOf(houseOf([], [...hilo]), {entities: HILO});
    expect(energyBar(rateOnly.inputs, rateOnly.store).chips.map(chip => chip.text)).toEqual(['7.32 ¢/kWh · low rate']);
    const unreadable = inputsOf(houseOf([], [entity('sensor.rate', 'unavailable')]), {entities: HILO});
    expect(energyBar(unreadable.inputs, unreadable.store).chips).toEqual([]);
  });

  test('a house with nothing to read has the name and no chip', () => {
    const {inputs, store} = inputsOf(houseOf([]));
    const bar = energyBar(inputs, store);
    expect(bar.heading).toBe('Energy');
    expect(bar.chips).toEqual([]);
  });
});

describe('energyLayout', () => {
  test('the test house: the hero, the rings, the chart, the flow, a tile for each of its four loads and Always on, with no Hilo tile and no Bill estimate', () => {
    expect(energyLayout(inputsOf(fullHouse, FULL_CFG).inputs)).toEqual([
      {key: 'energy:now', size: 'l'},
      {key: 'energy:rings', size: 'w'},
      {key: 'energy:today', size: 'l'},
      {key: 'energy:flow', size: 'l'},
      {key: 'energy:load:wh', size: 's'},
      {key: 'energy:load:ev', size: 's'},
      {key: 'energy:load:heat', size: 's'},
      {key: 'energy:load:rest', size: 's'},
      {key: 'energy:alwayson', size: 's'},
    ]);
  });

  test('a house with Hilo has its tile, after the hero and before the chart', () => {
    const items = energyLayout(
      inputsOf(houseOf([], [meter, ...hilo]), {...METER, entities: {...METER.entities, ...HILO}}).inputs,
    );
    expect(items.slice(0, 3)).toEqual([
      {key: 'energy:now', size: 'l'},
      {key: 'energy:grid', size: 'w'},
      {key: 'energy:today', size: 'l'},
    ]);
  });

  test('a meter and nothing else: the hero, the chart, the flow, the rest of the home and Always on', () => {
    expect(keysOf(houseOf([], [meter]), METER)).toEqual([
      'energy:now',
      'energy:today',
      'energy:flow',
      'energy:load:rest',
      'energy:alwayson',
    ]);
  });

  test('a meter that reads unavailable is still a meter: the page keeps its hero, chart, flow, the rest of the home, which says it has no reading, and Always on', () => {
    const down = entity('sensor.meter', 'unavailable', {unit_of_measurement: 'W'});
    expect(keysOf(houseOf([], [down]), METER)).toEqual([
      'energy:now',
      'energy:today',
      'energy:flow',
      'energy:load:rest',
      'energy:alwayson',
    ]);
  });

  test('a house whose Hydro-Québec projects its bill has Bill estimate last; one that reads no projection has none', () => {
    const config = {entities: {...METER.entities, hydro_quebec_projected_bill: 'sensor.projected'}};
    expect(keysOf(houseOf([], [meter, entity('sensor.projected', '142.37')]), config).at(-1)).toBe('energy:bill');
    expect(keysOf(houseOf([], [meter, entity('sensor.projected', 'unknown')]), config)).not.toContain('energy:bill');
  });

  test('a house with Hilo and no meter has the Grid tile alone', () => {
    expect(keysOf(houseOf([], [...hilo]), {entities: HILO})).toEqual(['energy:grid']);
  });

  test('a water heater and no meter has no rest of the home, and no EV or heating tile', () => {
    const heater = [entity('sensor.tank_temperature', '49.5'), entity('sensor.tank_power', '0')];
    expect(
      keysOf(houseOf([], heater), {
        entities: {water_heater_temperature: 'sensor.tank_temperature', water_heater_power: 'sensor.tank_power'},
      }),
    ).toEqual(['energy:now', 'energy:rings', 'energy:today', 'energy:flow', 'energy:load:wh']);
  });

  test('an empty house has no item', () => {
    expect(energyLayout(inputsOf(houseOf([])).inputs)).toEqual([]);
  });
});

describe('the loads', () => {
  test('each key names its load, and no other key does', () => {
    for (const id of LOADS) expect(loadOf(loadKey(id))).toBe(id);
    expect(loadOf('energy:load:nothing')).toBeUndefined();
    expect(loadOf('energy:now')).toBeUndefined();
  });

  test('the test house has all four; an empty house none', () => {
    const house = inputsOf(fullHouse, FULL_CFG).inputs;
    expect(LOADS.filter(id => hasLoad(house, id))).toEqual(['wh', 'ev', 'heat', 'rest']);
    const empty = inputsOf(houseOf([])).inputs;
    expect(LOADS.filter(id => hasLoad(empty, id))).toEqual([]);
  });

  test('the readings of a house are the one reading of the states, kept for as long as the hass and the config are the same', () => {
    const {store} = inputsOf(fullHouse, FULL_CFG);
    expect(energyOf(store)).toBe(energyOf(store));
    expect(energyOf(store)).toEqual(readEnergy(fullHouse.states, store.config, store.names));
  });

  test('another config or other names over the same hass read the house again; before Home Assistant has answered there is nothing to read', () => {
    const {store} = inputsOf(fullHouse, FULL_CFG);
    const {hass, config, names} = store;
    expect(energyOf({hass: null, config, names})).toBeNull();
    const first = energyOf({hass, config, names});
    const otherConfig = energyOf({hass, config: {...config}, names});
    expect(otherConfig).not.toBe(first);
    expect(otherConfig).toEqual(first);
    const otherNames = energyOf({hass, config, names: {...names}});
    expect(otherNames).not.toBe(first);
    expect(energyOf({hass, config, names})).toBe(energyOf({hass, config, names}));
  });

  test('every range has a sentence word of its own', () => {
    expect(Object.keys(PERIOD_WORDS)).toEqual(['now', 'today', 'week', 'month', 'year']);
  });
});

describe('the descriptor’s default layout, for each class', () => {
  test.each(CLASSES)('the test house, on a %s, is the same page', cls => {
    const {env, store} = envOf(fullHouse, FULL_CFG);
    const keys = dashboardDefaults(energyFeature, env, cls).map(item => item.key);
    expect(keys).toEqual(energyLayout(energyOf(store)!).map(item => item.key));
    expect(keys[0]).toBe('energy:now');
    expect(keys.at(-1)).toBe('energy:alwayson');
  });

  test.each(CLASSES)('an empty house, on a %s, has no item', cls => {
    const {env} = envOf(houseOf([]));
    expect(dashboardDefaults(energyFeature, env, cls)).toEqual([]);
  });
});

describe('the kinds', () => {
  test('each key the test house has is known by exactly the kind its prefix names, and is named', () => {
    const {env} = envOf(fullHouse, FULL_CFG);
    for (const kind of energyKinds) {
      for (const key of kind.keys(env, 'tablet')) {
        expect(kind.known(key, env, 'tablet'), key).toBe(true);
        expect(kind.name(key, env), key).not.toBe('');
      }
    }
    const all = energyKinds.flatMap(kind => kind.keys(env, 'tablet'));
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(9);
  });

  test('a house with no meter and no load has none of them', () => {
    const {env} = envOf(houseOf([]));
    expect(energyKinds.flatMap(kind => kind.keys(env, 'tablet'))).toEqual([]);
  });

  test('a load the house does not have, and a key that is not one, are not known', () => {
    const {env} = envOf(houseOf([], [meter]), METER);
    const load = energyKinds.find(kind => kind.prefix === 'energy:load:')!;
    expect(load.known('energy:load:rest', env, 'tablet')).toBe(true);
    expect(load.known('energy:load:ev', env, 'tablet')).toBe(false);
    expect(load.known('energy:load:nothing', env, 'tablet')).toBe(false);
    const grid = energyKinds.find(kind => kind.prefix === 'energy:grid')!;
    expect(grid.known('energy:grid', env, 'tablet')).toBe(false);
  });

  test('all are Cards, each with the sizes the page gives it', () => {
    expect(energyKinds.map(kind => [kind.prefix, kind.group, kind.sizes.join(), kind.default])).toEqual([
      ['energy:now', 'cards', 'w,l,row', 'l'],
      ['energy:grid', 'cards', 's,w', 'w'],
      ['energy:rings', 'cards', 's,w', 'w'],
      ['energy:today', 'cards', 'w,l,row', 'l'],
      ['energy:flow', 'cards', 'w,l,row', 'l'],
      ['energy:load:', 'cards', 's,w', 's'],
      ['energy:alwayson', 'cards', 's,w', 's'],
      ['energy:bill', 'cards', 's,w', 's'],
    ]);
  });
});
