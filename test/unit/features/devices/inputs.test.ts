// What the Devices subject places (spec 31): the covers, switches and fans no other subject places, by area, and none before the house has been heard.
import {describe, expect, test} from 'vitest';
import {
  devicesAreas,
  devicesCovers,
  devicesFans,
  devicesPins,
  devicesSwitches,
  devicesVacuums,
  roomCovers,
  roomFans,
  roomSwitches,
  roomVacuums,
} from '../../../../src/features/devices/inputs.ts';
import {FULL_CFG, PINS_CFG} from '../../../e2e/houses.ts';
import {fullHouse, storeOf} from '../media/support.ts';

describe('the Devices subject’s covers', () => {
  const store = storeOf(fullHouse, FULL_CFG);

  test('every cover but the garage door, which is Security’s', () => {
    expect(devicesCovers(store).map(c => c.id)).toEqual(['cover.living_room_blind', 'cover.bedroom_blind']);
  });

  test('a room’s, and the areas they are in', () => {
    expect(roomCovers(store, 'bedroom').map(c => c.id)).toEqual(['cover.bedroom_blind']);
    expect(roomCovers(store, 'garage')).toEqual([]);
    expect(devicesAreas(store)).toEqual(['living_room', 'bedroom', 'kitchen', 'office']);
  });

  test('the plug and the helper in the living room, the fan in the bedroom', () => {
    expect(roomSwitches(store, 'living_room').map(s => s.id)).toEqual([
      'switch.reading_lamp_plug',
      'input_boolean.guest_mode',
    ]);
    expect(roomFans(store, 'bedroom').map(f => f.id)).toEqual(['fan.bedroom_ceiling_fan']);
    expect(roomFans(store, 'living_room')).toEqual([]);
    expect(roomVacuums(store, 'office').map(v => v.id)).toEqual(['vacuum.office_vacuum']);
  });

  test('nothing before the house has been heard', () => {
    const unheard = {hass: null, config: store.config, names: store.names};
    expect([
      devicesCovers(unheard),
      devicesSwitches(unheard),
      devicesFans(unheard),
      devicesVacuums(unheard),
      devicesPins(unheard),
      devicesAreas(unheard),
    ]).toEqual([[], [], [], [], [], []]);
  });
});

describe('the Devices subject’s pinned sensors', () => {
  const store = storeOf(fullHouse, PINS_CFG);

  test('every pin with its room, and the office, which has pins and devices, listed once', () => {
    expect(devicesPins(store).map(p => [p.id, p.areaId])).toEqual([
      ['sensor.house_power', null],
      ['sensor.charger_status', null],
      ['sensor.water_heater_temperature', 'office'],
      ['sensor.fordpass_test_elvehplug', 'office'],
    ]);
    expect(devicesAreas(store)).toEqual(['living_room', 'bedroom', 'kitchen', 'office']);
  });

  test('a pin in a room nothing else has tiles in makes it a room of the subject', () => {
    const garage = storeOf(fullHouse, {...FULL_CFG, pins: [{entity: 'sensor.house_power', room: 'garage'}]});
    expect(devicesAreas(garage)).toEqual(['living_room', 'bedroom', 'kitchen', 'office', 'garage']);
  });

  test('a pin in a room the house does not have makes no room: it is Home’s', () => {
    const nowhere = storeOf(fullHouse, {...FULL_CFG, pins: [{entity: 'sensor.house_power', room: 'nowhere'}]});
    expect(devicesAreas(nowhere)).toEqual(['living_room', 'bedroom', 'kitchen', 'office']);
  });
});
