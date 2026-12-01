// Whether a move of a slider's value crossed a step boundary or reached an end, so a control asks for one haptic per boundary and never one per pointer event.
// Pattern: a pure function beside its element (ADR 0005: the element is a humble object, what it computes is tested in Node), the detent of a physical dial and of
// the system's own sliders; follows the idea in GlassHome's open `ui` package (MIT, Copyright (c) 2026 GlassHome Labs), which ticks at each step of a slider.
// The boundaries are `min`, `min + step`, `min + 2 * step` and so on, and an end; arriving on one counts going up and going down alike. Must not: read an element, an event, the DOM or a clock, or ask for the haptic (the element does).

/** The range a slider moves in: its ends and the distance between two detents. */
export interface DetentRange {
  min: number;
  max: number;
  step: number;
}

// a step's own float error (0.1 + 0.2) must not move a value across a boundary it sits on
const SETTLE = 1e9;

const clamp = (value: number, {min, max}: DetentRange): number => Math.min(max, Math.max(min, value));
// where a value sits on the scale of steps, in steps from `min`
const place = (value: number, {min, step}: DetentRange): number => Math.round(((value - min) / step) * SETTLE) / SETTLE;

/**
 * True when a move from `from` to `to` crossed a step boundary or arrived at `min` or `max`; false for no move, for a move inside one step, and for a move that
 * stays at an end. Both values are first kept between `min` and `max`, as the slider keeps them. A `step` that is not a positive number has no boundary but the ends.
 */
export function detent(from: number, to: number, range: DetentRange): boolean {
  if (![from, to, range.min, range.max].every(Number.isFinite) || range.max < range.min) return false;
  const a = clamp(from, range);
  const b = clamp(to, range);
  if (a === b) return false;
  if (b === range.min || b === range.max) return true;
  if (!(range.step > 0) || !Number.isFinite(range.step)) return false;
  // arriving ON a boundary counts going up and going down alike: up, the boundary at or below `to` is above the one at or below `from`; down, the boundary at or above `to` is below the one at or above `from`
  return b > a
    ? Math.floor(place(a, range)) < Math.floor(place(b, range))
    : Math.ceil(place(b, range)) < Math.ceil(place(a, range));
}
