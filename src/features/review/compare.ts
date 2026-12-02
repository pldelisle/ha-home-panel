// What a Review figure is compared with: the same period last year when it is known, else the mean of the twelve months before; and which way it went.
// Pattern: a pure function whose result the card's sentence and the AI's observations both read, so they never disagree (spec 45, "Comparisons";
// CONTEXT.md, Comparison). Spec 45, Review 3.
// Must not: word anything (the cards' messages do), read the clock, or round what it returns.

/** The fewest known months the twelve-month mean is taken over; with fewer, nothing is compared. */
export const MIN_MONTHS_FOR_AVERAGE = 3;

/** Under this share of the reference an amount is "about the same". */
export const SAME_SHARE = 0.03;

/** Under this many degrees a temperature is "about the same". */
export const SAME_DEGREES = 0.3;

export interface Comparison {
  /** What the figure is compared with, or null when nothing is known to compare it with. */
  against: 'last-year' | 'twelve-months' | null;
  ref: number | null;
  /** value − ref. */
  delta: number | null;
  /** delta as a share of |ref| (0.21 for 21 %), or null for a temperature or a zero reference. */
  share: number | null;
  direction: 'more' | 'less' | 'same' | null;
}

const NOTHING: Comparison = {against: null, ref: null, delta: null, share: null, direction: null};
const known = (v: number | null | undefined): v is number => v !== null && v !== undefined && Number.isFinite(v);

/**
 * `value` against `lastYear` when it is known, else against the mean of the known values of `twelve` when there are at least three. An amount is "about the
 * same" within 3 % of the reference, a temperature within 0.3°; a negative amount (money earned) keeps its sign, so "more" is always the larger number.
 */
export function compare(
  value: number | null,
  lastYear: number | null,
  twelve: readonly (number | null)[],
  kind: 'amount' | 'temperature',
): Comparison {
  if (!known(value)) return NOTHING;
  let against: Comparison['against'] = null;
  let ref: number | null = null;
  if (known(lastYear)) [against, ref] = ['last-year', lastYear];
  else {
    const months = twelve.filter(known);
    if (months.length >= MIN_MONTHS_FOR_AVERAGE)
      [against, ref] = ['twelve-months', months.reduce((a, b) => a + b, 0) / months.length];
  }
  if (ref === null) return NOTHING;
  const delta = value - ref;
  const share = kind === 'amount' && ref !== 0 ? delta / Math.abs(ref) : null;
  const same =
    kind === 'temperature'
      ? Math.abs(delta) < SAME_DEGREES
      : share === null
        ? delta === 0
        : Math.abs(share) < SAME_SHARE;
  return {against, ref, delta, share, direction: same ? 'same' : delta > 0 ? 'more' : 'less'};
}
