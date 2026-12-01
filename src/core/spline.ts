// monotonePath: a smooth SVG path through points that never swings above the highest of two neighbours or below the lowest, for a sparkline.
// Pattern: monotone cubic interpolation (Fritsch and Carlson, "Monotone piecewise cubic interpolation", SIAM Journal on Numerical Analysis, 1980):
// each point gets a slope that is zero at a peak or a valley and is capped so a curve between two points stays between their heights, and
// each span is a cubic Bézier with the span's third of its width as the handles. Written for the panel, with the algorithm of that paper.
// Must not: sort or clean its points (the caller gives them left to right, one per x), read the DOM or a locale, or draw: it returns the `d` of a path.

/** A point of the curve: `[x, y]`, in the units of the box it is drawn in. */
export type SplinePoint = readonly [x: number, y: number];

/** A coordinate as the path writes it: a tenth of a unit is finer than a pixel of a sparkline, and `-0` is `0`. */
const num = (n: number): string => (Math.round(n * 10) / 10 + 0).toString();

/** The slope at each point: the mean of the two spans around it, zero at a turn, then capped so no span overshoots (steps 3 and 4 of the paper). */
function slopes(points: readonly SplinePoint[]): number[] {
  const last = points.length - 1;
  const secants = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const m = points.map((_, i) => {
    if (i === 0) return secants[0];
    if (i === last) return secants[last - 1];
    return secants[i - 1] * secants[i] <= 0 ? 0 : (secants[i - 1] + secants[i]) / 2;
  });
  secants.forEach((d, i) => {
    if (d === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      return;
    }
    const a = m[i] / d;
    const b = m[i + 1] / d;
    const s = a * a + b * b;
    if (s > 9) {
      const tau = 3 / Math.sqrt(s);
      m[i] = tau * a * d;
      m[i + 1] = tau * b * d;
    }
  });
  return m;
}

/**
 * The path through `points`, which are left to right with an x that always grows: `M x,y` then one `C` for each span. Fewer than two points have no span,
 * so the path is empty (a lone point is not a line); two are a straight line.
 */
export function monotonePath(points: readonly SplinePoint[]): string {
  if (points.length < 2) return '';
  const m = slopes(points);
  const span = points.slice(1).map(([x1, y1], i) => {
    const [x0, y0] = points[i];
    const third = (x1 - x0) / 3;
    return `C${num(x0 + third)},${num(y0 + m[i] * third)} ${num(x1 - third)},${num(y1 - m[i + 1] * third)} ${num(x1)},${num(y1)}`;
  });
  return `M${num(points[0][0])},${num(points[0][1])}${span.join('')}`;
}
