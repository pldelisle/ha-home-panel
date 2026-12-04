// evaluateSeries: literal statistics rows in, the answer a chart draws out: the points, the low, the high, the mean and how much of the
// period the recorder had rows for. evaluateMoments: state history (a binary sensor) or statistics rows (a measure) in, the spans that meet
// a test out, with their count and total. No model, no clock, no house.
import {describe, expect, test} from 'vitest';
import type {HistoryPoint, StatisticRow} from '../../../../src/core/ha.ts';
import {
  evaluateCompare,
  evaluateMoments,
  evaluateSeries,
  evaluateTotal,
  type CompareAnswer,
  type TotalAnswer,
} from '../../../../src/features/ask/evaluate.ts';
import {createFormatters} from '../../../../src/core/i18n/format.ts';
import {englishLocale} from '../../../../src/core/i18n/locale.ts';
import type {PeriodWindow} from '../../../../src/features/ask/period.ts';

const HOUR = 36e5;
const at = (hour: number, minute = 0) => Date.UTC(2026, 10, 17, hour, minute);

/** One hourly bucket starting at `hour`. */
const row = (hour: number, mean: number | null, min?: number | null, max?: number | null): StatisticRow => ({
  start: at(hour),
  end: at(hour) + HOUR,
  mean,
  min,
  max,
});

/** An hourly window from `from` to `to` o'clock (the end may be mid-hour for a period that includes now). */
const hourly = (from: number, to: number, minute = 0): PeriodWindow => ({
  start: new Date(at(from)),
  end: new Date(at(to, minute)),
  statistic: 'hour',
});

describe('a period the recorder covers', () => {
  const rows = [row(10, 20, 19.5, 20.5), row(11, 21, 20.5, 21.5), row(12, 22, 21.5, 23), row(13, 21, 20, 22)];

  test('gives the points, the low and the high of the buckets, the mean of their means', () => {
    expect(evaluateSeries(rows, hourly(10, 14))).toEqual({
      kind: 'series',
      points: [
        {at: at(10), value: 20},
        {at: at(11), value: 21},
        {at: at(12), value: 22},
        {at: at(13), value: 21},
      ],
      low: 19.5,
      high: 23,
      mean: 21,
      coverage: 1,
      from: at(10),
    });
  });

  test('takes the low and the high from the means when a bucket has no extremes', () => {
    const answer = evaluateSeries([row(10, 18), row(11, 24), row(12, 20, 15, null)], hourly(10, 13));
    expect(answer).toMatchObject({kind: 'series', low: 15, high: 24});
  });

  test('puts the points in time order whatever order the rows came in', () => {
    const answer = evaluateSeries([...rows].reverse(), hourly(10, 14));
    expect(answer.kind === 'series' && answer.points.map(point => point.at)).toEqual([at(10), at(11), at(12), at(13)]);
  });

  test('leaves out the rows outside the window, the ones before it and the one that starts at its end', () => {
    const answer = evaluateSeries([row(9, 5, 5, 5), ...rows, row(14, 90, 90, 90)], hourly(10, 14));
    expect(answer).toMatchObject({kind: 'series', low: 19.5, high: 23, coverage: 1, from: at(10)});
  });
});

