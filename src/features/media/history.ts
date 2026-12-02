// The history a Media sheet leads with, as pure functions: a player's recorded states in, the steps of when it played (or was on) and the options of the chart that draws them out.
// Pattern: functional core (Bernhardt, Boundaries) under a humble object, as Security's sensor history and Climate's are: the loader reads the recorder through the panel's cache (loader.ts), these rules derive what the sheet draws, and `fmt`, `t` and
// `now` are arguments. A player's state is a word, not a number, so the curve is a step: up while a speaker plays or the television is on, down otherwise, over the range the sheet's tabs chose.
// Must not: call the API client or the cache, read the clock or the DOM, keep a state between two calls, or hold a string the household reads (the caller words them).
import {HOUR_MS} from '../../core/figures.ts';
import type {HistoryPoint} from '../../core/ha.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import {timeAxis, tooltipDate, type ChartOptions} from '../../ui/chart-options.ts';
import {RANGES, type Range} from '../../ui/ranges.ts';

/** The ranges the sheet offers: a year of states is a year of rows for a chart of when the music played, so it stops at the month. */
export const ACTIVITY_RANGES: readonly Range[] = ['day', 'week', 'month'];

/** How long a player's history stays fresh in the sheet before it is asked again: the ten minutes Weather's and the sensors' keep. */
export const HISTORY_TTL_MS = 10 * 60_000;

/** Whether a recorded state is the player doing its thing: a speaker `playing`, the television `on`. */
export type Active = (state: string) => boolean;
export const speakerActive: Active = state => state === 'playing';
export const tvActive: Active = state => state === 'on';

/** The start of a range's window: the range's days back from `now`, on the hour, so a range asked again within the hour is the cache's hit. */
export const windowStart = (range: Range, now: number): number =>
  Math.floor((now - RANGES[range].days * 24 * HOUR_MS) / HOUR_MS) * HOUR_MS;

/** What a window of a player's states says: the steps of the curve (`[time, 1 | 0]`, one for each change, then the moment asked), how long it was active and how many times it began. */
export interface Activity {
  steps: [number, 0 | 1][];
  activeMs: number;
  sessions: number;
}

/**
 * The steps of a player's states from `start` to `now`. The first state is the one Home Assistant sends at the window's start (or the first change after it) and begins at `start` when it began before; a state that repeats the one before it
 * (a paused track changing to another paused one) makes no step, and the last step ends at `now`. A player with no recorded state has none.
 */
export function activityOf(points: readonly HistoryPoint[], active: Active, start: number, now: number): Activity {
  const steps: [number, 0 | 1][] = [];
  let activeMs = 0;
  let sessions = 0;
  const sorted = [...points].sort((a, b) => a.lastUpdated - b.lastUpdated);
  for (const point of sorted) {
    const value = active(point.state) ? 1 : 0;
    if (point.lastUpdated > now) break;
    const at = Math.max(point.lastUpdated, start);
    const last = steps.at(-1);
    if (last?.[1] === value) continue;
    if (last?.[1] === 1) activeMs += at - last[0];
    if (value === 1) sessions++;
    steps.push([at, value]);
  }
  const last = steps.at(-1);
  if (last) {
    if (last[1] === 1) activeMs += now - last[0];
    steps.push([now, last[1]]);
  }
  return {steps, activeMs, sessions};
}

/** What the chart is drawn with: the words of its two levels, its colour and the instant its axis ends at. */
export interface ActivityChartDeps {
  fmt: Formatters;
  /** The curve's name and the word its upper level says in the tooltip and on the axis ("Playing", "On"). */
  name: string;
  /** The word of the lower level ("Off"; "Not playing"). */
  off: string;
  /** The curve's colour, read from the page when the chart is made. */
  color: string;
  now: number;
}

/**
 * The options of the activity chart: a step area on a time axis of the range, from the lower level to the upper, whose axis and tooltip say the two levels in words. The library's own labels are not used.
 */
export function activityOptions(
  activity: Activity,
  range: Range,
  {fmt, name, off, color, now}: ActivityChartDeps,
): ChartOptions {
  const level = (value: number | null): string => (value == null ? '' : value >= 0.5 ? name : off);
  return {
    chart: {type: 'area'},
    series: [{name, data: activity.steps}],
    colors: [color],
    stroke: {width: 2, curve: 'stepline'},
    fill: {type: 'gradient', gradient: {shadeIntensity: 1, opacityFrom: 0.4, opacityTo: 0.05, stops: [0, 100]}},
    xaxis: timeAxis(RANGES[range].days, now, fmt),
    yaxis: {min: 0, max: 1, tickAmount: 1, labels: {formatter: level}},
    tooltip: {x: {formatter: tooltipDate(RANGES[range].tooltip, fmt)}, y: {formatter: level}},
  };
}
