// What the Devices subject places (spec 31): the covers, switches and fans no other subject places, by area, and none before the house has been heard.
import {describe, expect, test} from 'vitest';
import {
  devicesAreas,
  devicesCovers,
  devicesFans,
  devicesHumidifiers,
  devicesSwitches,
  devicesValves,
  devicesTimers,
  devicesVacuums,
  devicesWaterHeaters,
  roomCovers,
  roomFans,
  roomHumidifiers,
  roomSwitches,
  roomTimers,
  roomVacuums,
  roomValves,
  roomWaterHeaters,
} from '../../../../src/features/devices/inputs.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {fullHouse, storeOf} from '../media/support.ts';

describe('the Devices subject’s covers', () => {
  const store = storeOf(fullHouse, FULL_CFG);

  test('every cover but the garage door, which is Security’s', () => {
    expect(devicesCovers(store).map(c => c.id)).toEqual(['cover.living_room_blind', 'cover.bedroom_blind']);
  });

  test('a room’s, and the areas they are in', () => {
    expect(roomCovers(store, 'bedroom').map(c => c.id)).toEqual(['cover.bedroom_blind']);
    expect(roomCovers(store, 'garage')).toEqual([]);
    expect(devicesAreas(store)).toEqual(['living_room', 'bedroom', 'kitchen', 'office', 'garage']);
  });

  test('the plug and the helper in the living room, the fan in the bedroom', () => {
    expect(roomSwitches(store, 'living_room').map(s => s.id)).toEqual([
      'switch.reading_lamp_plug',
      'input_boolean.guest_mode',
    ]);
    expect(roomFans(store, 'bedroom').map(f => f.id)).toEqual(['fan.bedroom_ceiling_fan']);
    expect(roomFans(store, 'living_room')).toEqual([]);
    expect(roomVacuums(store, 'office').map(v => v.id)).toEqual(['vacuum.office_vacuum']);
    expect(roomTimers(store, 'kitchen').map(x => x.id)).toEqual(['timer.kitchen_timer']);
    expect(roomTimers(store, 'office')).toEqual([]);
  });

  test('the humidifier in the bedroom, the water heater and the valve in the garage', () => {
    expect(roomHumidifiers(store, 'bedroom').map(h => h.id)).toEqual(['humidifier.bedroom_humidifier']);
    expect(roomHumidifiers(store, 'garage')).toEqual([]);
    expect(roomWaterHeaters(store, 'garage').map(w => w.id)).toEqual(['water_heater.tank']);
    expect(roomValves(store, 'garage').map(v => v.id)).toEqual(['valve.garden_valve']);
    expect(roomValves(store, 'bedroom')).toEqual([]);
  });

  test('nothing before the house has been heard', () => {
    const unheard = {hass: null, config: store.config, names: store.names};
    expect([
      devicesCovers(unheard),
      devicesSwitches(unheard),
      devicesFans(unheard),
      devicesVacuums(unheard),
      devicesHumidifiers(unheard),
      devicesWaterHeaters(unheard),
      devicesValves(unheard),
      devicesTimers(unheard),
      devicesAreas(unheard),
    ]).toEqual([[], [], [], [], [], [], [], [], []]);
  });
});
