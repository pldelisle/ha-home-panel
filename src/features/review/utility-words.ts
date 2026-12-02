// The Water and Gas cards and sheets in words (spec 45, Review 15): the water used against last year and per day; the gas used against last year, per heating
// degree day, and split into heating and hot water with cooking (gas.ts, on the days the weather has a mean, the base from earlier months with no heating
// where the period has no fit), or that the two cannot be told apart; and the sheets' charts (the water of each day; each day's gas against its degree days
// with the fitted line).
// Pattern: functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), as appliance-words.ts: the period's documents (model.ts with
// its `utilities`, weather.ts) in, worded view models out; a comparison is the core's `compare`, so a card's sentence and its figures cannot disagree.
// Must not: import Lit or the DOM, compute a figure the documents do not hold but the split, read the clock, or word a string but through `t`.
import {noonOf, whole} from '../../core/i18n/format.ts';
import {mergeOptions, type ChartOptions} from '../../ui/chart-options.ts';
import {thinCategories} from '../../ui/thin-axis.ts';
import type {ReviewChartDeps} from './charts.ts';
import {
  compare,
  DEGREE_DAY_BASE,
  earlierBase,
  fitGas,
  gasSplit,
  type Comparison,
  type GasDay,
  type GasPeriod,
  type GasSplit,
  type UtilityDay,
} from './core.ts';
import type {ReviewMonth} from './model.ts';
import type {MonthWeather} from './weather.ts';
import {cash, figure, NONE, pctOf, thanWords, type FigureView, type WordDeps} from './words.ts';

const versus = (now: number | null, then: number | null | undefined): Comparison =>
  now === null ? NONE : compare(now, then ?? null, [], 'amount');

/** An amount in its unit: whole from 100, one decimal under it; the unit after a space, or none when the meter names none. */
export const amountOf = ({fmt}: WordDeps, n: number, unit: string | null): string =>
  [n >= 100 ? whole(fmt, n) : fmt.fixed(n, 1), unit].filter(Boolean).join(' ');

/** A period read something when one of its days has a reading. */
const read = (daily: readonly UtilityDay[] | undefined): boolean => !!daily?.some(day => day.value !== null);

/** The water of the period and of the same days last year (null when last year's meter read nothing). */
function water(month: ReviewMonth) {
  const now = month.energy.utilities.water;
  const before = month.utilities.lastYear.water;
  return {now, then: before && read(before.daily) && before.unit === now?.unit ? before : null};
}

function gas(month: ReviewMonth) {
  const now = month.energy.utilities.gas;
  const before = month.utilities.lastYear.gas;
  return {now, then: before && read(before.daily) && before.unit === now?.unit ? before : null};
}

/** The house has water, or gas, in the energy dashboard. */
export const hasWater = (month: ReviewMonth): boolean => month.energy.utilities.water !== null;
export const hasGas = (month: ReviewMonth): boolean => month.energy.utilities.gas !== null;

/** The Water card's sentence: what the house used, against last year. */
export function waterHeadline(month: ReviewMonth, deps: WordDeps): string {
  const {now, then} = water(month);
  const comparison = versus(now?.total ?? null, then?.total);
  return deps.t('review.water.headline', {
    direction: comparison.direction ?? 'none',
    pct: pctOf(comparison),
    than: thanWords(month, comparison, deps),
    as: thanWords(month, comparison, deps, 'as'),
    amount: amountOf(deps, now?.total ?? 0, now?.unit ?? null),
  });
}

/** The Water figures: what it used and per day, against last year. */
export function waterFigures(month: ReviewMonth, deps: WordDeps): FigureView[] {
  const {now, then} = water(month);
  if (!now) return [];
  const {t} = deps;
  const days = (daily: readonly UtilityDay[]) => Math.max(1, daily.length);
  const perDay = now.total / days(now.daily);
  const lastPerDay = then ? then.total / days(then.daily) : null;
  const words = (n: number | null | undefined) => (n === null || n === undefined ? '' : amountOf(deps, n, now.unit));
  return [
    figure(
      'used',
      t('review.fig.used'),
      words(now.total),
      words(then?.total),
      versus(now.total, then?.total),
      month,
      deps,
    ),
    figure('perDay', t('review.fig.perDay'), words(perDay), words(lastPerDay), versus(perDay, lastPerDay), month, deps),
  ];
}

