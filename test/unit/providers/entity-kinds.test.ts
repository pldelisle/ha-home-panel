// entity-kinds (spec 31, B1): which entities each kind of device tile counts. The full test house gives the expected ids per kind, the bare
// house none; every subject's reads are checked against the counted ids, so an entity drawn by two subjects fails the run; literal houses
// give the default rule, `devices.hide` and `devices.show`.
// Pattern: example-based tests over the test houses and literal houses (Meszaros, xUnit Test Patterns).
// Must not: hold a state of the test house as a literal; the houses are data in test/houses/.
import {describe, expect, test} from 'vitest';
import {airIds} from '../../../src/features/air/ids.ts';
import {automationIds} from '../../../src/features/automations/ids.ts';
import {carIds} from '../../../src/features/car/ids.ts';
import {climateIds} from '../../../src/features/climate/ids.ts';
import {clockIds} from '../../../src/features/clock/ids.ts';
import {energyIds} from '../../../src/features/energy/ids.ts';
import {lightIds} from '../../../src/features/lights/ids.ts';
import {liveIds} from '../../../src/features/live/ids.ts';
import {mediaIds} from '../../../src/features/media/ids.ts';
import {peopleIds} from '../../../src/features/people/ids.ts';
import {securityIds} from '../../../src/features/security/ids.ts';
import {coverIds, gatedCovers, readCovers} from '../../../src/devices/covers.ts';
import {alarmIds, readAlarms} from '../../../src/devices/alarms.ts';
import {batteryIds, readBatteries} from '../../../src/devices/batteries.ts';
import {leakIds, readLeaks} from '../../../src/devices/leaks.ts';
import {lockIds, readLocks} from '../../../src/devices/locks.ts';
import {stackIds} from '../../../src/features/stack/ids.ts';
import {weatherIds} from '../../../src/features/weather/ids.ts';
import {registriesOf} from '../../../src/core/registry.ts';
import {findCar} from '../../../src/providers/fordpass.ts';
import {
  CLAIMS,
  DEVICE_KINDS,
  claimedIds,
  deviceCandidates,
  entityKinds,
  kindOf,
  matchCount,
  sensitive,
  withSensitive,
  type DeviceKind,
} from '../../../src/providers/entity-kinds.ts';
import * as bare from '../../houses/bare.mjs';
import {FULL_CFG, LINK_CFG} from '../../e2e/houses.ts';
import {entity, fakeHass, type FakeHass} from '../fake-hass.ts';
import {fullHouse, storeOf} from '../features/media/support.ts';

/** The ids per kind of a store over `hass` with `config`. */
function idsOf(hass: FakeHass, config: unknown = {}): Record<DeviceKind, string[]> {
  const store = storeOf(hass, config);
  const kinds = entityKinds(hass.states, registriesOf(hass), store.config);
  return Object.fromEntries(DEVICE_KINDS.map(kind => [kind, kinds[kind].map(e => e.id)])) as Record<
    DeviceKind,
    string[]
  >;
}

const none = Object.fromEntries(DEVICE_KINDS.map(kind => [kind, []]));

