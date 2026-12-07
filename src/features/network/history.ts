// healthStrip, stripSentence, stripColor and stripWindow: the 24-hour strip under each health tile (spec 27, Network 14), from a scope sensor's state history.
// Pattern: pure functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), after Weather's `history.ts`: the recorder's points in (`HistoryPoint`, what the cache's `history` gives), the segments of the day out, every word through `deps.t` and `deps.fmt`.
// A segment is a stretch of one state, `{from, to, state}`, which the sensor's number is read into through the provider's table (`scopeStateOf`: the strip never knows what a 4 is); the stretches cover the window with no gap, the time before the sensor's first point
// and a point that is no number of the rules' are `unknown`, and neighbours of one state are one segment. The sentence a screen reader hears says the worst stretch the area was unwell (a Problem before a Warning, then the longest, then the latest) and how many others there were.
// Must not: import Lit, the DOM or the shell, read the clock (`now` is an argument), call the recorder (the loader does), or word a string but through `deps.t` and `deps.fmt`.
import {HOUR_MS} from '../../core/figures.ts';
import type {HistoryPoint} from '../../core/ha.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {scopeStateOf, type HealthState} from '../../providers/home-health.ts';
import {stateColor} from './rules.ts';

/** How far back the strip reaches: a day. */
export const STRIP_SPAN_MS = 24 * HOUR_MS;

/** A stretch of the window in one state: instants in milliseconds, `from` before `to`. */
export interface StripSegment {
  from: number;
  to: number;
  state: HealthState;
}

/** The last 24 hours of an area: segments that follow each other from `from` to `to` with no gap. */
export interface StripView {
  from: number;
  to: number;
  segments: StripSegment[];
}

/** The start of the window the strip at `now` covers: what the loader asks the recorder from. */
export const stripWindow = (now: number): Date => new Date(now - STRIP_SPAN_MS);

/**
 * The strip of a scope sensor's history at `now`. The state a point gives holds until the next point; the one in force when the window opens is the last point at or before its start, and before the sensor's
 * first point (or after a state that is no number of the rules') the area is `unknown`. Points after `now` are not heard; neighbours of one state are one segment.
 */
export function healthStrip(points: readonly HistoryPoint[], now: number): StripView {
  const from = now - STRIP_SPAN_MS;
  const ordered = points
    .filter(point => Number.isFinite(point.lastChanged))
    .sort((a, b) => a.lastChanged - b.lastChanged);
  const segments: StripSegment[] = [];
  const add = (start: number, end: number, state: HealthState) => {
    const last = segments.at(-1);
    if (last?.state === state) last.to = end;
    else segments.push({from: start, to: end, state});
  };
  let cursor = from;
  let state: HealthState = 'unknown';
  for (const point of ordered) {
    if (point.lastChanged >= now) break;
    if (point.lastChanged > cursor) add(cursor, point.lastChanged, state);
    cursor = Math.max(cursor, point.lastChanged);
    state = scopeStateOf(point.state) ?? 'unknown';
  }
  add(cursor, now, state);
  return {from, to: now, segments};
}

/** The colour of a stretch: the tile's for its state, and for no reading a faint grey, which is not the amber of "Can't check" (a house that began recording an hour ago has no fault to show). */
export const stripColor = (state: HealthState): string =>
  state === 'unknown' ? 'color-mix(in srgb, var(--fg3) 35%, transparent)' : stateColor(state);

/** What the strip's sentence is made with: the words, the formats and the area's name ("Internet"). */
export interface StripDeps {
  t: Translate;
  fmt: Formatters;
  area: string;
}

/** The two states that are a fault, the worse first in the sentence. */
const isFault = (segment: StripSegment): boolean => segment.state === 'problem' || segment.state === 'warning';
const severity = (segment: StripSegment): number => (segment.state === 'problem' ? 2 : 1);
const sum = (segments: readonly StripSegment[]): number =>
  segments.reduce((total, {from, to}) => total + (to - from), 0);

/**
 * The one sentence a screen reader hears for the strip: "Internet: down 12 min at 3:10", with "and once more" or "and 2 more times" when the area was unwell again, "Internet: good for the last 24 hours", or, when part of the day has no
 * reading, "good, with no reading for 3 h" (or "no reading in the last 24 hours" when none has). The stretch told is the worst one (a Problem before a Warning, then the longest, then the latest).
 */
export function stripSentence(strip: StripView, deps: StripDeps): string {
  const {t, fmt, area} = deps;
  const unwell = strip.segments.filter(isFault);
  const worst = unwell.reduce<StripSegment | null>((best, segment) => {
    if (!best) return segment;
    const [a, b] = [severity(segment), severity(best)];
    const [lengthA, lengthB] = [segment.to - segment.from, best.to - best.from];
    return a > b || (a === b && lengthA >= lengthB) ? segment : best;
  }, null);
  if (worst) {
    const key = worst.state === 'problem' ? 'network.strip.problem' : 'network.strip.warning';
    return t(key, {
      area,
      span: fmt.durationShort(worst.to - worst.from),
      time: fmt.time(worst.from),
      n: unwell.length - 1,
    });
  }
  const unknown = sum(strip.segments.filter(segment => segment.state === 'unknown'));
  if (unknown === 0) return t('network.strip.good', {area});
  if (unknown >= strip.to - strip.from) return t('network.strip.none', {area});
  return t('network.strip.goodGaps', {area, span: fmt.durationShort(unknown)});
}
