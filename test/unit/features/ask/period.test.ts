// resolvePeriod: the nine closed words of a plan as a window of the house's calendar. Fixed clocks, in the house's zone, with the
// expected instants written out in UTC (Toronto is UTC-5 in winter and UTC-4 in summer).
import {afterAll, beforeAll, describe, expect, test} from 'vitest';
import {createFormatters} from '../../../../src/core/i18n/format.ts';
import {englishLocale} from '../../../../src/core/i18n/locale.ts';
import {
  momentsWindow,
  PERIODS,
  previousWindow,
  usualWindow,
  resolvePeriod,
  totalWindow,
  weekStartOf,
  type Period,
  type WeekStart,
} from '../../../../src/features/ask/period.ts';

const ZONE = 'America/Toronto';
const MONDAY: WeekStart = 1;
const SUNDAY: WeekStart = 0;

/** The window as ISO instants, so a failure reads as dates. */
const window = (period: Period, now: string, weekStart = MONDAY, zone = ZONE) => {
  const w = resolvePeriod(period, new Date(now), createFormatters(englishLocale(zone)), weekStart);
  return [w.start.toISOString(), w.end.toISOString(), w.statistic];
};

// Wednesday 2 pm in Toronto, after the clocks went back (EST)
const WEDNESDAY = '2026-11-18T19:00:00Z';
const WEDNESDAY_ISO = '2026-11-18T19:00:00.000Z';

describe('the nine periods on a Wednesday afternoon', () => {
  test('today runs from midnight to now, in 5-minute statistics', () => {
    expect(window('today', WEDNESDAY)).toEqual(['2026-11-18T05:00:00.000Z', WEDNESDAY_ISO, '5minute']);
  });

  test('yesterday is the whole of the day before', () => {
    expect(window('yesterday', WEDNESDAY)).toEqual(['2026-11-17T05:00:00.000Z', '2026-11-18T05:00:00.000Z', '5minute']);
  });

  test('the last 24 hours start on the hour, so a repeat in the same hour asks the same question', () => {
    expect(window('last_24h', '2026-11-18T19:30:00Z')).toEqual([
      '2026-11-17T19:00:00.000Z',
      '2026-11-18T19:30:00.000Z',
      '5minute',
    ]);
    expect(window('last_24h', '2026-11-18T19:59:00Z')[0]).toBe('2026-11-17T19:00:00.000Z');
  });

  test('this week and last week begin on the week start, hourly', () => {
    expect(window('this_week', WEDNESDAY, MONDAY)).toEqual(['2026-11-16T05:00:00.000Z', WEDNESDAY_ISO, 'hour']);
    expect(window('last_week', WEDNESDAY, MONDAY)).toEqual([
      '2026-11-09T05:00:00.000Z',
      '2026-11-16T05:00:00.000Z',
      'hour',
    ]);
    expect(window('this_week', WEDNESDAY, SUNDAY)[0]).toBe('2026-11-15T05:00:00.000Z');
    expect(window('last_week', WEDNESDAY, SUNDAY).slice(0, 2)).toEqual([
      '2026-11-08T05:00:00.000Z',
      '2026-11-15T05:00:00.000Z',
    ]);
  });

  test('the last 7 days are seven calendar days, today among them, hourly', () => {
    expect(window('last_7_days', WEDNESDAY)).toEqual(['2026-11-12T05:00:00.000Z', WEDNESDAY_ISO, 'hour']);
  });

  test('this month and last month begin on the first, daily', () => {
    expect(window('this_month', WEDNESDAY)).toEqual(['2026-11-01T04:00:00.000Z', WEDNESDAY_ISO, 'day']);
    expect(window('last_month', WEDNESDAY)).toEqual(['2026-10-01T04:00:00.000Z', '2026-11-01T04:00:00.000Z', 'day']);
  });

  test('the last 30 days are thirty calendar days, today among them, daily', () => {
    expect(window('last_30_days', WEDNESDAY)).toEqual(['2026-10-20T04:00:00.000Z', WEDNESDAY_ISO, 'day']);
  });

  test("the last 365 days are 365 calendar days, today among them, daily (a chart's Year)", () => {
    expect(window('last_365_days', WEDNESDAY)).toEqual(['2025-11-19T05:00:00.000Z', WEDNESDAY_ISO, 'day']);
  });

  test('the table lists the ten words the plan accepts', () => {
    expect(PERIODS).toEqual([
      'today',
      'yesterday',
      'last_24h',
      'this_week',
      'last_week',
      'last_7_days',
      'this_month',
      'last_month',
      'last_30_days',
      'last_365_days',
    ]);
  });
});

