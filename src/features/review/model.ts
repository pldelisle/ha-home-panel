// The Review's month as a document: what to ask the recorder for a month (`monthReads`) and what its replies make (`reviewMonth`): the period, the electricity of Review 5, the same month last year, the
// thirteen months of the strip, the comparisons the cards' sentences and the AI's observations read, and the first month the meter has. Spec 45, "Implementation Decisions" (the model is a document), Review 7.
// Pattern: a pure builder over the replies of the reads (Bernhardt, functional core), so a fixture test builds a month without a browser; the loader asks the reads and hands the replies here, the cards word the document and
// nothing else computes. Plain data like the reference's monthly JSON; the look and the words are the tab's.
// Must not: call Home Assistant or the cache, read the clock or the zone (both are passed in), word anything a person reads, or import another feature or the shell (ADR 0017).
import type {ResolvedConfig} from '../../core/config.ts';
import {HOUR_MS} from '../../core/figures.ts';
import type {StatisticRow} from '../../core/ha.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import {
  addMonths,
  compare,
  monthKey,
  periodWindow,
  reviewEnergy,
  sameLastYear,
  storageIds,
  utilityIds,
  type Comparison,
  type HourlyReply,
  type PeriodWindow,
  type ReviewEnergy,
  type ReviewPeriod,
  type ReviewSources,
  type ReviewUtilities,
} from './core.ts';

/** A month of the Review: a `ReviewPeriod` of kind `month`. */
export type MonthPeriod = ReviewPeriod & {kind: 'month'};

/** The hours to read before a window: the row before its first hour gives that hour its starting sum (Review 3's `hourlyDeltas`). */
export const HOURS_BEFORE = 3;

/** How far back the months' read reaches: the stepper stops at the first month that has a row, and the strips read the months from there. */
export const MONTHS_FROM = Date.UTC(2000, 0, 1);

/** The months a strip draws: the month and the twelve before it. */
export const STRIP_MONTHS = 13;

/** One read of the recorder, in the cache's terms. */
export interface StatisticsRead {
  ids: string[];
  period: 'hour' | 'day' | 'month';
  start: number;
  /** Exclusive; null reads to now. */
  end: number | null;
  types: ('sum' | 'mean' | 'change' | 'min' | 'max')[];
}

/** What a month asks: its hours, the same hours last year, and every month of the meter for the strips and the stepper's first month. */
export interface MonthReads {
  hourly: StatisticsRead;
  lastYear: StatisticsRead;
  monthly: StatisticsRead;
}

/** The recorder's replies to a month's reads. */
export interface MonthReplies {
  hourly: HourlyReply;
  lastYear: HourlyReply;
  monthly: HourlyReply;
}

/** One bar of a strip: a month and what the house used in it, `current` for the period on screen's months; a year's month has last year's same month beside it (`before`). */
export interface StripBar {
  key: string;
  year: number;
  month: number;
  value: number | null;
  current: boolean;
  /** The same month a year earlier, in a year's strip; undefined in a month's. */
  before?: number | null;
}

/** A month's review, or a year's (year.ts: the same document read from the days' rows). Energies are kWh; `null` where the house does not have the figure. */
export interface ReviewMonth {
  period: ReviewPeriod;
  key: string;
  /** The period's window: its start and end, whether it runs ("so far") and its days. */
  window: Pick<PeriodWindow, 'start' | 'end' | 'sofar' | 'days'>;
  origin: Exclude<ReviewSources['origin'], null>;
  energy: ReviewEnergy;
  /** The same month (the same days of it, for a running month) last year, when the meter has it whole. */
  lastYear: ReviewEnergy | null;
  /** The month and the twelve before it, oldest first; a year's twelve months. */
  strip: StripBar[];
  compare: {used: Comparison; imported: Comparison; baseLoad: Comparison};
  /** The first month the meter has a row in, or null when the months' read has none. */
  firstMonth: {year: number; month: number} | null;
  /** The water and the gas of the same days last year (whatever the electricity's meter had then), and the gas each month counted, by `2026-10`, for the gas split's base. */
  utilities: {lastYear: ReviewUtilities; gasMonths: Record<string, number>};
}

