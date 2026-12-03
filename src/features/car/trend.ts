// The Car's trends as pure functions: what each part of the page leads its sheet with (spec 44: "a tap shows the history"), the recorder read that asks for it, the lines that read makes and the options of the chart that draws them.
// Pattern: functional core (Bernhardt, Boundaries), the data half of a humble object (Meszaros), after Climate's `history.ts`: a plan says which entities and which kind of reading (the recorder's statistics for the charge, the charger's
// power and the odometer; the state history for the lock, the departure switch, the charger's current limit and the tires, which record no statistics), `deriveTrend` turns the reply into lines and `trendOptions` into a chart's options as
// plain data (ADR 0022), the house's formats and words passed in. A range is the kit's (`RANGES`): Day, Week, Month and Year.
// Must not: call the API client or the cache (`trend-loader.ts` does), read the clock or the zone (`now` and the formats are passed in), touch the DOM, or hold a colour (the element resolves the tokens).
import type {ResolvedConfig} from '../../core/config.ts';
import type {HistoryPoint, StatisticRow} from '../../core/ha.ts';
import type {MessageKey} from '../../core/i18n/en.ts';
import {power, whole, type Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {tirePsi, type CarRef} from '../../providers/fordpass.ts';
import {windowStart, type StatsReply} from '../../providers/power-history.ts';
import {mergeOptions, timeAxis, tooltipDate, type ChartOptions} from '../../ui/chart-options.ts';
import {bucketMiddle, RANGES, type Range} from '../../ui/ranges.ts';
import type {CarPart} from './dashboard.ts';

/** The parts of the page whose sheet leads with a trend: every one but the charging history, whose sheet is its own chart of the days, and the map, which opens the car's sheet. */
export type TrendPart = Exclude<CarPart, 'history' | 'map'>;

/** What a trend's values are, which says how a figure and an axis are written. */
export type TrendKind = 'percent' | 'kilowatts' | 'kilometres' | 'amps' | 'psi' | 'lock' | 'switch';

/** Which recorder read a trend is: the statistics' means, or the entity's own states (with their attributes, for the tires). */
export type TrendRead = 'statistics' | 'history';

export interface TrendPlan {
  read: TrendRead;
  /** The entities the read asks for. */
  ids: readonly string[];
  kind: TrendKind;
}

/** What a plan reads the house's ids from: the car's entities and the Wallbox's, which the config names. */
export interface TrendHouse {
  ref: CarRef | null;
  entities: Pick<ResolvedConfig['entities'], 'evP' | 'wbAmps'>;
}

/** The plan of a part: its entities and its kind; null where the house has no entity to read (no Wallbox, no car). */
export function trendPlan(part: TrendPart, {ref, entities}: TrendHouse): TrendPlan | null {
  const on = (read: TrendRead, ids: readonly (string | null)[], kind: TrendKind): TrendPlan | null => {
    const named = ids.filter((id): id is string => !!id);
    return named.length === ids.length ? {read, ids: named, kind} : null;
  };
  switch (part) {
    case 'hero':
      return on('statistics', [ref?.id('sensor', 'soc') ?? null], 'percent');
    case 'charging':
    case 'session':
      return on('statistics', [entities.evP], 'kilowatts');
    case 'odometer':
    case 'numbers':
      return on('statistics', [ref?.id('sensor', 'odometer') ?? null], 'kilometres');
    case 'charger':
      return on('history', [entities.wbAmps], 'amps');
    case 'lock':
      return on('history', [ref?.id('lock', 'doorlock') ?? null], 'lock');
    case 'departure':
      return on('history', [ref?.id('switch', 'departuretimes') ?? null], 'switch');
    case 'tires':
      return on('history', [ref?.id('sensor', 'tirepressure') ?? null], 'psi');
  }
}

/** What the recorder is asked for a plan over a range: the start (the top of the hour, so a second ask within the hour is the cache's hit), and the statistics' period and types. */
export function trendWindow(range: Range, now: number) {
  return {start: windowStart(now, RANGES[range].days), period: RANGES[range].period, types: ['mean', 'state']};
}

/** The tires, in the order the sensor's attributes and the sheet name them. */
export const TIRE_KEYS = ['frontLeft', 'frontRight', 'rearLeft', 'rearRight'] as const;
export type TireKey = (typeof TIRE_KEYS)[number];

/** One line of a chart: its key (`soc`, a tire's name), its points in time order, and whether it steps (a state that is on or off) instead of curving. */
export interface TrendLine {
  key: string;
  points: [at: number, value: number][];
  stepped: boolean;
}

/** What a read made of a plan: the lines over the range, with the instant they were derived at. */
export interface TrendData {
  at: number;
  range: Range;
  kind: TrendKind;
  lines: TrendLine[];
}

/** What the recorder answered: the statistics of a `statistics` read, the states of a `history` one. */
export interface TrendReplies {
  statistics?: StatsReply;
  history?: Readonly<Record<string, readonly HistoryPoint[]>>;
}

const BINARY: ReadonlySet<TrendKind> = new Set<TrendKind>(['lock', 'switch']);

/** Whether a kind is an on-or-off state: its axis has two ticks and its line steps. */
export const isBinary = (kind: TrendKind): boolean => BINARY.has(kind);

// the statistics' value of a bucket: its mean, else the state it ended in (a total, like an odometer, records no mean)
const valueOf = ({mean, state}: StatisticRow): number | null => mean ?? state ?? null;

/** The mean (else the state) of each row of `id` at the middle of its bucket, two decimals; a row with neither is skipped. */
function statisticsLine(stats: StatsReply, id: string, range: Range, key: string): TrendLine {
  const offset = bucketMiddle(range);
  return {
    key,
    stepped: false,
    points: (stats[id] ?? []).flatMap(row => {
      const value = valueOf(row);
      return value === null ? [] : [[row.start + offset, +value.toFixed(2)] as [number, number]];
    }),
  };
}

/** A state as a value of an on-or-off line: 1 for locked or on, 0 for unlocked or off, null for a state that says neither (unavailable, unknown). */
function binary(kind: TrendKind, state: string): number | null {
  const on = kind === 'lock' ? 'locked' : 'on';
  const off = kind === 'lock' ? ['unlocked', 'unlocking', 'open', 'opening', 'jammed'] : ['off'];
  return state === on || (kind === 'lock' && state === 'locking') ? 1 : off.includes(state) ? 0 : null;
}

/** The line of a state history: each state change as a point at the instant it changed, held to `now` so the line reaches the present. */
function stateLine(points: readonly HistoryPoint[], kind: TrendKind, now: number, key: string): TrendLine {
  const value = (point: HistoryPoint): number | null => {
    if (isBinary(kind)) return binary(kind, point.state);
    const n = Number(point.state);
    return point.state === '' || !Number.isFinite(n) ? null : n;
  };
  const line: [number, number][] = points.flatMap(point => {
    const v = value(point);
    return v === null ? [] : [[point.lastChanged || point.lastUpdated, v] as [number, number]];
  });
  const last = line.at(-1);
  if (last && last[0] < now) line.push([now, last[1]]);
  return {key, stepped: isBinary(kind) || kind === 'amps', points: line};
}

/** One tire's pressure through the sensor's history: its attribute at each point, in psi to a tenth. */
function tireLine(points: readonly HistoryPoint[], tire: TireKey, now: number): TrendLine {
  const line: [number, number][] = points.flatMap(point => {
    const psi = tirePsi(point.attributes?.[tire]);
    return psi === null ? [] : [[point.lastChanged || point.lastUpdated, +psi.toFixed(1)] as [number, number]];
  });
  const last = line.at(-1);
  if (last && last[0] < now) line.push([now, last[1]]);
  return {key: tire, points: line, stepped: false};
}

/** The lines a reply makes of a plan, over `range` at `now`; a line with no point is dropped, so a reply with nothing in it is no lines at all. */
export function deriveTrend(plan: TrendPlan, replies: TrendReplies, range: Range, now: number): TrendData {
  const [id] = plan.ids;
  const lines: TrendLine[] =
    plan.read === 'statistics'
      ? [statisticsLine(replies.statistics ?? {}, id, range, plan.kind)]
      : plan.kind === 'psi'
        ? TIRE_KEYS.map(tire => tireLine(replies.history?.[id] ?? [], tire, now))
        : [stateLine(replies.history?.[id] ?? [], plan.kind, now, plan.kind)];
  return {at: now, range, kind: plan.kind, lines: lines.filter(line => line.points.length > 0)};
}

/** The words a chart is made with: the formats, the catalog and the colours the element resolved from the tokens, the first for a single line, then one for each further line. */
export interface TrendDeps {
  fmt: Formatters;
  t: Translate;
  colors: readonly string[];
  /** The heading's words, which name a single line. */
  title: string;
}

/** A value of a kind as the axis and the tooltip write it. */
export function trendValue(kind: TrendKind, value: number, {fmt, t}: Pick<TrendDeps, 'fmt' | 't'>): string {
  switch (kind) {
    case 'percent':
      return t('car.percent', {n: whole(fmt, value)});
    case 'kilowatts':
      return power(fmt, value * 1000);
    case 'kilometres':
      return `${whole(fmt, value)} km`;
    case 'amps':
      return t('car.charger.amps', {n: whole(fmt, value)});
    case 'psi':
      return `${fmt.fixed(value, 1)} psi`;
    case 'lock':
      return t(value >= 0.5 ? 'car.chip.locked' : 'car.chip.unlocked');
    case 'switch':
      return t(value >= 0.5 ? 'car.departure.on' : 'car.departure.off');
  }
}

const TIRE_NAMES: Record<TireKey, MessageKey> = {
  frontLeft: 'car.tire.frontLeft',
  frontRight: 'car.tire.frontRight',
  rearLeft: 'car.tire.rearLeft',
  rearRight: 'car.tire.rearRight',
};

/** The name of a line: a tire's own, else the heading of the part. */
const nameOf = (key: string, {t, title}: Pick<TrendDeps, 't' | 'title'>): string =>
  key in TIRE_NAMES ? t(TIRE_NAMES[key as TireKey]) : title;

/**
 * The options of a trend's chart, without the theme: a line (stepped for an on-or-off state and the current limit) per series on the range's time axis, the axis and the tooltip written in the kind's own words and, for a state that is
 * on or off, an axis of two ticks, Unlocked and Locked.
 */
export function trendOptions(data: TrendData, deps: TrendDeps): ChartOptions {
  const {fmt} = deps;
  const {kind, range, lines, at} = data;
  const write = (value: number | null) => (value == null ? '' : trendValue(kind, value, deps));
  const own: ChartOptions = {
    chart: {type: 'line'},
    series: lines.map(line => ({name: nameOf(line.key, deps), data: line.points})),
    colors: lines.map((_, index) => deps.colors[index % deps.colors.length]),
    stroke: {width: 2.2, curve: lines.map(line => (line.stepped ? 'stepline' : 'smooth'))},
    xaxis: timeAxis(RANGES[range].days, at, fmt),
    yaxis: {labels: {formatter: write}},
    tooltip: {
      shared: true,
      x: {formatter: tooltipDate(RANGES[range].tooltip, fmt)},
      y: {formatter: write},
    },
  };
  return isBinary(kind) ? mergeOptions(own, {yaxis: {min: 0, max: 1, tickAmount: 1}}) : own;
}
