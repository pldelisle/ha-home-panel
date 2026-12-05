// The Morning brief's Today rules at 7:00 on the test house's day: each says its line, or nothing for a house without its subject, in both languages.
// The inputs are the full test house's, read by `readBrief`, with the one reading a case is about replaced.
import {describe, expect, test} from 'vitest';
import type {ForecastDay} from '../../../../src/providers/weather-source.ts';
import type {CarInputs} from '../../../../src/providers/fordpass.ts';
import type {HydroQuebecInputs} from '../../../../src/providers/hydro-quebec.ts';
import type {BriefInputs} from '../../../../src/features/brief/inputs.ts';
import {
  car,
  challenge,
  events,
  sunset,
  temperatures,
  TODAY_RULES,
  todayLines,
  weather,
  type TodayRule,
} from '../../../../src/features/brief/today.ts';
import {at, deps, frDeps, house, store, WAKE} from './support.ts';

const run = (rule: TodayRule, over: Partial<BriefInputs>, d = deps) => rule.run({...house, ...over}, d);
const value = (rule: TodayRule, over: Partial<BriefInputs>, d = deps) => run(rule, over, d)?.value;

const day = (over: Partial<ForecastDay>): ForecastDay => ({
  dayKey: store.fmt.isoDay(WAKE),
  at: WAKE,
  hi: 3,
  lo: -6,
  condition: 'snowy',
  pop: null,
  isTonight: false,
  ...over,
});
const withCar = (over: Partial<CarInputs>): CarInputs => ({...house.car!, ...over});
const hq = (over: Partial<HydroQuebecInputs>): HydroQuebecInputs => ({
  balance: null,
  peakNow: false,
  peakUpcoming: false,
  balancePresent: true,
  balanceUpdated: null,
  peakReporting: true,
  projectedBill: null,
  billSoFar: null,
  ...over,
});
const challengeAt = (from: number, to: number) => ({
  state: 'scheduled',
  active: true,
  nextEvent: {
    phases: {reduction_start: new Date(from).toISOString(), reduction_end: new Date(to).toISOString()},
    used: null,
    allowed: null,
  },
});

describe('the test house at 7:00', () => {
  test('says the temperatures, the car and the sunset, in the chain’s order', () => {
    expect(TODAY_RULES.map(rule => rule.key)).toEqual([
      'weather',
      'temperatures',
      'car',
      'challenge',
      'events',
      'sunset',
    ]);
    expect(todayLines(house, deps)).toEqual([
      {key: 'temperatures', icon: 'therm', label: 'Now', value: '20.6° inside · 4.2° outside', note: null},
      {key: 'car', icon: 'car', label: 'Car', value: '64% · 280 km', note: 'Plugged in'},
      {key: 'sunset', icon: 'sun', label: 'Sunset', value: '5:02 pm', note: null},
    ]);
  });

  test('in French, with the profile’s 24-hour times', () => {
    expect(todayLines(house, frDeps).map(line => [line.label, line.value, line.note])).toEqual([
      ['En ce moment', '20,6° à l’intérieur · 4,2° dehors', null],
      ['Voiture', '64 % · 280 km', 'Branchée'],
      ['Coucher du soleil', '17 h 02', null],
    ]);
  });
});

describe('weather', () => {
  test('today’s condition, high and low', () => {
    expect(run(weather, {today: day({})})).toEqual({
      key: 'weather',
      icon: 'wx',
      label: 'Weather',
      value: 'Snow · 3° / -6°',
      note: null,
    });
    expect(value(weather, {today: day({})}, frDeps)).toBe('Neige · 3° / -6°');
  });

  test('the low alone once the day’s high is past; nothing without a row or with neither figure', () => {
    expect(value(weather, {today: day({hi: null, condition: 'clear-night'})})).toBe('Clear · low -6°');
    expect(value(weather, {today: day({hi: null})}, frDeps)).toBe('Neige · minimum -6°');
    expect(run(weather, {today: null})).toBeNull();
    expect(run(weather, {today: day({hi: null, lo: null})})).toBeNull();
  });
});

