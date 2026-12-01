// What <hp-slider> works out from numbers: a value from a position, the knob a press is nearest to, two knobs kept a step apart, the fill's ends, and which way a first move goes.
// Pattern: a pure function beside its element (ADR 0005, the humble object: the element reads the pointer and the rail's box, these decide), the arithmetic of the platform's own
// range input (value from a fraction of the track, snapped to `step` from `min`, kept between the ends) and of a two-handle range slider (a handle cannot pass the other).
// Must not: read an element, an event, the DOM or a clock, ask for a haptic or send an event (the element does), or know what a value stands for.

/** The scale a slider moves on: its ends and the distance between two values it can take. */
export interface SliderRange {
  min: number;
  max: number;
  step: number;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

// the decimals of a step (0.05 has two), so a value on the scale is written without the float error of `min + n * step`
function decimals(step: number): number {
  const text = String(step);
  const exponent = /e-(\d+)$/.exec(text);
  if (exponent) return Number(exponent[1]);
  return text.includes('.') ? text.length - text.indexOf('.') - 1 : 0;
}

/** A value kept between the ends and on the scale (`min + n * step`), at the step's own decimals; a step that is not a positive number leaves it unsnapped. */
export function snap(value: number, range: SliderRange): number {
  const {min, max, step} = range;
  if (!Number.isFinite(value) || !(max >= min)) return min;
  const kept = clamp(value, min, max);
  if (!(step > 0) || !Number.isFinite(step)) return kept;
  const places = Math.max(decimals(step), decimals(min));
  const on = min + Math.round((kept - min) / step) * step;
  // the last step may stop short of `max` (0 to 10 by 4): never past it
  const inside = on > max ? min + Math.floor((max - min) / step) * step : on;
  return Number(inside.toFixed(places));
}

/** Where a value sits on the scale, 0 to 1 (0 for a scale with no length). */
export function fractionOf(value: number, range: SliderRange): number {
  const length = range.max - range.min;
  return length > 0 ? clamp((value - range.min) / length, 0, 1) : 0;
}

/** The value at a fraction of the track (0 the start, 1 the end; a fraction outside is the nearer end), snapped to the scale. */
export function valueAt(fraction: number, range: SliderRange): number {
  if (!Number.isFinite(fraction)) return range.min;
  return snap(range.min + clamp(fraction, 0, 1) * (range.max - range.min), range);
}

/** The fraction of the track a pointer is at: `x` along a rail that starts at `left`, is `width` wide and keeps `inset` free at each end (the knob's half width), so the knob's centre is under the pointer. */
export function fractionAt(x: number, left: number, width: number, inset: number): number {
  const track = width - 2 * inset;
  return track > 0 ? clamp((x - left - inset) / track, 0, 1) : 0;
}

/** The index of the knob nearest `target`; on a tie the first, except for two knobs on one value, where the low knob takes a target below them and the high knob one above (so they open the way the press is going). */
export function nearestKnob(values: readonly number[], target: number): number {
  let best = 0;
  for (let i = 1; i < values.length; i++) {
    const a = Math.abs(values[i] - target);
    const b = Math.abs(values[best] - target);
    if (a < b || (a === b && values[i] === values[best] && target > values[best])) best = i;
  }
  return best;
}

/** The values with knob `index` moved to `proposed`: snapped, kept between the ends and, for two knobs, at least one step from the other knob (the low one cannot pass the high one). */
export function moveKnob(values: readonly number[], index: number, proposed: number, range: SliderRange): number[] {
  const next = [...values];
  if (index < 0 || index >= values.length) return next;
  const gap = range.step > 0 && Number.isFinite(range.step) ? range.step : 0;
  let lo = range.min;
  let hi = range.max;
  if (values.length === 2) {
    if (index === 0) hi = values[1] - gap;
    else lo = values[0] + gap;
  }
  // a gap that does not fit leaves the knob where it is
  if (hi < lo) return next;
  next[index] = snap(clamp(proposed, lo, hi), range);
  return next;
}

/** The fill's two ends as percentages of the scale: from the start for one knob, between the two for a range. */
export function fillSpan(values: readonly number[], range: SliderRange): {start: number; end: number} {
  const percent = (value: number): number => Math.round(fractionOf(value, range) * 1e6) / 1e4;
  if (values.length >= 2) return {start: percent(values[0]), end: percent(values[1])};
  return {start: 0, end: percent(values[0] ?? range.min)};
}

/** Which way a press that has moved by (dx, dy) is going once it passed `slop` in either: sideways (the slider's), up or down (the page's, so the slider lets go) or not yet decided; a tie is the page's. */
export function axisOf(dx: number, dy: number, slop: number): 'undecided' | 'sideways' | 'vertical' {
  const x = Math.abs(dx);
  const y = Math.abs(dy);
  if (Math.max(x, y) < slop) return 'undecided';
  return x > y ? 'sideways' : 'vertical';
}

/** A `tone` property as colours: one, or two when a comma outside any parentheses separates them (`var(--a), var(--b)` is two, `rgb(1, 2, 3)` is one); nothing for an empty text. */
export function tonesOf(tone: string | undefined): string[] {
  if (!tone) return [];
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < tone.length; i++) {
    const char = tone[i];
    if (char === '(') depth++;
    else if (char === ')') depth = Math.max(0, depth - 1);
    else if (char === ',' && depth === 0) {
      parts.push(tone.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(tone.slice(from));
  return parts.map(part => part.trim()).filter(part => part !== '');
}

/** The knobs of a `value` property: one number, or `[low, high]` in order and snapped; anything else is the lowest. */
export function knobsOf(value: number | readonly number[] | undefined, range: SliderRange): number[] {
  if (typeof value === 'object') {
    const [a, b] = value;
    if (a !== undefined && b !== undefined) return [snap(a, range), snap(b, range)].sort((x, y) => x - y);
    if (a !== undefined) return [snap(a, range)];
  }
  return [snap(typeof value === 'number' ? value : range.min, range)];
}
