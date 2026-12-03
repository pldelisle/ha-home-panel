// The Review's pure core (spec 45, Review 3): periods in a zone across daylight saving, a meter's hours, the comparisons and the degree days.
import {describe, expect, test} from 'vitest';
import {heatingDegreeDays} from '../../../src/features/review/degree-days.ts';
import {compare} from '../../../src/features/review/compare.ts';
import {addHours, hourlyDeltas, meanAsEnergy, total} from '../../../src/features/review/meter.ts';
import {
  addMonths,
  lastCompleteMonth,
  monthKey,
  periodWindow,
  sameLastYear,
  step,
  twelveBefore,
  yearOf,
  type ReviewPeriod,
} from '../../../src/features/review/period.ts';
import type {StatisticRow} from '../../../src/core/ha.ts';

const HOUR = 3_600_000;
const zone = (timeZone: string) => {
  const f = new Intl.DateTimeFormat('en-CA', {timeZone, year: 'numeric', month: '2-digit', day: '2-digit'});
  return {isoDay: (d: number | Date) => f.format(d)};
};
const TORONTO = zone('America/Toronto');
const LATER = Date.parse('2030-01-01T00:00:00Z');
const month = (year: number, m: number): ReviewPeriod => ({kind: 'month', year, month: m});

describe('periodWindow', () => {
  test.each([
    ['March 2026, spring forward', 3, 743, '2026-03-01T05:00:00.000Z'],
    ['November 2026, fall back (30 days)', 11, 721, '2026-11-01T04:00:00.000Z'],
    ['October 2026', 10, 744, '2026-10-01T04:00:00.000Z'],
  ])('%s in Toronto has the right hours and starts at local midnight', (_, m, hours, start) => {
    const w = periodWindow(month(2026, m), TORONTO, LATER);
    expect(w.hours).toHaveLength(hours);
    expect(new Date(w.start).toISOString()).toBe(start);
    expect(w.sofar).toBe(false);
    expect(w.days[0]).toBe(`2026-${String(m).padStart(2, '0')}-01`);
    expect(w.days.at(-1)).toBe(`2026-${String(m).padStart(2, '0')}-${m === 11 ? 30 : 31}`);
  });

  test.each([
    ['Asia/Tokyo', '2026-09-30T15:00:00.000Z'],
    ['Pacific/Honolulu', '2026-10-01T10:00:00.000Z'],
  ])('a month in %s starts at its own midnight', (tz, start) => {
    expect(new Date(periodWindow(month(2026, 10), zone(tz), LATER).start).toISOString()).toBe(start);
  });

  test('a running month ends at the top of the hour and says so far', () => {
    const now = Date.parse('2026-12-14T15:42:00Z');
    const w = periodWindow(month(2026, 12), TORONTO, now);
    expect(w.sofar).toBe(true);
    expect(new Date(w.end).toISOString()).toBe('2026-12-14T15:00:00.000Z');
    expect(w.days.at(-1)).toBe('2026-12-14');
  });

  test('a month that has not started has no hours and no days', () => {
    const w = periodWindow(month(2027, 1), TORONTO, Date.parse('2026-12-14T15:00:00Z'));
    expect(w.hours).toEqual([]);
    expect(w.days).toEqual([]);
  });

  test('a heating season runs from September to the end of August', () => {
    const w = periodWindow({kind: 'year', startYear: 2025, startMonth: 9}, TORONTO, LATER);
    expect(w.days[0]).toBe('2025-09-01');
    expect(w.days.at(-1)).toBe('2026-08-31');
    expect(w.days).toHaveLength(365);
  });
});

describe('moving between periods', () => {
  test('months roll over the year both ways', () => {
    expect(addMonths(2026, 12, 1)).toEqual({year: 2027, month: 1});
    expect(addMonths(2026, 1, -1)).toEqual({year: 2025, month: 12});
    expect(addMonths(2026, 3, -27)).toEqual({year: 2023, month: 12});
  });

  test("the tab opens on the month before now, in the house's zone", () => {
    // 2026-01-01 03:00 UTC is still 31 December in Toronto
    expect(lastCompleteMonth(Date.parse('2026-01-01T03:00:00Z'), TORONTO)).toEqual(month(2025, 11));
    expect(lastCompleteMonth(Date.parse('2026-01-01T06:00:00Z'), TORONTO)).toEqual(month(2025, 12));
  });

  test('step, last year, the twelve months before and the year a month is in', () => {
    expect(step(month(2026, 1), -1)).toEqual(month(2025, 12));
    expect(step({kind: 'year', startYear: 2025, startMonth: 9}, 1)).toEqual({
      kind: 'year',
      startYear: 2026,
      startMonth: 9,
    });
    expect(sameLastYear(month(2026, 10))).toEqual(month(2025, 10));
    expect(sameLastYear({kind: 'year', startYear: 2026, startMonth: 1})).toEqual({
      kind: 'year',
      startYear: 2025,
      startMonth: 1,
    });
    const twelve = twelveBefore({kind: 'month', year: 2026, month: 3});
    expect(twelve[0]).toEqual(month(2025, 3));
    expect(twelve.at(-1)).toEqual(month(2026, 2));
    expect(yearOf(2026, 10, 9)).toEqual({kind: 'year', startYear: 2026, startMonth: 9});
    expect(yearOf(2026, 2, 9)).toEqual({kind: 'year', startYear: 2025, startMonth: 9});
    expect(monthKey(2026, 3)).toBe('2026-03');
  });
});

