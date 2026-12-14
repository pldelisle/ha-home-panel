// timeChartPicture: the Québec grid's charts as geometry: a time chart (lines, a stacked area or bars) over a left axis, with an optional right axis, rules, a faint band and the time ticks, all as numbers and texts.
// Pattern: pure geometry (a layout function returns numbers and texts, the element places them with `svg` templates), after the water heater's chart (energy/water-chart.ts): one function from the chart's data and its width to a picture, so
// the card and the sheet draw the same chart at two sizes. Not ApexCharts: a stacked area with a band over its unpublished hours, a dashed peak, a second axis and bars on one canvas are marks a library would make harder than they are here (ADR 0022 keeps the
// library for the sheets' plain lines). Colours are the tokens' names (`var(--c-home)`), never a value.
// Must not: import Lit or the DOM, read the clock (the instants come in), hold a word a person reads (a catalog key says it) or a colour.
import {DAY_MS, HOUR_MS} from '../../core/figures.ts';
import {degrees, startOfDay, type Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {Point} from '../../providers/power-history.ts';

/** A time tick: where it is and what it says. */
export interface Tick {
  at: number;
  label: string;
}

/** One series of a chart: its points (milliseconds and a value), its colour token and how it is drawn. A stack stacks them in order; points of a stack share their times. */
export interface ChartSeries {
  key: string;
  color: string;
  points: readonly Point[];
  /** Drawn dashed (a line); a bars chart's series is its bars. */
  dash?: boolean;
  /** A line with a light area under it. */
  area?: boolean;
}

/** A horizontal rule at a value of the left axis: the month's peak, the zero line, the 30-day average. */
export interface ChartRule {
  value: number;
  color: string;
  dash: boolean;
}

export interface TimeChart {
  kind: 'line' | 'stack' | 'bars';
  /** The time axis: from where to where, in milliseconds. */
  from: number;
  to: number;
  /** The left axis always reaches zero (a stack, bars, the exchanges), or fits the data. */
  zero: boolean;
  series: readonly ChartSeries[];
  rules: readonly ChartRule[];
  /** The outside temperature on its own right axis. */
  outside: {points: readonly Point[]; color: string} | null;
  /** A faint band from this time to the end of the axis, with its word in it: the hours not yet published. */
  band: {from: number; text: string} | null;
  /** A dot on the last point of the first line. */
  marker: boolean;
  /** Bars only: the last bar is drawn solid, the others lighter. */
  solidLast: boolean;
  ticks: readonly Tick[];
}

/** A mark of the picture: a path (a line, an area, a rule), a rectangle (a bar, the band) or a dot. `color` is a token; `id` keys the mark. */
export type Mark =
  | {
      type: 'path';
      id: string;
      d: string;
      stroke: string | null;
      fill: string | null;
      opacity: number;
      width: number;
      dash: boolean;
    }
  | {type: 'rect'; id: string; x: number; y: number; width: number; height: number; fill: string; opacity: number}
  | {type: 'dot'; id: string; cx: number; cy: number; fill: string};

/** A text of the picture: where, what and which way it grows from there. */
export interface PictureText {
  x: number;
  y: number;
  text: string;
  anchor: 'start' | 'middle' | 'end';
}

export interface ChartPicture {
  width: number;
  height: number;
  /** The plot's box. */
  plot: {x1: number; x2: number; y1: number; y2: number};
  /** The left axis's lines (each with its label to the left) and the right axis's labels. */
  lines: {y: number; label: PictureText}[];
  right: PictureText[];
  /** The time ticks under the plot: a small mark and the label. */
  ticks: {x: number; label: PictureText}[];
  marks: Mark[];
  /** The band's word, when there is a band. */
  bandText: PictureText | null;
}

export interface ChartDeps {
  t: Translate;
  fmt: Formatters;
}

const LEFT = 44;
const TOP = 10;
const BOTTOM = 20;
const RIGHT = 8;
const RIGHT_AXIS = 34;
/** At most this many intervals on an axis: the step is the nicest one that fits (the right axis fits its degrees the same way). */
const INTERVALS = 4;
const STEPS = [1, 2, 2.5, 5, 10];
/** The steps of the degrees' axis: whole degrees (a label says no tenth). */
const WHOLE_STEPS = [1, 2, 5, 10];
const BAR_GAP = 2;

/** The nicest step (1, 2, 2.5, 5 times a power of ten) that spans `span` in at most four intervals. */
export function niceStep(span: number, steps: readonly number[] = STEPS): number {
  const raw = Math.max(span, Number.EPSILON) / INTERVALS;
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = steps.find(step => step * power >= raw * (1 - 1e-9)) ?? 10;
  return unit * power;
}

/** An axis: its least and greatest values and its steps, from the values it must hold (`whole`: steps of whole units, for degrees). */
export function axisOf(
  values: readonly number[],
  zero: boolean,
  whole = false,
): {lo: number; hi: number; ticks: number[]} {
  let lo = Math.min(...values, ...(zero ? [0] : []));
  let hi = Math.max(...values, ...(zero ? [0] : []));
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) [lo, hi] = [0, 1];
  // one value alone: a tenth of it (or 1) either way is the span, so the steps are not the smallest a number holds
  if (hi === lo) hi = lo + (lo === 0 ? 1 : Math.abs(lo) / 10);
  const step = whole ? Math.max(1, niceStep(hi - lo, WHOLE_STEPS)) : niceStep(hi - lo);
  lo = Math.floor(lo / step + 1e-9) * step;
  hi = Math.ceil(hi / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let value = lo; value <= hi + step / 1e6; value += step) ticks.push(+value.toFixed(6));
  return {lo, hi, ticks};
}

