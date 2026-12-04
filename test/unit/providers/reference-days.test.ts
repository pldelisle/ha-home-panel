// judgeDay, likeWeatherDays, dailyMeans and the shared daily windows (spec 37, ADR 0059): literal days in, a judgement or nothing out.
import {describe, expect, test} from 'vitest';
import {ENERGY_LIMITS, INTERMITTENT_KWH} from '../../../src/features/energy/notes.ts';
import {
  dailyMeans,
  judgeDay,
  likeWeatherDays,
  MIN_LIKE_DAYS,
  outdoorDailyWindow,
  roomTemperatureWindow,
} from '../../../src/providers/reference-days.ts';
import type {ResolvedConfig} from '../../../src/core/config.ts';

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

describe('judgeDay, with days set aside or allowed', () => {
  test('a challenge day yesterday is not judged', () => {
    expect(judgeDay(month(15), '2026-11-20', ENERGY_LIMITS, {except: new Set(['2026-11-20'])})).toBeNull();
  });

  test('challenge days are no reference days: a month of them leaves too few', () => {
    const days = month(15);
    const challenge = new Set(days.slice(0, 17).map(([day]) => day));
    // thirteen reference days left
    expect(judgeDay(days, '2026-11-20', ENERGY_LIMITS, {except: challenge})).toBeNull();
    challenge.delete(days[0][0]);
    expect(judgeDay(days, '2026-11-20', ENERGY_LIMITS, {except: challenge})).not.toBeNull();
  });

  test('only the days allowed are reference days, and `min` says how many it needs', () => {
    const days = month(15);
    const like = (count: number) => new Set(days.slice(30 - count, 30).map(([day]) => day));
    expect(judgeDay(days, '2026-11-20', ENERGY_LIMITS, {only: like(6), min: MIN_LIKE_DAYS})).toBeNull();
    expect(judgeDay(days, '2026-11-20', ENERGY_LIMITS, {only: like(7), min: MIN_LIKE_DAYS})).not.toBeNull();
    // without `min`, fourteen
    expect(judgeDay(days, '2026-11-20', ENERGY_LIMITS, {only: like(7)})).toBeNull();
  });
});

describe('likeWeatherDays', () => {
  const outdoor: [string, number][] = [
    ['2026-11-17', -10],
    ['2026-11-18', -7.5],
    ['2026-11-19', -13.5],
    ['2026-11-20', -10.2],
  ];

  test('the days within three degrees of the day judged, itself included', () => {
    expect([...(likeWeatherDays(outdoor, '2026-11-20') ?? [])]).toEqual(['2026-11-17', '2026-11-18', '2026-11-20']);
  });

  test('none when the day has no outdoor mean', () => {
    expect(likeWeatherDays(outdoor, '2026-11-21')).toBeNull();
  });
});

describe('dailyMeans', () => {
  test('each row with a mean, keyed by its noon', () => {
    const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
    const start = Date.UTC(2026, 10, 19);
    const stats = {
      t: [
        {start, end: start + 864e5, mean: -4},
        {start: start + 864e5, end: start + 2 * 864e5, mean: null},
      ],
    };
    expect(dailyMeans(stats, 't', isoDay)).toEqual([['2026-11-19', -4]]);
    expect(dailyMeans(stats, null, isoDay)).toEqual([]);
  });
});

describe('the daily windows', () => {
  const NOW = Date.UTC(2026, 10, 21, 9, 37);
  const config = {
    entities: {outT: 'sensor.outdoor'},
    rooms: [{temp: 'sensor.kitchen'}, {temp: null}],
  } as unknown as ResolvedConfig;

  test('the outdoor and room temperatures, daily means for 33 days from the top of the hour', () => {
    const start = new Date(Date.UTC(2026, 10, 21, 9) - 33 * 864e5);
    expect(outdoorDailyWindow(NOW, config)).toEqual({start, period: 'day', ids: ['sensor.outdoor'], types: ['mean']});
    expect(roomTemperatureWindow(NOW, config)).toEqual({
      start,
      period: 'day',
      ids: ['sensor.kitchen', null],
      types: ['mean'],
    });
  });
});
