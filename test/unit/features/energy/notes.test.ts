// Energy's anomaly notes at the pure-function seam (spec 37, ADR 0059): literal days in, a note or nothing out.
import {describe, expect, test} from 'vitest';
import {
  ENERGY_LIMITS,
  INTERMITTENT_KWH,
  energyNotes,
  judgeDay,
  measuredDays,
} from '../../../../src/features/energy/notes.ts';
import type {DailyRow} from '../../../../src/features/energy/history.ts';

/** `count` day keys ending on `last`, one a day. */
const keysTo = (last: string, count: number): string[] => {
  const end = Date.UTC(+last.slice(0, 4), +last.slice(5, 7) - 1, +last.slice(8, 10));
  return Array.from({length: count}, (_, i) => new Date(end - (count - 1 - i) * 864e5).toISOString().slice(0, 10));
};

/** Thirty reference days around 10 kWh (9.2, 10, 10.8 in turn: a median of 10 and a MAD of 0.8), then yesterday's value, then today's. */
const month = (yesterday: number, today = 3): [string, number][] => {
  const keys = keysTo('2026-11-21', 32);
  return keys.map((day, i) => [day, i === 31 ? today : i === 30 ? yesterday : [9.2, 10, 10.8][i % 3]]);
};
const intermittent = {intermittentUnder: INTERMITTENT_KWH};

describe('judgeDay', () => {
  test('more than usual: 15 kWh against a typical 10 is +5, with its score', () => {
    const judged = judgeDay(month(15), '2026-11-20', ENERGY_LIMITS, intermittent);
    expect(judged?.difference).toBeCloseTo(5, 9);
    // 0.6745 × 5 / 0.8
    expect(judged?.score).toBeCloseTo(4.2156, 4);
  });

  test('less than usual: 5 kWh is −5', () => {
    expect(judgeDay(month(5), '2026-11-20', ENERGY_LIMITS, intermittent)?.difference).toBeCloseTo(-5, 9);
  });

  test('a usual day, or 13 reference days, is no note', () => {
    expect(judgeDay(month(11), '2026-11-20', ENERGY_LIMITS, intermittent)).toBeNull();
    expect(judgeDay(month(15).slice(-15), '2026-11-20', ENERGY_LIMITS, intermittent)).toBeNull();
    expect(judgeDay(month(15).slice(-16), '2026-11-20', ENERGY_LIMITS, intermittent)).not.toBeNull();
  });

  test('yesterday missing is no note; a reference day missing is judged from the others', () => {
    const days = month(15);
    expect(
      judgeDay(
        days.filter(([day]) => day !== '2026-11-20'),
        '2026-11-20',
        ENERGY_LIMITS,
        intermittent,
      ),
    ).toBeNull();
    expect(
      judgeDay(
        days.filter(([day]) => day !== '2026-11-01'),
        '2026-11-20',
        ENERGY_LIMITS,
        intermittent,
      ),
    ).not.toBeNull();
  });

  test('a day older than thirty calendar days is no reference day, even when days are missing', () => {
    // fourteen days in the window and an old day before a gap: with it there would be fifteen
    const days: [string, number][] = [
      ['2026-10-20', 10],
      ...keysTo('2026-11-19', 14).map((day): [string, number] => [day, 10 + (day.endsWith('2') ? 0.8 : 0)]),
      ['2026-11-20', 15],
    ];
    const short = days.filter(([day]) => day !== '2026-11-19');
    expect(judgeDay(short, '2026-11-20', ENERGY_LIMITS, intermittent)).toBeNull();
    expect(judgeDay(days, '2026-11-20', ENERGY_LIMITS, intermittent)).not.toBeNull();
  });

  test('only the last thirty before yesterday count, and today never does', () => {
    // forty days at 1 kWh, then thirty at 10: the typical day is 10, so 15 is no note at 1 kWh's scale but one at 10's
    const keys = keysTo('2026-11-21', 72);
    const days = keys.map((day, i): [string, number] => [
      day,
      i < 40 ? 1 : i === 70 ? 15 : i === 71 ? 100 : [9.2, 10, 10.8][i % 3],
    ]);
    expect(judgeDay(days, '2026-11-20', ENERGY_LIMITS, intermittent)?.difference).toBeCloseTo(5, 9);
  });

  test('an intermittent series, its typical day under 0.5 kWh, is not judged', () => {
    const days = keysTo('2026-11-20', 31).map((day, i): [string, number] => [day, i === 30 ? 20 : i % 5 ? 0 : 3]);
    expect(judgeDay(days, '2026-11-20', ENERGY_LIMITS, intermittent)).toBeNull();
    // without the rule (a room's temperature, which is never intermittent) the same numbers would be judged
    expect(judgeDay(days, '2026-11-20', ENERGY_LIMITS)).not.toBeNull();
  });
});

describe('measuredDays', () => {
  test('the day keys of an id whose rows have a mean, by the noon of the row', () => {
    const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
    const start = Date.UTC(2026, 10, 19);
    const stats = {
      w: [
        {start, end: start + 864e5, mean: 1},
        {start: start + 864e5, end: start + 2 * 864e5, mean: null},
      ],
    };
    expect([...measuredDays(stats, 'w', isoDay)]).toEqual(['2026-11-19']);
    expect([...measuredDays(stats, null, isoDay)]).toEqual([]);
  });
});

describe('energyNotes', () => {
  const row = (day: string, wh: number): DailyRow => ({day, heat: 0, wh, ev: 0, rest: 0, total: wh, rooms: []});
  const daily = month(15).map(([day, wh]) => row(day, wh));
  const keys = {today: '2026-11-21', yesterday: '2026-11-20'};
  const all = new Set(daily.map(({day}) => day));

  test('the water heater’s note, when the house has one', () => {
    const [note, ...rest] = energyNotes(daily, keys, {water: true}, {measured: {wh: all}});
    expect(rest).toEqual([]);
    expect(note.series).toBe('water');
    expect(note.difference).toBeCloseTo(5, 9);
  });

  test('none without a water heater, or when its sensor had no row yesterday', () => {
    expect(energyNotes(daily, keys, {water: false}, {measured: {wh: all}})).toEqual([]);
    const gap = new Set([...all].filter(day => day !== '2026-11-20'));
    expect(energyNotes(daily, keys, {water: true}, {measured: {wh: gap}})).toEqual([]);
  });

  test('the full test house’s curve gives no note', () => {
    // the fake recorder's daily rows (test/houses/read.mjs): 61 days, w = sin(i / 6) × 0.5 + 0.5, a power sensor at 0.4 + 2w kW, the last row today
    const days = keysTo('2026-11-21', 61);
    const curve = days.map((day, index) => {
      const i = 60 - index;
      const w = Math.sin(i / 6) * 0.5 + 0.5;
      return row(day, (0.4 + 2 * w) * 24);
    });
    expect(energyNotes(curve, keys, {water: true}, {measured: {wh: new Set(days)}})).toEqual([]);
  });
});
