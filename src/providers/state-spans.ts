// A binary sensor's state history read as spans: the stretches of a window it was on (open, on, home), or off. One reading for the two features that need it,
// the Ask sheet's moments (spec 29) and the Morning brief's doors (spec 34), so they cannot disagree (ADR 0025: a reading two features need lives in a provider).
// Pattern: pure functions over plain data (functional core), moved from the Ask feature's evaluation, which keeps its answers; Security's `segments()` is the older, stricter reading
// (any state that is not `on` ends a run), and this one treats `unavailable` and `unknown` as neither side.
// Must not: fetch, read the clock (the window is passed in), word anything, or know which feature asks.
import type {HistoryPoint} from '../core/ha.ts';

/** A state that says nothing about the sensor: it ends a span, and counts as neither side. */
export const STATE_GAPS: ReadonlySet<string> = new Set(['unavailable', 'unknown', '']);

/** A stretch of the window and whether the test held for it; null for a gap. */
export interface Segment {
  from: number;
  to: number;
  holds: boolean | null;
}

/** The spans of the contiguous segments where the test held, as `[start, end)` pairs, in order; a gap or a segment where it did not hold ends one. */
export function joinSegments(segments: readonly Segment[]): [number, number][] {
  const spans: [number, number][] = [];
  for (const {from, to, holds} of segments) {
    if (!holds) continue;
    const last = spans[spans.length - 1];
    if (last && last[1] === from) last[1] = to;
    else spans.push([from, to]);
  }
  return spans;
}

/** The spans of a window, and from when the history covers it. */
export interface StateSpans {
  /** `[start, end)` in milliseconds, cut to the window, in order; a span that reaches `end` was still going when the window ended. A point that changed before the window's start
   * and was followed by another before it gives a span that ends before it starts: a caller that lists spans keeps those that last. */
  spans: [number, number][];
  /** The first instant the history speaks for: the window's start, or the first point's change when it came later. */
  from: number;
}

/**
 * The spans of `window` where the sensor was on (`on`, or `home` for a person; with `on: false`, every other state but a gap): each point holds from its change to the next,
 * the first one from the window's start if it came before it. Null when the history has no point before the window's end.
 */
export function stateSpans(
  points: readonly HistoryPoint[],
  window: {start: number; end: number},
  on = true,
): StateSpans | null {
  const {start, end} = window;
  const known = points.filter(point => point.lastChanged < end).sort((a, b) => a.lastChanged - b.lastChanged);
  if (known.length === 0) return null;
  const segments = known.map((point, i): Segment => {
    const holds = STATE_GAPS.has(point.state) ? null : (point.state === 'on' || point.state === 'home') === on;
    return {from: Math.max(start, point.lastChanged), to: Math.min(end, known[i + 1]?.lastChanged ?? end), holds};
  });
  return {spans: joinSegments(segments), from: Math.max(start, known[0].lastChanged)};
}