describe('coverage', () => {
  test('is the share of the period the recorder had rows for, and the answer says where the history starts', () => {
    expect(evaluateSeries([row(12, 22), row(13, 21)], hourly(10, 14))).toMatchObject({coverage: 0.5, from: at(12)});
  });

  test('counts a gap in the middle, and a bucket with no value is a gap', () => {
    const answer = evaluateSeries([row(10, 20), row(11, null), row(12, 22), row(13, 21)], hourly(10, 14));
    expect(answer).toMatchObject({coverage: 0.75});
    expect(answer.kind === 'series' && answer.points).toHaveLength(3);
  });

  test('does not count the bucket still running as missing, for a period that ends now', () => {
    expect(evaluateSeries([row(10, 20), row(11, 21), row(12, 22)], hourly(10, 13, 30))).toMatchObject({coverage: 1});
  });

  test('never passes the whole, and a window shorter than a bucket holding a row is covered', () => {
    const extra = [row(10, 20), row(10, 20), row(11, 21)];
    expect(evaluateSeries(extra, hourly(10, 11))).toMatchObject({coverage: 1});
    expect(evaluateSeries([row(10, 20)], hourly(10, 10, 20))).toMatchObject({coverage: 1});
  });

  test('is sized by the statistic: a day bucket and a 5-minute bucket', () => {
    const day = {start: new Date(at(0)), end: new Date(at(0) + 4 * 24 * HOUR), statistic: 'day'} as const;
    const days = [0, 1].map(i => ({start: at(0) + i * 24 * HOUR, end: at(0) + (i + 1) * 24 * HOUR, mean: 10}));
    expect(evaluateSeries(days, day)).toMatchObject({coverage: 0.5});
    const minutes = {start: new Date(at(10)), end: new Date(at(10, 20)), statistic: '5minute'} as const;
    const fives = [0, 5].map(m => ({start: at(10, m), end: at(10, m + 5), mean: 10}));
    expect(evaluateSeries(fives, minutes)).toMatchObject({coverage: 0.5});
  });
});

describe('no rows', () => {
  test('is the result empty, which is not an answer of zero', () => {
    expect(evaluateSeries([], hourly(10, 14))).toEqual({kind: 'empty'});
  });

  test('so are rows that all have no value, or that all lie outside the window', () => {
    expect(evaluateSeries([row(10, null), row(11, null)], hourly(10, 14))).toEqual({kind: 'empty'});
    expect(evaluateSeries([row(8, 20), row(14, 21)], hourly(10, 14))).toEqual({kind: 'empty'});
  });
});

const MIN = 6e4;
/** A state of a binary sensor from `time` on, as the recorder's history gives it. */
const point = (time: number, state: string): HistoryPoint => ({state, lastUpdated: time, lastChanged: time});
const history = (...points: HistoryPoint[]) => ({history: points});
const on = {test: {on: true}, longerThanMin: null};
const off = {test: {on: false}, longerThanMin: null};
/** A window of the 17th, 10:00 to 22:00, which ended before `later` (a calendar period that is over). */
const day = hourly(10, 22);
const LATER = at(23);

