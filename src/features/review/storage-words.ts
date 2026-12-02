// The Solar and Battery cards and sheets in words (spec 45, Review 14): what the panels made against last year, the share the house used, the sunshine against
// normal and their highest power; what the batteries took and gave, their round trip, cycles, full days, highest power each way and what they were worth, a
// battery's own figures when there are several; and the sheets' charts (the production of each day; what the batteries took and gave each day).
// Pattern: functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), as appliance-words.ts: the period's documents (model.ts with its
// `storage`, weather.ts) in, worded view models out; a comparison is the core's `compare`, so a card's sentence and its figures cannot disagree.
// Must not: import Lit or the DOM, compute a figure the documents do not hold, read the clock, or word a string but through `t`.
import {noonOf} from '../../core/i18n/format.ts';
import {mergeOptions, type ChartOptions} from '../../ui/chart-options.ts';
import {thinCategories} from '../../ui/thin-axis.ts';
import type {ReviewChartDeps} from './charts.ts';
import {compare, MIN_CHARGED_KWH, type BatteryPeriod, type Comparison, type ReviewEnergy} from './core.ts';
import type {ReviewMonth} from './model.ts';
import {sunFigure} from './outside.ts';
import type {MonthWeather} from './weather.ts';
import {cash, figure, kwhFigure, NONE, type FigureView, type WordDeps} from './words.ts';

const kwhOf =
  ({fmt}: WordDeps) =>
  (n: number | null | undefined) =>
    n === null || n === undefined ? '' : `${kwhFigure(fmt, n)} kWh`;
const kwOf = ({fmt}: WordDeps, n: number) => `${fmt.fixed(n, 1)} kW`;
const pct = ({t}: WordDeps, share: number) => t('review.percent', {n: Math.round(share * 100)});
/** A worth that can be a loss (a battery charged at dear hours and discharged at cheap ones): its sign before the amount, "−$0.93". */
const worthOf = (n: number, deps: WordDeps) => (n < 0 ? `−${cash(-n, 'cents', deps)}` : cash(n, 'cents', deps));
const versus = (now: number | null, then: number | null | undefined): Comparison =>
  now === null ? NONE : compare(now, then ?? null, [], 'amount');

/** Every battery added: what they took and gave, their worth (null when one has no price), their round trip. */
export function batteryTotals(batteries: readonly BatteryPeriod[]): {
  charged: number;
  discharged: number;
  efficiency: number | null;
  value: number | null;
} {
  const charged = batteries.reduce((sum, b) => sum + b.charged, 0);
  const discharged = batteries.reduce((sum, b) => sum + b.discharged, 0);
  const values = batteries.map(b => b.value);
  return {
    charged,
    discharged,
    efficiency: charged >= MIN_CHARGED_KWH ? discharged / charged : null,
    value: values.length > 0 && values.every(v => v !== null) ? values.reduce<number>((a, b) => a + (b ?? 0), 0) : null,
  };
}

/** The Solar card's sentence: what the panels made, and the share the house used. */
export function solarHeadline(month: ReviewMonth, deps: WordDeps): string {
  const solar = month.energy.storage?.solar ?? null;
  return deps.t('review.solar.headline', {
    kind: solar?.usedAtHome == null ? 'made' : 'share',
    kwh: kwhFigure(deps.fmt, solar?.produced ?? 0),
    pct: Math.round((solar?.usedAtHome ?? 0) * 100),
  });
}

/** The Solar figures: produced against last year, the share used at home, the sunshine against normal where it is measured, and the highest power. */
export function solarFigures(month: ReviewMonth, weather: MonthWeather | null, deps: WordDeps): FigureView[] {
  const solar = month.energy.storage?.solar;
  if (!solar) return [];
  const {t} = deps;
  const before = month.lastYear?.storage?.solar ?? null;
  const sun = weather ? sunFigure(month, weather, deps) : null;
  return [
    figure(
      'produced',
      t('review.fig.produced'),
      kwhOf(deps)(solar.produced),
      kwhOf(deps)(before?.produced),
      versus(solar.produced, before?.produced),
      month,
      deps,
    ),
    ...(solar.usedAtHome === null
      ? []
      : [figure('usedAtHome', t('review.fig.usedAtHome'), pct(deps, solar.usedAtHome), '', NONE, month, deps)]),
    ...(sun ? [sun] : []),
    ...(solar.peakKw === null
      ? []
      : [figure('peakSolar', t('review.fig.peakSolar'), kwOf(deps, solar.peakKw), '', NONE, month, deps)]),
  ];
}

/** The Battery card's sentence: what the batteries gave back, and the share of what they took. */
export function batteryHeadline(month: ReviewMonth, deps: WordDeps): string {
  const batteries = month.energy.storage?.batteries ?? [];
  const totals = batteryTotals(batteries);
  return deps.t('review.battery.headline', {
    kind: totals.efficiency === null ? 'gave' : 'share',
    many: batteries.length > 1 ? 'yes' : 'no',
    kwh: kwhFigure(deps.fmt, totals.discharged),
    pct: Math.round((totals.efficiency ?? 0) * 100),
  });
}

