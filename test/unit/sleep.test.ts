// This screen's sleep rules (src/core/sleep.ts): the parsers, the delay, the night window, the asleep drawing and the presence sensors, as tables.
import {describe, expect, test} from 'vitest';
import * as full from '../houses/full.mjs';
import {fakeHass} from './fake-hass.ts';
import {registriesOf} from '../../src/core/registry.ts';
import {
  asleepMode,
  inNight,
  parseAsleep,
  parseKiosk,
  parseOpenOn,
  parseSleepAfter,
  parseTime,
  parseWakeOn,
  presenceSensors,
  sleepMinutes,
} from '../../src/core/sleep.ts';
import type {HassEntity, PanelHass} from '../../src/core/hass.ts';

describe('the parsers: a bad value is today behaviour', () => {
  test.each([
    ['1', '1'],
    ['2', '2'],
    ['5', '5'],
    ['10', '10'],
    ['30', '30'],
    ['never', 'never'],
    ['3', '5'],
    ['', '5'],
    [null, '5'],
  ])('sleepAfter %j is %j', (raw, v) => expect(parseSleepAfter(raw)).toBe(v));

  test.each([
    ['clock', 'clock'],
    ['dim', 'dim'],
    ['black', 'black'],
    ['off', 'clock'],
    [null, 'clock'],
  ])('asleep %j is %j', (raw, v) => expect(parseAsleep(raw)).toBe(v));

  test.each([
    ['22:00', '22:00'],
    ['00:00', '00:00'],
    ['23:59', '23:59'],
    ['24:00', ''],
    ['7:00', ''],
    ['', ''],
    [undefined, ''],
  ])('time %j is %j', (raw, v) => expect(parseTime(raw)).toBe(v));

  test.each<[string | null, string[]]>([
    ['["binary_sensor.a","binary_sensor.b"]', ['binary_sensor.a', 'binary_sensor.b']],
    ['["binary_sensor.a", 3, "not an id", "x.Y"]', ['binary_sensor.a']],
    ['[]', []],
    ['{"a":1}', []],
    ['binary_sensor.a', []],
    ['[', []],
    [null, []],
  ])('wakeOn %j is %j', (raw, v) => expect(parseWakeOn(raw)).toEqual(v));

  test.each([
    ['last', 'last'],
    ['home', 'home'],
    ['room:living_room', 'room:living_room'],
    ['page:a1-b2', 'page:a1-b2'],
    ['Home', 'last'],
    ['room:', 'last'],
    ['', 'last'],
    [null, 'last'],
  ])('openOn %j is %j', (raw, v) => expect(parseOpenOn(raw)).toBe(v));

  test.each([
    ['on', 'on'],
    ['off', 'off'],
    ['yes', 'off'],
    [null, 'off'],
  ])('kiosk %j is %j', (raw, v) => expect(parseKiosk(raw)).toBe(v));
});

describe('sleepMinutes', () => {
  test.each([
    ['1', 1],
    ['2', 2],
    ['5', 5],
    ['10', 10],
    ['30', 30],
    ['never', null],
  ] as const)('%s is %j', (v, minutes) => expect(sleepMinutes(v)).toBe(minutes));
});

describe('inNight', () => {
  // 2026-01-15, noon UTC; Toronto is UTC-5 in January
  const at = (hhmm: string, tz = 'UTC') => {
    const base = Date.UTC(2026, 0, 15, Number(hhmm.slice(0, 2)), Number(hhmm.slice(3)));
    return tz === 'America/Toronto' ? base + 5 * 3600e3 : base;
  };

  test.each([
    ['22:00', '06:00', '21:59', false],
    ['22:00', '06:00', '22:00', true],
    ['22:00', '06:00', '23:30', true],
    ['22:00', '06:00', '00:00', true],
    ['22:00', '06:00', '05:59', true],
    ['22:00', '06:00', '06:00', false],
    ['13:00', '15:00', '12:59', false],
    ['13:00', '15:00', '13:00', true],
    ['13:00', '15:00', '14:59', true],
    ['13:00', '15:00', '15:00', false],
    ['', '06:00', '03:00', false],
    ['22:00', '', '23:00', false],
    ['22:00', '22:00', '22:00', false],
  ])('from %s to %s at %s: %s', (from, to, now, expected) => {
    expect(inNight(from, to, at(now), 'UTC')).toBe(expected);
  });

  test("in Home Assistant's time zone, not UTC", () => {
    // 23:00 in Toronto is 04:00 UTC the next day
    expect(inNight('22:00', '23:30', at('23:00', 'America/Toronto'), 'America/Toronto')).toBe(true);
    expect(inNight('22:00', '23:30', at('23:00', 'America/Toronto'), 'UTC')).toBe(false);
  });
});