describe('moments of a binary sensor: the spans of state history', () => {
  test('lists each span in time order with the count and the total, whatever order the points came in', () => {
    const answer = evaluateMoments(
      history(point(at(15), 'off'), point(at(10, 30), 'off'), point(at(14), 'on'), point(at(10, 10), 'on')),
      on,
      day,
      LATER,
    );
    expect(answer).toEqual({
      kind: 'moments',
      spans: [
        {start: at(10, 10), end: at(10, 30), ongoing: false},
        {start: at(14), end: at(15), ongoing: false},
      ],
      count: 2,
      totalMs: 20 * MIN + 60 * MIN,
      coverage: 710 / 720,
      from: at(10, 10),
    });
  });

  test('a span that began before the period starts at the period start, the first point being the state then, not a change', () => {
    const answer = evaluateMoments(history(point(at(8), 'on'), point(at(11), 'off')), on, day, LATER);
    expect(answer).toMatchObject({spans: [{start: at(10), end: at(11), ongoing: false}], coverage: 1});
  });

  test('a span that is open at the period end is cut there, and is "still" only when the period reaches now', () => {
    const points = history(point(at(9), 'off'), point(at(21, 30), 'on'));
    expect(evaluateMoments(points, on, day, LATER)).toMatchObject({
      spans: [{start: at(21, 30), end: at(22), ongoing: false}],
      totalMs: 30 * MIN,
    });
    expect(evaluateMoments(points, on, day, at(22))).toMatchObject({
      spans: [{start: at(21, 30), end: at(22), ongoing: true}],
    });
  });

  test('a point at the end of the window or after it changes nothing, and the same state twice is one span', () => {
    const answer = evaluateMoments(
      history(
        point(at(11), 'on'),
        point(at(12), 'on'),
        point(at(13), 'off'),
        point(at(22), 'on'),
        point(at(23), 'off'),
      ),
      on,
      day,
      LATER,
    );
    expect(answer).toMatchObject({spans: [{start: at(11), end: at(13)}], count: 1});
  });

  test('an unavailable or unknown gap ends a span and is not counted, in either test', () => {
    const points = history(
      point(at(10), 'on'),
      point(at(11), 'unavailable'),
      point(at(12), 'on'),
      point(at(13), 'unknown'),
      point(at(14), 'off'),
      point(at(16), 'unavailable'),
      point(at(17), 'off'),
    );
    expect(evaluateMoments(points, on, day, LATER)).toMatchObject({
      spans: [
        {start: at(10), end: at(11)},
        {start: at(12), end: at(13)},
      ],
      totalMs: 2 * HOUR,
    });
    expect(evaluateMoments(points, off, day, LATER)).toMatchObject({
      spans: [
        {start: at(14), end: at(16)},
        {start: at(17), end: at(22)},
      ],
      totalMs: 7 * HOUR,
    });
  });

  test('home is on and every other state of a person, a zone included, is away; the gap is neither', () => {
    const points = history(
      point(at(10), 'home'),
      point(at(12), 'not_home'),
      point(at(14), 'office'),
      point(at(16), 'unavailable'),
      point(at(18), 'home'),
    );
    expect(evaluateMoments(points, on, day, LATER)).toMatchObject({count: 2, totalMs: 6 * HOUR});
    expect(evaluateMoments(points, off, day, LATER)).toMatchObject({
      spans: [{start: at(12), end: at(16)}],
      count: 1,
    });
  });

  test('a span must last at least the minimum, and exactly the minimum is kept', () => {
    const points = history(
      point(at(10), 'on'),
      point(at(10, 10), 'off'),
      point(at(11), 'on'),
      point(at(11, 9), 'off'),
      point(at(12), 'on'),
      point(at(12, 30), 'off'),
    );
    const longer = (longerThanMin: number | null) =>
      evaluateMoments(points, {test: {on: true}, longerThanMin}, day, LATER);
    expect(longer(null)).toMatchObject({count: 3});
    expect(longer(10)).toMatchObject({count: 2, totalMs: 40 * MIN});
    expect(longer(10.5)).toMatchObject({count: 1, totalMs: 30 * MIN});
    expect(longer(31)).toMatchObject({count: 0, spans: [], totalMs: 0});
  });

  test('nothing matched is an answer of no moments, with the coverage; no point in the window is empty', () => {
    expect(evaluateMoments(history(point(at(9), 'off')), on, day, LATER)).toEqual({
      kind: 'moments',
      spans: [],
      count: 0,
      totalMs: 0,
      coverage: 1,
      from: at(10),
    });
    expect(evaluateMoments(history(), on, day, LATER)).toEqual({kind: 'empty'});
    expect(evaluateMoments(history(point(at(22), 'on')), on, day, LATER)).toEqual({kind: 'empty'});
  });

  test('coverage is the part of the period from the first point on, and the answer says from when', () => {
    const answer = evaluateMoments(history(point(at(16), 'on'), point(at(18), 'off')), on, day, LATER);
    expect(answer).toMatchObject({coverage: 0.5, from: at(16), count: 1});
  });
});

