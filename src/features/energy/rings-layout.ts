// ringsLayout: the energy rings as numbers (spec 38, ADR 0063): each ring's radius and circumference, and the dash of its first lap and, past 100 %, its second, for `<hp-energy-rings>` to bind.
// Pattern: pure geometry behind a humble object (Meszaros, xUnit Test Patterns), as flow-layout.ts is: numbers and strings out, every one rounded to a tenth, so an unchanged reading writes an unchanged attribute.
// The 2 % minimum arc is the kit's ring's (`src/ui/ring.ts`), so a started day is visible; two laps are the most drawn, whatever the row says.
// Must not: import Lit or the DOM, word anything, or know a colour (the element maps a key to its token).
import type {RingKey, RingReading} from './rings.ts';

/** One ring: its use, radius, circumference, and the two laps' `stroke-dasharray` ("<length> <circumference>"), null for none. */
export interface RingArc {
  key: RingKey;
  r: number;
  around: number;
  first: string | null;
  second: string | null;
}

/** The rings in a square box of `size`, centred, each drawn `stroke` wide. */
export interface RingsGeometry {
  size: number;
  center: number;
  stroke: number;
  arcs: RingArc[];
}

const SIZE = 132;
const STROKE = 12;
const GAP = 3;
/** The arc never quite vanishes: a started day draws 2 % (`src/ui/ring.ts`'s MIN_ARC). */
const MIN_ARC = 0.02;

const tenth = (n: number): number => Math.round(n * 10) / 10;

/** How far a ring is filled: today over its typical day; null while learning or with no goal. */
export const fractionOf = (reading: RingReading): number | null =>
  reading.goal.kind === 'typical' ? reading.today / reading.goal.kwh : null;

/** The geometry of the readings, outermost first in their order. */
export function ringsLayout(readings: readonly RingReading[], size = SIZE): RingsGeometry {
  const center = size / 2;
  const dash = (share: number, around: number) => `${tenth(share * around)} ${around}`;
  return {
    size,
    center,
    stroke: STROKE,
    arcs: readings.map((reading, index) => {
      const r = center - STROKE / 2 - index * (STROKE + GAP);
      const around = tenth(2 * Math.PI * r);
      const fraction = fractionOf(reading);
      const started = fraction !== null && reading.today > 0;
      return {
        key: reading.key,
        r,
        around,
        first: started ? dash(Math.min(Math.max(fraction, MIN_ARC), 1), around) : null,
        second: started && fraction > 1 ? dash(Math.min(fraction - 1, 1), around) : null,
      };
    }),
  };
}
