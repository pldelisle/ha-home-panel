// internetSources, internetSeries, chartText, responseOptions, speedOptions, testsOptions and internetSparkline: the Internet detail's history (spec 27, Network 15) as pure functions: which sensors the charts and the card's sparkline ask the
// recorder for, the series the rows make, the chart words and options (the ticket's `internetChartOptions`, one for each chart), and the sparkline's path.
// Pattern: functional core (Bernhardt, Boundaries), the data half of a humble object (Meszaros), after Air's `history.ts`: the statistics rows and the state history in (what the cache gives), the series, the words and the options out, every word through `deps.t`
// and every figure through `deps.fmt` (the axis writes bits per second with `fmt.bitRate`, ADR 0006). The response time and the speed are statistics (the recorder's means: both sensors are measurements); the speed tests are the state history, since a test is the
// moment its sensor changed and a mean would smear it. Options are plain data (ADR 0022).
// Must not: import Lit or the DOM, call the API client or the cache (`internet-loader.ts` does), read the clock (`now` is an argument), pick a colour of its own (a caller's tokens), or know the shell.
import {DASH, DAY_MS, HOUR_MS} from '../../core/figures.ts';
import type {ResolvedConfig} from '../../core/config.ts';
import type {HistoryPoint, StatisticRow} from '../../core/ha.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {healthIds, type HealthIdKey} from '../../providers/home-health.ts';
import {timeAxis, tooltipDate} from '../../ui/chart-options.ts';
import {curveLayout} from '../../ui/curve-layout.ts';
import type {RangeTab} from '../../ui/range-tabs.ts';
import {bucketMiddle, RANGES, type Range} from '../../ui/ranges.ts';
import type {NetworkInputs} from './inputs.ts';
import {lineInUse} from './rules.ts';

/** A point of a chart: milliseconds and a value. */
export type Point = [number, number];

/** The range the sheet opens on, and the one the card's sparkline is always read for: a day. */
export const DEFAULT_RANGE: Range = 'day';

/** The sheet's range tabs, in order: all four ranges the kit has. */
export const RANGE_ORDER: readonly Range[] = ['day', 'week', 'month', 'year'];

/** The range tabs, worded by `t`. */
export const rangeTabs = (t: Translate): RangeTab[] =>
  RANGE_ORDER.map(range => ({range, label: t(RANGES[range].tabKey)}));

/**
 * The sensors the history reads. A sensor the house lacks is `null`, or is left out of the list; the plan is the bridge's own (Mb/s), read for the speed tests' dashed lines.
 */
export interface InternetSources {
  /** The response time's sensors, in ms: the bridge's web targets, else the integration's line latency (the line in use's). */
  response: string[];
  /** The line's speed now, in bit/s: what the statistics' means are. */
  down: string | null;
  up: string | null;
  /** The last speed test's download and upload, in Mb/s: their state history is the tests. */
  testDown: string | null;
  testUp: string | null;
  plan: {downMbps: number; upMbps: number} | null;
}

/** Whether there is anything to chart: at least one sensor. */
export const hasSources = (sources: InternetSources): boolean =>
  sources.response.length > 0 || !!(sources.down || sources.up || sources.testDown || sources.testUp);

/** The same sources reduced to the response time, which is all the card's sparkline reads. */
export const responseOnly = (sources: InternetSources): InternetSources => ({
  response: sources.response,
  down: null,
  up: null,
  testDown: null,
  testUp: null,
  plan: null,
});

/**
 * The sensors of the house's internet history: the bridge's, where the config puts them (`present` says which the house has), and the integration's line latency when the bridge has no response time, the line in use's
 * (the main line's when none is known, any when that has none), as `responseTime` reads it for the card.
 */
export function internetSources(
  {unifi, health}: Pick<NetworkInputs, 'unifi' | 'health'>,
  config: Pick<ResolvedConfig, 'entities'>,
  present: (id: string) => boolean,
): InternetSources {
  const ids = healthIds(config);
  const own = (key: HealthIdKey): string | null => (present(ids[key]) ? ids[key] : null);
  const bridge = (health?.internet?.rtt ?? []).map(({target}) => ids[`network_rtt_${target}`]);
  let response = bridge;
  if (!response.length) {
    const latency = unifi?.latency ?? [];
    const line = lineInUse(health?.internet?.lines ?? []) ?? 'primary';
    const onLine = latency.filter(sensor => sensor.line === line);
    response = (onLine.length ? onLine : latency).map(sensor => sensor.id);
  }
  return {
    response,
    down: own('network_download'),
    up: own('network_upload'),
    testDown: own('network_speedtest_download'),
    testUp: own('network_speedtest_upload'),
    plan: health?.internet?.plan ?? null,
  };
}

/**
 * Where a range's statistics start: the top of the hour a range back, so a second request within the hour has the same arguments and is the cache's hit (a start that moves is a new call); the axis still begins at `now` less the range, so the
 * extra minutes are off the chart. A known copy of Air's and Weather's, which a feature may not import from each other.
 */
export const statisticsStart = (now: number, range: Range): Date =>
  new Date(Math.floor(now / HOUR_MS) * HOUR_MS - RANGES[range].days * DAY_MS);