describe('moments of a measure: the buckets that meet a threshold', () => {
  const means = (...values: (number | null)[]) => ({statistics: values.map((value, i) => row(10 + i, value))});
  const above = (value: number, longerThanMin: number | null = null) => ({test: {above: value}, longerThanMin});
  const below = (value: number) => ({test: {below: value}, longerThanMin: null});

  test('joins the buckets in a row into a span from the first start to the last end, with the count and the total', () => {
    const answer = evaluateMoments(means(20, 23.5, 24, 22, 22, 25, 21), above(23), day, LATER);
    expect(answer).toEqual({
      kind: 'moments',
      spans: [
        {start: at(11), end: at(13), ongoing: false},
        {start: at(15), end: at(16), ongoing: false},
      ],
      count: 2,
      totalMs: 3 * HOUR,
      coverage: 7 / 12,
      from: at(10),
    });
  });

  test('a threshold exactly met counts, above and below', () => {
    expect(evaluateMoments(means(22.9, 23, 23.1), above(23), day, LATER)).toMatchObject({
      spans: [{start: at(11), end: at(13)}],
    });
    expect(evaluateMoments(means(22.9, 23, 23.1), below(23), day, LATER)).toMatchObject({
      spans: [{start: at(10), end: at(12)}],
    });
  });

  test('a bucket with no value, and a bucket the recorder has no row for, each end a span', () => {
    const rows = [row(10, 24), row(11, null), row(12, 24), row(14, 24), row(15, 24)];
    expect(evaluateMoments({statistics: rows}, above(23), day, LATER)).toMatchObject({
      spans: [
        {start: at(10), end: at(11)},
        {start: at(12), end: at(13)},
        {start: at(14), end: at(16)},
      ],
      count: 3,
    });
  });

  test('a span that reaches the end of a window that ends now is still going, and is cut at now, not at its bucket end', () => {
    const window = hourly(10, 12, 20);
    const answer = evaluateMoments(means(20, 24, 25), above(23), window, at(12, 20));
    expect(answer).toMatchObject({spans: [{start: at(11), end: at(12, 20), ongoing: true}], totalMs: 80 * MIN});
    expect(evaluateMoments(means(20, 24, 25), above(23), window, at(13))).toMatchObject({
      spans: [{start: at(11), end: at(12, 20), ongoing: false}],
    });
  });

  test('a run that includes the newest bucket the recorder wrote is still going when the window ends now, even though that bucket closed before now', () => {
    // the recorder wrote hours up to 11:00 (it closed at 12:00); now is 12:20, the window's end
    const window = hourly(10, 12, 20);
    expect(evaluateMoments(means(20, 24), above(23), window, at(12, 20))).toMatchObject({
      spans: [{start: at(11), end: at(12, 20), ongoing: true}],
      totalMs: 80 * MIN,
    });
    // a run that does not include the newest bucket ends with its own bucket, and so does a newest bucket that does not meet the test
    expect(evaluateMoments(means(24, 20), above(23), window, at(12, 20))).toMatchObject({
      spans: [{start: at(10), end: at(11), ongoing: false}],
    });
    expect(evaluateMoments(means(20, 20), above(23), window, at(12, 20))).toMatchObject({count: 0});
    // a window that ended before now has no "newest": the span ends with its bucket
    expect(evaluateMoments(means(20, 24), above(23), window, at(13))).toMatchObject({
      spans: [{start: at(11), end: at(12), ongoing: false}],
    });
  });

  test('a bucket outside the window is left out, and the minimum length keeps the spans that last it', () => {
    const rows = [row(9, 30), row(10, 24), row(11, 20), row(12, 24), row(13, 24), row(22, 30)];
    expect(evaluateMoments({statistics: rows}, above(23), day, LATER)).toMatchObject({count: 2});
    expect(evaluateMoments({statistics: rows}, above(23, 120), day, LATER)).toMatchObject({
      spans: [{start: at(12), end: at(14)}],
      count: 1,
      totalMs: 2 * HOUR,
    });
  });

  test('no row with a value is empty; rows none of which meet the test are an answer of no moments', () => {
    expect(evaluateMoments({statistics: []}, above(23), day, LATER)).toEqual({kind: 'empty'});
    expect(evaluateMoments(means(null, null), above(23), day, LATER)).toEqual({kind: 'empty'});
    expect(evaluateMoments(means(20, 21), above(23), day, LATER)).toMatchObject({kind: 'moments', count: 0, spans: []});
  });

  test('a test that does not go with the data it was given has nothing to say', () => {
    expect(evaluateMoments(means(20, 24), on, day, LATER)).toEqual({kind: 'empty'});
    expect(evaluateMoments(history(point(at(10), 'on')), above(23), day, LATER)).toEqual({kind: 'empty'});
    expect(evaluateMoments(history(point(at(10), 'on')), off, day, LATER)).toMatchObject({count: 0});
  });
});

