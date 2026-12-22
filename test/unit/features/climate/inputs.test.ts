// hasClimate: whether a house has something for the Climate tab, the descriptor's `available`: a thermostat in the config, or a heat pump Home Assistant knows. climateOf: null before Home Assistant has answered.
import {describe, expect, test} from 'vitest';
import {climateOf, hasClimate, openingIds, openingsOf, readClimate} from '../../../../src/features/climate/inputs.ts';
import {fullHouse, readingOf, storeOf} from '../media/support.ts';
import {entity} from '../../fake-hass.ts';

const states = (...ids: string[]) => Object.fromEntries(ids.map(id => [id, entity(id, 'heat')]));
const config = (rooms: number, ...pumps: string[]) =>
  ({
    heatPumps: pumps.map(climate => ({key: climate, climate})),
    rooms: Array.from({length: rooms}, () => ({})),
  }) as Parameters<typeof hasClimate>[1];

describe('hasClimate', () => {
  test('a thermostat in the config is enough, whatever Home Assistant knows', () => {
    expect(hasClimate({}, config(1))).toBe(true);
  });

  test('a heat pump the house names and Home Assistant knows is enough', () => {
    expect(hasClimate(states('climate.pump'), config(0, 'climate.pump'))).toBe(true);
    expect(hasClimate(states('climate.pump'), config(0, 'climate.gone', 'climate.pump'))).toBe(true);
  });

  test('a heat pump Home Assistant does not know, and one the house does not name, are not', () => {
    expect(hasClimate({}, config(0, 'climate.pump'))).toBe(false);
    expect(hasClimate(states('climate.pump'), config(0))).toBe(false);
  });
});

describe('climateOf', () => {
  test('is null before Home Assistant has answered', () => {
    expect(climateOf({hass: null, config: {}} as unknown as Parameters<typeof climateOf>[0])).toBeNull();
  });
});

describe('openingsOf (spec 48)', () => {
  test('is empty before Home Assistant has answered', () => {
    expect(openingsOf({hass: null, config: {}, names: {}} as unknown as Parameters<typeof openingsOf>[0])).toEqual([]);
  });

  test('reads the test house once per hass and config, and its ids are the sensors', () => {
    const store = storeOf(fullHouse);
    const list = openingsOf(store);
    expect(openingsOf(store)).toBe(list);
    expect(openingIds(list)).toEqual(list.map(o => o.sensor.id));
    expect(openingsOf({...store, config: {...store.config}})).not.toBe(list);
  });
});

describe('readClimate over the test house (spec 48)', () => {
  const inputs = () => {
    const {states, registries, store} = readingOf(fullHouse);
    return readClimate(states, registries, store.config);
  };

  test('the office reads its purifier’s humidity and a battery that is not low, the bedroom its thermostat’s', () => {
    const {readings} = inputs();
    expect(readings.get('office')).toMatchObject({humidity: 38, battery: 64, batteryLow: false});
    expect(readings.get('bedroom')).toMatchObject({humidity: 47, battery: null});
  });

  test('the living room and the garage read no humidity', () => {
    const {readings} = inputs();
    expect(readings.get('living_room')?.humidity).toBeNull();
    expect(readings.get('garage')?.humidity).toBeNull();
  });

  test('the unit and the comfort ranges are the house’s', () => {
    expect(inputs()).toMatchObject({unit: '°C', comfort: {temperature: [19, 25], humidity: [35, 60]}});
    const {states, registries, store} = readingOf(fullHouse);
    expect(readClimate(states, registries, store.config, '°F').comfort.temperature).toEqual([66, 77]);
  });
});
