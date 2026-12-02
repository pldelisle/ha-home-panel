// What the Devices subject places (spec 31): the covers, switches and fans no other subject places, by area, and none before the house has been heard.
import {describe, expect, test} from 'vitest';
import {
  devicesAreas,
  devicesCounted,
  devicesCovers,
  devicesHomeless,
  devicesPaneIds,
  devicesFans,
  devicesOverview,
  devicesDashboardItems,
  devicesPins,
  devicesHumidifiers,
  devicesSwitches,
  devicesValves,
  devicesTimers,
  devicesVacuums,
  devicesWaterHeaters,
  homeCalendars,
  roomCovers,
  roomFans,
  roomHumidifiers,
  roomSwitches,
  roomTimers,
  roomVacuums,
  roomValves,
  roomOfHeading,
  roomWaterHeaters,
} from '../../../../src/features/devices/inputs.ts';
import {calendarTile, readToday} from '../../../../src/devices/calendars.ts';
import {FULL_CFG, PINS_CFG} from '../../../e2e/houses.ts';
import {entity} from '../../fake-hass.ts';
import {fullHouse, houseOf, NOW, storeOf} from '../media/support.ts';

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
      devicesPins(unheard),
      devicesAreas(unheard),
      devicesCounted(unheard),
      devicesPaneIds(unheard),
    ]).toEqual([[], [], [], [], [], [], [], [], [], [], [], []]);
    expect(devicesHomeless(unheard)).toBe(false);
  });
});

describe('the Devices pane’s list', () => {
  const store = storeOf(fullHouse, FULL_CFG);

  test('every counted entity, whichever subject also shows it, with its area', () => {
    const counted = devicesCounted(store);
    expect(counted).toContainEqual(expect.objectContaining({id: 'cover.garage_door', kind: 'cover', areaId: 'garage'}));
    expect(counted).toContainEqual(expect.objectContaining({id: 'switch.reading_lamp_plug', kind: 'switch'}));
    expect(counted.map(({id}) => id)).not.toContain('switch.reading_lamp_plug_child_lock');
  });

  test('listens to the counted entities and to the sensors their tiles read beside them, once each', () => {
    const ids = devicesPaneIds(store);
    expect(ids).toEqual(expect.arrayContaining(['switch.reading_lamp_plug', 'sensor.reading_lamp_plug_power']));
    expect(ids).toEqual(expect.arrayContaining(devicesCounted(store).map(({id}) => id)));
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('has no device without another home in the test house', () => {
    expect(devicesHomeless(store)).toBe(false);
  });

  test('is grouped once for the house as it is: the pane and the page’s items read the same groups, and the same items', () => {
    const groups = devicesOverview(store);
    expect(devicesOverview(store)).toBe(groups);
    expect(groups.at(-1)).toEqual(expect.objectContaining({areaId: null, name: 'No room'}));
  });

  test('the dashboard lists each room under its own row, then its devices by kind, small, the room with none last: the same list for the same house', () => {
    const items = devicesDashboardItems(store);
    expect(devicesDashboardItems(store)).toBe(items);
    expect(items.map(item => item.key)).toEqual(
      devicesOverview(store).flatMap(group => [
        `devices.room:${group.areaId ?? '-'}`,
        ...group.kinds.flatMap(({ids}) => ids.map(id => `device:${id}`)),
      ]),
    );
    expect(items.filter(item => item.key.startsWith('devices.room:')).every(item => item.size === 'row')).toBe(true);
    expect(items.filter(item => item.key.startsWith('device:')).every(item => item.size === 's')).toBe(true);
    expect(items.at(-1)?.key.startsWith('device:')).toBe(true);
    expect(items.find(item => item.key === 'devices.room:-')).toBeDefined();
  });

  test('a heading names its room, and is not known for a room with no devices', () => {
    expect(roomOfHeading(store, 'devices.room:kitchen')?.name).toBe('Kitchen');
    expect(roomOfHeading(store, 'devices.room:-')?.name).toBe('No room');
    expect(roomOfHeading(store, 'devices.room:attic')).toBeUndefined();
  });

  test('is told of nothing but the counted devices and what their tiles read: the ids are the same list for the same house', () => {
    expect(devicesPaneIds(store)).toBe(devicesPaneIds(store));
  });

  test('is empty before the house has been heard', () => {
    const unheard = {hass: null, config: store.config, names: store.names, t: store.t, language: store.language};
    expect(devicesOverview(unheard)).toEqual([]);
    expect(devicesDashboardItems(unheard)).toEqual([]);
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
    expect(devicesAreas(store)).toEqual(['living_room', 'bedroom', 'kitchen', 'office', 'garage']);
  });

  test('a pin in a room nothing else has tiles in makes it a room of the subject', () => {
    const attic = storeOf(
      houseOf([], [entity('sensor.house_power', '1', {unit_of_measurement: 'W'})], {attic: 'Attic'}),
      {
        ...FULL_CFG,
        pins: [{entity: 'sensor.house_power', room: 'attic'}],
      },
    );
    expect(devicesAreas(attic)).toEqual(['attic']);
  });

  test('a pin in a room the house does not have makes no room: it is Home’s', () => {
    const nowhere = storeOf(fullHouse, {...FULL_CFG, pins: [{entity: 'sensor.house_power', room: 'nowhere'}]});
    expect(devicesAreas(nowhere)).toEqual(['living_room', 'bedroom', 'kitchen', 'office', 'garage']);
  });
});

describe('Home’s calendars', () => {
  /** What the Home part makes of them (`hp-devices-home` words the tile itself). */
  const homeCalendarTile = (store: ReturnType<typeof storeOf>, now: number) => {
    const {hass, fmt, t} = store;
    const calendars = homeCalendars(store);
    return hass ? calendarTile(calendars, readToday(hass, calendars, now, fmt), now, fmt, t) : null;
  };

  test('the test house has two calendars and nothing today', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    expect(homeCalendars(store).map(c => c.id)).toEqual(['calendar.family', 'calendar.recycling']);
    expect(homeCalendarTile(store, NOW)?.model).toMatchObject({kind: 'Calendar', name: 'Today', state: 'No events'});
  });

  test('an event today is the tile’s', () => {
    const hass = houseOf(
      [],
      [
        entity('calendar.family', 'on', {
          message: 'Dentist',
          start_time: '2026-11-07 12:00:00',
          end_time: '2026-11-07 23:59:00',
          friendly_name: 'Family',
        }),
      ],
    );
    expect(homeCalendarTile(storeOf(hass), NOW)?.model).toMatchObject({kind: 'Calendar', name: 'Dentist'});
  });

  test('no calendar, or no house heard yet, is no tile', () => {
    const store = storeOf(houseOf([], []));
    expect(homeCalendarTile(store, NOW)).toBeNull();
    const unheard = {hass: null, config: store.config, names: store.names};
    expect(homeCalendars(unheard)).toEqual([]);
  });
});
