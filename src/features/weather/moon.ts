// moonPhase: the phase of the moon at an instant, computed from the mean synodic month, and the drawing of its lit part.
// Pattern: a pure function over a number (Bernhardt, functional core; the mean-lunation method of Meeus, Astronomical Algorithms, chapter 49, to the day's accuracy a card says it with):
// a reference new moon and the length of a lunation give the moon's age, its lit fraction and the days to the next full and new moon. The page's Moon card draws what it returns, so a house needs no moon sensor.
// Must not: read the clock (the caller hands the instant), import Lit or the DOM, word a string (the model names the phase through `t`), or claim more than the day's accuracy (the real month varies by about half a day).
import {DAY_MS} from '../../core/figures.ts';

/** A new moon of the mean lunation (6 January 2000, 18:14 UTC), the age's origin. */
const REFERENCE_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
/** The mean length of a lunation, in days. */
export const SYNODIC_DAYS = 29.530588853;

/** The eight phases a card words, in the order the moon passes them from new. */
export const PHASES = [
  'new',
  'waxingCrescent',
  'firstQuarter',
  'waxingGibbous',
  'full',
  'waningGibbous',
  'lastQuarter',
  'waningCrescent',
] as const;
export type Phase = (typeof PHASES)[number];

export interface MoonPhase {
  phase: Phase;
  /** The moon's age in days since the new moon, from 0 up to a lunation. */
  age: number;
  /** The lit part of the disc, 0 to 1. */
  illumination: number;
  /** Whole days until the next full moon and the next new moon (0 is today). */
  daysToFull: number;
  daysToNew: number;
}

const wrap = (days: number): number => ((days % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS;
/** Whole days to an event `days` ahead: one that passed less than half a day ago (29.5 days ahead and more) is today's, not 30 days away. */
const daysTo = (days: number): number => (days > SYNODIC_DAYS - 0.5 ? 0 : Math.round(days));

/** The moon at `at`, in milliseconds. */
export function moonPhase(at: number): MoonPhase {
  const age = wrap((at - REFERENCE_NEW_MOON) / DAY_MS);
  const fraction = age / SYNODIC_DAYS;
  // each phase is the eighth of the lunation centred on its own point: the new moon is the first and last eighth's edges
  const phase = PHASES[Math.floor((fraction * 8 + 0.5) % 8)];
  return {
    phase,
    age,
    illumination: (1 - Math.cos(2 * Math.PI * fraction)) / 2,
    daysToFull: daysTo(wrap(SYNODIC_DAYS / 2 - age)),
    daysToNew: daysTo(wrap(SYNODIC_DAYS - age)),
  };
}

/**
 * The path of the lit part of the disc, in a box of `2 * r` centred on (r, r): the limb on the lit side is a half circle, the terminator an
 * half ellipse as wide as the moon is not full. A waxing moon is lit on the right (the northern hemisphere's), a waning one on the left.
 */
export function litPath(age: number, r: number): string {
  const fraction = age / SYNODIC_DAYS;
  const waxing = fraction < 0.5;
  // the terminator's half-width, from +r (new: no light) through 0 (quarter) to -r (full: all of it)
  const k = r * Math.cos(2 * Math.PI * fraction);
  const limb = waxing ? 1 : 0;
  // from the top to the bottom along the lit limb, then back along the terminator
  const back = (k >= 0 ? waxing : !waxing) ? 0 : 1;
  return `M${r} 0A${r} ${r} 0 0 ${limb} ${r} ${2 * r}A${Math.abs(k).toFixed(2)} ${r} 0 0 ${back} ${r} 0Z`;
}
