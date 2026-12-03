// The geometry of the Weather sheets' charts: a day's hourly values in, the paths, bars, ticks and marks of an svg out.
// Pattern: a pure function of numbers (Bernhardt, functional core), the humble object `weather-sheet-parts.ts` only places what it returns; the line is a monotone cubic (Fritsch and Carlson, 1980) so
// it never swings past a value the way a spline can. The x axis is the hours of the local day (0 to 24) and the y axis one scale with the ticks of a round step; the scrub's keys and its nearest hour are here too, so a drag and the arrow keys agree.
// Must not: format a figure or word a string (the caller gives `label` functions), read the clock, or import Lit or the DOM.

/** One value of the day: the local hour it is for (0 to 23) and the value. */
export interface HourPoint {
  hour: number;
  value: number;
}

/** The chart's box in svg units: the plot's right edge leaves room for the y axis, the bottom for the hours. */
export const BOX = {width: 640, height: 240, plotRight: 560, top: 14, bottom: 30} as const;

export type ChartShape = 'line' | 'bars';

export interface ChartOptions {
  shape: ChartShape;
  /** The least and greatest the scale must hold (the data widens it); a bar chart starts at its `min`. */
  min?: number;
  max?: number;
  /** About how many ticks the y axis has. */
  ticks?: number;
  /** A tone band: from a value to another, drawn behind the line (the UV's and the air quality's). */
  bands?: readonly {from: number; to: number; tone: string}[];
}

export interface Node {
  /** The place in the box, in svg units. */
  x: number;
  y: number;
  hour: number;
  value: number;
}

export interface Bar {
  x: number;
  y: number;
  width: number;
  height: number;
  hour: number;
  value: number;
}

export interface Tick {
  position: number;
  value: number;
}

export interface ChartModel {
  shape: ChartShape;
  /** The line's path, with a new `M` after each gap, and the area under it down to the baseline. */
  line: string;
  area: string;
  bars: Bar[];
  nodes: Node[];
  /** The y axis' ticks (`position` is y), the x axis' (`position` is x, at 0, 6, 12 and 18 hours). */
  yTicks: Tick[];
  xTicks: Tick[];
  bands: {y: number; height: number; tone: string}[];
  /** The highest and the lowest node of a line chart, when they differ. */
  high: Node | null;
  low: Node | null;
  baseline: number;
  scale: {min: number; max: number};
}

/** A step of 1, 2, 5 times a power of ten that gives about `count` intervals over `span`. */
export function niceStep(span: number, count: number): number {
  const raw = span / Math.max(1, count);
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / power;
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * power;
}

/** The scale that holds the data and the asked bounds, on a round step: its least, greatest and step. */
export function niceScale(
  low: number,
  high: number,
  {min, max, ticks = 5}: Pick<ChartOptions, 'min' | 'max' | 'ticks'>,
): {min: number; max: number; step: number} {
  let from = min === undefined ? low : Math.min(low, min);
  let to = max === undefined ? high : Math.max(high, max);
  if (to - from < 1e-9) {
    from -= 1;
    to += 1;
  }
  const step = niceStep(to - from, ticks);
  return {min: Math.floor(from / step + 1e-9) * step, max: Math.ceil(to / step - 1e-9) * step, step};
}

const slot = (): number => BOX.plotRight / 24;
const round = (n: number): number => Math.round(n * 100) / 100;

/** The slopes of a monotone cubic through points with these x and y (Fritsch and Carlson). */
function slopes(xs: number[], ys: number[]): number[] {
  const n = xs.length;
  const delta = ys.slice(1).map((y, i) => (y - ys[i]) / (xs[i + 1] - xs[i]));
  const m = ys.map((_, i) => (i === 0 ? delta[0] : i === n - 1 ? delta[n - 2] : (delta[i - 1] + delta[i]) / 2));
  delta.forEach((d, i) => {
    if (d === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      return;
    }
    const a = m[i] / d;
    const b = m[i + 1] / d;
    const h = Math.hypot(a, b);
    if (h > 3) {
      m[i] = (3 * a * d) / h;
      m[i + 1] = (3 * b * d) / h;
    }
  });
  return m;
}

/** The path through consecutive points: a monotone cubic (the Sun's curve uses it too). */
export function smoothPath(nodes: readonly {x: number; y: number}[]): string {
  const head = `M${round(nodes[0].x)} ${round(nodes[0].y)}`;
  if (nodes.length === 1) return head;
  const xs = nodes.map(n => n.x);
  const m = slopes(
    xs,
    nodes.map(n => n.y),
  );
  const curves = nodes.slice(1).map((node, i) => {
    const from = nodes[i];
    const w = (node.x - from.x) / 3;
    return `C${round(from.x + w)} ${round(from.y + m[i] * w)} ${round(node.x - w)} ${round(node.y - m[i + 1] * w)} ${round(node.x)} ${round(node.y)}`;
  });
  return `${head}${curves.join('')}`;
}

/** Runs of nodes of consecutive hours: a missing hour breaks the line. */
const runs = (nodes: Node[]): Node[][] =>
  nodes.reduce<Node[][]>((all, node) => {
    const last = all[all.length - 1];
    if (last && node.hour - last[last.length - 1].hour === 1) last.push(node);
    else all.push([node]);
    return all;
  }, []);

