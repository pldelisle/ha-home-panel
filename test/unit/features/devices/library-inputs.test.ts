// What the Devices subject offers the library (spec 40, "The library"): the devices it counts, one by one, the ids a device's tile listens to, and the sensors of the Sensors group.
// The expected lists are written out from the spec and the houses' contents, not computed from the code.
import {describe, expect, test} from 'vitest';
import {
  countedDevice,
  devicesCounted,
  devicesItemIds,
  houseDevices,
  librarySensors,
  homePins,
  pinOf,
  sensorShown,
} from '../../../../src/features/devices/inputs.ts';
import {resolveConfig} from '../../../../src/core/config.ts';
import {createStore} from '../../../../src/core/store.ts';
import {entity} from '../../fake-hass.ts';
import {FULL_CFG, PINS_CFG} from '../../../e2e/houses.ts';
import {fullHouse, houseOf, storeOf} from '../media/support.ts';

/** A store the house has not spoken to yet: no `hass`. */
const unheard = () => {
  const store = createStore({defaultTimeZone: 'America/Toronto', resolve: resolveConfig});
  store.setPanelConfig({});
  return store;
};

describe('a counted device, one by one', () => {
  const store = storeOf(fullHouse, FULL_CFG);

  test('is found by its entity id, with its kind, its area and the id its name is asked by', () => {
    expect(countedDevice(store, 'lock.front_door')).toMatchObject({kind: 'lock', areaId: 'living_room'});
    expect(countedDevice(store, 'cover.garage_door')).toMatchObject({kind: 'cover', areaId: 'garage'});
    expect(countedDevice(store, 'calendar.family')).toMatchObject({kind: 'calendar', areaId: null});
  });

  test('is none for an entity the house does not count, and before the house has been heard', () => {
    expect(countedDevice(store, 'light.hall')).toBeUndefined();
    expect(countedDevice(store, 'lock.gone')).toBeUndefined();
    expect(countedDevice(unheard(), 'lock.front_door')).toBeUndefined();
    expect(devicesCounted(unheard())).toEqual([]);
  });

  test('is read once for the same house: the same list comes back until a state changes', () => {
    expect(devicesCounted(store)).toBe(devicesCounted(store));
  });
});

describe('the ids a device’s tile listens to', () => {
  const store = storeOf(fullHouse, FULL_CFG);

  test('are the device and what its tile reads beside it: a lock’s battery, a plug’s power', () => {
    expect(devicesItemIds(store, 'lock.front_door').sort()).toEqual([
      'lock.front_door',
      'sensor.front_door_lock_battery',
    ]);
    expect(devicesItemIds(store, 'switch.reading_lamp_plug').sort()).toEqual([
      'sensor.reading_lamp_plug_power',
      'switch.reading_lamp_plug',
    ]);
  });

  test('are the entity alone for one the house does not count, and for a house not heard', () => {
    expect(devicesItemIds(store, 'lock.gone')).toEqual(['lock.gone']);
    expect(devicesItemIds(unheard(), 'lock.front_door')).toEqual(['lock.front_door']);
  });
});

describe('the device reads, for every device item of a page', () => {
  const store = storeOf(fullHouse, FULL_CFG);

  test('are every kind in one read, and the same read for the same house, however many items ask', () => {
    const all = houseDevices(store)!;
    expect(all.locks.map(l => l.id)).toEqual(['lock.front_door', 'lock.back_door']);
    expect(all.covers.map(c => c.id)).toContain('cover.garage_door');
    expect(houseDevices(store)).toBe(all);
    devicesItemIds(store, 'lock.front_door');
    expect(houseDevices(store)).toBe(all);
  });

  test('are none before the house has been heard', () => {
    expect(houseDevices(unheard())).toBeUndefined();
  });
});

