// The heat pump's and the car's cards and sheets in words (spec 45, Review 13): the heat pump's electricity per degree day against last year, its heat and COP; the car's
// km driven, the kWh charged at home and per 100 km, what charging cost (each hour at its price, as the uses are priced), its sessions; and the sheets' charts (the heat
// pump's electricity per day as bars against the day's degree days as a line, the car's km per day).
// Pattern: functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), as words.ts: the period's documents (model.ts, appliances.ts,
// weather.ts) in, worded view models out; a comparison is the core's `compare` (3 % for an amount), so a card's sentence and its figures cannot disagree.
// Must not: import Lit or the DOM, compute a figure the documents do not hold, read the clock, or word a string but through `t`.
import {noonOf, whole} from '../../core/i18n/format.ts';
import {mergeOptions, type ChartOptions} from '../../ui/chart-options.ts';
import {thinCategories} from '../../ui/thin-axis.ts';
import {MIN_KM, type CarPeriod, type HeatPumpPeriod, type ReviewAppliances} from './appliances.ts';
import type {ReviewChartDeps} from './charts.ts';
import {compare, DEGREE_DAY_BASE, type Comparison} from './core.ts';
import type {ReviewMonth} from './model.ts';
import type {MonthWeather} from './weather.ts';
import {cash, figure, kwhFigure, NONE, pctOf, thanWords, type FigureView, type WordDeps} from './words.ts';

const kwhOf = (deps: WordDeps) => (n: number | null | undefined) =>
  n === null || n === undefined ? '' : `${kwhFigure(deps.fmt, n)} kWh`;
const kmOf = (deps: WordDeps) => (n: number | null | undefined) =>
  n === null || n === undefined ? '' : `${whole(deps.fmt, n)} km`;

/** The heat pump's kWh per degree day, now and last year: null without degree days. */
export function perDegreeDay(
  appliances: ReviewAppliances,
  weather: MonthWeather | null,
): {now: number | null; then: number | null} {
  const over = (hp: HeatPumpPeriod | null, dd: number | null | undefined) =>
    hp && dd && dd > 0 ? hp.electricity / dd : null;
  return {
    now: over(appliances.heatPump, weather?.month?.degreeDays),
    then: over(appliances.lastYear.heatPump, weather?.lastYear?.degreeDays),
  };
}

/** The heat pump's coefficient of performance: the heat it delivered over the electricity it used; null without heat. */
export const copOf = (hp: HeatPumpPeriod | null): number | null =>
  hp && hp.heat !== null && hp.electricity > 0 ? hp.heat / hp.electricity : null;

/** The heat pump's sentence: its use per degree day against last year, else its electricity. */
export function heatPumpHeadline(
  month: ReviewMonth,
  appliances: ReviewAppliances,
  weather: MonthWeather | null,
  deps: WordDeps,
): string {
  const {now, then} = perDegreeDay(appliances, weather);
  const comparison = now === null ? NONE : compare(now, then, [], 'amount');
  return deps.t('review.heatPump.headline', {
    direction: comparison.direction ?? 'none',
    pct: pctOf(comparison),
    than: thanWords(month, comparison, deps),
    as: thanWords(month, comparison, deps, 'as'),
    kwh: kwhFigure(deps.fmt, appliances.heatPump?.electricity ?? 0),
  });
}