describe('the full test house', () => {
  const expected: Record<DeviceKind, string[]> = {
    lock: ['lock.front_door', 'lock.back_door'],
    cover: ['cover.garage_door', 'cover.living_room_blind', 'cover.bedroom_blind'],
    switch: ['switch.reading_lamp_plug', 'input_boolean.guest_mode'],
    fan: ['fan.bedroom_ceiling_fan'],
    vacuum: ['vacuum.kitchen_vacuum', 'vacuum.office_vacuum'],
    alarm: ['alarm_control_panel.house_alarm'],
    humidifier: ['humidifier.bedroom_humidifier'],
    waterHeater: ['water_heater.tank'],
    valve: ['valve.garden_valve'],
    timer: ['timer.kitchen_timer'],
    battery: [
      'sensor.front_door_lock_battery',
      'sensor.back_door_lock_battery',
      'sensor.kitchen_sink_leak_battery',
      'sensor.utility_leak_battery',
    ],
    leak: ['binary_sensor.kitchen_sink_leak', 'binary_sensor.utility_leak'],
    calendar: ['calendar.family', 'calendar.recycling'],
    todo: ['todo.shopping_list', 'todo.chores'],
  };

  test.each([
    ['its own config', FULL_CFG],
    ['the light links config', LINK_CFG],
  ])('with %s, gives the expected ids per kind', (_, config) => {
    expect(idsOf(fullHouse, config)).toEqual(expected);
  });

  test('each counted entity has its area, its device and its name owner', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const kinds = entityKinds(fullHouse.states, registriesOf(fullHouse), store.config);
    expect(kinds.lock[0]).toEqual({
      id: 'lock.front_door',
      kind: 'lock',
      areaId: 'living_room',
      deviceId: 'k1',
      nameOwner: 'k1',
    });
    expect(kinds.switch[1]).toEqual({
      id: 'input_boolean.guest_mode',
      kind: 'switch',
      areaId: 'living_room',
      deviceId: null,
      nameOwner: 'input_boolean.guest_mode',
    });
    expect(kinds.calendar.map(e => e.areaId)).toEqual([null, null]);
  });

  test('leaves out what other subjects read, and what the default rule leaves out', () => {
    const counted = new Set(Object.values(idsOf(fullHouse, LINK_CFG)).flat());
    for (const id of [
      'lock.charger_lock', // the charger's (Car)
      'lock.fordpass_test_doorlock', // the car's
      'switch.charger_pause', // the charger's
      'switch.adaptive_lighting_office', // Lights'
      'switch.adaptive_lighting_office_sleep_mode',
      'fan.office_purifier', // Air's
      'switch.reading_lamp_plug_child_lock', // a configuration entity
      'switch.office_ceiling_relay', // a switch on a light's device
      'input_boolean.kids_bedtime', // a Home mode, with no area
      'input_boolean.night_mode', // Night mode (spec 46), read by the idle clock, with no area
      'input_boolean.kitchen_lights_linked', // a light link's switch, with no area
    ])
      expect(counted.has(id), id).toBe(false);
  });

  // the spec's rule: an entity another subject already reads is never drawn twice. Every subject's reads are its `ids`; the smart stack
  // reads the calendars for today's events, which the calendar tile shows on Home, the same pane, by design (spec 31, "The kinds, in detail").
  // The alarm, the locks and the garage doors are Security's own device tiles, and the alarm going off is the live pill's first item (spec 31, "Where a tile shows"): what Security reads of them is the kinds' home,
  // not a second reading; the device layer draws them, once, wherever they are placed.
  test('no entity is read by another subject and counted as a device', () => {
    const store = storeOf(fullHouse, LINK_CFG);
    const {hass, config, names} = store;
    const home = new Set(
      hass
        ? [
            ...alarmIds(readAlarms(hass, config, names)),
            ...batteryIds(readBatteries(hass, config, names)), // the door and motion sensors' batteries are Security's too
            ...leakIds(readLeaks(hass, config, names)),
            ...lockIds(readLocks(hass, config, names)),
            ...coverIds(gatedCovers(readCovers(hass, config, names))),
          ]
        : [],
    );
    const read = new Set([
      ...airIds(store),
      ...automationIds(store),
      ...carIds(store, findCar(fullHouse.states)),
      ...climateIds(store),
      ...clockIds(store),
      ...energyIds(store),
      ...lightIds(store),
      ...liveIds(store).filter(id => !home.has(id)),
      ...mediaIds(store),
      ...peopleIds(store),
      ...securityIds(store).filter(id => !home.has(id)),
      ...stackIds(store).filter(id => !id.startsWith('calendar.')),
      ...weatherIds(store.config),
    ]);
    const counted = Object.values(idsOf(fullHouse, LINK_CFG)).flat();
    expect(counted.filter(id => read.has(id))).toEqual([]);
  });

  test('a provider that forgets its claim is caught: without the charger’s, its lock is counted', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const all = claimedIds(fullHouse.states, registriesOf(fullHouse), store.config);
    expect(all.has('lock.charger_lock')).toBe(true);
    const kinds = entityKinds(fullHouse.states, registriesOf(fullHouse), store.config, CLAIMS.slice(0, -1));
    expect(kinds.lock.map(e => e.id)).toContain('lock.charger_lock');
  });
});

