// readBrief and briefIds: what the brief's rules are given and what its sheet listens to. The full test house gives the morning's reading; the bare
// house, literal calendars and a forecast give the corners it does not exercise.
import {describe, expect, test} from 'vitest';
import {registriesOf} from '../../../../src/core/registry.ts';
import {briefIds} from '../../../../src/features/brief/ids.ts';
import {readBrief, sleptSubjects, type BriefReading} from '../../../../src/features/brief/inputs.ts';
import {fakeHass, type FakeHass} from '../../fake-hass.ts';
import * as bare from '../../../houses/bare.mjs';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {fullHouse, storeOf} from '../media/support.ts';
import {house, store, WAKE} from './support.ts';

const read = (hass: FakeHass, config: unknown = {}, over: Partial<BriefReading> = {}) => {
  const s = storeOf(hass, config);
  return readBrief(hass.states, registriesOf(hass), s.config, s.names, {
    now: WAKE,
    fmt: s.fmt,
    location: {latitude: 0, longitude: 0},
    forecast: [],
    ...over,
  });
};

describe('readBrief', () => {
  test('the full test house: its temperatures, its car, its one door, its two people, no challenge, no peak, no event yet', () => {
    expect(house.temperatures).toEqual({inside: 20.6, outside: 4.2});
    expect(house.car).toMatchObject({soc: 64, range: 280, plugged: true});
    expect(house.doors).toEqual([{id: 'binary_sensor.front_door', name: 'Front door'}]);
    expect(house.people).toEqual([
      {name: 'Alex', id: 'person.alex'},
      {name: 'Sam', id: 'person.sam'},
    ]);
    expect([house.challenge, house.hydroQuebec, house.events, house.today]).toEqual([null, null, [], null]);
    expect(house.sun.set).toBeGreaterThan(WAKE);
  });

  test('today’s forecast row is the one of the wake’s day, never tomorrow’s', () => {
    const day = (offset: number, temperature: number) => ({
      datetime: new Date(WAKE + offset * 864e5).toISOString(),
      condition: 'snowy',
      temperature,
      templow: temperature - 8,
      is_daytime: true,
    });
    const today = read(fullHouse, FULL_CFG, {forecast: [day(1, 9), day(0, 3)]}).today;
    expect(today).toMatchObject({dayKey: store.fmt.isoDay(WAKE), hi: 3, condition: 'snowy'});
    expect(read(fullHouse, FULL_CFG, {forecast: [day(1, 9)]}).today).toBeNull();
  });

  test('today’s events, in order: the title, else the calendar’s name', () => {
    const calendar = (message: string | undefined, start: string) => ({
      entity_id: 'calendar.family',
      state: 'off',
      last_changed: '',
      last_updated: '',
      attributes: {
        friendly_name: 'Family',
        message,
        start_time: start,
        end_time: start.replace(/\d\d:/, '23:'),
        all_day: false,
      },
    });
    const hass = (states: object) => ({...fullHouse, states: {...fullHouse.states, ...states}}) as FakeHass;
    const events = read(hass({'calendar.family': calendar('Dentist', '2026-11-07 09:30:00')}), FULL_CFG).events;
    expect(events).toEqual([{title: 'Dentist', start: Date.parse('2026-11-07T09:30:00-05:00'), allDay: false}]);
    expect(read(hass({'calendar.family': calendar(undefined, '2026-11-07 09:30:00')}), FULL_CFG).events[0].title).toBe(
      'Family',
    );
  });

  test('a bare house: no car, no door, no person, no reading inside', () => {
    const inputs = read(fakeHass.fromHouse(bare));
    expect(inputs.car).toBeNull();
    expect(inputs.doors).toEqual([]);
    expect(inputs.people).toEqual([]);
    expect(inputs.temperatures.inside).toBeNull();
  });
});

describe('briefIds', () => {
  test('every id the brief reads, once each; none before the first states', () => {
    const ids = briefIds(store);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of [
      'sensor.living_room_temperature',
      'weather.springfield_forecast',
      'sensor.hilo_gateway_defi_hilo',
      'sensor.fordpass_test_soc',
      'sensor.fordpass_test_elvehplug',
      'calendar.family',
      'binary_sensor.front_door',
      'person.alex',
      'person.sam',
    ])
      expect(ids).toContain(id);
    // a motion sensor is never the brief's: nothing it shows is triggered by motion
    expect(ids.some(id => id.includes('motion'))).toBe(false);
    expect(briefIds({...store, hass: undefined} as never)).toEqual([]);
  });
});

describe('sleptSubjects', () => {
  test('the door sensors and the person entities whose history the night reads, never a motion sensor', () => {
    expect(sleptSubjects(fullHouse.states, registriesOf(fullHouse), store.config, store.names)).toEqual([
      'binary_sensor.front_door',
      'person.alex',
      'person.sam',
    ]);
  });
});