/** The heat pump's figures: its electricity and per degree day against last year, then the heat it delivered and its COP when the house measures heat. */
export function heatPumpFigures(
  month: ReviewMonth,
  appliances: ReviewAppliances,
  weather: MonthWeather | null,
  deps: WordDeps,
): FigureView[] {
  const hp = appliances.heatPump;
  if (!hp) return [];
  const {t, fmt} = deps;
  const kwh = kwhOf(deps);
  const before = appliances.lastYear.heatPump;
  const versus = (now: number | null, then: number | null): Comparison =>
    now === null ? NONE : compare(now, then, [], 'amount');
  const {now, then} = perDegreeDay(appliances, weather);
  const perDd = (n: number | null) => (n === null ? '' : `${fmt.fixed(n, 2)} kWh`);
  const cop = copOf(hp);
  const lastCop = copOf(before);
  return [
    figure(
      'electricity',
      t('review.fig.used'),
      kwh(hp.electricity),
      kwh(before?.electricity),
      versus(hp.electricity, before?.electricity ?? null),
      month,
      deps,
    ),
    ...(now === null
      ? []
      : [
          figure('perDegreeDay', t('review.fig.perDegreeDay'), perDd(now), perDd(then), versus(now, then), month, deps),
        ]),
    ...(hp.heat === null
      ? []
      : [
          figure(
            'heat',
            t('review.fig.heat'),
            kwh(hp.heat),
            kwh(before?.heat),
            versus(hp.heat, before?.heat ?? null),
            month,
            deps,
          ),
        ]),
    ...(cop === null
      ? []
      : [
          figure(
            'cop',
            t('review.fig.cop'),
            fmt.fixed(cop, 1),
            lastCop === null ? '' : fmt.fixed(lastCop, 1),
            versus(cop, lastCop),
            month,
            deps,
          ),
        ]),
  ];
}

/** What charging cost: the hours at their price where the charger is one of the month's uses, else its kWh at the month's price of a kWh; null without a price. */
export function chargingCost(
  month: ReviewMonth,
  car: CarPeriod,
  stat: string | null,
  uses: readonly {stats: string[]; key: string}[],
): number | null {
  if (car.kwh === null) return null;
  const use = stat ? uses.find(u => u.stats.includes(stat)) : undefined;
  const priced = use ? month.energy.uses.find(u => u.key === use.key)?.cost : undefined;
  if (priced !== undefined && priced !== null) return priced;
  const perKwh = month.energy.cost.perKwh;
  return perKwh === null ? null : car.kwh * perKwh;
}

/** The kWh per 100 km, when the car drove more than `MIN_KM` and charged at home. */
export const per100Km = (car: CarPeriod | null): number | null =>
  car && car.km !== null && car.kwh !== null && car.km > MIN_KM ? (car.kwh / car.km) * 100 : null;

/** The car's sentence: km driven and kWh charged at home. */
export function carHeadline(appliances: ReviewAppliances, deps: WordDeps): string {
  const car = appliances.car;
  const {t, fmt} = deps;
  const km = car?.km ?? null;
  const kwh = car?.kwh ?? null;
  return t('review.car.headline', {
    kind: km !== null && kwh !== null ? 'both' : km !== null ? 'km' : kwh !== null ? 'kwh' : 'none',
    km: whole(fmt, km ?? 0),
    kwh: kwhFigure(fmt, kwh ?? 0),
  });
}

/** The car's figures: km and kWh charged against last year, kWh per 100 km, what charging cost, and a month's sessions. */
export function carFigures(
  month: ReviewMonth,
  appliances: ReviewAppliances,
  cost: number | null,
  deps: WordDeps,
): FigureView[] {
  const car = appliances.car;
  if (!car) return [];
  const {t, fmt} = deps;
  const before = appliances.lastYear.car;
  const versus = (now: number | null, then: number | null | undefined): Comparison =>
    now === null ? NONE : compare(now, then ?? null, [], 'amount');
  const per = per100Km(car);
  const lastPer = per100Km(before);
  const perWords = (n: number | null) => (n === null ? '' : `${fmt.fixed(n, 1)} kWh`);
  return [
    ...(car.km === null
      ? []
      : [
          figure(
            'km',
            t('review.fig.km'),
            kmOf(deps)(car.km),
            kmOf(deps)(before?.km),
            versus(car.km, before?.km),
            month,
            deps,
          ),
        ]),
    ...(car.kwh === null
      ? []
      : [
          figure(
            'charged',
            t('review.fig.charged'),
            kwhOf(deps)(car.kwh),
            kwhOf(deps)(before?.kwh),
            versus(car.kwh, before?.kwh),
            month,
            deps,
          ),
        ]),
    ...(per === null
      ? []
      : [
          figure('per100', t('review.fig.per100'), perWords(per), perWords(lastPer), versus(per, lastPer), month, deps),
        ]),
    ...(cost === null
      ? []
      : [figure('cost', t('review.fig.chargingCost'), cash(cost, 'cents', deps), '', NONE, month, deps)]),
    ...(month.period.kind === 'month' && car.kwh !== null && car.sessions.length > 0
      ? [figure('sessions', t('review.fig.sessions'), fmt.integer(car.sessions.length), '', NONE, month, deps)]
      : []),
  ];
}