describe('the edges of the calendar', () => {
  test('on a Sunday a Monday week started six days ago, and a Sunday week starts today', () => {
    const sunday = '2026-11-22T15:00:00Z'; // 10 am in Toronto
    expect(window('this_week', sunday, MONDAY)[0]).toBe('2026-11-16T05:00:00.000Z');
    expect(window('this_week', sunday, SUNDAY)[0]).toBe('2026-11-22T05:00:00.000Z');
  });

  test('just after midnight is still the new day, and just before is the old one', () => {
    expect(window('today', '2026-11-19T05:01:00Z')[0]).toBe('2026-11-19T05:00:00.000Z');
    expect(window('today', '2026-11-19T04:59:00Z')[0]).toBe('2026-11-18T05:00:00.000Z');
  });

  test('on the last day of a month, last month is the whole one before', () => {
    expect(window('this_month', '2026-03-31T14:00:00Z').slice(0, 2)).toEqual([
      '2026-03-01T05:00:00.000Z',
      '2026-03-31T14:00:00.000Z',
    ]);
    expect(window('last_month', '2026-03-31T14:00:00Z').slice(0, 2)).toEqual([
      '2026-02-01T05:00:00.000Z',
      '2026-03-01T05:00:00.000Z',
    ]);
  });

  test('in January last month is December of the year before', () => {
    expect(window('last_month', '2026-01-15T17:00:00Z').slice(0, 2)).toEqual([
      '2025-12-01T05:00:00.000Z',
      '2026-01-01T05:00:00.000Z',
    ]);
  });

  test('a week can reach back across the new year', () => {
    expect(window('last_week', '2026-01-02T17:00:00Z', MONDAY).slice(0, 2)).toEqual([
      '2025-12-22T05:00:00.000Z',
      '2025-12-29T05:00:00.000Z',
    ]);
  });

  test('the day the clocks go forward is 23 hours, and the one they go back is 25', () => {
    // Sunday 8 March 2026: 2 am becomes 3 am
    expect(window('yesterday', '2026-03-09T19:00:00Z').slice(0, 2)).toEqual([
      '2026-03-08T05:00:00.000Z',
      '2026-03-09T04:00:00.000Z',
    ]);
    // Sunday 1 November 2026: 2 am becomes 1 am
    expect(window('yesterday', '2026-11-02T17:00:00Z').slice(0, 2)).toEqual([
      '2026-11-01T04:00:00.000Z',
      '2026-11-02T05:00:00.000Z',
    ]);
  });

  test('a week that holds the change begins at its own midnight, not 168 hours back', () => {
    // Monday 2 March to Monday 9 March 2026: the clocks went forward on the Sunday between
    expect(window('last_week', '2026-03-12T17:00:00Z', MONDAY).slice(0, 2)).toEqual([
      '2026-03-02T05:00:00.000Z',
      '2026-03-09T04:00:00.000Z',
    ]);
  });

  test('the zone decides what day it is: the same instant is two different days', () => {
    const instant = '2026-11-18T03:00:00Z'; // the 17th in Toronto, the 18th in Paris
    expect(window('today', instant, MONDAY, 'America/Toronto')[0]).toBe('2026-11-17T05:00:00.000Z');
    expect(window('today', instant, MONDAY, 'Europe/Paris')[0]).toBe('2026-11-17T23:00:00.000Z');
  });
});

describe('momentsWindow', () => {
  const fmt = createFormatters(englishLocale(ZONE));
  const of = (period: Period) => momentsWindow(resolvePeriod(period, new Date(WEDNESDAY), fmt, MONDAY));

  test('is never daily: a daily mean hides an afternoon above a threshold, so a month is read by the hour', () => {
    for (const period of ['this_month', 'last_month', 'last_30_days'] as const)
      expect(of(period).statistic, period).toBe('hour');
  });

  test('keeps 5 minutes for a day or less and the hour beyond, and the window itself', () => {
    expect(of('today').statistic).toBe('5minute');
    expect(of('last_24h').statistic).toBe('5minute');
    expect(of('last_week').statistic).toBe('hour');
    const month = resolvePeriod('this_month', new Date(WEDNESDAY), fmt, MONDAY);
    expect(momentsWindow(month)).toEqual({...month, statistic: 'hour'});
  });
});

