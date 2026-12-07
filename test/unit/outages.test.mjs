// The outages (test/houses/outages.mjs): each applied to the full test house leaves its entities where they were, marks exactly its own, touches nothing of its input, and composes with another.
// Pattern: example-based tests over the house data (Meszaros, xUnit Test Patterns), at the pure-function seam; the fake `hass` reads the same transform (fakeHass.fromHouse).
// Must not: hold a state literal of the house; the house is data in test/houses/.
import {describe, expect, test} from 'vitest';
import {fakeHass} from './fake-hass';
import * as full from '../houses/full.mjs';
import {REFERENCE_MS} from '../houses/clock.mjs';
import {OUTAGES, applyOutage, keepNames, unavailable} from '../houses/outages.mjs';

const house = full.house;
const ids = h => Object.keys(h.states);
/** the ids whose state differs between two houses, or that one has and the other has not */
const changed = (before, after) =>
  ids(after).filter(id => JSON.stringify(before.states[id]) !== JSON.stringify(after.states[id]));
const KITCHEN = ['island_1', 'island_2', 'sink_1', 'island', 'sink'].map(k => `light.kitchen_${k}`);

describe('unavailable', () => {
  const state = {
    entity_id: 'sensor.x',
    state: '21.5',
    attributes: {
      friendly_name: 'X',
      icon: 'mdi:x',
      device_class: 'temperature',
      unit_of_measurement: '°C',
      supported_features: 3,
      state_class: 'measurement',
      brightness: 4,
    },
    last_changed: {marker: 'a'},
    last_updated: {marker: 'b'},
  };

  test('is the state word of Home Assistant, with the attributes an unavailable entity keeps', () => {
    expect(unavailable(state)).toEqual({
      ...state,
      state: 'unavailable',
      attributes: {
        friendly_name: 'X',
        icon: 'mdi:x',
        device_class: 'temperature',
        unit_of_measurement: '°C',
        supported_features: 3,
      },
    });
  });

  test('copies the two dates as they are: they are markers a reader resolves', () => {
    expect(unavailable(state).last_changed).toBe(state.last_changed);
    expect(unavailable(state).last_updated).toBe(state.last_updated);
  });

  test('keepNames of nothing is nothing', () => {
    expect(keepNames(undefined)).toEqual({});
  });
});

describe('the registry', () => {
  test('holds the five outages, each under its own name', () => {
    expect(Object.keys(OUTAGES)).toEqual([
      'lights-unavailable',
      'challenge-offline',
      'heat-pump-offline',
      'recorder-down',
      'starting',
    ]);
    for (const [name, o] of Object.entries(OUTAGES)) expect(o.name).toBe(name);
  });

  test('only the recorder outage brings the recorder down, and only the heat pump outage touches the config', () => {
    expect(
      Object.values(OUTAGES)
        .filter(o => o.recorder === 'down')
        .map(o => o.name),
    ).toEqual(['recorder-down']);
    const cfg = {people: ['Alex'], entities: {grid_power: 'sensor.house_power'}};
    for (const o of Object.values(OUTAGES))
      expect(o.config(cfg)).toEqual(
        o.name === 'heat-pump-offline' ? {...cfg, entities: {...cfg.entities, heat_pump: 'climate.heat_pump'}} : cfg,
      );
  });
});

