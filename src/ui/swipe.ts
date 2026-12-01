// The swipe between sections as pure functions: what a pointer's path means, and which row of the dock it reaches.
// Pattern: a pure recognizer over two positions, the humble object's other half (ADR 0005), as `tile-slide.ts` is for the tile's slide; the 60 px and
// 30 px thresholds are spec 40's ("The wide layout and the swipe"); the walk is a clamped step through an ordered list, with no wrap.
// Must not: read an element, a pointer event or the clock, know what a section is (it walks keys), or decide where a swipe may start (the controller does).

/** How far a pointer must go sideways, in pixels, before its path is a swipe (more than this). */
export const SWIPE_MIN_X = 60;
/** How far it may go up or down, in pixels, and still be one (less than this): past it, the page is scrolling. */
export const SWIPE_MAX_Y = 30;

/** A press this close to the screen's left edge, in pixels, is Safari's back gesture and never starts a swipe. */
export const EDGE_GUARD = 20;

/** Whether a press at `x` may start a swipe: not on the left edge, where the browser's own back swipe begins. */
export const swipeMayStartAt = (x: number): boolean => x >= EDGE_GUARD;

export type SwipeDirection = 'next' | 'previous';

export interface Point {
  x: number;
  y: number;
}

/** The finger went from `start` to `end`: the next section when it moved left, the previous when it moved right, nothing when the path is not a swipe. */
export function swipeBetween(start: Point, end: Point): SwipeDirection | null {
  const dx = end.x - start.x;
  if (Math.abs(end.y - start.y) >= SWIPE_MAX_Y || Math.abs(dx) <= SWIPE_MIN_X) return null;
  return dx < 0 ? 'next' : 'previous';
}

/** The row a swipe from `current` reaches in `rows`, or null at either end and when `current` is not a row (a room's view). */
export function swipeTarget(rows: readonly string[], current: string, direction: SwipeDirection): string | null {
  const i = rows.indexOf(current);
  if (i < 0) return null;
  return rows[direction === 'next' ? i + 1 : i - 1] ?? null;
}
