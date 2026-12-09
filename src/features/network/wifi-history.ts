// A Wi-Fi network's history as pure functions: the statistics rows of its device count in, the series, the fewest, the average and the most, the words and the chart's options out.
// Pattern: functional core (Bernhardt, Boundaries), the data half of a humble object (Meszaros), after Weather's and Air's history (`weather/history.ts`, `air/history.ts`): a row is drawn at the middle of its bucket, the axis is `timeAxis`'s,
// the tooltip's heading is `tooltipDate`'s, and the chart's options are plain data (ADR 0022) whose callbacks take `fmt` and `t` from the arguments. The count is the integration's `wlan_clients` sensor, which the recorder keeps statistics for.
// The caller is `<hp-network-tile-history>` (Network 16): `statisticsStart` is what it asks the recorder for, the rest feeds its chart and its three figures. It is not the Internet detail's or the health strip's history (`history.ts`, with its own tickets).
// Must not: call the API client or the cache, read the clock or the DOM, or pick a colour of its own (every colour is a caller's token).
import {DAY_MS, HOUR_MS} from '../../core/figures.ts';
import type {StatisticRow} from '../../core/ha.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {timeAxis, tooltipDate} from '../../ui/chart-options.ts';
import type {RangeTab} from '../../ui/range-tabs.ts';
import {bucketMiddle, RANGES, type Range} from '../../ui/ranges.ts';

/** A point of a chart: milliseconds and a value. */
export type Point = [number, number];

/** The range a sheet opens at: the day, which is what a household asks first ("was the guest network busy last night?"). */
export const DEFAULT_RANGE: Range = 'day';

/** The tabs of the sheet, worded by `t`: the four ranges the kit has, in order. */
export const rangeTabs = (t: Translate): RangeTab[] =>
  (Object.keys(RANGES) as Range[]).map(range => ({range, label: t(RANGES[range].tabKey)}));

/**
 * Where a range's statistics start: the top of the hour a range back, so a second request within the hour has the same arguments and is the cache's hit (a start that moves is a new call);
 * the axis still begins at `now` less the range, so the extra minutes are off the chart.
 */
export const statisticsStart = (now: number, range: Range): Date =>
  new Date(Math.floor(now / HOUR_MS) * HOUR_MS - RANGES[range].days * DAY_MS);

/** The fewest devices of a bucket, the mean of the buckets' means and the most devices of a bucket, over the range. */
export interface WifiStats {
  low: number;
  mean: number;
  high: number;
}

export interface WifiHistory {
  /** The mean of each bucket, a tenth at most, at the middle of its bucket. */
  points: Point[];
  /** Null while no bucket has a mean. */
  stats: WifiStats | null;
}

/**
 * A network's device count over a range: the mean of each bucket as `[ms, value]`, and the fewest, the average and the most. A bucket with no mean is left out whatever else it says (the recorder sends a bucket's mean, low and
 * high or none of them); a bucket with a mean and no low or high stands for its mean in both.
 */
export function tileHistory(rows: readonly StatisticRow[], range: Range): WifiHistory {
  const shift = bucketMiddle(range);
  const counted = rows.flatMap(row => (row.mean == null ? [] : [{...row, mean: row.mean}]));
  if (!counted.length) return {points: [], stats: null};
  return {
    points: counted.map(row => [row.start + shift, +row.mean.toFixed(1)] as Point),
    stats: {
      low: Math.min(...counted.map(row => row.min ?? row.mean)),
      mean: counted.reduce((total, row) => total + row.mean, 0) / counted.length,
      high: Math.max(...counted.map(row => row.max ?? row.mean)),
    },
  };
}

/** The sheet's chart title: "Devices on Family, last 24 hours". */
export const historyText = (name: string, range: Range, t: Translate): string =>
  t('network.history.title', {name, range: t(RANGES[range].labelKey)});

/** What the chart takes from the page's tokens: the line (`--m-teal`, the subject's) and the muted text (`--fg3`). */
export interface WifiTokens {
  line: string;
  muted: string;
}

export interface WifiChartDeps {
  fmt: Formatters;
  t: Translate;
  tokens: WifiTokens;
  /** The instant the axis ends at, in milliseconds: passed in, never read. */
  now: number;
}

/**
 * The options of the count's chart, without the theme: one area line in the subject's colour on a time axis of the range, an axis of whole devices from nothing, and a tooltip that says a whole count plainly and a mean with a tenth.
 * `<hp-chart>` merges them over its base options.
 */
export function wifiChartOptions(history: WifiHistory, range: Range, {fmt, t, tokens, now}: WifiChartDeps) {
  const {tooltip} = RANGES[range];
  return {
    chart: {type: 'area'},
    series: [{name: t('network.history.series'), type: 'area', data: history.points}],
    colors: [tokens.line],
    stroke: {width: 2.2, curve: 'smooth'},
    fill: {type: 'solid', opacity: 0.18},
    markers: {size: 0},
    xaxis: timeAxis(RANGES[range].days, now, fmt),
    yaxis: {
      min: 0,
      forceNiceScale: true,
      tickAmount: 4,
      labels: {formatter: (value: number) => fmt.integer(value)},
      title: {text: t('network.history.series'), style: {color: tokens.muted, fontWeight: 500}},
    },
    tooltip: {
      x: {formatter: tooltipDate(tooltip, fmt)},
      y: {
        formatter: (value: number) =>
          `${fmt.number(value, Number.isInteger(value) ? 0 : 1)} ${t('network.devicesUnit', {n: value})}`,
      },
    },
  };
}