describe('temperatures', () => {
  test('one reading alone is that half, not a join', () => {
    const inside = {inside: 21, outside: null};
    const outside = {inside: null, outside: -12.4};
    expect(value(temperatures, {temperatures: inside})).toBe('21.0° inside');
    expect(value(temperatures, {temperatures: outside})).toBe('-12.4° outside');
    expect(value(temperatures, {temperatures: inside}, frDeps)).toBe('21,0° à l’intérieur');
    expect(value(temperatures, {temperatures: outside}, frDeps)).toBe('-12,4° dehors');
    expect(run(temperatures, {temperatures: {inside: null, outside: null}})).toBeNull();
  });
});

describe('car', () => {
  test('its name, charge and range, and whether it is plugged in', () => {
    expect(run(car, {car: withCar({name: 'Lightning', plugged: false, range: null})})).toMatchObject({
      label: 'Lightning',
      value: '64%',
      note: 'Not plugged in',
    });
    expect(run(car, {car: withCar({plugged: false})}, frDeps)).toMatchObject({
      label: 'Voiture',
      value: '64 % · 280 km',
      note: 'Pas branchée',
    });
  });

  test('nothing for a house without a car, or a charge that does not report', () => {
    expect(run(car, {car: null})).toBeNull();
    expect(run(car, {car: withCar({socReporting: false})})).toBeNull();
    expect(run(car, {car: withCar({soc: null})})).toBeNull();
  });
});

describe('challenge', () => {
  test('a Hilo challenge whose reduction starts today, with its hours', () => {
    const today = challengeAt(at(16), at(20));
    expect(run(challenge, {challenge: today})).toEqual({
      key: 'challenge',
      icon: 'bolt',
      label: 'Hilo challenge',
      value: '4:00 pm to 8:00 pm',
      note: null,
    });
    expect(value(challenge, {challenge: today}, frDeps)).toBe('De 16 h à 20 h');
  });

  test('a challenge tomorrow, or one already over, says nothing; a critical peak is said instead', () => {
    expect(run(challenge, {challenge: challengeAt(at(40), at(44))})).toBeNull();
    expect(run(challenge, {challenge: challengeAt(at(5), at(6))})).toBeNull();
    expect(run(challenge, {challenge: {state: 'off', active: false, nextEvent: null}})).toBeNull();
    expect(run(challenge, {challenge: null, hydroQuebec: hq({peakUpcoming: true})})).toMatchObject({
      label: 'Critical peak',
      value: 'Today',
    });
    expect(run(challenge, {hydroQuebec: hq({peakNow: true})}, frDeps)).toMatchObject({
      label: 'Pointe critique',
      value: 'En cours',
    });
    expect(run(challenge, {hydroQuebec: hq({})})).toBeNull();
  });
});

describe('events', () => {
  const first = {title: 'Dentist', start: at(9, 30), allDay: false};
  test('the first event and its time, and how many more there are', () => {
    expect(run(events, {events: [first]})).toEqual({
      key: 'events',
      icon: 'cal',
      label: "Today's events",
      value: '9:30 am Dentist',
      note: null,
    });
    const three = [first, {title: 'Recycling', start: at(0), allDay: true}, first];
    expect(run(events, {events: three})).toMatchObject({value: '9:30 am Dentist', note: 'and 2 more'});
    expect(run(events, {events: three}, frDeps)).toMatchObject({value: '9 h 30 Dentist', note: 'et 2 de plus'});
  });

  test('an all-day event first says so; no event says nothing', () => {
    const allDay = {title: 'Recycling', start: at(0), allDay: true};
    expect(value(events, {events: [allDay]})).toBe('All day · Recycling');
    expect(value(events, {events: [allDay]}, frDeps)).toBe('Toute la journée · Recycling');
    expect(run(events, {events: []})).toBeNull();
  });
});

describe('sunset', () => {
  test('nothing where the sun does not set (a polar day)', () => {
    expect(run(sunset, {sun: {...house.sun, set: null}})).toBeNull();
  });
});
