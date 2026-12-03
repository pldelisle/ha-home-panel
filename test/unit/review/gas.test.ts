// The gas split (spec 45, Review 15): daily gas against the day's degree days, fitted by least squares; the base is hot water and cooking, the rest heating.
import {describe, expect, test} from 'vitest';
import {earlierBase, fitGas, gasSplit, type GasDay} from '../../../src/features/review/gas.ts';

/** 30 days whose degree days run 0 to 29 and whose gas is `base + k × dd` (plus a wobble that keeps the fit honest). */
const line = (base: number, k: number, from = 0, step = 1): GasDay[] =>
  Array.from({length: 30}, (_, i) => {
    const degreeDays = from + i * step;
    return {gas: base + k * degreeDays + (i % 2 ? 0.1 : -0.1), degreeDays};
  });
const total = (days: GasDay[]) => days.reduce((sum, d) => sum + (d.gas ?? 0), 0);

describe('the fit', () => {
  test('a heating month: the base and the slope, a fit that holds', () => {
    const fit = fitGas(line(2, 0.3))!;
    expect(fit.base).toBeCloseTo(2, 1);
    expect(fit.k).toBeCloseTo(0.3, 2);
    expect(fit.r2).toBeGreaterThan(0.95);
    expect(fit.spread).toBe(29);
  });

  test('fewer than three days with both figures: no fit', () => {
    expect(
      fitGas([
        {gas: 1, degreeDays: 2},
        {gas: null, degreeDays: 4},
        {gas: 3, degreeDays: null},
      ]),
    ).toBeNull();
  });

  test('every day at the same degree days: no fit', () => {
    expect(fitGas(Array.from({length: 5}, () => ({gas: 2, degreeDays: 0})))).toBeNull();
  });
});

describe('the split', () => {
  test('a heating month: the base for every day is hot water and cooking, the rest heating', () => {
    const days = line(2, 0.3);
    const split = gasSplit({total: total(days), days, hotWaterOnly: false, earlierBase: null})!;
    expect(split.method).toBe('fit');
    expect(split.hotWater).toBeCloseTo(60, 0);
    expect(split.heating).toBeCloseTo(total(days) - split.hotWater, 6);
    expect(split.k).toBeCloseTo(0.3, 2);
  });

  test('a summer month: no spread, so the earlier months with no heating give the base, else it cannot be told', () => {
    const days = Array.from({length: 30}, (_, i) => ({gas: 1.5 + (i % 2 ? 0.2 : -0.2), degreeDays: 0}));
    expect(gasSplit({total: total(days), days, hotWaterOnly: false, earlierBase: null})).toBeNull();
    const split = gasSplit({total: total(days), days, hotWaterOnly: false, earlierBase: 1.4})!;
    expect(split).toMatchObject({method: 'earlier', base: 1.4, k: null, r2: null});
    expect(split.hotWater).toBeCloseTo(42, 6);
    expect(split.heating).toBeCloseTo(3, 6);
  });

  test('a month without enough spread is not fitted, even on a good line', () => {
    const days = line(2, 0.3, 10, 0.1);
    expect(fitGas(days)!.spread).toBeLessThan(5);
    expect(gasSplit({total: total(days), days, hotWaterOnly: false, earlierBase: null})).toBeNull();
  });

  test('a fit whose base comes out below zero is not used', () => {
    const days = line(-1, 0.5);
    expect(fitGas(days)!.base).toBeLessThan(0);
    expect(gasSplit({total: total(days), days, hotWaterOnly: false, earlierBase: null})).toBeNull();
  });

  test('a fit that does not hold, or a slope that falls, is not used', () => {
    const scattered = line(2, 0.3).map((d, i) => ({...d, gas: i % 3 === 0 ? 20 : 1}));
    expect(fitGas(scattered)!.r2).toBeLessThan(0.5);
    expect(gasSplit({total: 1, days: scattered, hotWaterOnly: false, earlierBase: null})).toBeNull();
    const falling = line(10, -0.2);
    expect(gasSplit({total: total(falling), days: falling, hotWaterOnly: false, earlierBase: null})).toBeNull();
  });

  test('`hot_water_only`: all the gas is hot water and cooking', () => {
    const days = line(2, 0.3);
    expect(gasSplit({total: 120, days, hotWaterOnly: true, earlierBase: null})).toEqual({
      method: 'hot-water-only',
      hotWater: 120,
      heating: 0,
      base: null,
      k: null,
      r2: null,
    });
  });

  test('a base above what the month used: all of it hot water, none heating', () => {
    const days = Array.from({length: 10}, () => ({gas: 1, degreeDays: 0}));
    expect(gasSplit({total: 10, days, hotWaterOnly: false, earlierBase: 3})).toMatchObject({hotWater: 10, heating: 0});
  });
});

describe('the earlier months with no heating', () => {
  // a normal year: no degree days from June to August (under one a day in September)
  const normals = Array.from({length: 12}, (_, i) => ({
    degreeDays: [6, 7, 8].includes(i + 1) ? 0 : i + 1 === 9 ? 20 : 400,
  }));

  test('their mean daily gas, over the twelve months before the period', () => {
    const gasMonths = {'2026-06': 30, '2026-07': 31, '2026-08': 62, '2026-09': 300, '2025-07': 999};
    // June, July, August 2026 (and September with 20 degree days, under one a day): 30 + 31 + 62 + 300 over 30 + 31 + 31 + 30 days
    expect(earlierBase(gasMonths, normals, {year: 2026, month: 11})).toBeCloseTo(423 / 122);
    // January 2027 looks back over the year's end
    expect(earlierBase({'2026-07': 31}, normals, {year: 2027, month: 1})).toBe(1);
  });

  test('none: no normals, no such month, or no gas in it', () => {
    expect(earlierBase({'2026-07': 31}, undefined, {year: 2026, month: 11})).toBeNull();
    expect(earlierBase({'2026-07': 31}, normals.slice(0, 3), {year: 2026, month: 11})).toBeNull();
    expect(earlierBase({'2026-07': 0}, normals, {year: 2026, month: 11})).toBeNull();
    expect(earlierBase({'2026-01': 90}, normals, {year: 2026, month: 3})).toBeNull();
    expect(
      earlierBase(
        {'2026-07': 31},
        normals.map(() => ({degreeDays: null})),
        {year: 2026, month: 11},
      ),
    ).toBeNull();
  });
});