describe('the sensors of the library', () => {
  const house = houseOf(
    [
      ['sensor.kitchen_temperature', '21', {friendly_name: 'Kitchen temperature', unit_of_measurement: '°C'}],
      ['binary_sensor.hall_motion', 'off', {friendly_name: 'Hall motion'}],
      ['sensor.router_uptime', '5', {friendly_name: 'Router uptime'}, {entity_category: 'diagnostic'}],
      ['sensor.router_mode', 'a', {friendly_name: 'Router mode'}, {entity_category: 'config'}],
      ['sensor.old_probe', '3', {friendly_name: 'Old probe'}, {hidden: true}],
      ['light.hall', 'off', {friendly_name: 'Hall'}],
      ['switch.plug', 'on', {friendly_name: 'Plug'}],
    ],
    [entity('sensor.without_registry_row', '7', {})],
  );
  const store = storeOf(house, {pins: [{entity: 'sensor.old_probe', name: 'Probe'}, {entity: 'sensor.not_there'}]});

  test('are every sensor and binary sensor that is not hidden and not a diagnostic or configuration entity', () => {
    expect(librarySensors(store)).toEqual([
      'sensor.kitchen_temperature',
      'binary_sensor.hall_motion',
      'sensor.without_registry_row',
    ]);
  });

  test('are shown for a pin too, whatever the registry says of the sensor, even one the house lacks', () => {
    expect(sensorShown(store, 'sensor.kitchen_temperature')).toBe(true);
    expect(sensorShown(store, 'sensor.old_probe')).toBe(true);
    expect(sensorShown(store, 'sensor.not_there')).toBe(true);
    expect(sensorShown(store, 'sensor.router_uptime')).toBe(false);
    expect(sensorShown(store, 'sensor.router_mode')).toBe(false);
    expect(sensorShown(store, 'light.hall')).toBe(false);
    expect(sensorShown(store, 'sensor.nothing')).toBe(false);
  });

  test('are none before the house has been heard', () => {
    expect(librarySensors(unheard())).toEqual([]);
    expect(sensorShown(unheard(), 'sensor.kitchen_temperature')).toBe(false);
  });

  test('are read once for the same house', () => {
    expect(librarySensors(store)).toBe(librarySensors(store));
  });
});

describe('the pin of a sensor', () => {
  test('is the config’s pin for it: its name and its icon', () => {
    const store = storeOf(fullHouse, PINS_CFG);
    expect(pinOf(store, 'sensor.house_power')).toEqual({
      entity: 'sensor.house_power',
      room: null,
      name: 'Grid',
      icon: null,
    });
    expect(pinOf(store, 'sensor.fordpass_test_elvehplug')).toMatchObject({name: 'Plug', icon: 'bolt', room: 'office'});
  });

  test('is a plain one, with the house’s name and no room, for a sensor the config does not pin', () => {
    expect(pinOf(storeOf(fullHouse, PINS_CFG), 'sensor.house_energy')).toEqual({
      entity: 'sensor.house_energy',
      room: null,
      name: null,
      icon: null,
    });
  });
});

describe('the pins on Home', () => {
  test('are the sensors of the pins with no room, or a room the house does not have, once each, in the config’s order', () => {
    expect(homePins(storeOf(fullHouse, PINS_CFG))).toEqual(['sensor.house_power', 'sensor.charger_status']);
    const config = {
      pins: [
        {entity: 'sensor.a'},
        {entity: 'sensor.b', room: 'attic'},
        {entity: 'sensor.a'},
        {entity: 'sensor.c', room: 'office'},
      ],
    };
    expect(homePins(storeOf(fullHouse, config))).toEqual(['sensor.a', 'sensor.b']);
  });

  test('are all the pins of no room before the house has been heard, since it has no rooms to ask', () => {
    const early = unheard();
    early.setPanelConfig({pins: [{entity: 'sensor.a'}, {entity: 'sensor.b', room: 'office'}]});
    expect(homePins(early)).toEqual(['sensor.a', 'sensor.b']);
  });
});