/** A left-axis label: `0`, or the value in thousands with its `k` (`27.5k`). */
export const axisLabel = (value: number, {t, fmt}: ChartDeps): string =>
  value === 0 ? fmt.integer(0) : t('quebec.axis.thousands', {n: fmt.number(value / 1000, 1)});

const tenth = (value: number): number => +value.toFixed(1);
const lineOf = (points: readonly (readonly [number, number])[]): string =>
  points.map(([x, y], index) => `${index ? 'L' : 'M'}${tenth(x)} ${tenth(y)}`).join(' ');

/** The values the left axis must hold: the stack's sums (the series share their times), each line's points, the rules. */
function leftValues(chart: TimeChart): number[] {
  const rules = chart.rules.map(rule => rule.value);
  if (chart.kind === 'stack') {
    const length = Math.max(0, ...chart.series.map(series => series.points.length));
    return [
      ...rules,
      ...Array.from({length}, (_, index) =>
        chart.series.reduce((sum, series) => sum + (series.points[index]?.[1] ?? 0), 0),
      ),
    ];
  }
  return [...rules, ...chart.series.flatMap(series => series.points.map(([, value]) => value))];
}

/**
 * The picture of a chart at a width and a height, in the SVG's own pixels (one unit is one pixel: the element measures its box, so the texts keep their size). A series with no points draws nothing; a chart with no point at all has its axes
 * and nothing between them. The left axis fits the data (and zero for a stack, bars and the exchanges), its steps the nicest that give four intervals; the right axis the same.
 */