describe('the heat pumps', () => {
  test('each is claimed by the config, so no device tile draws one', () => {
    const {config} = storeOf(fullHouse, {entities: {heat_pump: ['climate.hvac', 'climate.attic']}});
    const ids = claimedIds(fullHouse.states, registriesOf(fullHouse), config, []);
    expect([...ids]).toEqual(expect.arrayContaining(['climate.hvac', 'climate.attic']));
  });
});

describe('the bare house', () => {
  test('gives none', () => {
    expect(idsOf(fakeHass.fromHouse(bare))).toEqual(none);
  });
});

describe('kindOf', () => {
  const states = Object.fromEntries(
    [
      entity('sensor.a_battery', '50', {device_class: 'battery'}),
      entity('binary_sensor.b_battery', 'off', {device_class: 'battery'}),
      entity('binary_sensor.c_leak', 'off', {device_class: 'moisture'}),
      entity('sensor.d_temperature', '20', {device_class: 'temperature'}),
      entity('sensor.e_moisture', '20', {device_class: 'moisture'}),
    ].map(s => [s.entity_id, s]),
  );
  test.each([
    ['lock.x', 'lock'],
    ['input_boolean.x', 'switch'],
    ['alarm_control_panel.x', 'alarm'],
    ['water_heater.x', 'waterHeater'],
    ['sensor.a_battery', 'battery'],
    ['binary_sensor.b_battery', 'battery'],
    ['binary_sensor.c_leak', 'leak'],
    ['sensor.d_temperature', null],
    ['sensor.e_moisture', null],
    ['light.x', null],
    ['climate.x', null],
  ])('%s is %s', (id, kind) => expect(kindOf(id, states)).toBe(kind));
});

describe('the default rule, on literal houses', () => {
  const rows: [string, string, Record<string, unknown> | null][] = [
    ['switch.plug', 'on', {area_id: 'office', device_id: 'p'}],
    ['switch.plug_led', 'on', {area_id: 'office', device_id: 'p', entity_category: 'config'}],
    ['switch.relay', 'on', {device_id: 'hvac'}],
    ['climate.hvac', 'heat', {device_id: 'hvac'}],
    ['lock.hidden', 'locked', {hidden: true}],
    ['input_boolean.office', 'off', {area_id: 'office'}],
    ['input_boolean.helper', 'off', {}],
    ['fan.attic', 'off', {}],
    ['switch.unknown_to_the_registry', 'off', null],
  ];
  const house = () =>
    fakeHass({
      states: Object.fromEntries(rows.map(([id, state]) => [id, entity(id, state)])),
      entities: Object.fromEntries(rows.flatMap(([id, , row]) => (row ? [[id, {entity_id: id, ...row}]] : []))),
      areas: {office: {area_id: 'office', name: 'Office'}},
    });

  test('counts a plug and a helper with an area; leaves out a configuration entity, a thermostat’s relay, a hidden lock and a helper with no area', () => {
    const ids = idsOf(house());
    expect(ids.switch).toEqual(['switch.plug', 'input_boolean.office', 'switch.unknown_to_the_registry']);
    expect(ids.lock).toEqual([]);
    expect(ids.fan).toEqual(['fan.attic']);
  });

  test('devices.hide leaves out an id or a glob', () => {
    const ids = idsOf(house(), {devices: {hide: ['fan.attic', 'switch.*_registry']}});
    expect(ids.fan).toEqual([]);
    expect(ids.switch).toEqual(['switch.plug', 'input_boolean.office']);
  });

  test('a glob matches the whole id, and its dots are dots', () => {
    expect(idsOf(house(), {devices: {hide: ['switch.plug']}}).switch).not.toContain('switch.plug');
    expect(idsOf(house(), {devices: {hide: ['switch.pl']}}).switch).toContain('switch.plug');
    expect(idsOf(house(), {devices: {hide: ['switch?plug*']}}).switch).toContain('switch.plug');
  });

  test('devices.show wins over the default rule and over hide', () => {
    const ids = idsOf(house(), {
      devices: {
        show: ['switch.plug_led', 'switch.relay', 'lock.hidden', 'input_boolean.helper', 'fan.attic'],
        hide: ['fan.*'],
      },
    });
    expect(ids.switch).toEqual([
      'switch.plug',
      'switch.plug_led',
      'switch.relay',
      'input_boolean.office',
      'input_boolean.helper',
      'switch.unknown_to_the_registry',
    ]);
    expect(ids.lock).toEqual(['lock.hidden']);
    expect(ids.fan).toEqual(['fan.attic']);
  });

  test('devices.show never wins over another subject’s claim, nor makes an entity of no kind count', () => {
    const ids = idsOf(house(), {
      modes: ['input_boolean.office'],
      devices: {show: ['input_boolean.office', 'climate.hvac', 'sensor.nothing']},
    });
    expect(ids.switch).not.toContain('input_boolean.office');
    expect(Object.values(ids).flat()).not.toContain('climate.hvac');
  });

  test('a one-entry hide or show may be written as a single id', () => {
    expect(idsOf(house(), {devices: {hide: 'fan.attic'}}).fan).toEqual([]);
  });

  test('House settings chooses among every entity of a kind no other subject reads, whatever the default rule and the lists say (spec 42, Install 12)', () => {
    const hass = house();
    const config = storeOf(hass, {modes: ['input_boolean.office'], devices: {hide: ['fan.*']}}).config;
    const candidates = deviceCandidates(hass.states, registriesOf(hass), config);
    expect(candidates).toEqual([
      'switch.plug',
      'switch.plug_led',
      'switch.relay',
      'lock.hidden',
      'input_boolean.helper',
      'fan.attic',
      'switch.unknown_to_the_registry',
    ]);
    // a glob counts what it matches among them, an id one or none
    expect(matchCount('switch.plug*', candidates)).toBe(2);
    expect(matchCount('fan.attic', candidates)).toBe(1);
    expect(matchCount('input_boolean.office', candidates)).toBe(0);
  });
});

