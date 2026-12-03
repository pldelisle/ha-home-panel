// The Review's year as a document (spec 45, Review 12): what to ask the recorder for a year (`yearReads`) and what its replies make (`reviewYear`), the same document a month is (model.ts) so that every card
// words a year as it words a month: the electricity, the costs and the uses from the days' rows of this year and of the same days last year, the twelve months of the strip each beside last year's, and the
// comparisons. A year that runs is read to the end of yesterday, so a day is always whole, and is compared with as many days of last year.
// Pattern: a pure builder over the replies of the reads (Bernhardt, functional core), as model.ts; Review 5's `reviewEnergy` reads the days as it reads the hours (`slot: 'day'`), so a year and a month
// are one computation. A day's rows say nothing of an hour: the year has no base load, no hours of the day and no peak hour.
// Must not: call Home Assistant or the cache, read the clock or the zone (both are passed in), word anything a person reads, or import another feature or the shell (ADR 0017).
import {HOUR_MS} from '../../core/figures.ts';
import {startOfDay} from '../../core/i18n/format.ts';
import {
  compare,
  monthKey,
  monthsOf,
  periodKey,
  periodWindow,
  reviewEnergy,
  sameLastYear,
  type PeriodWindow,
  type ReviewPeriod,
  type ReviewSources,
} from './core.ts';
import {
  firstMonthOf,
  hourIds,
  monthlyGas,
  monthlyUsed,
  monthsRead,
  periodTypes,
  whole,
  type MonthDeps,
  type MonthReads,
  type MonthReplies,
  type ReviewMonth,
  type StatisticsRead,
  type StripBar,
} from './model.ts';

/** A year of the Review: twelve months from `startMonth` of `startYear`. */
export type YearPeriod = ReviewPeriod & {kind: 'year'};

type Zone = MonthDeps['zone'];

/** The year's window as days: each day's start a slot; while the year runs, its days to the end of yesterday. */
export function yearWindow(period: YearPeriod, zone: Zone, now: number): PeriodWindow {
  const full = periodWindow(period, zone, now);
  const today = zone.isoDay(now);
  const days = full.sofar ? full.days.filter(day => day < today) : full.days;
  const end = !full.sofar ? full.end : days.length ? startOfDay(today, zone) : full.start;
  return {start: full.start, end, hours: days.map(day => startOfDay(day, zone)), days, sofar: full.sofar};
}

/** The same days a year earlier: the whole year, or as many of its first days as the year on screen has had. */
export function yearLastYearWindow(period: YearPeriod, window: PeriodWindow, zone: Zone, now: number): PeriodWindow {
  const full = periodWindow(sameLastYear(period), zone, now);
  const days = full.days.slice(0, window.days.length);
  const end = days.length < full.days.length ? startOfDay(full.days[days.length], zone) : full.end;
  return {start: full.start, end, hours: days.map(day => startOfDay(day, zone)), days, sofar: window.sofar};
}

/** The reads of a year: its days from the day before it, the same days last year, and the meters' months from 2000. */
export function yearReads(sources: ReviewSources, period: YearPeriod, zone: Zone, now: number): MonthReads {
  const window = yearWindow(period, zone, now);
  const ids = hourIds(sources);
  const days = (w: PeriodWindow): StatisticsRead => ({
    ids,
    period: 'day',
    // the row of the day before gives the first day its starting sum
    start: startOfDay(zone.isoDay(w.start - 12 * HOUR_MS), zone),
    end: w.end,
    types: periodTypes(sources),
  });
  return {
    hourly: days(window),
    lastYear: days(yearLastYearWindow(period, window, zone, now)),
    monthly: monthsRead(sources),
  };
}

/** The year's review from the replies of its reads (`yearReads`): the electricity, last year's same days, the twelve months beside last year's, and the comparisons. */
export function reviewYear(
  sources: ReviewSources,
  period: YearPeriod,
  replies: MonthReplies,
  {config, zone, now}: MonthDeps,
): ReviewMonth | null {
  if (sources.origin === null) return null;
  const window = yearWindow(period, zone, now);
  const settings = {maxHourKwh: config.review.maxHourKwh, tariff: config.review.tariff};
  const energy = reviewEnergy({sources, window, reply: replies.hourly, config: settings, zone, slot: 'day'});
  const lastRead = reviewEnergy({
    sources,
    window: yearLastYearWindow(period, window, zone, now),
    reply: replies.lastYear,
    config: settings,
    zone,
    slot: 'day',
  });
  const lastYear = whole(lastRead) ? lastRead : null;
  const months = monthlyUsed(sources, replies.monthly, zone);
  const strip: StripBar[] = monthsOf(period).map(at => ({
    key: monthKey(at.year, at.month),
    ...at,
    value: months.get(monthKey(at.year, at.month)) ?? null,
    current: true,
    before: months.get(monthKey(at.year - 1, at.month)) ?? null,
  }));
  return {
    period,
    key: periodKey(period),
    window: {start: window.start, end: window.end, sofar: window.sofar, days: window.days},
    origin: sources.origin,
    energy,
    lastYear,
    strip,
    // a year is compared with last year's same days only: there is no average of years
    compare: {
      used: compare(energy.used, lastYear?.used ?? null, [], 'amount'),
      imported: compare(energy.imported, lastYear?.imported ?? null, [], 'amount'),
      baseLoad: compare(null, null, [], 'amount'),
    },
    firstMonth: firstMonthOf(sources, replies.monthly, zone),
    utilities: {lastYear: lastRead.utilities, gasMonths: monthlyGas(sources, replies.monthly, zone)},
  };
}
