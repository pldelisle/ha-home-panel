// curveLayout and pickLabels: where a chart card's curve, its area, its hour marks and its few labelled points go in a box, as numbers and a path.
// Pattern: a pure layout function (Feathers, The Humble Dialog Box): `<hp-chart-card>` draws what it returns and holds none of it, so the rules are a table test in Node (ADR 0005);
// the line is the panel's own monotone spline (src/core/spline.ts), so a curve never swings above the highest reading or under the lowest.
// Must not: read the DOM, a locale or the clock (the caller hands the zone's offset), format a value (the caller words it), or fetch anything.
import {monotonePath, type SplinePoint} from '../core/spline.ts';

/** One reading: when (epoch milliseconds) and how much. */
export interface CurvePoint {
  t: number;
  v: number;
}

/** The box the curve is drawn in, in its own units (the card scales it to its size), with the room kept above and below the line. */
export interface CurveBox {
  width: number;
  height: number;
  /** Room kept over the highest reading and under the lowest, as a fraction of the height. */
  margin: number;
}

/** A labelled point: where it is in the box, and the reading it is. */
export interface CurveLabel {
  x: number;
  y: number;
  t: number;
  v: number;
  /** Whether the label sits at the left, the middle or the right of its point, so a text at either end stays inside the card. */
  align: 'start' | 'middle' | 'end';
}

export interface CurveLayout {
  /** The line through the first series, `d` of an SVG path; empty with fewer than two readings. */
  line: string;
  /** The same line closed down to the floor, for the area under it. */
  area: string;
  /** The second series' line, if one was given and has a span. */
  second: string;
  /** The `under` series' line and its area closed down to the floor, if one was given and has a span: empty strings otherwise. */
  under: {line: string; area: string};
  /** The x of each dotted hour mark, left to right. */
  marks: number[];
  labels: CurveLabel[];
  /** Where `options.now` falls on the line, when it is within the readings' span: its x and the line's y there; null otherwise. */
  now: {x: number; y: number} | null;
  /** There is nothing to draw: fewer than two readings in the first series. */
  empty: boolean;
}

export interface CurveOptions {
  /** The most labelled points. */
  maxLabels?: number;
  /** The zone's offset from UTC in minutes (east is positive), so the marks fall on the zone's whole hours. */
  utcOffsetMinutes?: number;
  /** The most dotted marks to draw; the step between them grows by a whole number of hours until they fit. */
  maxMarks?: number;
  /**
   * A series on a scale of its own, from nothing to its highest reading, drawn low in the box under the curves (the heating power under a temperature). It follows the time span of the first two series; the readings outside it are not drawn.
   */
  under?: readonly CurvePoint[];
  /** A moment (epoch milliseconds) to mark on the line: the layout says where it falls (`now`), when it is within the first series' span. */
  now?: number;
}

/** The share of the box's height that the `under` series' highest reading reaches. */
export const UNDER_SHARE = 0.38;

const HOUR = 3_600_000;
// the steps between marks, in hours: each divides a day, so a mark is at the same hours every day
const STEPS = [1, 2, 3, 6, 12, 24];

/** Readings left to right, one for each time, none that is not a number: what the spline needs. */
export function cleanPoints(points: readonly CurvePoint[]): CurvePoint[] {
  const sorted = points.filter(p => Number.isFinite(p.t) && Number.isFinite(p.v)).sort((a, b) => a.t - b.t);
  return sorted.filter((p, i) => i === 0 || p.t !== sorted[i - 1].t);
}

/**
 * At most `max` of the points, to be labelled: the latest (where the curve ends), then the highest and the lowest, then points spread
 * evenly between, none closer than `gap` (a fraction of the span of time) to one already chosen. Left to right.
 */
export function pickLabels(points: readonly CurvePoint[], max: number, gap = 0.12): CurvePoint[] {
  if (max <= 0 || points.length === 0) return [];
  const first = points[0].t;
  const span = points[points.length - 1].t - first || 1;
  const chosen: CurvePoint[] = [];
  const far = (p: CurvePoint) => chosen.every(c => Math.abs(c.t - p.t) / span >= gap);
  const take = (p: CurvePoint) => {
    if (chosen.length < max && far(p)) chosen.push(p);
  };
  take(points[points.length - 1]);
  take(points.reduce((a, b) => (b.v > a.v ? b : a)));
  take(points.reduce((a, b) => (b.v < a.v ? b : a)));
  // the rest are evenly spread: the point nearest each of max - 1 equal steps
  for (let i = 0; i < max && chosen.length < max; i++) {
    const at = first + (span * i) / Math.max(1, max - 1);
    take(points.reduce((a, b) => (Math.abs(b.t - at) < Math.abs(a.t - at) ? b : a)));
  }
  return chosen.sort((a, b) => a.t - b.t);
}