describe('hourlyDeltas', () => {
  const T0 = Date.parse('2026-10-01T04:00:00Z');
  const hours = [0, 1, 2, 3, 4, 5].map(i => T0 + i * HOUR);
  const rows = (sums: (number | null)[], from = T0 - HOUR): StatisticRow[] =>
    sums.map((sum, i) => ({start: from + i * HOUR, end: from + (i + 1) * HOUR, sum}));

  test('the row before the window starts the first hour', () => {
    const {perHour, glitches, resets} = hourlyDeltas(rows([100, 101, 103, 106, 106.5, 107, 109]), hours, 25);
    expect([...perHour.values()]).toEqual([1, 2, 3, 0.5, 0.5, 2]);
    expect(glitches).toEqual([]);
    expect(resets).toBe(0);
  });

  test('a missing row leaves its hour out and the next hour counts from the last sum', () => {
    const {perHour} = hourlyDeltas(rows([100, 101, null, 104, 105, 106, 107]), hours, 25);
    expect(perHour.has(hours[1])).toBe(false);
    expect(perHour.get(hours[2])).toBe(3);
  });

  test('a reset counts as nothing and the meter is read on from its new sum', () => {
    const {perHour, resets} = hourlyDeltas(rows([100, 101, 102, 0.4, 1.4, 2.4, 3.4]), hours, 25);
    expect(resets).toBe(1);
    expect(perHour.has(hours[2])).toBe(false);
    expect(perHour.get(hours[3])).toBeCloseTo(1);
  });

  test('a jump above the cap is set aside as a glitch; without a cap it counts', () => {
    const sums = [100, 101, 102, 402, 403, 404, 405];
    expect(hourlyDeltas(rows(sums), hours, 25).glitches).toEqual([hours[2]]);
    expect(hourlyDeltas(rows(sums), hours, null).perHour.get(hours[2])).toBe(300);
  });

  test('rows out of order are read in order', () => {
    const r = rows([100, 101, 103]);
    expect([...hourlyDeltas([r[2], r[0], r[1]], hours, 25).perHour.values()]).toEqual([1, 2]);
  });

  test("a power sensor's means are energy per hour; total and addHours add up", () => {
    const power = meanAsEnergy(
      [
        {start: hours[0], end: hours[1], mean: 1.5},
        {start: hours[1], end: hours[2], mean: -0.2},
        {start: hours[2], end: hours[3], mean: null},
      ],
      hours,
    );
    expect(power).toEqual(
      new Map([
        [hours[0], 1.5],
        [hours[1], 0],
      ]),
    );
    expect(total(addHours(power, new Map([[hours[0], 1]])), hours)).toBe(2.5);
  });
});

describe('compare', () => {
  test('last year wins over the twelve months', () => {
    expect(compare(121, 100, [50, 50, 50], 'amount')).toMatchObject({
      against: 'last-year',
      ref: 100,
      direction: 'more',
    });
    expect(compare(121, 100, [], 'amount').share).toBeCloseTo(0.21);
  });

  test('the twelve-month mean needs three known months', () => {
    expect(compare(90, null, [100, null, 110, 90], 'amount')).toMatchObject({
      against: 'twelve-months',
      ref: 100,
      direction: 'less',
    });
    expect(compare(90, null, [100, null, 110], 'amount')).toMatchObject({against: null, direction: null});
  });

  test.each([
    [102.9, 'same'],
    [103.1, 'more'],
    [97.1, 'same'],
    [96.9, 'less'],
  ])('an amount of %d against 100 is %s', (value, direction) => {
    expect(compare(value, 100, [], 'amount').direction).toBe(direction);
  });

  test('a temperature is compared in degrees, not as a share', () => {
    expect(compare(-4.2, -4, [], 'temperature')).toMatchObject({direction: 'same', share: null});
    expect(compare(-4.5, -4, [], 'temperature')).toMatchObject({direction: 'less'});
  });

  test('money earned keeps its sign: earning more is the smaller number', () => {
    expect(compare(-30, -20, [], 'amount')).toMatchObject({direction: 'less', share: -0.5});
  });

  test('against nothing used: any amount is more, nothing is the same', () => {
    expect(compare(5, 0, [], 'amount')).toMatchObject({share: null, direction: 'more'});
    expect(compare(0, 0, [], 'amount')).toMatchObject({share: null, direction: 'same'});
  });

  test('no value, nothing compared', () => {
    expect(compare(null, 100, [], 'amount').against).toBeNull();
  });
});

describe('heatingDegreeDays', () => {
  test('in °C, warm days count nothing and missing days are counted apart', () => {
    expect(heatingDegreeDays([10, 18, 20, null, -2], '°C')).toEqual({degreeDays: 28, missing: 1});
  });

  test('in °F the base is 65', () => {
    expect(heatingDegreeDays([50, 70], '°F')).toEqual({degreeDays: 15, missing: 0});
  });
});
