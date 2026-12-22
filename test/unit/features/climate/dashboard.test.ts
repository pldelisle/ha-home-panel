// climateBar, climateLayout and the kinds of the Climate dashboard (spec 44, Dashboards 4): the bar's chips and range, the default items for a phone, a tablet and a wide screen, and the kinds that know what the house has.
// The house is the test house (four thermostats, no heat pump, 20.6° inside) and literal houses for a heat pump and for no thermostat at all; every word is the panel's own, through the store's `t`.
import {describe, expect, test} from 'vitest';
import type {LayoutClass} from '../../../../src/core/layout.ts';
import {
  areaOfChartKey,
  climateBar,
  climateLayout,
  figureOf,
  roomChartKey,
  roomOfKey,
  thermostatKey,
} from '../../../../src/features/climate/dashboard.ts';
import {climateFeature} from '../../../../src/features/climate/index.ts';
import {climateOf} from '../../../../src/features/climate/inputs.ts';
import {climateKinds} from '../../../../src/features/climate/kinds.ts';
import {dashboardDefaults} from '../../../../src/shell/page-layout.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';
import {entity, fakeHass} from '../../fake-hass.ts';
import {fullHouse, houseOf, storeOf, type Player} from '../media/support.ts';

const CLASSES: LayoutClass[] = ['phone', 'tablet', 'wide'];
const envOf = (hass: ReturnType<typeof fakeHass>, config: object = {}) => {
  const store = storeOf(hass, config);
  return {
    store,
    env: {store, features: [climateFeature], rooms: [], roomCards: true, room: null} as unknown as FeatureEnv,
  };
};
const inputsOf = (hass: ReturnType<typeof fakeHass>, config: object = {}) => {
  const {store} = envOf(hass, config);
  return {inputs: climateOf(store)!, store};
};

const pump: Player = [
  'climate.pump',
  'heat',
  {hvac_action: 'heating'},
  {platform: 'climate', device_id: 'd'},
  {id: 'd', manufacturer: 'Daikin'},
];
const ROOMS = {rooms: [{climate: 'climate.den', key: 'den', name: 'Den'}]};
const PUMP_CONFIG = {...ROOMS, entities: {heat_pump: 'climate.pump'}};
const den = entity('climate.den', 'heat', {
  friendly_name: 'Den',
  current_temperature: 19,
  temperature: 21,
  hvac_action: 'heating',
});

describe('climateBar', () => {
  test('the Climate heading, the chips of the house and the range choice', () => {
    const {inputs, store} = inputsOf(fullHouse);
    const bar = climateBar(inputs, store);
    expect(bar.heading).toBe('Climate');
    expect(bar.chips.map(chip => chip.text)).toEqual(['20.6° inside', '4.2° outside', '2 heating']);
    expect(bar.ranges?.map(tab => tab.range)).toEqual(['day', 'week', 'month', 'year']);
    expect(bar.covers).toEqual(['weather']);
    // the Comfort headline is the sub-line (spec 48)
    expect(bar.sub).toBe('The house is comfortable.');
  });

  test('a chip is left out when the house has no reading for it, and the weather chip stays when there is no outside one', () => {
    const {inputs, store} = inputsOf(
      houseOf([['climate.den', 'off', {friendly_name: 'Den', current_temperature: 19}]]),
      ROOMS,
    );
    const bar = climateBar(inputs, store);
    expect(bar.chips.map(chip => chip.text)).toEqual(['19.0° inside']);
    expect(bar.covers).toBeUndefined();
  });

  test('a house with nothing to read has no chip', () => {
    const {inputs, store} = inputsOf(houseOf([]));
    expect(climateBar(inputs, store).chips).toEqual([]);
    expect(climateBar(inputs, store)).not.toHaveProperty('sub');
  });

  test('the heat pump counts with the rooms that heat', () => {
    const {inputs, store} = inputsOf(houseOf([pump], [den], {}), PUMP_CONFIG);
    expect(climateBar(inputs, store).chips.map(chip => chip.text)).toContain('2 heating');
  });
});

