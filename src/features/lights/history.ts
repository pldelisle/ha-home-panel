// litSeries, litChartOptions and alChartOptions: the history a Lights sheet leads with, as pure functions: how much of a range a room's or a lamp's lights were on, and today's Adaptive Lighting colour temperature.
// Pattern: functional core (Bernhardt, Boundaries) under `LightsHistory` (loader.ts) and `<hp-lights-pane>`: the recorder's state history (`history/history_during_period`, minimal, no attributes: a light's on-time needs only when it
// turned on and off) is cut into buckets of the range, each the mean share of the lights that were on for the time of the bucket, as a percent; the options are ApexCharts' own (ADR 0022), built from the panel's axis, tooltip and formats like Climate's.
// Must not: call the cache (the loader does), read the DOM or the clock (`now` is given), or hold a string the household reads (`t` words each).
import {DAY_MS, HOUR_MS} from '../../core/figures.ts';
import type {HistoryPoint} from '../../core/ha.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {ChartOptions} from '../../ui/chart-options.ts';
import {timeAxis, tooltipDate} from '../../ui/chart-options.ts';
import {RANGES, type Range} from '../../ui/ranges.ts';
import type {CurvePoint} from '../../ui/curve-layout.ts';
import type {AlCurve} from '../../providers/adaptive-lighting.ts';

/** How long one bucket of each range is: the on-time of half an hour over a day, of three hours over a week, of a day over a month and a year. */
export const LIT_BUCKET_MS: Record<Range, number> = {day: HOUR_MS / 2, week: 3 * HOUR_MS, month: DAY_MS, year: DAY_MS};

/** Where a range's history starts, as the cache asks for it: a stable start (the top of the hour) so the same window is one request. */
export const litStart = (range: Range, now: number): Date =>
  new Date(Math.floor(now / HOUR_MS) * HOUR_MS - RANGES[range].days * DAY_MS);

/** One id's on-periods within [start, end): from each reading that says `on` to the next reading, or to `end`. */
function onPeriods(rows: readonly HistoryPoint[], start: number, end: number): [number, number][] {
  const sorted = [...rows].sort((a, b) => a.lastChanged - b.lastChanged);
  return sorted.flatMap((row, i): [number, number][] => {
    if (row.state !== 'on') return [];
    const from = Math.max(row.lastChanged, start);
    const to = Math.min(sorted[i + 1]?.lastChanged ?? end, end);
    return to > from ? [[from, to]] : [];
  });
}

/**
 * The share of the time the lights were on, by bucket, as `[middle of the bucket, percent]`: each bucket is the mean over `ids` of the part of the bucket their light was on (the last, which has not ended, over the time it has had).
 * Empty when the recorder has no reading for any of the lights, so a house that does not record them draws no line.
 */
export function litSeries(
  history: Readonly<Record<string, readonly HistoryPoint[]>>,
  ids: readonly string[],
  range: Range,
  now: number,
): [number, number][] {
  const recorded = ids.filter(id => (history[id]?.length ?? 0) > 0);
  if (!recorded.length) return [];
  const bucket = LIT_BUCKET_MS[range];
  const start = litStart(range, now).getTime();
  const periods = recorded.map(id => onPeriods(history[id], start, now));
  const out: [number, number][] = [];
  for (let from = start; from < now; from += bucket) {
    const to = Math.min(from + bucket, now);
    const on = periods.reduce(
      (sum, list) => sum + list.reduce((n, [a, b]) => n + Math.max(0, Math.min(b, to) - Math.max(a, from)), 0),
      0,
    );
    out.push([from + (to - from) / 2, Math.round((on / ((to - from) * recorded.length)) * 1000) / 10]);
  }
  return out;
}

/** The page's colours a chart is made with, read from its custom properties when a chart is built. */
export interface LightsTokens {
  light: string;
  now: string;
}

export interface LightsChartDeps {
  fmt: Formatters;
  t: Translate;
  tokens: LightsTokens;
  now: number;
}

const percent = (fmt: Pick<Formatters, 'integer'>, value: number | null): string =>
  value == null ? '' : `${fmt.integer(Math.round(value))} %`;

/** The on-time chart: an area of the share of the time on, 0 to 100 percent, over the range's time axis. */
export function litChartOptions(
  name: string,
  points: readonly (readonly [number, number])[],
  range: Range,
  {fmt, tokens, now}: Pick<LightsChartDeps, 'fmt' | 'tokens' | 'now'>,
): ChartOptions {
  return {
    chart: {type: 'area'},
    series: [{name, data: points}],
    colors: [tokens.light],
    stroke: {width: 2.2, curve: 'stepline'},
    fill: {type: 'gradient', gradient: {opacityFrom: 0.4, opacityTo: 0.04}},
    xaxis: timeAxis(RANGES[range].days, now, fmt),
    yaxis: {min: 0, max: 100, tickAmount: 4, labels: {formatter: (value: number | null) => percent(fmt, value)}},
    tooltip: {
      x: {formatter: tooltipDate(RANGES[range].tooltip, fmt)},
      y: {formatter: (value: number | null) => percent(fmt, value)},
    },
  };
}

/** The Adaptive Lighting chart: today's colour temperature in kelvin over the local day, with a line at now. */
export function alChartOptions(
  points: readonly CurvePoint[],
  curve: Pick<AlCurve, 'minK' | 'maxK'>,
  {fmt, t, tokens, now}: LightsChartDeps,
): ChartOptions {
  const first = points[0]?.t ?? now;
  const kelvin = (value: number | null) =>
    value == null ? '' : t('lights.kelvin', {k: fmt.integer(Math.round(value))});
  return {
    chart: {type: 'area'},
    series: [{name: t('lights.colourTemperature'), data: points.map(p => [p.t, p.v])}],
    colors: [tokens.light],
    stroke: {width: 2.2, curve: 'smooth'},
    fill: {type: 'gradient', gradient: {opacityFrom: 0.4, opacityTo: 0.04}},
    xaxis: {type: 'datetime', min: first, max: first + DAY_MS, tickAmount: 8, labels: {datetimeUTC: false}},
    yaxis: {
      min: Math.floor(curve.minK / 500) * 500,
      max: Math.ceil(curve.maxK / 500) * 500,
      tickAmount: 4,
      labels: {formatter: kelvin},
    },
    annotations: {
      xaxis: [
        {
          x: now,
          borderColor: tokens.now,
          label: {
            text: t('lights.now'),
            orientation: 'horizontal',
            borderWidth: 0,
            offsetY: -4,
            style: {background: 'transparent', color: tokens.now, fontSize: '11px'},
          },
        },
      ],
    },
    tooltip: {x: {formatter: (at: number) => fmt.time(at)}, y: {formatter: kelvin}},
  };
}
