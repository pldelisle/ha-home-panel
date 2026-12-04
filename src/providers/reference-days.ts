// Reference days (spec 37, ADR 0059): the daily windows an anomaly note reads (the outdoor temperature's, the rooms'), the day means of a reply, the like-weather days heating is judged against, and `judgeDay`, yesterday against its own thirty days.
// Pattern: an adapter below the features (ADR 0025), pure over the recorder's rows (ADR 0028): Energy and Climate ask the same windows, defined once on the stable top-of-the-hour start, so the cache answers the second pane;
// `judgeDay` is the one rule both features apply, over the core's typical day (functional core, Bernhardt, Boundaries), with no unit or sensor in it.
// Must not: call the cache, read the clock (the day keys and `now` are passed in), or word anything.
import type {ResolvedConfig} from '../core/config.ts';
import {DAY_MS} from '../core/figures.ts';
import {
  MIN_REFERENCE_DAYS,
  REFERENCE_DAYS,
  score as scoreOf,
  standsOut,
  typicalDay,
  type Limits,
} from '../core/typical.ts';
import {NOON_MS, rowsOf, windowStart, type StatisticsWindow, type StatsReply} from './power-history.ts';

/** How many days back the daily windows reach: the thirty reference days, yesterday and today, and a margin for the day's edge. */
const WINDOW_DAYS = 33;
/** A reference day for heating has an outdoor mean within this many degrees of the day judged. */
export const LIKE_WEATHER_DEGREES = 3;
/** Fewer like-weather reference days than this and heating is not judged. */
export const MIN_LIKE_DAYS = 7;

/** The outdoor temperature's daily mean for 33 days: heating's weather. */
export const outdoorDailyWindow = (now: number, config: Pick<ResolvedConfig, 'entities'>): StatisticsWindow => ({
  start: windowStart(now, WINDOW_DAYS),
  period: 'day',
  ids: [config.entities.outT],
  types: ['mean'],
});

/** Whether the house has an entity (the kit's `Present`); every named entity counts when left out. */
export type Has = (id: string | null) => boolean;
const named: Has = id => !!id;

/** A window that asks its ids only when the notes are on (`anomaly_notes`), and only those the house has: off, or with none, it asks nothing. */
export const notedWindow = (window: StatisticsWindow, on: boolean, present: Has = named): StatisticsWindow => ({
  ...window,
  ids: on ? window.ids.filter(id => present(id)) : [],
});

/** Each room's temperature's daily mean for 33 days: Climate's notes. */
export const roomTemperatureWindow = (now: number, config: Pick<ResolvedConfig, 'rooms'>): StatisticsWindow => ({
  start: windowStart(now, WINDOW_DAYS),
  period: 'day',
  ids: config.rooms.map(room => room.temp),
  types: ['mean'],
});

/** An id's daily means as `[day key, mean]`, the rows with no mean left out; the key is the local day of the row's noon. */
export function dailyMeans(
  stats: StatsReply,
  id: string | null,
  isoDay: (instant: number) => string,
): [day: string, mean: number][] {
  return rowsOf(stats, id).flatMap(row => (row.mean == null ? [] : [[isoDay(row.start + NOON_MS), row.mean]]));
}

/** The days whose outdoor mean is within `LIKE_WEATHER_DEGREES` of `day`'s; null when `day` has no outdoor mean. */
export function likeWeatherDays(outdoor: readonly (readonly [string, number])[], day: string): Set<string> | null {
  const judged = outdoor.find(([key]) => key === day);
  if (!judged) return null;
  return new Set(outdoor.filter(([, mean]) => Math.abs(mean - judged[1]) <= LIKE_WEATHER_DEGREES).map(([key]) => key));
}

/** What a judgement may be told besides the limits. */
export interface JudgeOptions {
  /** A typical day under this is not judged (energy's intermittent series); a temperature passes none. */
  intermittentUnder?: number;
  /** Days set aside (Hilo's challenge days): yesterday among them is not judged, and none of them is a reference day. */
  except?: ReadonlySet<string>;
  /** The only days that may be reference days (heating's like-weather days). */
  only?: ReadonlySet<string>;
  /** The fewest reference days a judgement needs; `MIN_REFERENCE_DAYS` when left out (`MIN_LIKE_DAYS` for heating). */
  min?: number;
}

/** The day key `days` calendar days before `day`, by the calendar and not the clock. */
const daysBefore = (day: string, days: number): string =>
  new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) - days * DAY_MS)
    .toISOString()
    .slice(0, 10);

/**
 * Yesterday's value against the thirty complete days before it; null when it does not stand out or cannot be judged. The reference days are the entries before
 * yesterday on or after the calendar day thirty days before it, less the days set aside and those not allowed: a missing day shrinks the sample and never shifts the window.
 */
export function judgeDay(
  days: readonly (readonly [day: string, value: number])[],
  yesterday: string,
  limits: Limits,
  {intermittentUnder, except, only, min = MIN_REFERENCE_DAYS}: JudgeOptions = {},
): {difference: number; score: number} | null {
  const judged = days.find(([day]) => day === yesterday);
  if (!judged || except?.has(yesterday)) return null;
  const from = daysBefore(yesterday, REFERENCE_DAYS);
  const reference = days
    .filter(([day]) => day < yesterday && day >= from && !except?.has(day) && (!only || only.has(day)))
    .slice(-REFERENCE_DAYS)
    .map(([, value]) => value);
  const typical = typicalDay(reference, min);
  if (!typical) return null;
  if (intermittentUnder !== undefined && typical.median < intermittentUnder) return null;
  const difference = standsOut(judged[1], typical, limits);
  return difference === null ? null : {difference, score: scoreOf(judged[1], typical, limits.madFloor)};
}
