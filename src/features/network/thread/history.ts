// A Thread link's last 24 hours as pure functions (spec 56, "The device sheet"): the statistics rows of its two signal sensors in, two series and the chart's options out.
// Pattern: functional core (Bernhardt, Boundaries), the data half of a humble object (Meszaros), after the Wi-Fi history (`../wifi-history.ts`): a row is drawn at the middle of its bucket, the axis is `timeAxis`'s, the tooltip's heading is `tooltipDate`'s and the options are plain data (ADR 0022)
// whose callbacks take `fmt` from the arguments. The sensors are the integration's `signal` sensors (a measurement in dBm, so the recorder keeps statistics: `mean`). The two lines are the two directions of the link, one solid and one dashed (so the colour is never alone), in two link colours of the
// connection map's palette, with the bands of the ratings (-75 and -85 dBm) shaded faintly behind them.
// Must not: call the API client or the cache, read the clock or the DOM, or pick a colour of its own (every colour is a caller's token).
import type {StatisticRow} from '../../../core/ha.ts';
import type {Formatters} from '../../../core/i18n/format.ts';
import {timeAxis, tooltipDate} from '../../../ui/chart-options.ts';
import {RANGES, bucketMiddle} from '../../../ui/ranges.ts';
import type {Point} from '../wifi-history.ts';
import {FAIR_DBM, GOOD_DBM} from './rules.ts';

/** The window of the chart: a day. */
export const THREAD_RANGE = 'day';

/** The two directions of a link over the window: `[ms, dBm]` at the middle of each bucket that has a mean. */
export interface ThreadHistory {
  heard: Point[];
  heardBy: Point[];
}

const pointsOf = (rows: readonly StatisticRow[]): Point[] => {
  const shift = bucketMiddle(THREAD_RANGE);
  return rows.flatMap(row => (row.mean == null ? [] : [[row.start + shift, Math.round(row.mean)] as Point]));
};

/** The history of a link from the rows of its two sensors (`heard` is what the device hears, `heardBy` what its peer hears). */
export const threadHistory = (heard: readonly StatisticRow[], heardBy: readonly StatisticRow[]): ThreadHistory => ({
  heard: pointsOf(heard),
  heardBy: pointsOf(heardBy),
});

/** Whether the link has a history to draw: both directions have a point. The chart is absent otherwise ("History starts with the next readings"). */
export const hasHistory = (history: ThreadHistory): boolean => history.heard.length > 0 && history.heardBy.length > 0;

/** What the chart takes from the page's tokens: the two lines (the connection map's link colours), the band colours and the muted text. */
export interface ThreadTokens {
  heard: string;
  heardBy: string;
  warn: string;
  crit: string;
  muted: string;
}

export interface ThreadChartDeps {
  fmt: Pick<Formatters, 'hourNow' | 'integer' | 'weekday' | 'dateWeekday' | 'hour' | 'time'>;
  tokens: ThreadTokens;
  /** The two lines' names, which the tooltip says ("Heard by the sensor"). */
  names: {heard: string; heardBy: string};
  /** The unit the axis and the tooltip say: "dBm". */
  unit: string;
  /** The instant the axis ends at, in milliseconds: passed in, never read. */
  now: number;
}

/** The axis from just under the lowest reading to just over the highest, always showing both bands' edges (-75 and -85) and in steps of five. */
export function signalAxis(history: ThreadHistory): {min: number; max: number} {
  const values = [...history.heard, ...history.heardBy].map(([, value]) => value);
  const low = Math.min(FAIR_DBM - 10, ...values);
  const high = Math.max(GOOD_DBM + 10, ...values);
  return {min: Math.floor((low - 2) / 5) * 5, max: Math.ceil((high + 2) / 5) * 5};
}

/**
 * The options of the link's chart, without the theme: two lines on a time axis of the day, an axis in dBm, and the rating bands behind them (fair between -85 and -75, weak below -85, shaded faintly: the bands are the ratings of `rules.ts`).
 * `<hp-chart>` merges them over its base options.
 */
export function threadChartOptions(history: ThreadHistory, {fmt, tokens, names, unit, now}: ThreadChartDeps) {
  const {min, max} = signalAxis(history);
  const {tooltip} = RANGES[THREAD_RANGE];
  return {
    chart: {type: 'line'},
    series: [
      {name: names.heard, type: 'line', data: history.heard},
      {name: names.heardBy, type: 'line', data: history.heardBy},
    ],
    colors: [tokens.heard, tokens.heardBy],
    stroke: {width: [2.4, 2.4], curve: 'smooth', dashArray: [0, 5]},
    markers: {size: 0},
    xaxis: timeAxis(RANGES[THREAD_RANGE].days, now, fmt),
    yaxis: {
      min,
      max,
      tickAmount: (max - min) / 5,
      labels: {formatter: (value: number) => fmt.integer(value)},
      title: {text: unit, style: {color: tokens.muted, fontWeight: 500}},
    },
    annotations: {
      yaxis: [
        {y: FAIR_DBM, y2: GOOD_DBM, fillColor: tokens.warn, opacity: 0.1, borderWidth: 0},
        {y: min, y2: FAIR_DBM, fillColor: tokens.crit, opacity: 0.1, borderWidth: 0},
      ],
    },
    tooltip: {
      x: {formatter: tooltipDate(tooltip, fmt)},
      y: {formatter: (value: number) => `${fmt.integer(value)} ${unit}`},
    },
  };
}
