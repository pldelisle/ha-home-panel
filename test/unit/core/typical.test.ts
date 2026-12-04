// typical.ts: the typical day of spec 37 (ADR 0059): the median, the median absolute deviation, the modified z-score and the test that says a day stands out, as literal numbers.
import {describe, expect, test} from 'vitest';
import {
  MAD_SCALE,
  MIN_REFERENCE_DAYS,
  REFERENCE_DAYS,
  SCORE_THRESHOLD,
  mad,
  median,
  score,
  standsOut,
  typicalDay,
  type Limits,
} from '../../../src/core/typical.ts';

describe('the constants', () => {
  test('thirty reference days, fourteen at least, a threshold of 3.5 and the normal scale 0.6745', () => {
    expect([REFERENCE_DAYS, MIN_REFERENCE_DAYS, SCORE_THRESHOLD, MAD_SCALE]).toEqual([30, 14, 3.5, 0.6745]);
  });
});

describe('median', () => {
  test('the middle value of an odd count, the mean of the two middle values of an even one', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  test('a single value is its own median, and an empty list has none', () => {
    expect(median([7])).toBe(7);
    expect(median([])).toBeNaN();
  });

  test('sorts numbers as numbers, on a copy', () => {
    const values = [10, 9, 100, 2];
    expect(median(values)).toBe(9.5);
    expect(values).toEqual([10, 9, 100, 2]);
  });
});

describe('mad', () => {
  test('the median of the absolute deviations from the centre', () => {
    // deviations from 3: 2, 1, 0, 1, 6 → sorted 0, 1, 1, 2, 6 → 1
    expect(mad([1, 2, 3, 4, 9], 3)).toBe(1);
  });

  test('a constant list has no spread', () => {
    expect(mad([5, 5, 5, 5], 5)).toBe(0);
  });
});

describe('typicalDay', () => {
  const days = (n: number) => Array.from({length: n}, (_, i) => 10 + (i % 3));

  test('none under fourteen reference values, one from fourteen', () => {
    expect(typicalDay(days(13))).toBeNull();
    expect(typicalDay(days(14))).toEqual({median: 11, mad: 1, days: 14});
  });

  test('a caller may ask for fewer, as heating does with its like-weather days', () => {
    expect(typicalDay(days(6), 7)).toBeNull();
    expect(typicalDay(days(7), 7)).toEqual({median: 11, mad: 1, days: 7});
  });
});

describe('score', () => {
  const typical = {median: 10, mad: 0.8, days: 30};

  test('0.6745 times the distance from the median over the MAD', () => {
    // 0.6745 × 5 / 0.8 = 4.2156…
    expect(score(15, typical, 0.1)).toBeCloseTo(4.2156, 4);
    expect(score(5, typical, 0.1)).toBeCloseTo(-4.2156, 4);
  });

  test('the MAD is never taken under the floor: a steady series does not divide by zero', () => {
    expect(score(10.5, {median: 10, mad: 0, days: 30}, 0.5)).toBeCloseTo(0.6745, 4);
  });
});

describe('standsOut', () => {
  // A worked example to check by hand: thirty days around 10 kWh with a MAD of 0.8. A day at 15 kWh is 5 kWh above the typical day: its score is
  // 0.6745 × 5 / 0.8 ≈ 4.2, past 3.5; 5 kWh is past the 1 kWh floor and past a fifth of 10 kWh (2 kWh). It stands out by +5.
  const typical = {median: 10, mad: 0.8, days: 30};
  const energy: Limits = {floor: 1, share: 0.2, madFloor: 0.1};

  test('the worked example: a day at 15 stands out by 5, one at 5 by −5', () => {
    expect(standsOut(15, typical, energy)).toBe(5);
    expect(standsOut(5, typical, energy)).toBe(-5);
  });

  test('the score, one step either side of 3.5', () => {
    // a score of 3.5 is a distance of 3.5 × 0.8 / 0.6745 ≈ 4.151
    expect(standsOut(14.16, typical, energy)).toBeCloseTo(4.16, 6);
    expect(standsOut(14.14, typical, energy)).toBeNull();
    expect(standsOut(5.84, typical, energy)).toBeCloseTo(-4.16, 6);
    expect(standsOut(5.86, typical, energy)).toBeNull();
  });

  test('the floor in plain units, one step either side', () => {
    const steady = {median: 2, mad: 0.01, days: 30};
    const limits: Limits = {floor: 1, share: 0, madFloor: 0.01};
    expect(standsOut(3, steady, limits)).toBe(1);
    expect(standsOut(2.99, steady, limits)).toBeNull();
    expect(standsOut(1, steady, limits)).toBe(-1);
    expect(standsOut(1.01, steady, limits)).toBeNull();
  });

  test('the share of the typical day, one step either side', () => {
    const big = {median: 50, mad: 0.5, days: 30};
    expect(standsOut(60, big, energy)).toBe(10);
    expect(standsOut(59.9, big, energy)).toBeNull();
    expect(standsOut(40, big, energy)).toBe(-10);
    expect(standsOut(40.1, big, energy)).toBeNull();
  });
});
