// The typical day (spec 37, ADR 0059): the median of a series' reference days, its spread as the median absolute deviation, the modified z-score and the test that says a day stands out.
// Pattern: functional core (Bernhardt, Boundaries): total functions over numbers. The statistics are Hampel's (1974) median absolute deviation and Iglewicz and Hoaglin's (1993)
// modified z-score with its threshold of 3.5; robust, so one earlier odd day does not hide the next (a mean and a standard deviation would: the masking effect). Anomaly notes and spec 38's ring goals read this one definition.
// Must not: read the clock, know a unit, a day or a sensor (the features pick the values and the limits), word anything, or import outside `src/core`.

/** How many complete days before the day judged are its reference days. */
export const REFERENCE_DAYS = 30;
/** Fewer reference values than this and nothing is judged. */
export const MIN_REFERENCE_DAYS = 14;
/** Iglewicz and Hoaglin's threshold for the modified z-score. */
export const SCORE_THRESHOLD = 3.5;
/** 0.6745: the 75th percentile of the standard normal, which scales the MAD to a standard deviation. */
export const MAD_SCALE = 0.6745;

/** A series' usual value: the median of its reference values, their median absolute deviation, and how many there were. */
export interface TypicalDay {
  median: number;
  mad: number;
  days: number;
}

/** How far a value must be from the typical day, besides its score, to stand out. */
export interface Limits {
  /** The smallest |value − median| worth a note, in the series' unit. */
  floor: number;
  /** The smallest |value − median| as a share of the median (0.2 = 20 %); 0 for none. */
  share: number;
  /** The MAD is never taken smaller than this: a steady series has a spread of zero. */
  madFloor: number;
}

/** The middle value of a copy sorted ascending, or the mean of the two middle values for an even count; NaN for an empty list. */
export const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/** The median of the absolute deviations from `center`. */
export const mad = (values: readonly number[], center: number): number =>
  median(values.map(value => Math.abs(value - center)));

/** The typical day of a list of reference values; null when there are fewer than `min`. */
export const typicalDay = (reference: readonly number[], min: number = MIN_REFERENCE_DAYS): TypicalDay | null => {
  if (reference.length < min) return null;
  const center = median(reference);
  return {median: center, mad: mad(reference, center), days: reference.length};
};

/** The modified z-score: `MAD_SCALE × (value − median) / max(mad, madFloor)`, signed. */
export const score = (value: number, typical: TypicalDay, madFloor: number): number =>
  (MAD_SCALE * (value - typical.median)) / Math.max(typical.mad, madFloor);

/** value − median when the value stands out (its score past the threshold, and far enough in plain units and as a share of the median), else null. */
export const standsOut = (value: number, typical: TypicalDay, limits: Limits): number | null => {
  const difference = value - typical.median;
  const far =
    Math.abs(score(value, typical, limits.madFloor)) >= SCORE_THRESHOLD &&
    Math.abs(difference) >= limits.floor &&
    Math.abs(difference) >= limits.share * Math.abs(typical.median);
  return far ? difference : null;
};