/** Each day's gas and degree days, from the weather's day means (°C, against 18 °C). */
export function gasDays(gasPeriod: GasPeriod, weather: MonthWeather | null): GasDay[] {
  const means = new Map((weather?.month?.days ?? []).map(row => [row.day, row.mean]));
  return gasPeriod.daily.map(row => {
    const mean = means.get(row.day);
    return {
      gas: row.value,
      degreeDays: mean === null || mean === undefined ? null : Math.max(0, DEGREE_DAY_BASE['°C'] - mean),
    };
  });
}

/** The period's gas split: `review.gas_use`, the fit on its days, else the earlier months with no heating; null when it cannot be told apart. */
export function splitOf(month: ReviewMonth, weather: MonthWeather | null, hotWaterOnly: boolean): GasSplit | null {
  const own = month.energy.utilities.gas;
  if (!own) return null;
  const {period} = month;
  const before = period.kind === 'month' ? period : {year: period.startYear, month: period.startMonth};
  return gasSplit({
    total: own.total,
    days: gasDays(own, weather),
    hotWaterOnly,
    earlierBase: earlierBase(month.utilities.gasMonths, weather?.month?.normal?.months, before),
  });
}

/** The Gas card's sentence: what the house used, against last year. */
export function gasHeadline(month: ReviewMonth, deps: WordDeps): string {
  const {now, then} = gas(month);
  const comparison = versus(now?.total ?? null, then?.total);
  return deps.t('review.gas.headline', {
    direction: comparison.direction ?? 'none',
    pct: pctOf(comparison),
    than: thanWords(month, comparison, deps),
    as: thanWords(month, comparison, deps, 'as'),
    amount: amountOf(deps, now?.total ?? 0, now?.unit ?? null),
  });
}

/** The line under the Gas figures when the split cannot be made; empty when it can (or the house has no gas). */
export const gasSplitNote = (month: ReviewMonth, split: GasSplit | null, {t}: WordDeps): string =>
  hasGas(month) && split === null ? t('review.gas.noSplit', {kind: month.period.kind}) : '';

/** The Gas figures: what it used and per degree day against last year, then heating and hot water with cooking when they can be told apart. */
export function gasFigures(
  month: ReviewMonth,
  weather: MonthWeather | null,
  split: GasSplit | null,
  deps: WordDeps,
): FigureView[] {
  const {now, then} = gas(month);
  if (!now) return [];
  const {t, fmt} = deps;
  const words = (n: number | null | undefined) => (n === null || n === undefined ? '' : amountOf(deps, n, now.unit));
  const per = (total: number | undefined, dd: number | null | undefined) =>
    total !== undefined && dd ? total / dd : null;
  const perDd = per(now.total, weather?.month?.degreeDays);
  const lastPerDd = per(then?.total, weather?.lastYear?.degreeDays);
  const perWords = (n: number | null) => (n === null ? '' : [fmt.fixed(n, 2), now.unit].filter(Boolean).join(' '));
  const share = (n: number) => t('review.percent', {n: now.total > 0 ? Math.round((n / now.total) * 100) : 0});
  const part = (key: string, label: string, n: number) =>
    figure(key, label, `${words(n)} (${share(n)})`, '', NONE, month, deps);
  return [
    figure(
      'used',
      t('review.fig.used'),
      words(now.total),
      words(then?.total),
      versus(now.total, then?.total),
      month,
      deps,
    ),
    ...(perDd === null
      ? []
      : [
          figure(
            'perDegreeDay',
            t('review.fig.perDegreeDay'),
            perWords(perDd),
            perWords(lastPerDd),
            versus(perDd, lastPerDd),
            month,
            deps,
          ),
        ]),
    ...(split === null
      ? []
      : [
          part('heating', t('review.fig.gasHeating'), split.heating),
          part('hotWater', t('review.fig.gasHotWater'), split.hotWater),
        ]),
  ];
}

