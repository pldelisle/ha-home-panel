// The Review's periods: a month or a year (from any month), as a window of the house's calendar, and the periods it is compared with.
// Pattern: value object (Evans, Domain-Driven Design) and pure functions over it; the zone comes in as the formatters' `isoDay`, as Climate's and Energy's
// windows take it (`startOfDay` in src/core/i18n/format.ts). Spec 45, Review 3.
// Must not: read the clock (`now` is passed in), touch the DOM or `hass`, or word anything a person reads.
import {HOUR_MS} from '../../core/figures.ts';
import {startOfDay, type Formatters} from '../../core/i18n/format.ts';

type Zone = Pick<Formatters, 'isoDay'>;

/** A month (1 to 12), or a year of twelve months starting at `startMonth` of `startYear` (January for a calendar year, September for a heating season). */
export type ReviewPeriod =
  | {readonly kind: 'month'; readonly year: number; readonly month: number}
  | {readonly kind: 'year'; readonly startYear: number; readonly startMonth: number};

/** A period as instants of the house's zone. */
export interface PeriodWindow {
  /** The first instant, local midnight of the first day. */
  start: number;
  /** The end, exclusive: the next period's start, or the top of the current hour while the period runs. */
  end: number;
  /** The start of each hour in `[start, end)`, in milliseconds: one fewer or one more than 24 a day in a month with a daylight-saving change. */
  hours: number[];
  /** Each day in `[start, end)` as `2026-10-01`, in the house's zone. */
  days: string[];
  /** The period has not ended yet. */
  sofar: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
/** `2026-10-01` for the first of a month; months past 12 or before 1 roll into the next or previous year. */
export const firstDay = (year: number, month: number): string => {
  const index = year * 12 + (month - 1);
  return `${Math.floor(index / 12)}-${pad((((index % 12) + 12) % 12) + 1)}-01`;
};
const nextDay = (day: string): string => new Date(Date.parse(`${day}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);

/** The month as `{year, month}` after adding `n` months (negative goes back). */
export function addMonths(year: number, month: number, n: number): {year: number; month: number} {
  const index = year * 12 + (month - 1) + n;
  return {year: Math.floor(index / 12), month: (((index % 12) + 12) % 12) + 1};
}

/** The first and last month of a period, inclusive, as `{year, month}`. */
export function monthsOf(period: ReviewPeriod): {year: number; month: number}[] {
  if (period.kind === 'month') return [{year: period.year, month: period.month}];
  return Array.from({length: 12}, (_, i) => addMonths(period.startYear, period.startMonth, i));
}

/** The period's window in the house's zone, cut at the top of the current hour while it runs. A period that has not started has no hours. */
export function periodWindow(period: ReviewPeriod, zone: Zone, now: number): PeriodWindow {
  const months = monthsOf(period);
  const first = months[0];
  const after = addMonths(first.year, first.month, months.length);
  const start = startOfDay(firstDay(first.year, first.month), zone);
  const fullEnd = startOfDay(firstDay(after.year, after.month), zone);
  const topOfHour = Math.floor(now / HOUR_MS) * HOUR_MS;
  const sofar = fullEnd > now;
  const end = Math.max(start, Math.min(fullEnd, topOfHour));
  const hours: number[] = [];
  for (let at = start; at < end; at += HOUR_MS) hours.push(at);
  const days: string[] = [];
  const lastDay = end > start ? zone.isoDay(end - 1) : null;
  if (lastDay !== null) for (let day = zone.isoDay(start); day <= lastDay; day = nextDay(day)) days.push(day);
  return {start, end, hours, days, sofar};
}

/** The month before the one `now` is in: the month the tab opens on. */
export function lastCompleteMonth(now: number, zone: Zone): ReviewPeriod {
  const [year, month] = zone.isoDay(now).split('-').map(Number);
  return {kind: 'month', ...addMonths(year, month, -1)};
}

/** The period one step earlier (`-1`) or later (`1`): a month moves by a month, a year by a year. */
export function step(period: ReviewPeriod, by: number): ReviewPeriod {
  if (period.kind === 'month') return {kind: 'month', ...addMonths(period.year, period.month, by)};
  return {...period, startYear: period.startYear + by};
}

/** The same period a year earlier: what a figure is compared with first. */
export const sameLastYear = (period: ReviewPeriod): ReviewPeriod => step(period, period.kind === 'month' ? -12 : -1);

/** The twelve months before a month, oldest first: the average a figure is compared with when last year is not known. */
export function twelveBefore(period: ReviewPeriod & {kind: 'month'}): ReviewPeriod[] {
  return Array.from({length: 12}, (_, i) => ({
    kind: 'month' as const,
    ...addMonths(period.year, period.month, i - 12),
  }));
}

/** The year (from `startMonth`) a month falls in: October 2026 with a September start is the year from September 2026; February 2026 the one from September 2025. */
export function yearOf(year: number, month: number, startMonth: number): ReviewPeriod & {kind: 'year'} {
  return {kind: 'year', startYear: month >= startMonth ? year : year - 1, startMonth};
}

/** `2026-10`: a month's key, for the stored summary and the memo of documents. */
export const monthKey = (year: number, month: number): string => `${year}-${pad(month)}`;

/** A period's key: `2026-10` for a month, `y2025-09` for the year from September 2025, for the memo of documents. */
export const periodKey = (period: ReviewPeriod): string =>
  period.kind === 'month' ? monthKey(period.year, period.month) : `y${monthKey(period.startYear, period.startMonth)}`;