describe('evaluateTotal', () => {
  const DAY = 864e5;
  const utc = createFormatters(englishLocale('UTC'));
  const day = (n: number) => Date.UTC(2026, 10, 9 + n); // n = 0 is Monday 9 November
  /** One daily bucket of a meter: its `change` is what the meter grew by that day. */
  const daily = (n: number, change: number | null): StatisticRow => ({
    start: day(n),
    end: day(n) + DAY,
    change,
    sum: 1000 + n,
  });
  /** A daily window from Monday to `end`. */
  const week = (end: number): PeriodWindow => ({start: new Date(day(0)), end: new Date(end), statistic: 'day'});
  const total = (rows: StatisticRow[], window: PeriodWindow) => evaluateTotal(rows, window, utc);
  const answer = (rows: StatisticRow[], window: PeriodWindow) => total(rows, window) as TotalAnswer;

  test('adds the changes of the days and gives a bar for each, in time order, in kWh', () => {
    expect(total([daily(2, 3), daily(0, 5), daily(1, 4)], week(day(3)))).toEqual({
      kind: 'total',
      total: 12,
      unit: 'kWh',
      bucket: 'day',
      bars: [
        {at: day(0), value: 5, partial: false},
        {at: day(1), value: 4, partial: false},
        {at: day(2), value: 3, partial: false},
      ],
      coverage: 1,
      from: day(0),
    });
  });

  test('takes a meter reset inside the period as the recorder gives it: a change, never a difference of two sums', () => {
    // the meter fell back to 0 on Tuesday: the sums go 1000, 0.4, 3.5, which subtract to a negative, the changes do not
    const rows = [daily(0, 5), {...daily(1, 0.4), sum: 0.4}, {...daily(2, 3.1), sum: 3.5}];
    expect(answer(rows, week(day(3))).total).toBeCloseTo(8.5, 9);
  });

  test('the last bar of a period that includes today is partial and kept, the others are whole', () => {
    const result = answer([daily(0, 5), daily(1, 4), daily(2, 1.5)], week(day(2) + 14 * 36e5));
    expect(result).toMatchObject({total: 10.5, coverage: 1});
    expect(result.bars.map(bar => bar.partial)).toEqual([false, false, true]);
  });

  test('a day with no row is a slot with no value, not a zero and not a bar left out: the coverage says so and the history starts where the rows do', () => {
    const result = answer([daily(1, 4), daily(2, 3)], week(day(4)));
    expect(result).toMatchObject({total: 7, from: day(1)});
    expect(result.coverage).toBeCloseTo(0.5, 9);
    // the days after the last row are missing too; the days before the first are not drawn
    expect(result.bars).toEqual([
      {at: day(1), value: 4, partial: false},
      {at: day(2), value: 3, partial: false},
      {at: day(3), value: null, partial: false},
    ]);
    // a gap inside the history, with a partial day at its end that is not a missing one
    const gap = answer([daily(0, 5), daily(2, 3), daily(3, 1)], week(day(3) + 6 * 36e5));
    expect(gap.coverage).toBeCloseTo(2 / 3, 9);
    expect(gap.bars.map(bar => bar.value)).toEqual([5, null, 3, 1]);
    expect(gap.bars[1].at).toBe(day(1));
  });

  test('a bucket with no change is a missing one; a row outside the window is not read', () => {
    const result = answer([daily(-1, 9), daily(0, null), daily(1, 4), daily(5, 7)], week(day(3)));
    expect(result.total).toBe(4);
    expect(result.bars.map(bar => [bar.at, bar.value])).toEqual([
      [day(1), 4],
      [day(2), null],
    ]);
  });

  test('a zero total is an answer: the meter was read and did not move', () => {
    expect(total([daily(0, 0), daily(1, 0)], week(day(2)))).toMatchObject({
      kind: 'total',
      total: 0,
      bars: [{value: 0}, {value: 0}],
    });
  });

  test('no row at all is empty, which is not a zero', () => {
    expect(total([], week(day(3)))).toEqual({kind: 'empty'});
    expect(total([daily(7, 3), daily(0, null)], week(day(3)))).toEqual({kind: 'empty'});
  });

  describe('a week with a 23-hour day', () => {
    // Toronto, the week of 2 March 2026: the clocks went forward on the Sunday, so the week is 167 hours and the 7 days of it are not 6.96 of 24 hours
    const toronto = createFormatters(englishLocale('America/Toronto'));
    const midnight = (d: number) => Date.UTC(2026, 2, d, d >= 9 ? 4 : 5);
    const local = (d: number, change: number): StatisticRow => ({
      start: midnight(d),
      end: midnight(d + 1),
      change,
    });
    const window: PeriodWindow = {start: new Date(midnight(2)), end: new Date(midnight(9)), statistic: 'day'};

    test('counts the seven days of it, so six rows are six of seven and the missing day keeps its place', () => {
      const rows = [2, 3, 4, 6, 7, 8].map(d => local(d, 1));
      const result = evaluateTotal(rows, window, toronto) as TotalAnswer;
      expect(result.coverage).toBeCloseTo(6 / 7, 9);
      expect(result.bars.map(bar => bar.value)).toEqual([1, 1, 1, null, 1, 1, 1]);
      expect(result.bars[3].at).toBe(midnight(5));
      expect(evaluateTotal([...rows, local(5, 1)], window, toronto)).toMatchObject({coverage: 1});
    });
  });

  test('an hourly window bars each hour, and the hour that is still running has no row to miss', () => {
    const hours = (n: number): StatisticRow[] =>
      Array.from({length: n}, (_, i) => ({start: at(i), end: at(i + 1), change: 0.5}));
    const window: PeriodWindow = {start: new Date(at(0)), end: new Date(at(6, 30)), statistic: 'hour'};
    expect(total(hours(6), window)).toMatchObject({kind: 'total', total: 3, bucket: 'hour', coverage: 1});
    // the seventh hour ends after the window: if the recorder has written it, it is a partial bar
    const running = answer(hours(7), window);
    expect(running.bars[6].partial).toBe(true);
    expect(running.coverage).toBe(1);
    // an hour the recorder skipped is a gap of the time axis, and counts against the coverage
    expect(answer([...hours(2), ...hours(5).slice(3)], window).coverage).toBeCloseTo(4 / 6, 9);
  });
});

