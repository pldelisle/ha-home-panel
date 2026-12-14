// The Québec grid's history as pure functions: the two windows it asks of the recorder, the series each range draws and the weather's trace behind the demand.
// Pattern: functional core (Bernhardt, Boundaries), the data half of a humble object (Meszaros): `gridWindows` says what to ask (hourly means and maxima of the value sensors for 30 days, daily ones for a year, so a Week and a Month are slices of one read and a Year is
// another), `deriveGridHistory` turns the replies (in kW, as the API client asks every power statistic) into series of `[bucket middle, MW]` that the model slices by range, and `outsideTrace` reads the weather entity's temperature out of its state history. The feeds are not recorded: the two-day charts do not come from here.
// Must not: call the API client or the cache, word anything a person reads, or read the clock or the zone (`now` is passed in; the sensors' ids are the provider's).
import {DAY_MS, HOUR_MS} from '../../core/figures.ts';
import type {HistoryPoint} from '../../core/ha.ts';
import {NEIGHBOURS, SOURCES, quebecGridSeries, type Neighbour, type Source} from '../../providers/quebec-grid.ts';
import {windowStart, type Point, type StatisticsWindow, type StatsReply} from '../../providers/power-history.ts';

/** How far back each window reaches: a month of hours (a Week is its last seven days) and a year of days. */
export const HOURLY_DAYS = 30;
export const DAILY_DAYS = 365;

export interface GridWindows {
  /** The hourly mean and greatest value of every sensor for 30 days: Week, Month, the 30-day day shape and the month's peak. */
  hour30: StatisticsWindow;
  /** The daily mean and greatest value of every sensor for a year: Year, the 30 days of energy and the year's peak. */
  day365: StatisticsWindow;
}

/** Every sensor whose statistics the page reads: the demand, each source and each neighbour. */
export function seriesIds(): string[] {
  const {demand, sources, neighbours} = quebecGridSeries();
  return [demand, ...SOURCES.map(name => sources[name]), ...NEIGHBOURS.map(name => neighbours[name])];
}

export function gridWindows(now: number): GridWindows {
  const ids = seriesIds();
  return {
    hour30: {start: windowStart(now, HOURLY_DAYS), period: 'hour', ids, types: ['mean', 'max']},
    day365: {start: windowStart(now, DAILY_DAYS), period: 'day', ids, types: ['mean', 'max']},
  };
}

/** The demand, each source and each neighbour as points: a bucket's middle and its mean. */
export interface SeriesSet {
  demand: Point[];
  sources: Record<Source, Point[]>;
  neighbours: Record<Neighbour, Point[]>;
}

export interface GridHistoryData {
  /** When it was derived, in milliseconds. */
  at: number;
  /** Hours (30 days) and days (a year). */
  hourly: SeriesSet;
  daily: SeriesSet;
  /** The demand's greatest value in each hour and each day, for the peaks. */
  peaks: {hourly: Point[]; daily: Point[]};
  /** The start of the earliest demand row the recorder holds, or null for a house with none: the peaks say "since" when it is after the period's start. */
  first: number | null;
}

/**
 * The recorder answers a power sensor's statistics in kW whatever the sensor's own unit: the API client asks every read with `units: {power: 'kW'}` (src/core/api.ts), so the package's MW come back a thousand times larger.
 * The series are in MW, as the feeds and the value sensors are.
 */
export const KW_PER_MW = 1000;

/** An id's rows as points at the middle of their bucket, in MW, the rows with no value of `kind` left out. */
function pointsOf(reply: StatsReply, id: string, bucketMs: number, kind: 'mean' | 'max'): Point[] {
  return (reply[id] ?? []).flatMap(row => {
    const value = row[kind];
    return typeof value === 'number' && Number.isFinite(value)
      ? [[row.start + bucketMs / 2, value / KW_PER_MW] as Point]
      : [];
  });
}

function setOf(reply: StatsReply, bucketMs: number): SeriesSet {
  const {demand, sources, neighbours} = quebecGridSeries();
  const mean = (id: string) => pointsOf(reply, id, bucketMs, 'mean');
  return {
    demand: mean(demand),
    sources: {
      hydro: mean(sources.hydro),
      wind: mean(sources.wind),
      solar: mean(sources.solar),
      thermal: mean(sources.thermal),
      other: mean(sources.other),
    },
    neighbours: {
      newEngland: mean(neighbours.newEngland),
      newYork: mean(neighbours.newYork),
      ontario: mean(neighbours.ontario),
      newBrunswick: mean(neighbours.newBrunswick),
    },
  };
}

/** What the two replies make: the series by hour and by day, the demand's maxima and the first day the recorder has. */
export function deriveGridHistory(replies: {hour30: StatsReply; day365: StatsReply}, now: number): GridHistoryData {
  const {demand} = quebecGridSeries();
  const starts = [...(replies.hour30[demand] ?? []), ...(replies.day365[demand] ?? [])]
    .filter(row => typeof row.mean === 'number' || typeof row.max === 'number')
    .map(row => row.start);
  return {
    at: now,
    hourly: setOf(replies.hour30, HOUR_MS),
    daily: setOf(replies.day365, DAY_MS),
    peaks: {
      hourly: pointsOf(replies.hour30, demand, HOUR_MS, 'max'),
      daily: pointsOf(replies.day365, demand, DAY_MS, 'max'),
    },
    first: starts.length ? Math.min(...starts) : null,
  };
}

/** The state history the weather entity's temperature is read from: the last two days. */
export const outsideStart = (now: number): Date => windowStart(now, 2);

/** The weather entity's temperature over its state history: its `temperature` attribute at each point that has one, oldest first. */
export function outsideTrace(points: readonly HistoryPoint[]): Point[] {
  return points.flatMap(point => {
    const degrees = point.attributes?.['temperature'];
    return typeof degrees === 'number' && Number.isFinite(degrees) ? [[point.lastUpdated, degrees] as Point] : [];
  });
}