describe('weekStartOf', () => {
  test.each([
    ['en-CA', 0],
    ['fr-CA', 0],
    ['fr-FR', 1],
    ['de', 1],
  ] as const)('the week of %s begins on day %s', (tag, first) => {
    expect(weekStartOf(tag)).toBe(first);
  });

  describe('where the runtime has no getWeekInfo (Firefox)', () => {
    const proto = Intl.Locale.prototype as unknown as {getWeekInfo?: unknown};
    const original = Object.getOwnPropertyDescriptor(proto, 'getWeekInfo');
    beforeAll(() => Object.defineProperty(proto, 'getWeekInfo', {value: undefined, configurable: true}));
    afterAll(() => original && Object.defineProperty(proto, 'getWeekInfo', original));

    test.each([
      ['en', 0], // English's likely region is the United States
      ['en-CA', 0],
      ['fr-CA', 0],
      ['es-MX', 0],
      ['pt-BR', 0],
      ['ja-JP', 0],
      ['he-IL', 0],
      ['en-US', 0],
      ['fr', 1], // France
      ['fr-FR', 1],
      ['de', 1],
      ['en-GB', 1],
    ] as const)('the week of %s begins on day %s, from its region', (tag, first) => {
      expect(weekStartOf(tag)).toBe(first);
    });
  });

  test('a tag the runtime cannot read begins on Monday', () => {
    expect(weekStartOf('not a tag!')).toBe(1);
  });
});

describe('totalWindow', () => {
  const fmt = createFormatters(englishLocale(ZONE));
  const of = (period: Period, now = WEDNESDAY) =>
    totalWindow(period, resolvePeriod(period, new Date(now), fmt, MONDAY));

  test('is hourly for a period of a day or less, and daily beyond, never in five minutes', () => {
    for (const period of ['today', 'yesterday', 'last_24h'] as const) expect(of(period).statistic, period).toBe('hour');
    for (const period of PERIODS.filter(candidate => !['today', 'yesterday', 'last_24h'].includes(candidate)))
      expect(of(period).statistic, period).toBe('day');
  });

  test('keeps the period start and end, which are the stable instants the cache answers from', () => {
    const week = resolvePeriod('this_week', new Date(WEDNESDAY), fmt, MONDAY);
    expect(totalWindow('this_week', week)).toEqual({...week, statistic: 'day'});
    expect(of('yesterday').start.toISOString()).toBe('2026-11-17T05:00:00.000Z');
  });
});

