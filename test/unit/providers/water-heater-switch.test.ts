// The water heater's switch (a load controller's tank): the config's wins, else the one switch on the device of the tank's power or
// temperature sensor; none with two switches there, a configuration one, or one Home Assistant does not list. entity-kinds counts it as a water heater, not a switch.
import {describe, expect, test} from 'vitest';
import {resolveConfig} from '../../../src/core/config.ts';
import type {EntityRegistryEntry} from '../../../src/core/hass.ts';
import {entityKinds} from '../../../src/providers/entity-kinds.ts';
import {waterHeaterSwitch, waterHeaterSwitchId} from '../../../src/providers/water-heater-switch.ts';
import {entity} from '../fake-hass.ts';

const STATES = {
  'switch.tank_controller': entity('switch.tank_controller', 'on'),
  'switch.other': entity('switch.other', 'off'),
  'sensor.tank_power': entity('sensor.tank_power', '4619'),
  'sensor.tank_temperature': entity('sensor.tank_temperature', '41'),
};
const row = (entity_id: string, device_id: string | null, more: Partial<EntityRegistryEntry> = {}) => ({
  [entity_id]: {entity_id, device_id, ...more},
});
const REGISTRY = {
  entities: {
    ...row('switch.tank_controller', 'dev_tank'),
    ...row('switch.other', 'dev_other'),
    ...row('sensor.tank_power', 'dev_tank'),
    ...row('sensor.tank_temperature', 'dev_tank'),
  },
  devices: {dev_tank: {id: 'dev_tank', area_id: 'garage'}, dev_other: {id: 'dev_other', area_id: 'garage'}},
};
const config = (entities: Record<string, string>) => resolveConfig({entities});
const WH = {water_heater_power: 'sensor.tank_power', water_heater_temperature: 'sensor.tank_temperature'};

describe('which switch', () => {
  test('the one on the power sensor’s device, else on the temperature sensor’s', () => {
    expect(waterHeaterSwitchId(STATES, REGISTRY, config(WH))).toBe('switch.tank_controller');
    expect(waterHeaterSwitchId(STATES, REGISTRY, config({water_heater_temperature: 'sensor.tank_temperature'}))).toBe(
      'switch.tank_controller',
    );
  });

  test('the config’s wins, but only one Home Assistant lists', () => {
    expect(waterHeaterSwitchId(STATES, REGISTRY, config({...WH, water_heater_switch: 'switch.other'}))).toBe(
      'switch.other',
    );
    expect(waterHeaterSwitchId(STATES, REGISTRY, config({...WH, water_heater_switch: 'switch.gone'}))).toBeNull();
  });

  test('none without the sensors, without a registry, with two switches on the device, or with a configuration switch only', () => {
    expect(waterHeaterSwitchId(STATES, REGISTRY, config({}))).toBeNull();
    expect(waterHeaterSwitchId(STATES, {}, config(WH))).toBeNull();
    const two = {...REGISTRY, entities: {...REGISTRY.entities, ...row('switch.other', 'dev_tank')}};
    expect(waterHeaterSwitchId(STATES, two, config(WH))).toBeNull();
    const category = {
      ...REGISTRY,
      entities: {...REGISTRY.entities, ...row('switch.tank_controller', 'dev_tank', {entity_category: 'config'})},
    };
    expect(waterHeaterSwitchId(STATES, category, config(WH))).toBeNull();
  });

  test('its state: on, off, and unavailable', () => {
    expect(waterHeaterSwitch(STATES, REGISTRY, config(WH))).toEqual({
      id: 'switch.tank_controller',
      on: true,
      available: true,
    });
    const off = {...STATES, 'switch.tank_controller': entity('switch.tank_controller', 'off')};
    expect(waterHeaterSwitch(off, REGISTRY, config(WH))).toEqual({
      id: 'switch.tank_controller',
      on: false,
      available: true,
    });
    const gone = {...STATES, 'switch.tank_controller': entity('switch.tank_controller', 'unavailable')};
    expect(waterHeaterSwitch(gone, REGISTRY, config(WH))).toEqual({
      id: 'switch.tank_controller',
      on: false,
      available: false,
    });
    expect(waterHeaterSwitch(STATES, REGISTRY, config({}))).toBeNull();
  });
});

describe('what it counts as', () => {
  test('a water heater, not a switch; another switch stays a switch', () => {
    const kinds = entityKinds(STATES, REGISTRY, config(WH));
    expect(kinds.waterHeater.map(e => [e.id, e.areaId])).toEqual([['switch.tank_controller', 'garage']]);
    expect(kinds.switch.map(e => e.id)).toEqual(['switch.other']);
  });

  test('a plain switch when the house names no water heater sensors', () => {
    const kinds = entityKinds(STATES, REGISTRY, config({}));
    expect(kinds.waterHeater).toEqual([]);
    expect(kinds.switch.map(e => e.id).sort()).toEqual(['switch.other', 'switch.tank_controller']);
  });
});
