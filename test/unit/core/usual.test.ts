// usualBand: the 10th and the 90th percentile of daily figures by the nearest-rank rule (`sorted[ceil(p × n) - 1]`), or null under fourteen days.
import {describe, expect, test} from 'vitest';
import {USUAL_DAYS, USUAL_MIN_DAYS, usualBand} from '../../../src/core/usual.ts';

/** n down to 1: the band must not depend on the order the days come in. */
const days = (n: number): number[] => Array.from({length: n}, (_, i) => n - i);

describe('usualBand', () => {
  test('28 days: the 10th percentile is the 3rd smallest and the 90th the 26th', () => {
    expect(USUAL_DAYS).toBe(28);
    // ceil(0.1 × 28) = 3, ceil(0.9 × 28) = 26
    expect(usualBand(days(28))).toEqual({low: 3, high: 26});
  });

  test('14 days, the fewest that say anything: the 2nd and the 13th', () => {
    expect(USUAL_MIN_DAYS).toBe(14);
    // ceil(1.4) = 2, ceil(12.6) = 13
    expect(usualBand(days(14))).toEqual({low: 2, high: 13});
  });

  test('13 days is too little history: no band', () => {
    expect(usualBand(days(13))).toBeNull();
    expect(usualBand([])).toBeNull();
  });

  test('one outlier moves neither end', () => {
    const steady = Array.from({length: 27}, () => 20);
    expect(usualBand([...steady, 95])).toEqual({low: 20, high: 20});
  });

  test('ties are counted as the days they are', () => {
    const figures = [...Array.from({length: 10}, () => 18), ...Array.from({length: 18}, () => 21)];
    expect(usualBand(figures)).toEqual({low: 18, high: 21});
  });

  test('a figure that is not a number is no day', () => {
    expect(usualBand([...days(13), Number.NaN])).toBeNull();
    expect(usualBand([...days(14), Number.POSITIVE_INFINITY])).toEqual({low: 2, high: 13});
  });
});