describe('applyOutage', () => {
  test.each(Object.keys(OUTAGES))('%s: no entity is deleted, and the input house is untouched', name => {
    const before = structuredClone(house);
    const after = applyOutage(name, house);
    expect(house).toEqual(before);
    expect(after).not.toBe(house);
    for (const id of ids(house)) expect(after.states[id], id).toBeDefined();
    // the registries and the rest of the house are the input's, whole
    for (const key of ['entities', 'devices', 'areas', 'automations', 'config']) expect(after[key]).toEqual(house[key]);
  });

  test('lights-unavailable marks the two kitchen groups and their three bulbs, and nothing else', () => {
    const after = applyOutage('lights-unavailable', house);
    expect(ids(after).length).toBe(ids(house).length);
    expect(changed(house, after).sort()).toEqual([...KITCHEN].sort());
    for (const id of KITCHEN) expect(after.states[id].state).toBe('unavailable');
    expect(after.states['light.kitchen_island'].attributes).toEqual({friendly_name: 'Kitchen Island'});
    expect(after.states['input_boolean.kitchen_lights_linked'].state).toBe('on');
  });

  test('challenge-offline adds the provider, which the house has not, all unavailable, and changes no other entity', () => {
    const after = applyOutage('challenge-offline', house);
    const added = ids(after).filter(id => !house.states[id]);
    expect(added).toEqual(
      expect.arrayContaining([
        'sensor.hilo_gateway_hilo_rate_current',
        'sensor.hilo_gateway_hilo_rate_low',
        'sensor.hilo_gateway_hilo_rate_medium',
        'sensor.hilo_gateway_hilo_rate_reward_rate',
        'sensor.hilo_gateway_defi_hilo',
        'sensor.hilo_gateway_recompenses_hilo',
        'sensor.hilo_gateway',
      ]),
    );
    expect(changed(house, after).sort()).toEqual([...added].sort());
    for (const id of added) expect(after.states[id].state).toBe('unavailable');
  });

  test('heat-pump-offline adds the heat pump, unavailable, and nothing else changes', () => {
    const after = applyOutage('heat-pump-offline', house);
    expect(changed(house, after)).toEqual(['climate.heat_pump']);
    expect(house.states['climate.heat_pump']).toBeUndefined();
    expect(after.states['climate.heat_pump'].state).toBe('unavailable');
    expect(after.states['climate.heat_pump'].attributes.friendly_name).toBe('Heat pump');
  });

  test('recorder-down leaves the house as it is', () => {
    expect(applyOutage('recorder-down', house)).toEqual(house);
  });

  test('starting marks every entity but the sun and its sensors', () => {
    const after = applyOutage('starting', house);
    const sun = ids(house).filter(id => id.startsWith('sun.') || id.startsWith('sensor.sun_'));
    expect(sun.length).toBeGreaterThan(1);
    expect(ids(after).length).toBe(ids(house).length);
    for (const id of ids(after))
      if (sun.includes(id)) expect(after.states[id], id).toEqual(house.states[id]);
      else expect(after.states[id].state, id).toBe('unavailable');
  });

  test('two outages compose, in either order', () => {
    const a = applyOutage('lights-unavailable', applyOutage('heat-pump-offline', house));
    const b = applyOutage('heat-pump-offline', applyOutage('lights-unavailable', house));
    expect(a).toEqual(b);
    expect(changed(house, a).sort()).toEqual([...KITCHEN, 'climate.heat_pump'].sort());
  });

  test('a name it does not know throws, and the message lists the known ones', () => {
    expect(() => applyOutage('flood', house)).toThrow(
      /unknown outage "flood".*lights-unavailable, challenge-offline, heat-pump-offline, recorder-down, starting/,
    );
    expect(() => applyOutage('toString', house)).toThrow(/unknown outage/);
  });
});

describe('the fake hass', () => {
  test('reads an outage house: the kitchen is unavailable in `states`, and the time markers are resolved', () => {
    const hass = fakeHass.fromHouse(house, {outage: 'lights-unavailable'});
    expect(hass.states['light.kitchen_island'].state).toBe('unavailable');
    expect(hass.states['light.kitchen_island'].last_changed).toBe(new Date(REFERENCE_MS - 3600e3).toISOString());
    expect(hass.states['light.office_1'].state).toBe('on');
  });

  test('an unknown outage throws', () => {
    expect(() => fakeHass.fromHouse(house, {outage: 'flood'})).toThrow(/unknown outage/);
  });

  test('without an outage the house is the full house', () => {
    expect(fakeHass.fromHouse(house).states['light.kitchen_island'].state).toBe('on');
  });

  test('with the recorder down, a statistics request rejects; a history request does not', async () => {
    const hass = fakeHass.fromHouse(house, {outage: 'recorder-down'});
    await expect(
      hass.callWS({type: 'recorder/statistics_during_period', statistic_ids: ['sensor.house_power'], period: 'day'}),
    ).rejects.toThrow('the recorder is down');
    await expect(hass.callWS({type: 'history/history_during_period', entity_ids: []})).resolves.toEqual({});
    const up = fakeHass.fromHouse(house);
    await expect(
      up.callWS({type: 'recorder/statistics_during_period', statistic_ids: ['sensor.house_power'], period: 'day'}),
    ).resolves.toBeDefined();
  });

  test('the heat pump outage reaches the fake hass as an entity the config can name', () => {
    expect(fakeHass.fromHouse(house, {outage: 'heat-pump-offline'}).states['climate.heat_pump'].state).toBe(
      'unavailable',
    );
  });
});