describe('climateLayout', () => {
  test('the test house: the hero, a tile for each room, the card that sets them, the four figures and the history', () => {
    const {inputs} = inputsOf(fullHouse);
    const items = climateLayout(inputs);
    const rooms = inputs.rooms.map(room => thermostatKey(room.key));
    expect(rooms.length).toBe(4);
    expect(items).toEqual([
      {key: 'climate:house', size: 'l'},
      ...rooms.map(key => ({key, size: 's'})),
      {key: 'climate:all', size: 'w'},
      {key: 'climate:figure:warmest', size: 's'},
      {key: 'climate:figure:coolest', size: 's'},
      {key: 'climate:figure:heating', size: 's'},
      {key: 'climate:figure:span', size: 's'},
      {key: 'climate:history', size: 'row'},
    ]);
  });

  test('a heat pump has its own tile, after the rooms', () => {
    const {inputs} = inputsOf(houseOf([pump], [den]), PUMP_CONFIG);
    const keys = climateLayout(inputs).map(item => item.key);
    expect(keys.indexOf('climate:hp')).toBe(keys.indexOf('thermostat:den') + 1);
    expect(climateLayout(inputs).find(item => item.key === 'climate:hp')?.size).toBe('w');
  });

  test('several heat pumps have a tile each, in the config’s order: the first keeps the key a single one has', () => {
    const attic: Player = ['climate.attic', 'cool', {hvac_action: 'cooling'}];
    const {env, store} = envOf(houseOf([pump, attic], [den]), {
      ...ROOMS,
      entities: {heat_pump: ['climate.pump', 'climate.attic']},
    });
    const inputs = climateOf(store)!;
    const pumps = climateLayout(inputs).filter(item => item.key.startsWith('climate:hp'));
    expect(pumps).toEqual([
      {key: 'climate:hp', size: 'w'},
      {key: 'climate:hp:climate.attic', size: 'w'},
    ]);
    expect(climateBar(inputs, store).chips.map(chip => chip.text)).toContain('3 heating');
    const kinds = climateKinds.filter(kind => kind.prefix.startsWith('climate:hp'));
    expect(kinds.map(kind => kind.keys(env))).toEqual([['climate:hp'], ['climate:hp:climate.attic']]);
    expect(kinds[1].known('climate:hp:climate.attic', env)).toBe(true);
    expect(kinds[1].known('climate:hp:climate.gone', env)).toBe(false);
  });

  test('a heat pump and no thermostat has its tile and the history, and none of the room cards', () => {
    const {inputs} = inputsOf(houseOf([pump]), {entities: {heat_pump: 'climate.pump'}});
    expect(climateLayout(inputs).map(item => item.key)).toEqual(['climate:hp', 'climate:history']);
  });

  test('an empty house has no item', () => {
    const {inputs} = inputsOf(houseOf([]));
    expect(climateLayout(inputs)).toEqual([]);
  });
});

describe('the descriptor’s default layout, for each class', () => {
  test.each(CLASSES)('the test house, on a %s, is the same page', cls => {
    const {env, store} = envOf(fullHouse);
    const keys = dashboardDefaults(climateFeature, env, cls).map(item => item.key);
    expect(keys).toEqual(climateLayout(climateOf(store)!).map(item => item.key));
    expect(keys[0]).toBe('climate:house');
    expect(keys.at(-1)).toBe('climate:history');
  });

  test.each(CLASSES)('an empty house, on a %s, has no item', cls => {
    const {env} = envOf(houseOf([]));
    expect(dashboardDefaults(climateFeature, env, cls)).toEqual([]);
  });
});

describe('the kinds', () => {
  test('each key the test house has is known by exactly the kind its prefix names', () => {
    const {env} = envOf(fullHouse);
    for (const kind of climateKinds) {
      for (const key of kind.keys(env)) {
        expect(kind.known(key, env), key).toBe(true);
        expect(kind.name(key, env), key).not.toBe('');
      }
    }
    const all = climateKinds.flatMap(kind => kind.keys(env));
    expect(new Set(all).size).toBe(all.length);
  });

  test('a house with no thermostat and no heat pump has none of them', () => {
    const {env} = envOf(houseOf([]));
    expect(climateKinds.flatMap(kind => kind.keys(env))).toEqual([]);
  });

  test('a room the house does not have, and a figure that is not one, are not known', () => {
    const {env} = envOf(fullHouse);
    const room = climateKinds.find(kind => kind.prefix === 'thermostat:')!;
    const figure = climateKinds.find(kind => kind.prefix === 'climate:figure:')!;
    expect(room.known('thermostat:attic', env)).toBe(false);
    expect(figure.known('climate:figure:nothing', env)).toBe(false);
    expect(figureOf('climate:figure:span')).toBe('span');
    expect(roomOfKey(thermostatKey('den'))).toBe('den');
  });

  test('the thermostat tiles are Devices by their room, the rest Cards', () => {
    expect(climateKinds.map(kind => [kind.prefix, kind.group])).toEqual([
      ['climate:house', 'cards'],
      ['thermostat:', 'devices'],
      ['climate:hp', 'cards'],
      ['climate:hp:', 'cards'],
      ['climate:all', 'cards'],
      ['climate:figure:', 'cards'],
      ['climate:history', 'cards'],
      ['climate:room-chart:', 'cards'],
      ['climate:rooms', 'cards'],
    ]);
  });
});