/** The whole-hour times from `from` to `to` (epoch milliseconds) at every `step` hours of the zone's clock. */
export function hourMarks(from: number, to: number, step: number, utcOffsetMinutes = 0): number[] {
  const shift = utcOffsetMinutes * 60_000;
  const size = step * HOUR;
  const marks: number[] = [];
  for (let t = Math.ceil((from + shift) / size) * size - shift; t <= to; t += size) marks.push(t);
  return marks;
}

/** The smallest step, in hours, that keeps the marks of a span of time to `max` or fewer. */
export function markStep(span: number, max: number): number {
  return STEPS.find(step => span / (step * HOUR) <= max) ?? STEPS[STEPS.length - 1];
}

const round = (n: number): number => Math.round(n * 10) / 10;

/** The reading at `t` on the straight line between the two readings around it (`t` within the span of `points`, which are in time order). */
function valueAt(points: readonly CurvePoint[], t: number): number {
  const after = points.findIndex(p => p.t >= t);
  if (after <= 0) return points[Math.max(0, after)].v;
  const [a, b] = [points[after - 1], points[after]];
  return a.v + ((b.v - a.v) * (t - a.t)) / (b.t - a.t);
}

/** The points that are right of the one before: two readings a few seconds apart land on one x of a box, and a spline has no slope across no width. */
const rightward = (points: readonly SplinePoint[]): SplinePoint[] =>
  points.filter((p, i) => i === 0 || p[0] > points[i - 1][0]);

/** The layout of `points` (and a `second` series on the same scale) in `box`. */
export function curveLayout(
  points: readonly CurvePoint[],
  second: readonly CurvePoint[] | undefined,
  box: CurveBox,
  options: CurveOptions = {},
): CurveLayout {
  const main = cleanPoints(points);
  const other = cleanPoints(second ?? []);
  const empty: CurveLayout = {
    line: '',
    area: '',
    second: '',
    under: {line: '', area: ''},
    marks: [],
    labels: [],
    now: null,
    empty: true,
  };
  if (main.length < 2) return empty;
  // one scale for both series: they are read against each other (inside and outside, a reading and its setpoint)
  const all = [...main, ...other];
  const t0 = Math.min(...all.map(p => p.t));
  const t1 = Math.max(...all.map(p => p.t));
  const lo = Math.min(...all.map(p => p.v));
  const hi = Math.max(...all.map(p => p.v));
  // a flat curve is drawn through the middle
  const range = hi - lo || 1;
  const top = box.height * box.margin;
  const floor = box.height - top;
  const x = (t: number) => round(((t - t0) / (t1 - t0 || 1)) * box.width);
  const y = (v: number) => round(hi === lo ? box.height / 2 : floor - ((v - lo) / range) * (floor - top));
  const at = (p: CurvePoint): SplinePoint => [x(p.t), y(p.v)];
  const spline = rightward(main.map(at));
  const line = monotonePath(spline);
  const area = `${line}L${spline[spline.length - 1][0]},${box.height}L${spline[0][0]},${box.height}Z`;
  const step = markStep(t1 - t0, options.maxMarks ?? 12);
  // the series of its own: nothing at the floor, its highest reading `UNDER_SHARE` of the way up, in the span of the others
  const below = cleanPoints(options.under ?? []).filter(p => p.t >= t0 && p.t <= t1);
  const peak = Math.max(0, ...below.map(p => p.v));
  const floorY = box.height;
  const underPoints = rightward(
    peak > 0 ? below.map((p): SplinePoint => [x(p.t), round(floorY - (p.v / peak) * box.height * UNDER_SHARE)]) : [],
  );
  const underLine = underPoints.length > 1 ? monotonePath(underPoints) : '';
  const labels = pickLabels(main, options.maxLabels ?? 5).map((p): CurveLabel => {
    const px = x(p.t);
    const frac = px / box.width;
    return {x: px, y: y(p.v), t: p.t, v: p.v, align: frac < 0.1 ? 'start' : frac > 0.9 ? 'end' : 'middle'};
  });
  const mark = options.now !== undefined && options.now >= main[0].t && options.now <= main[main.length - 1].t;
  return {
    line,
    area,
    now: mark ? {x: x(options.now!), y: y(valueAt(main, options.now!))} : null,
    second: other.length > 1 ? monotonePath(rightward(other.map(at))) : '',
    under: underLine
      ? {
          line: underLine,
          area: `${underLine}L${underPoints[underPoints.length - 1][0]},${floorY}L${underPoints[0][0]},${floorY}Z`,
        }
      : {line: '', area: ''},
    marks: hourMarks(t0, t1, step, options.utcOffsetMinutes).map(x),
    labels,
    empty: false,
  };
}
