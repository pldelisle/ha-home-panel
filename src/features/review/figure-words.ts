// The household's own figures in words (spec 45, Review 16): each figure's value in its unit (a count of hours, days or times), its sentence against the same days
// last year (higher or lower in percent; a temperature in degrees), the sheet's figures, and its chart (the value of each day as bars).
// Pattern: functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), as appliance-words.ts: the period's documents (figures.ts) in,
// worded view models out; a comparison is the core's `compare`, so the card's sentence and its figures cannot disagree.
// Must not: import Lit or the DOM, compute a figure the documents do not hold, read the clock, or word a string but through `t`.
import {noonOf, whole} from '../../core/i18n/format.ts';
import {mergeOptions, type ChartOptions} from '../../ui/chart-options.ts';
import {thinCategories} from '../../ui/thin-axis.ts';
import type {ReviewChartDeps} from './charts.ts';
import {compare, type Comparison} from './core.ts';
import type {ReviewFigure} from './figures.ts';
import type {ReviewMonth} from './model.ts';
import {figure, NONE, pctOf, thanWords, type FigureView, type WordDeps} from './words.ts';

/** A figure in degrees is compared in degrees, not in percent. */
const isTemperature = (fig: ReviewFigure) =>
  fig.now?.unit === '°C' && ['mean', 'max', 'min'].includes(fig.source.spec.how);

/** A value of the figure, worded in its unit: a count of hours, days or times; an amount whole from 100, one decimal under it. */
export function valueWords(fig: ReviewFigure, n: number, {t, fmt}: Pick<WordDeps, 't' | 'fmt'>): string {
  const {how} = fig.source.spec;
  if (how === 'hours_above') return t('review.figure.hours', {n: Math.round(n)});
  if (how === 'days_above') return t('review.dayCount', {n: Math.round(n)});
  if (how === 'runs') return t('review.figure.times', {n: Math.round(n)});
  const unit = fig.now?.unit ?? fig.lastYear?.unit ?? null;
  return [Math.abs(n) >= 100 ? whole(fmt, n) : fmt.fixed(n, 1), unit].filter(Boolean).join(' ');
}

/** The figure against the same days last year. */
export const figureComparison = (fig: ReviewFigure): Comparison =>
  fig.now?.value == null
    ? NONE
    : compare(fig.now.value, fig.lastYear?.value ?? null, [], isTemperature(fig) ? 'temperature' : 'amount');

/** How the figure differs: "12%", or "1.2 °C" for a temperature. */
const diffWords = (fig: ReviewFigure, comparison: Comparison, deps: WordDeps) =>
  isTemperature(fig)
    ? `${deps.fmt.fixed(Math.abs(comparison.delta ?? 0), 1)} °C`
    : deps.t('review.percent', {n: pctOf(comparison)});

/** The card's sentence: the value against last year ("4 times, 20% lower than November last year"), what is wrong, or nothing read. */
export function figureHeadline(month: ReviewMonth, fig: ReviewFigure, deps: WordDeps): string {
  const {t} = deps;
  if (!fig.source.statistics) return t('review.figure.noStatistics');
  if (fig.now?.value == null) return t('review.figure.nothing', {kind: month.period.kind});
  const comparison = figureComparison(fig);
  return t('review.figure.headline', {
    direction: comparison.direction ?? 'none',
    value: valueWords(fig, fig.now.value, deps),
    diff: diffWords(fig, comparison, deps),
    than: thanWords(month, comparison, deps),
    as: thanWords(month, comparison, deps, 'as'),
  });
}

/** What the figure is, for its row: "Total", "Hours above 100". */
export const howWords = (fig: ReviewFigure, {t, fmt}: Pick<WordDeps, 't' | 'fmt'>): string =>
  t('review.figure.how', {
    how: fig.source.spec.how,
    threshold: fig.source.spec.threshold === null ? '' : fmt.number(fig.source.spec.threshold),
  });

/** The sheet's figures: the value against last year, then the busiest day. */
export function figureSheetFigures(month: ReviewMonth, fig: ReviewFigure, deps: WordDeps): FigureView[] {
  const now = fig.now;
  if (!now || now.value === null) return [];
  const comparison = figureComparison(fig);
  const write = (n: number | null | undefined) => (n === null || n === undefined ? '' : valueWords(fig, n, deps));
  const main = figure(
    'value',
    howWords(fig, deps),
    write(now.value),
    write(fig.lastYear?.value),
    comparison,
    month,
    deps,
  );
  // a temperature's change is in degrees, as the Weather card's
  const view = isTemperature(fig)
    ? {
        ...main,
        delta:
          comparison.direction === null
            ? ''
            : comparison.direction === 'same'
              ? '≈'
              : `${comparison.direction === 'more' ? '+' : '−'}${diffWords(fig, comparison, deps)}`,
      }
    : main;
  const days = now.daily.filter((d): d is {day: string; value: number} => d.value !== null);
  const top = days.reduce<{day: string; value: number} | null>(
    (best, d) => (!best || d.value > best.value ? d : best),
    null,
  );
  return [
    view,
    ...(top && days.length > 1
      ? [
          figure(
            'topDay',
            deps.t('review.figure.topDay'),
            `${deps.fmt.date(noonOf(top.day, deps.fmt))}, ${write(top.value)}`,
            '',
            NONE,
            month,
            deps,
          ),
        ]
      : []),
  ];
}

/** The sheet's chart: the figure's value each day. */
export function figureOptions(fig: ReviewFigure, {fmt, t, tokens, compact}: ReviewChartDeps): ChartOptions {
  const daily = fig.now?.daily ?? [];
  const days = daily.map(row => fmt.date(noonOf(row.day, fmt)));
  const write = (v: number) => valueWords(fig, v, {t, fmt});
  return mergeOptions(
    {
      chart: {type: 'bar'},
      series: [
        {name: fig.source.spec.name, data: daily.map(row => (row.value === null ? null : +row.value.toFixed(2)))},
      ],
      colors: [tokens.accent],
      plotOptions: {bar: {borderRadius: 3, borderRadiusApplication: 'end', columnWidth: '64%'}},
      stroke: {show: true, colors: [tokens.card], width: compact ? 1 : 2},
      legend: {show: false},
      dataLabels: {enabled: false},
      yaxis: {labels: {formatter: write}},
      tooltip: {y: {formatter: write}},
    },
    thinCategories(days, 5, days.length, compact),
  );
}