describe("a room of the Climate dashboard (spec 44, 'A room')", () => {
  const roomChart = climateKinds.find(kind => kind.prefix === 'climate:room-chart:')!;

  test('a thermostat tile (`w`) for each thermostat of the area, then its temperature chart (`w`), in the climate and chart places', () => {
    const {env} = envOf(fullHouse);
    expect(climateFeature.room!.items!(env, 'living_room', 'tablet')).toEqual([
      {key: thermostatKey('living_room'), size: 'w', slot: 'climate'},
      {key: roomChartKey('living_room'), size: 'w', slot: 'chart'},
    ]);
    expect(areaOfChartKey(roomChartKey('living_room'))).toBe('living_room');
  });

  test('a room with no thermostat has none of them, nor does a house that has not been heard', () => {
    const {env} = envOf(fullHouse);
    expect(climateFeature.room!.items!(env, 'kitchen', 'tablet')).toEqual([]);
    const before = {...env, store: {...env.store, hass: null}} as unknown as FeatureEnv;
    expect(climateFeature.room!.items!(before, 'living_room', 'tablet')).toEqual([]);
    expect(climateFeature.room!.reading!(before, 'living_room')).toBeNull();
  });

  test('the bar’s reading is the room’s temperature, said for a screen reader with its word', () => {
    const {env} = envOf(fullHouse);
    expect(climateFeature.room!.reading!(env, 'living_room')).toEqual({
      icon: 'therm',
      text: climateFeature.room!.chip!(env, 'living_room'),
      label: `Temperature ${climateFeature.room!.chip!(env, 'living_room')}`,
    });
    expect(climateFeature.room!.reading!(env, 'kitchen')).toBeNull();
  });

  test('the chart is a Card of the room’s thermostat’s area, known while a thermostat sits there, named by the room', () => {
    const {env, store} = envOf(fullHouse);
    expect([...roomChart.keys(env, 'tablet')].sort()).toEqual(
      ['bedroom', 'garage', 'living_room', 'office'].map(roomChartKey),
    );
    expect(roomChart.known(roomChartKey('office'), env, 'tablet')).toBe(true);
    expect(roomChart.known(roomChartKey('kitchen'), env, 'tablet')).toBe(false);
    expect(roomChart.area!(roomChartKey('office'), env)).toBe('office');
    expect(roomChart.name(roomChartKey('office'), env)).toBe(`${store.names.name('office')} temperature`);
    const before = {...env, store: {...env.store, hass: null}} as unknown as FeatureEnv;
    expect(roomChart.keys(before, 'tablet')).toEqual([]);
    expect(roomChart.known(roomChartKey('office'), before, 'tablet')).toBe(false);
  });
});

describe('the rooms’ list', () => {
  test('is known while the house has a thermostat, named Rooms, and never offered by the library', () => {
    const rooms = climateKinds.find(kind => kind.prefix === 'climate:rooms')!;
    expect(rooms.known('climate:rooms', envOf(fullHouse).env, 'tablet')).toBe(true);
    expect(rooms.known('climate:rooms', envOf(houseOf([])).env, 'tablet')).toBe(false);
    expect(rooms.name('climate:rooms', envOf(fullHouse).env)).toBe('Rooms');
    expect(rooms.keys(envOf(fullHouse).env, 'tablet')).toEqual([]);
    expect(rooms.sizes).toEqual(['row']);
  });
});
