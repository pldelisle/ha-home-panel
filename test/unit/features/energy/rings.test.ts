// Energy rings at the pure-function seam (spec 38, ADR 0063): literal days in, each use's today and goal out.
import {describe, expect, test} from 'vitest';
import {ringHas, ringReadings} from '../../../../src/features/energy/rings.ts';
import type {DailyRow} from '../../../../src/features/energy/history.ts';

const TODAY = '2026-11-21';

/** `count` day keys ending on `last`, one a day. */
const keysTo = (last: string, count: number): string[] => {
  const end = Date.UTC(+last.slice(0, 4), +last.slice(5, 7) - 1, +last.slice(8, 10));
  return Array.from({length: count}, (_, i) => new Date(end - (count - 1 - i) * 864e5).toISOString().slice(0, 10));
};

const row = (day: string, {heat = 0, wh = 0, ev = 0}: Partial<Record<'heat' | 'wh' | 'ev', number>>): DailyRow => ({
  day,
  heat,
  wh,
  ev,
  rest: 0,
  total: heat + wh + ev,
  rooms: [heat],
});

/** `days` reference days before today (heating 16, 18, 20 in turn: a median of 18; the water heater 4; the car 10 kWh every third day), then today. */
const history = (days: number, today: Partial<Record<'heat' | 'wh' | 'ev', number>>): DailyRow[] => [
  ...keysTo('2026-11-20', days).map((day, i) => row(day, {heat: [16, 18, 20][i % 3], wh: 4, ev: i % 3 === 0 ? 10 : 0})),
  row(TODAY, today),
];

const ALL = {heat: true, wh: true, ev: true};

describe('ringReadings', () => {
  test('a normal day: today so far against the median of the thirty days before it, heating, the water heater, then the car', () => {
    expect(ringReadings(history(30, {heat: 12.4, wh: 1.6, ev: 0}), TODAY, ALL)).toEqual([
      {key: 'heat', today: 12.4, goal: {kind: 'typical', kwh: 18}},
      {key: 'wh', today: 1.6, goal: {kind: 'typical', kwh: 4}},
      {key: 'ev', today: 0, goal: {kind: 'typical', kwh: 10}},
    ]);
  });

  test('a day past its goal keeps its real figure', () => {
    expect(ringReadings(history(30, {heat: 23}), TODAY, ALL)[0]).toEqual({
      key: 'heat',
      today: 23,
      goal: {kind: 'typical', kwh: 18},
    });
  });

  test('only the last thirty days before today count: the older ones are left out', () => {
    const daily = [...keysTo('2026-10-01', 20).map(day => row(day, {heat: 100})), ...history(30, {heat: 1})];
    expect(ringReadings(daily, TODAY, ALL)[0].goal).toEqual({kind: 'typical', kwh: 18});
  });

  test('six reference days is learning, seven a goal', () => {
    expect(ringReadings(history(6, {heat: 2}), TODAY, ALL)[0].goal).toEqual({kind: 'learning', days: 6, needed: 7});
    expect(ringReadings(history(7, {heat: 2}), TODAY, ALL)[0].goal.kind).toBe('typical');
  });

  test('a summer month, its median under 0.5 kWh, is no goal', () => {
    const daily = [...keysTo('2026-11-20', 30).map(day => row(day, {heat: 0.2})), row(TODAY, {heat: 0.1})];
    expect(ringReadings(daily, TODAY, ALL)[0]).toEqual({key: 'heat', today: 0.1, goal: {kind: 'none'}});
  });

  test('the car is measured against its charging days only: two are learning, three a goal', () => {
    const days = keysTo('2026-11-20', 30);
    const charged = (n: number) => [
      ...days.map((day, i) => row(day, {ev: i < n ? [6, 12, 9][i] : i === 29 ? 0.4 : 0})),
      row(TODAY, {ev: 3}),
    ];
    expect(ringReadings(charged(2), TODAY, ALL)[2]).toEqual({
      key: 'ev',
      today: 3,
      goal: {kind: 'learning', days: 2, needed: 3},
    });
    expect(ringReadings(charged(3), TODAY, ALL)[2]).toEqual({key: 'ev', today: 3, goal: {kind: 'typical', kwh: 9}});
  });

  test('a day with no row among the thirty shrinks the sample and never shifts it', () => {
    // six days in the thirty, one of them missing, and a day just before the thirty (2026-10-21), which stays out: six is still learning
    const daily = [row('2026-10-21', {heat: 100}), ...history(7, {heat: 5}).filter(r => r.day !== '2026-11-17')];
    expect(ringReadings(daily, TODAY, ALL)[0].goal).toEqual({kind: 'learning', days: 6, needed: 7});
  });

  test('a house with no charger has two readings', () => {
    expect(ringReadings(history(30, {}), TODAY, {heat: true, wh: true, ev: false}).map(r => r.key)).toEqual([
      'heat',
      'wh',
    ]);
  });

  test('no row for today is 0 kWh so far', () => {
    const daily = history(30, {heat: 5}).filter(r => r.day !== TODAY);
    expect(ringReadings(daily, TODAY, ALL).map(r => r.today)).toEqual([0, 0, 0]);
  });
});

describe('ringHas', () => {
  test('a use is present when the config names its sensor: a room power, the water heater power, the charger power', () => {
    expect(ringHas({grid: 'g', waterHeater: 'w', ev: null, rooms: [null, 'r']})).toEqual({
      heat: true,
      wh: true,
      ev: false,
    });
    expect(ringHas({grid: 'g', waterHeater: null, ev: 'e', rooms: [null]})).toEqual({heat: false, wh: false, ev: true});
  });
});
