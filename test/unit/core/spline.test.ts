// monotonePath (the sparkline's curve): the path through points never swings past its neighbours. The short paths are literals worked out by hand;
// for the long ones the cubic of each span is sampled and its height read back, which is what "never overshoots" says.
import {describe, expect, test} from 'vitest';
import {monotonePath, type SplinePoint} from '../../../src/core/spline.ts';

/** The height of every sample of every span of a path, 21 to a span: the curve as drawn, by each span's cubic Bézier. */
function sampled(path: string): number[][] {
  const [, start, ...spans] = path.split(/[MC]/);
  let from = start.split(',').map(Number);
  return spans.map(span => {
    const [c1, c2, to] = span.split(' ').map(pair => pair.split(',').map(Number));
    const heights = Array.from({length: 21}, (_, i) => {
      const t = i / 20;
      const u = 1 - t;
      return u ** 3 * from[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t ** 3 * to[1];
    });
    from = to;
    return heights;
  });
}

describe('what has no span', () => {
  test('no point and one point are the empty path', () => {
    expect(monotonePath([])).toBe('');
    expect(monotonePath([[3, 4]])).toBe('');
  });

  test('two points are a straight line, with the handles a third of the way along', () => {
    expect(
      monotonePath([
        [0, 0],
        [9, 3],
      ]),
    ).toBe('M0,0C3,1 6,2 9,3');
  });
});

describe('the curve', () => {
  test('three points on a line are that line', () => {
    expect(
      monotonePath([
        [0, 0],
        [3, 3],
        [6, 6],
      ]),
    ).toBe('M0,0C1,1 2,2 3,3C4,4 5,5 6,6');
  });

  test('a peak is flat at the peak: its handles are level with it', () => {
    expect(
      monotonePath([
        [0, 0],
        [10, 10],
        [20, 0],
      ]),
    ).toBe('M0,0C3.3,3.3 6.7,10 10,10C13.3,10 16.7,3.3 20,0');
  });

  test('a flat stretch stays flat, and the point after it does not dip into it', () => {
    expect(
      monotonePath([
        [0, 5],
        [10, 5],
        [20, 9],
      ]),
    ).toBe('M0,5C3.3,5 6.7,5 10,5C13.3,5 16.7,7.7 20,9');
  });

  test('a steep span between shallow ones is capped, so no span leaves the heights of its two ends', () => {
    const points: SplinePoint[] = [
      [0, 0],
      [10, 1],
      [11, 10],
      [21, 11],
    ];
    sampled(monotonePath(points)).forEach((heights, span) => {
      const [low, high] = [points[span][1], points[span + 1][1]].sort((a, b) => a - b);
      for (const height of heights) {
        expect(height).toBeGreaterThanOrEqual(low - 1e-9);
        expect(height).toBeLessThanOrEqual(high + 1e-9);
      }
    });
  });

  test('a falling series never rises on the way down, and a rising one never falls', () => {
    for (const sign of [1, -1]) {
      const points: SplinePoint[] = [
        [0, 9],
        [5, 7],
        [10, 2],
        [15, 1],
      ].map(([x, y]) => [x, sign * y]);
      const heights = sampled(monotonePath(points)).flat();
      for (let i = 1; i < heights.length; i++)
        expect(sign * (heights[i - 1] - heights[i])).toBeGreaterThanOrEqual(-1e-9);
    }
  });

  test('a coordinate is written to a tenth, and a rounded zero has no sign', () => {
    expect(
      monotonePath([
        [0, 0.04],
        [1, -0.04],
      ]),
    ).toBe('M0,0C0.3,0 0.7,0 1,0');
  });
});