describe('evaluateCompare (spec 36): two windows of literal rows in, a comparison out', () => {
  const DAY = 864e5;
  const utc = createFormatters(englishLocale('UTC'));
  const day = (n: number, hour = 0) => Date.UTC(2026, 10, 9 + n, hour); // n = 0 is Monday 9 November
  /** A daily bucket of a measure: its mean, and its extremes a degree either side. */
  const mean = (n: number, value: number): StatisticRow => ({
    start: day(n),
    end: day(n) + DAY,
    mean: value,
    min: value - 1,
    max: value + 1,
  });
  /** A daily bucket of a meter: what it grew by that day. */
  const change = (n: number, value: number): StatisticRow => ({start: day(n), end: day(n) + DAY, change: value});
  const days = (from: number, to: number): PeriodWindow => ({
    start: new Date(day(from)),
    end: new Date(day(to)),
    statistic: 'day',
  });
  // this week is Monday 9 to Monday 16; the week before, 2 to 9
  const week = days(0, 7);
  const before = days(-7, 0);
  const previous = (kind: 'measure' | 'meter', rows: StatisticRow[], otherRows: StatisticRow[]) =>
    evaluateCompare({against: 'previous', kind, window: week, rows, other: before, otherRows, fmt: utc});
  const seven = (from: number, value: (i: number) => number, make: typeof mean) =>
    Array.from({length: 7}, (_, i) => make(from + i, value(i)));

  describe('against the period before', () => {
    test("a measure: the means, the extremes, the difference, and the period before moved onto the week's own axis", () => {
      const result = previous(
        'measure',
        seven(0, () => 20, mean),
        seven(-7, () => 19.5, mean),
      ) as CompareAnswer;
      expect(result).toMatchObject({
        kind: 'compare',
        against: 'previous',
        figure: 'mean',
        low: 19,
        high: 21,
        value: 20,
        other: 19.5,
        verdict: 'higher',
        band: null,
        perDay: null,
        coverage: 1,
        otherCoverage: 1,
      });
      expect(result.delta).toBe(0.5);
      expect(result.otherPoints.map(point => point.at)).toEqual(result.points.map(point => point.at));
    });

    test('a meter: the totals, the difference and the ratio', () => {
      const result = previous(
        'meter',
        seven(0, () => 5, change),
        seven(-7, () => 4, change),
      ) as CompareAnswer;
      expect(result).toMatchObject({figure: 'total', low: null, high: null, value: 35, other: 28, delta: 7});
      expect(result.ratio).toBeCloseTo(0.25, 9);
      expect(result.verdict).toBe('higher');
    });

    test('lower is lower, and a difference that rounds to nothing at one decimal is the same', () => {
      expect(
        previous(
          'measure',
          seven(0, () => 19, mean),
          seven(-7, () => 20, mean),
        ),
      ).toMatchObject({
        verdict: 'lower',
        delta: -1,
      });
      expect(
        previous(
          'measure',
          seven(0, () => 20.04, mean),
          seven(-7, () => 20, mean),
        ),
      ).toMatchObject({
        verdict: 'same',
      });
      expect(
        previous(
          'measure',
          seven(0, () => 20.06, mean),
          seven(-7, () => 20, mean),
        ),
      ).toMatchObject({
        verdict: 'higher',
      });
    });

    test('a period before that used nothing has no ratio, only a difference', () => {
      expect(
        previous(
          'meter',
          seven(0, () => 2, change),
          seven(-7, () => 0, change),
        ),
      ).toMatchObject({
        other: 0,
        ratio: null,
        delta: 14,
      });
    });

    test('partial coverage on each side is said for each side', () => {
      const result = previous('measure', seven(0, () => 20, mean).slice(3), seven(-7, () => 19, mean).slice(5));
      expect(result).toMatchObject({coverage: 4 / 7, otherCoverage: 2 / 7, from: day(3)});
    });

    test("a meter's day with no row is a gap, not a point of 0", () => {
      const rows = [change(0, 5), change(2, 5)];
      const result = previous(
        'meter',
        rows,
        seven(-7, () => 1, change),
      ) as CompareAnswer;
      expect(result.points.map(point => point.at)).toEqual([day(0), day(2)]);
      expect(result).toMatchObject({value: 10, other: 7});
    });

    test('no rows for the period before: the first sentence only, with no verdict', () => {
      expect(
        previous(
          'measure',
          seven(0, () => 20, mean),
          [],
        ),
      ).toMatchObject({
        other: null,
        delta: null,
        ratio: null,
        verdict: 'unknown',
        otherPoints: [],
        otherCoverage: null,
      });
    });

    test('no rows for the period at all is empty, as for the other forms', () => {
      expect(
        previous(
          'measure',
          [],
          seven(-7, () => 19, mean),
        ),
      ).toEqual({kind: 'empty'});
      expect(
        previous(
          'meter',
          [],
          seven(-7, () => 4, change),
        ),
      ).toEqual({kind: 'empty'});
    });
  });

  describe('against what is usual', () => {
    // the 28 days before Monday 9 November, one row a day
    const month = days(-28, 0);
    const usual = (
      kind: 'measure' | 'meter',
      rows: StatisticRow[],
      otherRows: StatisticRow[],
      window = week,
      dayCut: number | null = null,
    ) => evaluateCompare({against: 'usual', kind, window, rows, other: month, otherRows, fmt: utc, dayCut});
    // 1 to 28: the band is the 3rd and the 26th
    const ramp = (make: typeof mean) => Array.from({length: 28}, (_, i) => make(-28 + i, i + 1));

    test('a measure: its mean placed against the band of the 28 daily means', () => {
      expect(
        usual(
          'measure',
          seven(0, () => 20, mean),
          ramp(mean),
        ),
      ).toMatchObject({
        against: 'usual',
        perDay: 20,
        band: {low: 3, high: 26},
        verdict: 'usual',
        other: null,
        delta: null,
        otherPoints: [],
        otherCoverage: 1,
      });
      expect(
        usual(
          'measure',
          seven(0, () => 27, mean),
          ramp(mean),
        ),
      ).toMatchObject({verdict: 'above_usual'});
      expect(
        usual(
          'measure',
          seven(0, () => 2, mean),
          ramp(mean),
        ),
      ).toMatchObject({verdict: 'below_usual'});
    });

    test("a meter: its total for one day of the week placed against the band of the 28 days' totals", () => {
      // 7 days of 4 kWh: 4 a day, within 3 to 26
      expect(
        usual(
          'meter',
          seven(0, () => 4, change),
          ramp(change),
        ),
      ).toMatchObject({
        value: 28,
        perDay: 4,
        verdict: 'usual',
      });
    });

    test('a row outside the 28 days, or with no figure, is no day', () => {
      const stray = [mean(-40, 99), {...mean(-27, 0), mean: null}, mean(3, 99)];
      expect(
        usual(
          'measure',
          seven(0, () => 20, mean),
          [...ramp(mean), ...stray],
        ),
      ).toMatchObject({
        band: {low: 3, high: 26},
        otherCoverage: 1,
      });
    });

    test('fewer than fourteen days of history give no band, and the verdict is unknown', () => {
      expect(
        usual(
          'measure',
          seven(0, () => 20, mean),
          ramp(mean).slice(15),
        ),
      ).toMatchObject({
        band: null,
        verdict: 'unknown',
        otherCoverage: 13 / 28,
      });
      expect(
        usual(
          'measure',
          seven(0, () => 20, mean),
          [],
        ),
      ).toMatchObject({verdict: 'unknown', otherCoverage: null});
    });

    test('hourly rows are added up by day, and a day in progress reads each of the 28 days only to the same hour', () => {
      // today, Monday 9, to 9 am: 3 kWh an hour so far; each of the 28 days used 1 kWh an hour before 9 and 5 after
      const hourlyRow = (n: number, hour: number, value: number): StatisticRow => ({
        start: day(n, hour),
        end: day(n, hour) + HOUR,
        change: value,
      });
      const today: PeriodWindow = {start: new Date(day(0)), end: new Date(day(0, 9)), statistic: 'hour'};
      const rows = Array.from({length: 9}, (_, hour) => hourlyRow(0, hour, 3));
      const past = Array.from({length: 28}, (_, i) =>
        Array.from({length: 24}, (__, hour) => hourlyRow(-28 + i, hour, hour < 9 ? 1 : 5)),
      ).flat();
      const hourlyMonth = {...month, statistic: 'hour' as const};
      const cut = evaluateCompare({
        against: 'usual',
        kind: 'meter',
        window: today,
        rows,
        other: hourlyMonth,
        otherRows: past,
        fmt: utc,
        dayCut: 9 * HOUR,
      });
      // 27 kWh this morning against 9 kWh each morning
      expect(cut).toMatchObject({perDay: 27, band: {low: 9, high: 9}, verdict: 'above_usual'});
      const whole = evaluateCompare({
        against: 'usual',
        kind: 'meter',
        window: today,
        rows,
        other: hourlyMonth,
        otherRows: past,
        fmt: utc,
      });
      // read whole, each day used 9 + 75 = 84 kWh, and this morning's 27 is below it
      expect(whole).toMatchObject({band: {low: 84, high: 84}, verdict: 'below_usual'});
    });
  });
});
