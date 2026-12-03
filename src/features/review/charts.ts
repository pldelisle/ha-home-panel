// The Review's charts as plain data: the electricity sheet's use per day, stacked (from the grid, solar used directly, from the battery) with what went back to the grid below the axis; the Costs sheet's cost per day; the
// Where it went sheet's uses as horizontal bars.
// Pattern: functional core (Bernhardt, Boundaries) behind <hp-chart> (ADR 0027): options are data, never ApexCharts instances, every number is written by `fmt`, and the colours are the Energy tab's tokens the element resolved,
// so grid, solar, battery and returned have one colour on both tabs (docs/design.md "Review").
// Must not: import Lit, the DOM or the library, read the clock or a token itself (the element hands them in), or write a word a person reads outside `t`.
import {noonOf, whole, type Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {mergeOptions, type ChartOptions} from '../../ui/chart-options.ts';
import {thinCategories} from '../../ui/thin-axis.ts';
import type {ReviewMonth} from './model.ts';
import {useBars} from './uses.ts';
import {cash} from './words.ts';

/** The colours a Review chart reads, resolved from the kit's tokens by the element. */
export interface ReviewTokens {
  grid: string;
  solar: string;
  battery: string;
  returned: string;
  card: string;
  /** The Review's own colour, for a series that is no flow (a cost, a use). */
  accent: string;
}

export interface ReviewChartDeps {
  fmt: Formatters;
  t: Translate;
  tokens: ReviewTokens;
  /** A phone: thinner strokes and fewer labels. */
  compact: boolean;
  /** The house's currency, for the Costs chart's amounts. */
  currency?: string | null;
}

/** About how many days a phone's axis labels. */
const PHONE_LABELS = 5;

type Flow = 'grid' | 'solar' | 'battery' | 'returned';

/** The flows a month draws: the grid always, solar and the battery when the house has them, returned when anything went back. */
export function dailyFlows(month: ReviewMonth): Flow[] {
  const {energy} = month;
  return [
    'grid',
    ...(energy.solar !== null ? (['solar'] as const) : []),
    ...(energy.fromBattery !== null ? (['battery'] as const) : []),
    ...(energy.exported > 0 ? (['returned'] as const) : []),
  ];
}

/** The electricity sheet's chart: a stacked bar a day, returned energy as a negative bar under the axis. */
export function dailyOptions(month: ReviewMonth, {fmt, t, tokens, compact}: ReviewChartDeps): ChartOptions {
  const rows = month.energy.daily;
  const days = rows.map(row => fmt.date(noonOf(row.day, fmt)));
  const flows = dailyFlows(month);
  const value: Record<Flow, (row: (typeof rows)[number]) => number> = {
    grid: row => row.grid,
    solar: row => row.solarDirect,
    battery: row => row.battery,
    returned: row => -row.returned,
  };
  const names: Record<Flow, string> = {
    grid: t('review.series.grid'),
    solar: t('review.series.solar'),
    battery: t('review.series.battery'),
    returned: t('review.series.returned'),
  };
  return mergeOptions(
    {
      chart: {type: 'bar', stacked: true},
      series: flows.map(flow => ({name: names[flow], data: rows.map(row => +value[flow](row).toFixed(2))})),
      colors: flows.map(flow => tokens[flow]),
      plotOptions: {
        bar: {borderRadius: 3, borderRadiusApplication: 'end', borderRadiusWhenStacked: 'last', columnWidth: '64%'},
      },
      stroke: {show: true, colors: [tokens.card], width: compact ? 1 : 2},
      legend: {show: flows.length > 1},
      yaxis: {labels: {formatter: (v: number) => `${whole(fmt, v)} kWh`}},
      tooltip: {shared: true, intersect: false, y: {formatter: (v: number) => `${fmt.fixed(Math.abs(v), 1)} kWh`}},
    },
    thinCategories(days, PHONE_LABELS, days.length, compact),
  );
}

/** The Costs sheet's chart: what each day cost, its fixed part included. */
export function costOptions(month: ReviewMonth, {fmt, t, tokens, compact, currency}: ReviewChartDeps): ChartOptions {
  const rows = month.energy.daily;
  const days = rows.map(row => fmt.date(noonOf(row.day, fmt)));
  const deps = {t, fmt, currency: currency ?? null};
  return mergeOptions(
    {
      chart: {type: 'bar'},
      series: [{name: t('review.series.cost'), data: rows.map(row => +(row.cost ?? 0).toFixed(2))}],
      colors: [tokens.accent],
      plotOptions: {bar: {borderRadius: 3, borderRadiusApplication: 'end', columnWidth: '64%'}},
      stroke: {show: true, colors: [tokens.card], width: compact ? 1 : 2},
      legend: {show: false},
      yaxis: {labels: {formatter: (v: number) => cash(v, 'headline', deps)}},
      tooltip: {y: {formatter: (v: number) => cash(v, 'cents', deps)}},
    },
    thinCategories(days, PHONE_LABELS, days.length, compact),
  );
}

/** The Where it went sheet's chart: each top-level use and everything else, largest first, as horizontal bars. */
export function usesOptions(month: ReviewMonth, {fmt, t, tokens, compact}: ReviewChartDeps): ChartOptions {
  const {names, kwh} = useBars(month, {t, fmt});
  return {
    chart: {type: 'bar'},
    series: [{name: t('review.fig.used'), data: kwh}],
    colors: [tokens.grid],
    plotOptions: {bar: {horizontal: true, borderRadius: 3, borderRadiusApplication: 'end', barHeight: '62%'}},
    stroke: {show: true, colors: [tokens.card], width: compact ? 1 : 2},
    legend: {show: false},
    dataLabels: {enabled: false},
    // a few round ticks, the unit once in the tooltip and the sheet's table, so a phone's axis does not crowd
    xaxis: {categories: names, tickAmount: compact ? 3 : 5, labels: {formatter: (v: string) => whole(fmt, Number(v))}},
    tooltip: {y: {formatter: (v: number) => `${fmt.fixed(v, 1)} kWh`}},
  };
}