/** What the builder needs beside the replies: `review.max_hour_kwh` and `review.tariff`, the zone, and the instant the month was read at. */
export interface MonthDeps {
  config: Pick<ResolvedConfig, 'review'>;
  zone: Pick<Formatters, 'isoDay' | 'dayParts'>;
  now: number;
}

const unique = (ids: readonly (string | null)[]): string[] => [...new Set(ids.filter((id): id is string => !!id))];

/** The statistics the house's electricity is made of: imports, exports, solar and batteries, which the strips and the stepper read by month. */
export function meterIds(sources: ReviewSources): string[] {
  return unique([
    ...sources.imports.map(source => source.stat),
    ...sources.exports.map(source => source.stat),
    ...sources.solar,
    ...sources.batteries.flatMap(battery => [...battery.charge, ...battery.discharge]),
  ]);
}

/** Every statistic a month's hours read: the meters, the prices, the uses, and the batteries' state of charge and the power sensors. */
export function hourIds(sources: ReviewSources): string[] {
  return unique([
    ...meterIds(sources),
    ...sources.imports.map(source => source.cost),
    ...sources.exports.map(source => source.compensation),
    ...sources.uses.flatMap(use => use.stats),
    ...storageIds(sources),
    ...utilityIds(sources),
  ]);
}

/** What a period's rows are read with: the sums and means, and the lows and highs where a battery or a panel has a sensor to read them from. */
export const periodTypes = (sources: ReviewSources): StatisticsRead['types'] =>
  storageIds(sources).length > 0 ? ['sum', 'mean', 'min', 'max'] : ['sum', 'mean'];

/** The same window a year earlier: the whole month, or as many hours of it as the running month has had. */
export function lastYearWindow(
  period: MonthPeriod,
  window: PeriodWindow,
  zone: MonthDeps['zone'],
  now: number,
): PeriodWindow {
  const last = sameLastYear(period);
  const whole = periodWindow(last, zone, now);
  return window.sofar ? periodWindow(last, zone, whole.start + (window.end - window.start)) : whole;
}

/** The reads of a month: its hours from three before it, the same hours last year, and the meters' months from 2000. */
export function monthReads(
  sources: ReviewSources,
  period: MonthPeriod,
  zone: MonthDeps['zone'],
  now: number,
): MonthReads {
  const window = periodWindow(period, zone, now);
  const last = lastYearWindow(period, window, zone, now);
  const ids = hourIds(sources);
  const hours = (w: PeriodWindow): StatisticsRead => ({
    ids,
    period: 'hour',
    start: w.start - HOURS_BEFORE * HOUR_MS,
    end: w.end,
    types: periodTypes(sources),
  });
  return {
    hourly: hours(window),
    lastYear: hours(last),
    monthly: monthsRead(sources),
  };
}

/** Every month of the meters from 2000: the strips' bars and the stepper's first month; and the gas's, whose months with no heating give the gas split its base. */
export const monthsRead = (sources: ReviewSources): StatisticsRead => ({
  ids: unique([...meterIds(sources), ...sources.gas.map(meter => meter.stat)]),
  period: 'month',
  start: MONTHS_FROM,
  end: null,
  types: ['change', 'mean'],
});

const known = (n: number | null | undefined): n is number => n !== null && n !== undefined && Number.isFinite(n);

/** A month row's energy: a meter's `change`, or a power's mean (kW) over the row's hours. */
function rowEnergy(row: StatisticRow, kind: 'sum' | 'mean-power'): number | null {
  if (kind === 'mean-power') return known(row.mean) ? Math.max(0, row.mean) * ((row.end - row.start) / HOUR_MS) : null;
  return known(row.change) ? row.change : null;
}

