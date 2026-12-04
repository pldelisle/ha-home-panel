// usualBand: what is "usual" for a sensor, the 10th to the 90th percentile of its daily figures over the 28 days before a period, by the nearest-rank rule.
// Pattern: one shared computation below the features that need it (ADR 0025's reasoning, applied to a rule rather than a read; ADR 0057): the Ask sheet's comparison reads it now and the anomaly
// notes of a later spec will read the very same definition, so "usual" is one function and one ADR line to change. A percentile band needs no assumption about the data's shape and is not moved by one outlier.
// Must not: read rows, the clock or a state, choose the days (the caller gives one figure per day), or word anything.

/** How many days before a period the band is drawn from. */
export const USUAL_DAYS = 28;

/** Fewer daily figures than this say nothing about what is usual: a new sensor is not called unusual. */
export const USUAL_MIN_DAYS = 14;

/** The lower and the upper percentile of the band. */
const LOW_P = 0.1;
const HIGH_P = 0.9;

/** A band of daily figures: the lowest and the highest a usual day reads. */
export interface UsualBand {
  low: number;
  high: number;
}

/** The value at percentile `p` of sorted figures, by nearest rank: the `ceil(p × n)`-th smallest (the 3rd of 28 for the 10th, the 26th for the 90th). */
const nearestRank = (sorted: readonly number[], p: number): number =>
  sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)];

/** The usual band of daily figures (one per day, in any order; a non-finite one is left out), or null when fewer than `USUAL_MIN_DAYS` remain. */
export function usualBand(daily: readonly number[]): UsualBand | null {
  const sorted = daily.filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length < USUAL_MIN_DAYS) return null;
  return {low: nearestRank(sorted, LOW_P), high: nearestRank(sorted, HIGH_P)};
}