// ---------- the series ----------

type Rows = Readonly<Record<string, readonly StatisticRow[]>>;
type States = Readonly<Record<string, readonly HistoryPoint[]>>;

export interface InternetSeries {
  /** The quickest of the sensors' means in each bucket, in ms, at the middle of the bucket. */
  response: Point[];
  /** The mean speed of each bucket, in bit/s. */
  down: Point[];
  up: Point[];
  /** Each speed test's result, in Mb/s, at the moment it was made. */
  testsDown: Point[];
  testsUp: Point[];
}

/** The mean of each row at the middle of its bucket, a row with none dropped. */
const meanPoints = (rows: readonly StatisticRow[], offsetMs: number, digits: number): Point[] =>
  rows.flatMap(row => (row.mean == null ? [] : [[row.start + offsetMs, +row.mean.toFixed(digits)] as Point]));

/** The quickest mean of the sensors in each bucket, by time. */
function quickest(stats: Rows, ids: readonly string[], offsetMs: number): Point[] {
  const best = new Map<number, number>();
  for (const id of ids)
    for (const [at, value] of meanPoints(stats[id] ?? [], offsetMs, 1))
      best.set(at, Math.min(best.get(at) ?? value, value));
  return [...best].sort((a, b) => a[0] - b[0]);
}

/**
 * The speed tests of a sensor's state history, `[at, Mb/s]`. A test is a change of the sensor to a number it did not have: the state in force when the window opens (its `lastChanged` is not after `from`) was made before it, and
 * the same number again after the sensor was unavailable (the bridge restarted) is no new test. A state that is no number is skipped.
 */
export function testPoints(points: readonly HistoryPoint[], from: number): Point[] {
  const tests: Point[] = [];
  let previous: number | null = null;
  for (const point of [...points].sort((a, b) => a.lastChanged - b.lastChanged)) {
    const value = point.state.trim() === '' ? NaN : Number(point.state);
    if (!Number.isFinite(value)) continue;
    if (value !== previous && point.lastChanged > from) tests.push([point.lastChanged, value]);
    previous = value;
  }
  return tests;
}

/** The series of a range: the means of the statistics, and the tests of the state history (`from` is where the history's window opened, in milliseconds). */
export function internetSeries(
  stats: Rows,
  states: States,
  sources: InternetSources,
  range: Range,
  from: number,
): InternetSeries {
  const offset = bucketMiddle(range);
  const speed = (id: string | null): Point[] => (id ? meanPoints(stats[id] ?? [], offset, 0) : []);
  const tests = (id: string | null): Point[] => (id ? testPoints(states[id] ?? [], from) : []);
  return {
    response: quickest(stats, sources.response, offset),
    down: speed(sources.down),
    up: speed(sources.up),
    testsDown: tests(sources.testDown),
    testsUp: tests(sources.testUp),
  };
}

// ---------- the words ----------

/** One chart of the sheet: its title ("Response time, last 24 hours"), the line under it and what the chart is named for a screen reader. */
export interface ChartText {
  title: string;
  caption: string;
  label: string;
}

/** The three charts' words: the response time and the speed read what the line did, the speed tests carry the plan's dashed lines when the house has one. */
export function chartText(
  chart: 'response' | 'speed' | 'tests',
  range: Range,
  plan: InternetSources['plan'],
  t: Translate,
): ChartText {
  const metric = t(
    chart === 'response'
      ? 'network.internet.response'
      : chart === 'speed'
        ? 'network.internet.speed'
        : 'network.internet.speedTests',
  );
  const caption = t(
    chart === 'response'
      ? 'network.internet.captionResponse'
      : chart === 'speed'
        ? 'network.internet.captionSpeed'
        : plan
          ? 'network.internet.captionTestsPlan'
          : 'network.internet.captionTests',
  );
  const title = t('network.internet.chartTitle', {metric, range: t(RANGES[range].labelKey)});
  return {title, caption, label: `${title}. ${caption}`};
}

// ---------- the options ----------

/** What the charts take from the page's tokens: the response time's colour (`--m-teal`, the subject's), the download's (`--m-blue`), the upload's (`--m-purple`) and the quiet text's (`--fg3`). */
export interface InternetTokens {
  response: string;
  down: string;
  up: string;
  muted: string;
}

/** The tokens read from the page by name, `token('--m-teal')` being the custom property's value. */
export const internetTokensFrom = (token: (name: string) => string): InternetTokens => ({
  response: token('--m-teal'),
  down: token('--m-blue'),
  up: token('--m-purple'),
  muted: token('--fg3'),
});

export interface InternetChartDeps {
  fmt: Formatters;
  t: Translate;
  tokens: InternetTokens;
  /** The instant the axis ends at, in milliseconds: passed in, never read. */
  now: number;
}

/** The highest value of the series, or 0. */
const highest = (...series: readonly Point[][]): number =>
  series.reduce((top, points) => points.reduce((max, [, value]) => Math.max(max, value), top), 0);

