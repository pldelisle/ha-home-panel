// alDayPoints (spec 44, Dashboards 5): today's colour temperature as a curve, one reading for each half hour of the local day.
import {describe, expect, test} from 'vitest';
import {DAY_MS, HOUR_MS} from '../../../../src/core/figures.ts';
import {alDayPoints} from '../../../../src/features/lights/al-curve.ts';
import type {AlCurve} from '../../../../src/providers/adaptive-lighting.ts';
import {depsOf, fullHouse, NOW} from '../media/support.ts';

const {fmt} = depsOf(fullHouse, 'en');
const curve: AlCurve = {minK: 2000, maxK: 5500, sun: {rise: NOW - 5 * HOUR_MS, noon: NOW, set: NOW + 5 * HOUR_MS}};

describe('alDayPoints', () => {
  const points = alDayPoints(curve, NOW, fmt);

  test('is forty-nine readings, half an hour apart, from one midnight to the next', () => {
    expect(points).toHaveLength(49);
    expect(points[0].t).toBe(NOW - fmt.hourNow(NOW) * HOUR_MS);
    expect(points.at(-1)!.t - points[0].t).toBe(DAY_MS);
    expect(points.every((p, i) => i === 0 || p.t - points[i - 1].t === HOUR_MS / 2)).toBe(true);
  });

  test('is cool at noon and as warm as the curve goes in the night, in whole kelvin', () => {
    const at = (t: number) => points.find(p => p.t === t)?.v;
    expect(Math.max(...points.map(p => p.v))).toBeLessThanOrEqual(5500);
    expect(Math.min(...points.map(p => p.v))).toBe(2000);
    expect(points.every(p => Number.isInteger(p.v))).toBe(true);
    expect(points[0].v).toBe(2000);
    expect(at(points[0].t + 12 * HOUR_MS) ?? 0).toBeGreaterThan(4000);
  });
});