describe('the sensitive kinds (spec 41, D16)', () => {
  test.each([
    ['lock', undefined, true],
    ['alarm', undefined, true],
    ['camera', undefined, true],
    ['cover', 'garage', true],
    ['cover', 'gate', true],
    ['cover', 'blind', false],
    ['cover', 'shutter', false],
    ['cover', undefined, false],
    ['switch', undefined, false],
    ['fan', undefined, false],
    ['leak', 'moisture', false],
    ['battery', 'battery', false],
  ] as const)('%s of class %s is sensitive: %s', (kind, deviceClass, expected) => {
    expect(sensitive(kind, deviceClass)).toBe(expected);
  });

  test('kept from the person, the full house has no lock, garage door or alarm; every other kind is as it was', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    expect(store.setSensitiveHidden(true)).toBe(true);
    expect(store.setSensitiveHidden(true)).toBe(false);
    const kinds = entityKinds(fullHouse.states, registriesOf(fullHouse), store.config);
    const ids = Object.fromEntries(DEVICE_KINDS.map(kind => [kind, kinds[kind].map(e => e.id)]));
    expect(ids).toEqual({
      ...idsOf(fullHouse, FULL_CFG),
      lock: [],
      cover: ['cover.living_room_blind', 'cover.bedroom_blind'],
      alarm: [],
    });
    // `devices.show` does not bring one back
    const shown = storeOf(fullHouse, {...FULL_CFG, devices: {show: ['lock.front_door']}});
    shown.setSensitiveHidden(true);
    expect(entityKinds(fullHouse.states, registriesOf(fullHouse), shown.config).lock).toEqual([]);
    // the attention reads them all again
    const all = entityKinds(fullHouse.states, registriesOf(fullHouse), withSensitive(store.config));
    expect(all.alarm.map(e => e.id)).toEqual(['alarm_control_panel.house_alarm']);
  });

  test('a new config keeps them hidden; given back, they are counted again', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    store.setSensitiveHidden(true);
    store.setPanelConfig({...FULL_CFG, devices: {battery_low: 15}});
    expect(store.config.devices.hideSensitive).toBe(true);
    expect(store.setSensitiveHidden(false)).toBe(true);
    expect(entityKinds(fullHouse.states, registriesOf(fullHouse), store.config).lock).toHaveLength(2);
  });
});