/** The Gas sheet: the card's figures, then what it cost, a day's hot water and cooking, and how well the line holds. */
export function gasSheetFigures(
  month: ReviewMonth,
  weather: MonthWeather | null,
  split: GasSplit | null,
  deps: WordDeps,
): FigureView[] {
  const {t, fmt} = deps;
  const own = month.energy.utilities.gas;
  const cost = month.energy.cost.gas;
  const lastCost = month.lastYear?.cost.gas ?? null;
  const cell = (key: string, label: string, value: string) => figure(key, label, value, '', NONE, month, deps);
  return [
    ...gasFigures(month, weather, split, deps),
    ...(cost === null
      ? []
      : [
          figure(
            'cost',
            t('review.fig.gasCost'),
            cash(cost, 'cents', deps),
            lastCost === null ? '' : cash(lastCost, 'cents', deps),
            versus(cost, lastCost),
            month,
            deps,
          ),
        ]),
    ...(split?.base == null || !own
      ? []
      : [cell('base', t('review.fig.gasBase'), amountOf(deps, split.base, own.unit))]),
    ...(split?.r2 == null ? [] : [cell('fit', t('review.fig.gasFit'), fmt.fixed(split.r2, 2))]),
  ];
}

/** The Water sheet's chart: what the house used each day. */
export function waterOptions(month: ReviewMonth, {fmt, t, tokens, compact}: ReviewChartDeps): ChartOptions {
  const own = month.energy.utilities.water;
  const daily = own?.daily ?? [];
  const unit = own?.unit ?? 'L';
  const days = daily.map(row => fmt.date(noonOf(row.day, fmt)));
  return mergeOptions(
    {
      chart: {type: 'bar'},
      series: [
        {name: t('review.fig.used'), data: daily.map(row => (row.value === null ? null : Math.round(row.value)))},
      ],
      colors: [tokens.accent],
      plotOptions: {bar: {borderRadius: 3, borderRadiusApplication: 'end', columnWidth: '64%'}},
      stroke: {show: true, colors: [tokens.card], width: compact ? 1 : 2},
      legend: {show: false},
      dataLabels: {enabled: false},
      yaxis: {labels: {formatter: (v: number) => `${whole(fmt, v)} ${unit}`}},
      tooltip: {y: {formatter: (v: number) => `${whole(fmt, v)} ${unit}`}},
    },
    thinCategories(days, 5, days.length, compact),
  );
}

/** The Gas sheet's chart: each day's gas against its degree days, and the fitted line across them when the split is the fit's. */
export function gasOptions(
  month: ReviewMonth,
  weather: MonthWeather | null,
  split: GasSplit | null,
  {fmt, t, tokens, compact}: ReviewChartDeps,
): ChartOptions {
  const own = month.energy.utilities.gas;
  const unit = own?.unit ?? '';
  const points = (own ? gasDays(own, weather) : []).flatMap(d =>
    d.gas !== null && d.degreeDays !== null ? [[+d.degreeDays.toFixed(1), +d.gas.toFixed(2)]] : [],
  );
  const xs = points.map(([x]) => x);
  const fit = split?.method === 'fit' ? fitGas(own ? gasDays(own, weather) : []) : null;
  const line =
    fit && xs.length ? [Math.min(...xs), Math.max(...xs)].map(x => [x, +(fit.base + fit.k * x).toFixed(2)]) : [];
  const amount = (v: number) => [fmt.fixed(v, 1), unit].filter(Boolean).join(' ');
  return {
    chart: {type: 'line'},
    series: [
      {type: 'scatter', name: t('review.fig.used'), data: points},
      ...(line.length ? [{type: 'line', name: t('review.gas.fitLine'), data: line}] : []),
    ],
    colors: [tokens.accent, tokens.grid],
    stroke: {width: [0, compact ? 2 : 3]},
    markers: {size: [compact ? 3 : 4, 0]},
    legend: {show: line.length > 0},
    dataLabels: {enabled: false},
    xaxis: {
      type: 'numeric',
      tickAmount: compact ? 4 : 6,
      title: {text: t('review.fig.degreeDays')},
      labels: {formatter: (v: string) => fmt.fixed(Number(v), 0)},
    },
    yaxis: {labels: {formatter: amount}},
    tooltip: {shared: false, intersect: true, y: {formatter: amount}},
  };
}
