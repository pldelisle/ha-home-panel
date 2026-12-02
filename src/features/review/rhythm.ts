// The Rhythm card's and sheet's words and data (spec 45, Review 9): the month's average power for each hour of the day as 24 points for the kit's spline curve, the busiest hour worded ("Busiest around 6 p.m."), the curve in
// words for a screen reader, the sheet's figures (the busiest hour, the highest hour of import and of export) and its chart beside the month before, dashed.
// Pattern: functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), as words.ts; the hour of day is the formatters' `hourOfDay`, so the 12- or 24-hour clock follows the language; the chart's
// options are data behind <hp-chart> (ADR 0027).
// Must not: import Lit or the DOM, compute an energy the document does not hold (Review 5's `reviewEnergy` averages the hours), read the clock, or word a string but through `t`.
import {HOUR_MS} from '../../core/figures.ts';
import {power} from '../../core/i18n/format.ts';
import type {ChartOptions} from '../../ui/chart-options.ts';
import type {CurvePoint} from '../../ui/curve-layout.ts';
import type {ReviewChartDeps} from './charts.ts';
import {monthName} from './dashboard.ts';
import type {ReviewMonth} from './model.ts';
import {figure, NONE, type FigureView, type WordDeps} from './words.ts';

const HOUR = 3_600_000;
/** The day the curve's hours are drawn on: any day in UTC, so the card's hour marks fall on its whole hours. */
export const RHYTHM_DAY = Date.UTC(2000, 0, 1);

/** The 24 points of the card's curve: the hour of day as an instant of `RHYTHM_DAY`, the mean power in kW; an hour with no reading is left out. */
export const rhythmPoints = (month: ReviewMonth): CurvePoint[] =>
  month.energy.byHourOfDay.flatMap((kw, h) => (kw === null ? [] : [{t: RHYTHM_DAY + h * HOUR, v: kw}]));

/** An instant of the curve's day back to its hour of day, worded by the language's clock ("6 p.m.", "18 h"). */
export const hourWords = (t: number, {fmt}: Pick<WordDeps, 'fmt'>): string =>
  fmt.hourOfDay(Math.round((t - RHYTHM_DAY) / HOUR));

const kw = (fmt: WordDeps['fmt'], value: number) => power(fmt, value * 1000);

/** The card's sentence: "Busiest around 6 p.m.", or that no hour was read. */
export function rhythmHeadline(month: ReviewMonth, {t, fmt}: WordDeps): string {
  const hour = month.energy.busiestHour;
  return hour === null ? t('review.rhythm.none') : t('review.rhythm.headline', {hour: fmt.hourOfDay(hour)});
}

/** The month's mean power, the card's figure: what the house used over the hours its window holds (a running month's to the top of the hour, a month with a clock change's 743 or 745). */
export function meanPower(month: ReviewMonth): number | null {
  if (month.energy.byHourOfDay.every(value => value === null)) return null;
  return month.energy.used / Math.max(1, (month.window.end - month.window.start) / HOUR_MS);
}

/** The curve in words: "Lowest 0.6 kW at 4 a.m., highest 1.5 kW at 6 p.m."; empty without a reading. */
export function rhythmSummary(month: ReviewMonth, deps: WordDeps): string {
  const points = rhythmPoints(month);
  if (points.length === 0) return '';
  const low = points.reduce((a, b) => (b.v < a.v ? b : a));
  const high = points.reduce((a, b) => (b.v > a.v ? b : a));
  return deps.t('review.rhythm.summary', {
    low: kw(deps.fmt, low.v),
    lowAt: hourWords(low.t, deps),
    high: kw(deps.fmt, high.v),
    highAt: hourWords(high.t, deps),
  });
}

/** The sheet's figures: the busiest hour, then the highest hour of import and, when anything went back, of export, with their date and time. */
export function rhythmFigures(month: ReviewMonth, deps: WordDeps): FigureView[] {
  const {t, fmt} = deps;
  const {energy} = month;
  const plain = (key: string, label: string, value: string) => figure(key, label, value, '', NONE, month, deps);
  const peak = (at: number, value: number) =>
    t('review.peakAt', {power: kw(fmt, value), date: fmt.dateWeekday(at), hour: fmt.hour(at)});
  const busiest = energy.busiestHour === null ? null : energy.byHourOfDay[energy.busiestHour];
  return [
    ...(energy.busiestHour === null || busiest == null
      ? []
      : [
          plain(
            'busiest',
            t('review.fig.busiest'),
            t('review.rhythm.at', {power: kw(fmt, busiest), hour: fmt.hourOfDay(energy.busiestHour)}),
          ),
        ]),
    ...(energy.peakImport
      ? [plain('peakImport', t('review.fig.peakImport'), peak(energy.peakImport.at, energy.peakImport.kw))]
      : []),
    ...(energy.peakExport && energy.exported > 0
      ? [plain('peakExport', t('review.fig.peakExport'), peak(energy.peakExport.at, energy.peakExport.kw))]
      : []),
  ];
}

/** The sheet's chart: the month's 24 hours, and the month before's beside it, dashed, when it was read. */
export function rhythmOptions(
  month: ReviewMonth,
  before: ReviewMonth | null,
  {fmt, t, tokens, compact}: ReviewChartDeps,
): ChartOptions {
  const hours = Array.from({length: 24}, (_, h) => fmt.hourOfDay(h));
  const series = (of: ReviewMonth) => of.energy.byHourOfDay.map(value => (value === null ? null : +value.toFixed(2)));
  const own = [{name: monthName(month.period, {t, fmt}), data: series(month)}];
  const all = before ? [...own, {name: monthName(before.period, {t, fmt}), data: series(before)}] : own;
  return {
    chart: {type: 'line'},
    series: all,
    colors: [tokens.grid, tokens.accent].slice(0, all.length),
    stroke: {curve: 'smooth', width: compact ? 2 : 3, dashArray: before ? [0, 6] : [0]},
    legend: {show: before !== null},
    markers: {size: 0},
    xaxis: {categories: hours, tickAmount: compact ? 4 : 8},
    yaxis: {min: 0, labels: {formatter: (v: number) => kw(fmt, v)}},
    tooltip: {shared: true, intersect: false, y: {formatter: (v: number) => kw(fmt, v)}},
  };
}