/** The Battery card's figures, every battery added: charged and discharged against last year, the round trip and what they were worth. */
export function batteryFigures(month: ReviewMonth, deps: WordDeps): FigureView[] {
  const batteries = month.energy.storage?.batteries ?? [];
  if (batteries.length === 0) return [];
  const {t} = deps;
  const now = batteryTotals(batteries);
  const lastBatteries = month.lastYear?.storage?.batteries ?? [];
  const then = lastBatteries.length > 0 ? batteryTotals(lastBatteries) : null;
  return [
    figure(
      'charged',
      t('review.fig.batteryCharged'),
      kwhOf(deps)(now.charged),
      kwhOf(deps)(then?.charged),
      versus(now.charged, then?.charged),
      month,
      deps,
    ),
    figure(
      'discharged',
      t('review.fig.batteryDischarged'),
      kwhOf(deps)(now.discharged),
      kwhOf(deps)(then?.discharged),
      versus(now.discharged, then?.discharged),
      month,
      deps,
    ),
    ...(now.efficiency === null
      ? []
      : [figure('efficiency', t('review.fig.efficiency'), pct(deps, now.efficiency), '', NONE, month, deps)]),
    ...(now.value === null
      ? []
      : [figure('worth', t('review.fig.worth'), worthOf(now.value, deps), '', NONE, month, deps)]),
  ];
}

/** A battery's own figures beyond the card's: its cycles, the days it was full and its highest power each way. */
function batteryExtras(month: ReviewMonth, battery: BatteryPeriod, deps: WordDeps): FigureView[] {
  const {t, fmt} = deps;
  const cell = (key: string, label: string, value: string) => figure(key, label, value, '', NONE, month, deps);
  return [
    ...(battery.cycles === null ? [] : [cell('cycles', t('review.fig.cycles'), fmt.fixed(battery.cycles, 1))]),
    ...(battery.fullDays === null
      ? []
      : [cell('fullDays', t('review.fig.fullDays'), t('review.dayCount', {n: battery.fullDays}))]),
    ...(battery.peakChargeKw === null
      ? []
      : [cell('peakCharge', t('review.fig.peakCharge'), kwOf(deps, battery.peakChargeKw))]),
    ...(battery.peakDischargeKw === null
      ? []
      : [cell('peakDischarge', t('review.fig.peakDischarge'), kwOf(deps, battery.peakDischargeKw))]),
  ];
}

/** The Battery sheet's figures: the card's, and with one battery its own beyond them (several each have a table of their own, `oneBatteryFigures`). */
export function batterySheetFigures(month: ReviewMonth, deps: WordDeps): FigureView[] {
  const batteries = month.energy.storage?.batteries ?? [];
  return [...batteryFigures(month, deps), ...(batteries.length === 1 ? batteryExtras(month, batteries[0], deps) : [])];
}

/** One battery's figures, for its own table when there are several: what it took and gave, its round trip and worth, then its own beyond them. */
export function oneBatteryFigures(month: ReviewMonth, battery: BatteryPeriod, deps: WordDeps): FigureView[] {
  const {t} = deps;
  const cell = (key: string, label: string, value: string) => figure(key, label, value, '', NONE, month, deps);
  return [
    cell('charged', t('review.fig.batteryCharged'), kwhOf(deps)(battery.charged)),
    cell('discharged', t('review.fig.batteryDischarged'), kwhOf(deps)(battery.discharged)),
    ...(battery.efficiency === null
      ? []
      : [cell('efficiency', t('review.fig.efficiency'), pct(deps, battery.efficiency))]),
    ...(battery.value === null ? [] : [cell('worth', t('review.fig.worth'), worthOf(battery.value, deps))]),
    ...batteryExtras(month, battery, deps),
  ];
}

/** A battery's name for its table: the dashboard's, else "Battery 2". */
export const batteryName = (battery: BatteryPeriod, index: number, {t}: Pick<WordDeps, 't'>): string =>
  battery.name ?? t('review.battery.unnamed', {n: index + 1});

const bars = {borderRadius: 3, borderRadiusApplication: 'end', columnWidth: '64%'} as const;

/** The Solar sheet's chart: what the panels made each day. */
export function solarOptions(energy: ReviewEnergy, {fmt, t, tokens, compact}: ReviewChartDeps): ChartOptions {
  const days = energy.daily.map(row => fmt.date(noonOf(row.day, fmt)));
  return mergeOptions(
    {
      chart: {type: 'bar'},
      series: [{name: t('review.fig.produced'), data: energy.daily.map(row => +row.solar.toFixed(1))}],
      colors: [tokens.solar],
      plotOptions: {bar: bars},
      stroke: {show: true, colors: [tokens.card], width: compact ? 1 : 2},
      legend: {show: false},
      dataLabels: {enabled: false},
      yaxis: {labels: {formatter: (v: number) => `${fmt.fixed(v, 0)} kWh`}},
      tooltip: {y: {formatter: (v: number) => `${fmt.fixed(v, 1)} kWh`}},
    },
    thinCategories(days, 5, days.length, compact),
  );
}

/** The Battery sheet's chart: what the batteries took and gave each day, side by side. */
export function batteryOptions(energy: ReviewEnergy, {fmt, t, tokens, compact}: ReviewChartDeps): ChartOptions {
  const days = energy.daily.map(row => fmt.date(noonOf(row.day, fmt)));
  return mergeOptions(
    {
      chart: {type: 'bar'},
      series: [
        {name: t('review.fig.batteryCharged'), data: energy.daily.map(row => +row.charged.toFixed(1))},
        {name: t('review.fig.batteryDischarged'), data: energy.daily.map(row => +row.battery.toFixed(1))},
      ],
      colors: [tokens.grid, tokens.battery],
      plotOptions: {bar: bars},
      stroke: {show: true, colors: [tokens.card], width: compact ? 1 : 2},
      legend: {show: true},
      dataLabels: {enabled: false},
      yaxis: {labels: {formatter: (v: number) => `${fmt.fixed(v, 0)} kWh`}},
      tooltip: {shared: true, intersect: false, y: {formatter: (v: number) => `${fmt.fixed(v, 1)} kWh`}},
    },
    thinCategories(days, 5, days.length, compact),
  );
}