/** The car's sessions, worded for the sheet's table: when each began, how long it ran, its kWh and its highest power. */
export function sessionRows(
  car: CarPeriod,
  {fmt}: WordDeps,
): {key: string; when: string; length: string; kwh: string; peak: string}[] {
  return car.sessions.map(session => ({
    key: String(session.start),
    when: `${fmt.dateWeekday(session.start)}, ${fmt.hour(session.start)}`,
    length: fmt.durationShort(session.end - session.start),
    kwh: `${fmt.fixed(session.kwh, 1)} kWh`,
    peak: `${fmt.fixed(session.peak, 1)} kW`,
  }));
}

/** The heat pump sheet's chart: its electricity each day as bars, the day's degree days as a line on a second axis. */
export function heatPumpOptions(
  hp: HeatPumpPeriod,
  weather: MonthWeather | null,
  {fmt, t, tokens, compact}: ReviewChartDeps,
): ChartOptions {
  const days = hp.daily.map(row => fmt.date(noonOf(row.day, fmt)));
  const means = new Map((weather?.month?.days ?? []).map(row => [row.day, row.mean]));
  const degreeDays = hp.daily.map(row => {
    const mean = means.get(row.day);
    return mean === null || mean === undefined ? null : +Math.max(0, DEGREE_DAY_BASE['°C'] - mean).toFixed(1);
  });
  return mergeOptions(
    {
      chart: {type: 'line'},
      series: [
        {
          type: 'column',
          name: t('review.fig.used'),
          data: hp.daily.map(row => (row.kwh === null ? null : +row.kwh.toFixed(1))),
        },
        ...(weather?.month ? [{type: 'line', name: t('review.fig.degreeDays'), data: degreeDays}] : []),
      ],
      colors: [tokens.grid, tokens.accent],
      stroke: {width: [0, compact ? 2 : 3], curve: 'smooth'},
      plotOptions: {bar: {borderRadius: 3, borderRadiusApplication: 'end', columnWidth: '64%'}},
      legend: {show: true},
      markers: {size: 0},
      dataLabels: {enabled: false},
      yaxis: [
        {labels: {formatter: (v: number) => `${fmt.fixed(v, 0)} kWh`}},
        ...(weather?.month ? [{opposite: true, labels: {formatter: (v: number) => fmt.fixed(v, 0)}}] : []),
      ],
      tooltip: {shared: true, intersect: false},
    },
    thinCategories(days, 5, days.length, compact),
  );
}

/** The car sheet's chart: the km of each day. */
export function kmOptions(car: CarPeriod, {fmt, t, tokens, compact}: ReviewChartDeps): ChartOptions {
  const days = car.daily.map(row => fmt.date(noonOf(row.day, fmt)));
  return mergeOptions(
    {
      chart: {type: 'bar'},
      series: [{name: t('review.fig.km'), data: car.daily.map(row => (row.km === null ? null : Math.round(row.km)))}],
      colors: [tokens.grid],
      plotOptions: {bar: {borderRadius: 3, borderRadiusApplication: 'end', columnWidth: '64%'}},
      stroke: {show: true, colors: [tokens.card], width: compact ? 1 : 2},
      legend: {show: false},
      dataLabels: {enabled: false},
      yaxis: {labels: {formatter: (v: number) => `${whole(fmt, v)} km`}},
      tooltip: {y: {formatter: (v: number) => `${whole(fmt, v)} km`}},
    },
    thinCategories(days, 5, days.length, compact),
  );
}