/** What each month of the months' read says the house used, by `2026-10`: grid in, less what went back, plus solar and the battery's net. */
export function monthlyUsed(
  sources: ReviewSources,
  reply: HourlyReply,
  zone: Pick<Formatters, 'isoDay'>,
): Map<string, number> {
  const out = new Map<string, number>();
  const add = (stat: string, kind: 'sum' | 'mean-power', sign: 1 | -1, counts: boolean) => {
    for (const row of reply[stat] ?? []) {
      const kwh = rowEnergy(row, kind);
      if (kwh === null) continue;
      const key = zone.isoDay(row.start).slice(0, 7);
      // only a month the grid answered is a month of use; the others add to one
      if (!counts && !out.has(key)) continue;
      out.set(key, (out.get(key) ?? 0) + sign * kwh);
    }
  };
  for (const source of sources.imports) add(source.stat, source.kind, 1, true);
  for (const source of sources.exports) add(source.stat, 'sum', -1, false);
  for (const stat of sources.solar) add(stat, 'sum', 1, false);
  for (const battery of sources.batteries) {
    for (const stat of battery.discharge) add(stat, 'sum', 1, false);
    for (const stat of battery.charge) add(stat, 'sum', -1, false);
  }
  for (const [key, kwh] of out) out.set(key, Math.max(0, kwh));
  return out;
}

/** What the gas meters counted each month of the months' read, by `2026-10`. */
export function monthlyGas(
  sources: Pick<ReviewSources, 'gas'>,
  reply: HourlyReply,
  zone: Pick<Formatters, 'isoDay'>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const {stat} of sources.gas)
    for (const row of reply[stat] ?? []) {
      if (!known(row.change)) continue;
      const key = zone.isoDay(row.start).slice(0, 7);
      out[key] = (out[key] ?? 0) + Math.max(0, row.change);
    }
  return out;
}

/** The first month an import statistic has a row in. */
export function firstMonthOf(
  sources: ReviewSources,
  reply: HourlyReply,
  zone: Pick<Formatters, 'isoDay'>,
): {year: number; month: number} | null {
  let first: number | null = null;
  for (const source of sources.imports)
    for (const row of reply[source.stat] ?? [])
      if (known(rowEnergy(row, source.kind)) && (first === null || row.start < first)) first = row.start;
  if (first === null) return null;
  const [year, month] = zone.isoDay(first).split('-').map(Number);
  return {year, month};
}

/** A year ago's electricity is compared with only when its meter covers the whole of the same hours. */
export const whole = (energy: ReviewEnergy): boolean => energy.imported > 0 && energy.partialFrom === null;

/** The month's review from the replies of its reads (`monthReads`): the electricity, last year's, the strip and the comparisons. */
export function reviewMonth(
  sources: ReviewSources,
  period: MonthPeriod,
  replies: MonthReplies,
  {config, zone, now}: MonthDeps,
): ReviewMonth | null {
  if (sources.origin === null) return null;
  const window = periodWindow(period, zone, now);
  const settings = {maxHourKwh: config.review.maxHourKwh, tariff: config.review.tariff};
  const energy = reviewEnergy({sources, window, reply: replies.hourly, config: settings, zone});
  const lastRead = reviewEnergy({
    sources,
    window: lastYearWindow(period, window, zone, now),
    reply: replies.lastYear,
    config: settings,
    zone,
  });
  const lastYear = whole(lastRead) ? lastRead : null;
  const months = monthlyUsed(sources, replies.monthly, zone);
  const key = monthKey(period.year, period.month);
  const strip: StripBar[] = Array.from({length: STRIP_MONTHS}, (_, i) => {
    const at = addMonths(period.year, period.month, i - (STRIP_MONTHS - 1));
    const barKey = monthKey(at.year, at.month);
    const current = barKey === key;
    // the month on screen is the card's own figure, read hour by hour; the others are the recorder's months
    const value = current ? energy.used : (months.get(barKey) ?? null);
    return {key: barKey, ...at, value, current};
  });
  // a running month is compared with the same hours last year only: twelve whole months say nothing of a part of one
  const twelve = window.sofar ? [] : strip.slice(0, STRIP_MONTHS - 1).map(bar => bar.value);
  return {
    period,
    key,
    window: {start: window.start, end: window.end, sofar: window.sofar, days: window.days},
    origin: sources.origin,
    energy,
    lastYear,
    strip,
    compare: {
      used: compare(energy.used, lastYear?.used ?? null, twelve, 'amount'),
      imported: compare(energy.imported, lastYear?.imported ?? null, [], 'amount'),
      baseLoad: compare(energy.baseLoadW, lastYear?.baseLoadW ?? null, [], 'amount'),
    },
    firstMonth: firstMonthOf(sources, replies.monthly, zone),
    utilities: {lastYear: lastRead.utilities, gasMonths: monthlyGas(sources, replies.monthly, zone)},
  };
}
