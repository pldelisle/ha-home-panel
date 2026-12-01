// The keys of a slider: which value an arrow, a page key, Home or End asks for.
// Pattern: a pure function beside its element (ADR 0005), after the WAI-ARIA Authoring Practices' slider: Right and Up add a step, Left and Down take one away,
// Page Up and Page Down move ten steps, Home goes to the minimum and End to the maximum. Must not: read an element, an event or the DOM's focus, keep a value between two
// knobs (the pure `moveKnob` does), or know a text direction (the arrows are the same either way, as a range input's are).
import {snap, type SliderRange} from './slider-math.ts';

/** How many steps a Page Up or Page Down moves. */
export const PAGE_STEPS = 10;

const STEPS: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowUp: 1,
  ArrowLeft: -1,
  ArrowDown: -1,
  PageUp: PAGE_STEPS,
  PageDown: -PAGE_STEPS,
};

/** The value a key asks for from `value`, snapped and kept between the ends; null for a key that is not the slider's. */
export function valueByKey(value: number, key: string, range: SliderRange): number | null {
  if (key === 'Home') return range.min;
  if (key === 'End') return snap(range.max, range);
  const steps = STEPS[key];
  if (steps === undefined) return null;
  const step = range.step > 0 && Number.isFinite(range.step) ? range.step : 1;
  return snap(value + steps * step, range);
}