/** The model of a day's chart: the points (any hours, in order) laid on the box. */
export function chartModel(points: readonly HourPoint[], options: ChartOptions): ChartModel {
  const {top, bottom, height} = BOX;
  const plotHeight = height - top - bottom;
  const baseline = top + plotHeight;
  const values = points.map(p => p.value);
  const {min, max, step} = niceScale(Math.min(...values, Infinity), Math.max(...values, -Infinity), options);
  const y = (value: number): number => round(top + (1 - (value - min) / (max - min)) * plotHeight);
  const xAt = (hour: number): number => round((hour + 0.5) * slot());
  const nodes = points.map(p => ({x: xAt(p.hour), y: y(p.value), hour: p.hour, value: p.value}));
  const yTicks: Tick[] = [];
  for (let v = min; v <= max + step / 2; v += step) yTicks.push({position: y(v), value: round(v)});
  const xTicks: Tick[] = [0, 6, 12, 18].map(hour => ({position: Math.round(hour * slot()), value: hour}));
  const pieces = runs(nodes);
  const bars: Bar[] =
    options.shape === 'bars'
      ? nodes.map(n => ({
          x: round(n.x - slot() * 0.4),
          y: n.y,
          width: round(slot() * 0.8),
          height: round(Math.max(0, baseline - n.y)),
          hour: n.hour,
          value: n.value,
        }))
      : [];
  const highest = nodes.reduce<Node | null>((best, n) => (best === null || n.value > best.value ? n : best), null);
  const lowest = nodes.reduce<Node | null>((best, n) => (best === null || n.value < best.value ? n : best), null);
  const flat = highest !== null && lowest !== null && highest.value === lowest.value;
  return {
    shape: options.shape,
    line: options.shape === 'line' ? pieces.map(smoothPath).join('') : '',
    area:
      options.shape === 'line'
        ? pieces.map(run => `${smoothPath(run)}L${run[run.length - 1].x} ${baseline}L${run[0].x} ${baseline}Z`).join('')
        : '',
    bars,
    nodes,
    yTicks,
    xTicks,
    bands: (options.bands ?? []).map(({from, to, tone}) => ({
      y: y(Math.min(to, max)),
      height: round(Math.max(0, y(Math.max(from, min)) - y(Math.min(to, max)))),
      tone,
    })),
    high: flat || options.shape === 'bars' ? null : highest,
    low: flat || options.shape === 'bars' ? null : lowest,
    baseline,
    scale: {min, max},
  };
}

/** The index of the node nearest an x in the box, or -1 for a chart with none. */
export function nearestNode(nodes: readonly Node[], x: number): number {
  let best = -1;
  nodes.forEach((node, index) => {
    if (best === -1 || Math.abs(node.x - x) < Math.abs(nodes[best].x - x)) best = index;
  });
  return best;
}

/** The index a key moves the scrub to: an arrow an hour, Page Up and Down six, Home and End the first and the last; null for any other key. */
export function scrubKey(key: string, index: number, count: number): number | null {
  const clamp = (n: number): number => Math.min(count - 1, Math.max(0, n));
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      return clamp(index - 1);
    case 'ArrowRight':
    case 'ArrowUp':
      return clamp(index + 1);
    case 'PageDown':
      return clamp(index - 6);
    case 'PageUp':
      return clamp(index + 6);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

/** The x in the box of a pointer at `offset` of a drawn width `width` (the svg is scaled to its box). */
export const boxX = (offset: number, width: number): number => (width <= 0 ? 0 : (offset / width) * BOX.width);

// ---------- the precipitation's intensity ----------

/** The rates, in mm an hour, where a rain turns moderate and heavy. */
export const INTENSITY = {moderate: 2.5, heavy: 7.6, top: 20} as const;

/** How high in the chart (0 to 1) an amount an hour reaches: each of the three bands, light, moderate and heavy, is a third of it. */
export function intensityHeight(mm: number): number {
  const {moderate, heavy, top} = INTENSITY;
  if (mm <= 0) return 0;
  if (mm <= moderate) return mm / moderate / 3;
  if (mm <= heavy) return 1 / 3 + (mm - moderate) / (heavy - moderate) / 3;
  return 2 / 3 + (Math.min(mm, top) - heavy) / (top - heavy) / 3;
}

/** The bars of the intensity chart: each hour's amount at the height of its band, in the box. */
export function intensityBars(points: readonly HourPoint[]): {bars: Bar[]; baseline: number; bands: number[]} {
  const {top, bottom, height} = BOX;
  const plotHeight = height - top - bottom;
  const baseline = top + plotHeight;
  return {
    bars: points.map(p => {
      const h = round(intensityHeight(p.value) * plotHeight);
      return {
        x: round((p.hour + 0.1) * slot()),
        y: round(baseline - h),
        width: round(slot() * 0.8),
        height: h,
        hour: p.hour,
        value: p.value,
      };
    }),
    baseline,
    // the tops of the heavy and the moderate band, and of the light one (the line the labels sit on)
    bands: [0, 1, 2, 3].map(i => round(baseline - (plotHeight * i) / 3)),
  };
}