describe('asleepMode', () => {
  test.each([
    ['clock', false, 'clock'],
    ['dim', false, 'dim'],
    ['black', false, 'black'],
    ['clock', true, 'black'],
    ['dim', true, 'black'],
    ['black', true, 'black'],
  ] as const)('%s, night %s: %s', (asleep, night, expected) => expect(asleepMode(asleep, night)).toBe(expected));
});

describe('presenceSensors', () => {
  const hassOf = () => fakeHass.fromHouse(full);

  test('the full test house: its motion sensor, with its area, and no other binary sensor', () => {
    const hass = hassOf();
    expect(presenceSensors(hass.states, registriesOf(hass))).toEqual([
      {id: 'binary_sensor.hall_motion', area: 'office'},
    ]);
  });

  // the full test house has no camera; one is added here, on the same device as a motion sensor, so that no screen of the
  // house changes for a test of a rule
  const withCamera = (): PanelHass => {
    const hass = hassOf();
    const state = (id: string, attributes: Record<string, unknown>): HassEntity => ({
      ...hass.states['binary_sensor.hall_motion'],
      entity_id: id,
      attributes,
    });
    return {
      ...hass,
      states: {
        ...hass.states,
        'camera.porch': state('camera.porch', {friendly_name: 'Porch'}),
        'binary_sensor.porch_motion': state('binary_sensor.porch_motion', {device_class: 'motion'}),
        'binary_sensor.porch_person': state('binary_sensor.porch_person', {device_class: 'occupancy'}),
        'binary_sensor.den_presence': state('binary_sensor.den_presence', {device_class: 'presence'}),
        'binary_sensor.den_occupancy': state('binary_sensor.den_occupancy', {device_class: 'occupancy'}),
        'binary_sensor.den_hidden': state('binary_sensor.den_hidden', {device_class: 'motion'}),
        'sensor.den_motion': state('sensor.den_motion', {device_class: 'motion'}),
      },
      entities: {
        ...hass.entities,
        'camera.porch': {entity_id: 'camera.porch', device_id: 'cam1'},
        'binary_sensor.porch_motion': {entity_id: 'binary_sensor.porch_motion', device_id: 'cam1'},
        'binary_sensor.porch_person': {entity_id: 'binary_sensor.porch_person', device_id: 'cam1'},
        'binary_sensor.den_presence': {entity_id: 'binary_sensor.den_presence', area_id: 'kitchen'},
        'binary_sensor.den_hidden': {entity_id: 'binary_sensor.den_hidden', area_id: 'kitchen', hidden: true},
      },
      devices: {...hass.devices, cam1: {id: 'cam1', area_id: 'living_room', name: 'Porch camera'}},
    };
  };

  test("a camera's motion and person sensors are absent; a hidden one and a sensor that is not binary are too", () => {
    const hass = withCamera();
    const ids = presenceSensors(hass.states, registriesOf(hass)).map(s => s.id);
    expect(ids).not.toContain('binary_sensor.porch_motion');
    expect(ids).not.toContain('binary_sensor.porch_person');
    expect(ids).not.toContain('binary_sensor.den_hidden');
    expect(ids).not.toContain('sensor.den_motion');
    expect(ids).toEqual(['binary_sensor.hall_motion', 'binary_sensor.den_presence', 'binary_sensor.den_occupancy']);
  });

  test("each has its area: its own, its device's, or none", () => {
    const hass = withCamera();
    expect(presenceSensors(hass.states, registriesOf(hass))).toEqual([
      {id: 'binary_sensor.hall_motion', area: 'office'},
      {id: 'binary_sensor.den_presence', area: 'kitchen'},
      {id: 'binary_sensor.den_occupancy', area: ''},
    ]);
  });
});