export function timeChartPicture(chart: TimeChart, width: number, height: number, deps: ChartDeps): ChartPicture {
  const {fmt} = deps;
  const x1 = LEFT;
  const x2 = width - (chart.outside ? RIGHT_AXIS : RIGHT);
  const y1 = TOP;
  const y2 = height - BOTTOM;
  const axis = axisOf(leftValues(chart), chart.zero || chart.kind !== 'line');
  const x = (at: number): number => x1 + ((at - chart.from) / Math.max(1, chart.to - chart.from)) * (x2 - x1);
  const y = (value: number): number => y1 + (y2 - y1) * (1 - (value - axis.lo) / (axis.hi - axis.lo));
  const marks: Mark[] = [];

  // the band comes first, under the marks
  let bandText: PictureText | null = null;
  if (chart.band) {
    const from = Math.min(x2, Math.max(x1, x(chart.band.from)));
    marks.push({
      type: 'rect',
      id: 'band',
      x: tenth(from),
      y: y1,
      width: tenth(x2 - from),
      height: y2 - y1,
      fill: 'var(--glass-well-fill)',
      opacity: 1,
    });
    bandText = {x: tenth((from + x2) / 2), y: y1 + 18, text: chart.band.text, anchor: 'middle'};
  }

  if (chart.kind === 'stack') {
    let base: number[] = chart.series[0]?.points.map(() => 0) ?? [];
    for (const series of chart.series) {
      const top = series.points.map(([, value], index) => (base[index] ?? 0) + value);
      if (series.points.length) {
        const up = series.points.map(([at], index): [number, number] => [x(at), y(top[index] ?? 0)]);
        const down = series.points.map(([at], index): [number, number] => [x(at), y(base[index] ?? 0)]).reverse();
        marks.push({
          type: 'path',
          id: series.key,
          d: `${lineOf(up)} ${lineOf(down).replace('M', 'L')} Z`,
          stroke: null,
          fill: series.color,
          opacity: 0.85,
          width: 0,
          dash: false,
        });
      }
      base = top;
    }
  } else if (chart.kind === 'bars') {
    chart.series.forEach(series =>
      series.points.forEach(([at, value], index) => {
        const left = x(at);
        const top = y(value);
        marks.push({
          type: 'rect',
          id: `${series.key}-${index}`,
          x: tenth(left + BAR_GAP / 2),
          y: tenth(top),
          width: tenth(Math.max(1, x(at + DAY_MS) - left - BAR_GAP)),
          height: tenth(y(axis.lo) - top),
          fill: series.color,
          opacity: chart.solidLast && index === series.points.length - 1 ? 1 : 0.55,
        });
      }),
    );
  }

  for (const rule of chart.rules)
    marks.push({
      type: 'path',
      id: `rule-${rule.value}`,
      d: lineOf([
        [x1, y(rule.value)],
        [x2, y(rule.value)],
      ]),
      stroke: rule.color,
      fill: null,
      opacity: 1,
      width: 1.5,
      dash: rule.dash,
    });

  // the outside temperature: its own scale, drawn under the lines it explains
  const right: PictureText[] = [];
  if (chart.outside?.points.length) {
    const degreesAxis = axisOf(
      chart.outside.points.map(([, value]) => value),
      false,
      true,
    );
    const yd = (value: number): number =>
      y1 + (y2 - y1) * (1 - (value - degreesAxis.lo) / (degreesAxis.hi - degreesAxis.lo));
    marks.push({
      type: 'path',
      id: 'outside',
      d: lineOf(chart.outside.points.map(([at, value]): [number, number] => [x(at), yd(value)])),
      stroke: chart.outside.color,
      fill: null,
      opacity: 0.9,
      width: 1.6,
      dash: false,
    });
    for (const value of degreesAxis.ticks)
      right.push({x: x2 + 6, y: tenth(yd(value) + 4), text: degrees(fmt, value), anchor: 'start'});
  }

  if (chart.kind === 'line') {
    for (const series of chart.series) {
      if (!series.points.length) continue;
      const pts = series.points.map(([at, value]): [number, number] => [x(at), y(value)]);
      if (series.area)
        marks.push({
          type: 'path',
          id: `${series.key}-area`,
          d: `${lineOf(pts)} L${tenth(pts[pts.length - 1][0])} ${tenth(y2)} L${tenth(pts[0][0])} ${tenth(y2)} Z`,
          stroke: null,
          fill: series.color,
          opacity: 0.12,
          width: 0,
          dash: false,
        });
      marks.push({
        type: 'path',
        id: series.key,
        d: lineOf(pts),
        stroke: series.color,
        fill: null,
        opacity: 1,
        width: series.dash ? 1.6 : 2.2,
        dash: series.dash === true,
      });
    }
    const first = chart.series[0]?.points;
    if (chart.marker && first?.length) {
      const [at, value] = first[first.length - 1];
      marks.push({type: 'dot', id: 'marker', cx: tenth(x(at)), cy: tenth(y(value)), fill: chart.series[0].color});
    }
  }

  return {
    width,
    height,
    plot: {x1, x2, y1, y2},
    lines: axis.ticks.map(value => ({
      y: tenth(y(value)),
      label: {x: x1 - 6, y: tenth(y(value) + 4), text: axisLabel(value, deps), anchor: 'end'},
    })),
    right,
    ticks: chart.ticks.map(tick => {
      const at = x(tick.at);
      const share = (at - x1) / (x2 - x1);
      return {
        x: tenth(at),
        label: {
          x: tenth(at),
          y: height - 4,
          text: tick.label,
          anchor: share < 0.04 ? 'start' : share > 0.96 ? 'end' : 'middle',
        },
      };
    }),
    marks,
    bandText,
  };
}

/** The local midnights from `from` to `to`, as instants, in order (each the first instant of its day in the house's zone). */
export function midnights(from: number, to: number, fmt: Pick<Formatters, 'isoDay'>): number[] {
  const out: number[] = [];
  let at = startOfDay(fmt.isoDay(from), fmt);
  if (at < from) at = startOfDay(fmt.isoDay(at + 36 * HOUR_MS), fmt);
  while (at <= to) {
    out.push(at);
    at = startOfDay(fmt.isoDay(at + 36 * HOUR_MS), fmt);
  }
  return out;
}

/** The time ticks of a range's axis: the two days' midnights (the weekday) and noons; a week's midnights (the weekday); a month's every fifth midnight (the date); a year's first days of months (the month). */
export function rangeTicks(
  range: 'day' | 'week' | 'month' | 'year',
  from: number,
  to: number,
  fmt: Formatters,
): Tick[] {
  const days = midnights(from, to, fmt);
  switch (range) {
    case 'day':
      return days.flatMap(at => [
        {at, label: fmt.weekday(at, 'short')},
        ...(at + 12 * HOUR_MS < to ? [{at: at + 12 * HOUR_MS, label: fmt.hourOfDay(12)}] : []),
      ]);
    case 'week':
      return days.map(at => ({at, label: fmt.weekday(at, 'short')}));
    case 'month':
      return days.filter((_, index) => index % 5 === 0).map(at => ({at, label: fmt.date(at)}));
    case 'year':
      return days.filter(at => fmt.isoDay(at).endsWith('-01')).map(at => ({at, label: fmt.month(at, 'short')}));
  }
}