/** The response time's options, without the theme: one smooth line in ms from zero, in the house's formats. */
export function responseOptions(points: Point[], range: Range, {fmt, t, tokens, now}: InternetChartDeps) {
  const unit = t('network.internet.msUnit');
  return {
    chart: {type: 'line'},
    series: [{name: t('network.internet.response'), data: points}],
    colors: [tokens.response],
    stroke: {width: 2.2, curve: 'smooth'},
    xaxis: timeAxis(RANGES[range].days, now, fmt),
    yaxis: {
      min: 0,
      forceNiceScale: true,
      title: {text: unit, style: {color: tokens.muted, fontWeight: 500}},
      labels: {formatter: (value: number | null) => (value == null ? '' : fmt.integer(value))},
    },
    tooltip: {
      x: {formatter: tooltipDate(RANGES[range].tooltip, fmt)},
      y: {
        formatter: (value: number | null) =>
          value == null ? DASH : t('network.internet.ms', {n: fmt.number(+value, 1)}),
      },
    },
  };
}

/** The speed's options: the download and the upload as two lines in bits a second, the axis and the tooltip written by `fmt.bitRate`. */
export function speedOptions(
  series: Pick<InternetSeries, 'down' | 'up'>,
  range: Range,
  {fmt, t, tokens, now}: InternetChartDeps,
) {
  const rate = (value: number | null) => (value == null ? '' : fmt.bitRate(value));
  return {
    chart: {type: 'line'},
    series: [
      {name: t('network.internet.download'), data: series.down},
      {name: t('network.internet.upload'), data: series.up},
    ],
    colors: [tokens.down, tokens.up],
    stroke: {width: 2.2, curve: 'smooth'},
    xaxis: timeAxis(RANGES[range].days, now, fmt),
    yaxis: {min: 0, forceNiceScale: true, labels: {formatter: rate}},
    tooltip: {
      shared: true,
      x: {formatter: tooltipDate(RANGES[range].tooltip, fmt)},
      y: {formatter: (value: number | null) => (value == null ? DASH : rate(value))},
    },
  };
}

const MEGA = 1e6;

/**
 * The speed tests' options: a marker for each test (download and upload), and, when the house has its plan, a dashed line at each of its two speeds. The axis reaches the plan, so the line is on the chart; the figures are in Mb/s, written
 * by `fmt.bitRate`.
 */
export function testsOptions(
  series: Pick<InternetSeries, 'testsDown' | 'testsUp'>,
  plan: InternetSources['plan'],
  range: Range,
  {fmt, t, tokens, now}: InternetChartDeps,
) {
  const rate = (value: number | null) => (value == null ? '' : fmt.bitRate(value * MEGA));
  const top = Math.max(highest(series.testsDown, series.testsUp), plan?.downMbps ?? 0, plan?.upMbps ?? 0);
  const line = (y: number, color: string) => ({
    y,
    borderColor: color,
    strokeDashArray: 5,
    borderWidth: 1.5,
    opacity: 0.8,
  });
  return {
    chart: {type: 'scatter'},
    series: [
      {name: t('network.internet.download'), data: series.testsDown},
      {name: t('network.internet.upload'), data: series.testsUp},
    ],
    colors: [tokens.down, tokens.up],
    markers: {size: 6, strokeWidth: 0},
    xaxis: timeAxis(RANGES[range].days, now, fmt),
    yaxis: {min: 0, max: top > 0 ? top * 1.1 : undefined, forceNiceScale: true, labels: {formatter: rate}},
    annotations: {yaxis: plan ? [line(plan.downMbps, tokens.down), line(plan.upMbps, tokens.up)] : []},
    tooltip: {
      shared: false,
      x: {formatter: tooltipDate({day: 'date', clock: 'time'}, fmt)},
      y: {formatter: (value: number | null) => (value == null ? DASH : rate(value))},
    },
  };
}

// ---------- the sparkline ----------

/** The size of the sparkline's box, in its own units: the card scales it to its width. */
export const SPARK_BOX = {width: 340, height: 40, margin: 0.12};

/** The card's sparkline: the line and the area under it, and what a screen reader hears of it. */
export interface Sparkline {
  line: string;
  area: string;
  aria: string;
}

/**
 * The last 24 hours' response time as a line and its area, or null when there are fewer than two points to draw ("from 9 ms to 31 ms" for a screen reader). The read starts at the top of the hour a day back (`statisticsStart`), so a point
 * before `since` (the read's instant less a day) is left out: the line and its sentence are the last 24 hours, no more.
 */
export function internetSparkline(
  all: readonly Point[],
  since: number,
  t: Translate,
  fmt: Pick<Formatters, 'integer'>,
): Sparkline | null {
  const points = all.filter(([at]) => at >= since);
  const layout = curveLayout(
    points.map(([at, value]) => ({t: at, v: value})),
    undefined,
    SPARK_BOX,
  );
  if (layout.empty) return null;
  const values = points.map(([, value]) => value);
  const ms = (value: number) => t('network.internet.ms', {n: fmt.integer(Math.round(value))});
  return {
    line: layout.line,
    area: layout.area,
    aria: t('network.internet.sparkAria', {low: ms(Math.min(...values)), high: ms(Math.max(...values))}),
  };
}