describe('previousWindow (spec 36): what each period is compared with', () => {
  const fmt = createFormatters(englishLocale(ZONE));
  const before = (period: Period, now = WEDNESDAY, weekStart = MONDAY) => {
    const at = new Date(now);
    const w = previousWindow(period, resolvePeriod(period, at, fmt, weekStart), at, fmt, weekStart);
    return [w.start.toISOString(), w.end.toISOString(), w.statistic];
  };

  test('a period that includes now: the unit before, cut at the same elapsed time to the hour', () => {
    // 2 pm on Wednesday: 14 hours into today, 2 days and 14 hours into the week, 17 days and 15 hours into the month
    expect(before('today')).toEqual(['2026-11-17T05:00:00.000Z', '2026-11-17T19:00:00.000Z', '5minute']);
    expect(before('this_week')).toEqual(['2026-11-09T05:00:00.000Z', '2026-11-11T19:00:00.000Z', 'hour']);
    expect(before('this_month')).toEqual(['2026-10-01T04:00:00.000Z', '2026-10-18T19:00:00.000Z', 'day']);
  });

  test('the elapsed time is cut to the hour: 9:40 is compared with 9:00', () => {
    expect(before('today', '2026-11-18T14:40:00Z').slice(0, 2)).toEqual([
      '2026-11-17T05:00:00.000Z',
      '2026-11-17T14:00:00.000Z',
    ]);
  });

  test('a closed period: the unit before it on the calendar', () => {
    expect(before('yesterday')).toEqual(['2026-11-16T05:00:00.000Z', '2026-11-17T05:00:00.000Z', '5minute']);
    expect(before('last_week')).toEqual(['2026-11-02T05:00:00.000Z', '2026-11-09T05:00:00.000Z', 'hour']);
    expect(before('last_month')).toEqual(['2026-09-01T04:00:00.000Z', '2026-10-01T04:00:00.000Z', 'day']);
    expect(before('last_week', WEDNESDAY, SUNDAY).slice(0, 2)).toEqual([
      '2026-11-01T04:00:00.000Z',
      '2026-11-08T05:00:00.000Z',
    ]);
  });

  test('the last 24 hours: the 24 hours that end where they start', () => {
    expect(before('last_24h')).toEqual(['2026-11-16T19:00:00.000Z', '2026-11-17T19:00:00.000Z', '5minute']);
  });

  test('the last 7, 30 or 365 days: as many days before them, to the same elapsed time, so each day meets its twin', () => {
    // 6 days and 14 hours into the 7 days that began on Thursday 12: from Thursday 5, to the same hour on the 11th
    expect(before('last_7_days')).toEqual(['2026-11-05T05:00:00.000Z', '2026-11-11T19:00:00.000Z', 'hour']);
    expect(before('last_30_days')).toEqual(['2026-09-20T04:00:00.000Z', '2026-10-19T19:00:00.000Z', 'day']);
    expect(before('last_365_days')).toEqual(['2024-11-19T05:00:00.000Z', '2025-11-18T19:00:00.000Z', 'day']);
  });

  test('across the change of the clocks: the 25-hour Sunday is one day, and the day before it is one day', () => {
    // Monday 2 November 2026, 2 pm EST: yesterday is the Sunday the clocks went back, 25 hours long
    expect(before('yesterday', '2026-11-02T19:00:00Z').slice(0, 2)).toEqual([
      '2026-10-31T04:00:00.000Z',
      '2026-11-01T04:00:00.000Z',
    ]);
    // that Sunday at 3 pm EST: 16 hours into the day, against the Saturday's first 16 hours
    expect(before('today', '2026-11-01T20:00:00Z').slice(0, 2)).toEqual([
      '2026-10-31T04:00:00.000Z',
      '2026-10-31T20:00:00.000Z',
    ]);
  });

  test("at a month's end: the month before is its own length, and the same elapsed time never runs past this month's start", () => {
    // 31 March, noon EDT: February has 28 days, so the first 30 days and 11 hours of March reach past it
    expect(before('this_month', '2026-03-31T16:00:00Z').slice(0, 2)).toEqual([
      '2026-02-01T05:00:00.000Z',
      '2026-03-01T05:00:00.000Z',
    ]);
    expect(before('last_month', '2026-03-31T16:00:00Z').slice(0, 2)).toEqual([
      '2026-01-01T05:00:00.000Z',
      '2026-02-01T05:00:00.000Z',
    ]);
  });

  test('every one of the ten periods has a window before it that ends no later than its own start', () => {
    for (const period of PERIODS) {
      const at = new Date(WEDNESDAY);
      const own = resolvePeriod(period, at, fmt, MONDAY);
      const other = previousWindow(period, own, at, fmt, MONDAY);
      expect(other.end.getTime(), period).toBeLessThanOrEqual(own.start.getTime());
      expect(other.start.getTime(), period).toBeLessThan(other.end.getTime());
    }
  });
});

describe('usualWindow (spec 36): the 28 days a usual band is drawn from', () => {
  const fmt = createFormatters(englishLocale(ZONE));
  const usual = (period: Period) => {
    const w = usualWindow(period, resolvePeriod(period, new Date(WEDNESDAY), fmt, MONDAY), fmt);
    return [w.start.toISOString(), w.end.toISOString(), w.statistic];
  };

  test('the 28 calendar days before the start, by the hour for a day or less', () => {
    // 21 October is still on summer time (EDT)
    expect(usual('today')).toEqual(['2026-10-21T04:00:00.000Z', '2026-11-18T05:00:00.000Z', 'hour']);
    expect(usual('yesterday')).toEqual(['2026-10-20T04:00:00.000Z', '2026-11-17T05:00:00.000Z', 'hour']);
  });

  test('by the day for a week', () => {
    expect(usual('this_week')).toEqual(['2026-10-19T04:00:00.000Z', '2026-11-16T05:00:00.000Z', 'day']);
    expect(usual('last_7_days')).toEqual(['2026-10-15T04:00:00.000Z', '2026-11-12T05:00:00.000Z', 'day']);
  });

  test('the last 24 hours start on an hour, and go back 28 days of the clock from it', () => {
    expect(usual('last_24h')).toEqual(['2026-10-20T19:00:00.000Z', '2026-11-17T19:00:00.000Z', 'hour']);
  });
});
