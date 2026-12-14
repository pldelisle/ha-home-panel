// quebecModel: what the Québec grid page says and draws, worked out from the grid's inputs, the recorder's history and the weather's trace: the demand right now with its pills, the five charts' data, the mix of the latest hour, the neighbours and what comes in.
// Pattern: a pure function at the language seam (ADR 0013; Bernhardt, functional core): `quebecModel(inputs, history, deps)` returns one view for each card (`quebecCard` one of them alone, for an item or the sheet) (its words, its figures and, for a chart, `TimeChart` data that `charts.ts` turns into a picture), every word
// through `deps.t` and every number through `deps.fmt`. Times are instants in the house's zone (the provider converted the feeds'); "this time yesterday" and the day's hours are read in that zone. Hours not yet published are never a drop to zero: a series ends where the
// data does, and the band says why.
// Must not: import Lit or the DOM, read an entity (the provider does), read the clock or the zone but through `deps` (`now` and `fmt`), hold a string a person reads or a colour value (a catalog key says the words, a token the colour).
import {DAY_MS, DASH, HOUR_MS} from '../../core/figures.ts';
import {startOfDay, whole, zonedInstant, type Formatters} from '../../core/i18n/format.ts';
import type {MessageKey} from '../../core/i18n/en.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {
  IMPORT_SOURCES,
  NEIGHBOURS,
  SOURCES,
  type ImportSource,
  type Neighbour,
  type Source,
} from '../../providers/quebec-grid.ts';
import type {Point} from '../../providers/power-history.ts';
import type {IconName} from '../../ui/icons.ts';
import type {Range} from '../../ui/ranges.ts';
import {rangeTicks, type ChartSeries, type TimeChart, type Tick} from './charts.ts';
import {DAILY_DAYS, HOURLY_DAYS, type GridHistoryData, type SeriesSet} from './history.ts';
import type {GridInputs} from './inputs.ts';

/** What the words and the figures are made with, and the instant they are for. */
export interface ModelDeps {
  t: Translate;
  fmt: Formatters;
  now: number;
}

/** The recorder's answer as the cards see it: nothing yet, a failure, or the history derived. */
export interface HistoryState {
  data: GridHistoryData | null;
  failed: boolean;
}

/** The two days' feeds are late by this much before a production hour is called published late. */
export const LATE_PRODUCTION_MS = 4 * HOUR_MS;
/** A production feed's row is stamped in the middle of its hour: a slot is this much on each side. */
const HALF_HOUR_MS = HOUR_MS / 2;
/** The neighbours' bars reach at least this far (MW), and further in steps of the same size when a flow is larger. */
export const TIE_SCALE_MW = 1500;
const TIE_STEP_MW = 500;

/** The colours of the sources, the neighbours and what comes in: tokens, never a value. */
export const SOURCE_COLORS: Record<Source, string> = {
  hydro: 'var(--c-return)',
  wind: 'var(--c-ev)',
  solar: 'var(--c-solar)',
  thermal: 'var(--c-wh)',
  other: 'var(--c-rest)',
};
export const NEIGHBOUR_COLORS: Record<Neighbour, string> = {
  newEngland: 'var(--c-grid)',
  newYork: 'var(--c-home)',
  ontario: 'var(--c-heat)',
  newBrunswick: 'var(--c-rest)',
};
export const IMPORT_COLORS: Record<ImportSource, string> = {
  gas: 'var(--c-wh)',
  nuclear: 'var(--c-heat)',
  hydro: 'var(--c-return)',
  wind: 'var(--c-ev)',
  other: 'var(--c-rest)',
};
const DEMAND_COLOR = 'var(--c-home)';
const PEAK_COLOR = 'var(--c-heat)';
const OUTSIDE_COLOR = 'var(--c-grid)';

export const SOURCE_ICONS: Record<Source, IconName> = {
  hydro: 'drop',
  wind: 'wind',
  solar: 'sun',
  thermal: 'lflame',
  other: 'leaf',
};

const SOURCE_WORDS: Record<Source, MessageKey> = {
  hydro: 'quebec.source.hydro',
  wind: 'quebec.source.wind',
  solar: 'quebec.source.solar',
  thermal: 'quebec.source.thermal',
  other: 'quebec.source.other',
};
const NEIGHBOUR_WORDS: Record<Neighbour, MessageKey> = {
  newEngland: 'quebec.neighbour.newEngland',
  newYork: 'quebec.neighbour.newYork',
  ontario: 'quebec.neighbour.ontario',
  newBrunswick: 'quebec.neighbour.newBrunswick',
};
const IMPORT_WORDS: Record<ImportSource, MessageKey> = {
  gas: 'quebec.import.gas',
  nuclear: 'quebec.import.nuclear',
  hydro: 'quebec.source.hydro',
  wind: 'quebec.source.wind',
  other: 'quebec.import.other',
};
const PERIOD_WORDS: Record<Range, MessageKey> = {
  day: 'quebec.period.day',
  week: 'quebec.period.week',
  month: 'quebec.period.month',
  year: 'quebec.period.year',
};

/** A figure of megawatts with its unit: `21,271 MW`. */
const mwText = ({t, fmt}: Pick<ModelDeps, 't' | 'fmt'>, mw: number): string => t('quebec.mw', {mw: whole(fmt, mw)});

/** A share as the rows say it: whole percents from one up and for none at all, a tenth between (`86%`, `0.4%`, `0%`). */
const percentText = ({t, fmt}: Pick<ModelDeps, 't' | 'fmt'>, share: number): string =>
  t('quebec.percent', {pct: share >= 1 || share === 0 ? whole(fmt, share) : fmt.fixed(share, 1)});

export interface LegendItem {
  label: string;
  color: string;
  kind: 'line' | 'dash' | 'swatch';
}

/** A chart card: its words, the chart's data, its legend, and the sentence that stands in the chart's place when it has nothing to draw. */
export interface ChartCardView {
  title: string;
  sub: string;
  chart: TimeChart | null;
  legend: LegendItem[];
  /** "No data yet", "History starts Nov 14", the loading or the failure line: shown in place of the chart; null while the chart is drawn. */
  notice: string | null;
  /** What a screen reader hears of the picture: the name, the period and the span of its figures. */
  label: string;
}

export interface Pill {
  key: 'hour' | 'month' | 'year';
  label: string;
  value: string;
}

export interface NowView {
  title: string;
  sub: string;
  /** The demand in MW as the big figure, or null when no sensor and no feed says it. */
  figure: string | null;
  /** The figure's unit beside it: "MW". */
  unit: string;
  /** "at 23:15 · 3,202 MW less than this time yesterday". */
  line: string;
  pills: Pill[];
}

export interface MixRow {
  key: Source;
  label: string;
  icon: IconName;
  color: string;
  /** "20,164 MW", or the dash for a source with no reading. */
  mw: string;
  /** "86%". */
  share: string;
  /** The bar's fill, 0 to 1. */
  fraction: number;
}

export interface MixView extends ChartCardView {
  /** The latest published hour's total, the big figure, and what it says ("MW produced at 19:30"). */
  figure: string | null;
  caption: string;
  rows: MixRow[];
}

export interface TieRow {
  key: Neighbour;
  label: string;
  color: string;
  /** The bar from the centre line: -1 (into Québec, the left) to 1 (out of it, the right), or null for a neighbour with no data. */
  fraction: number | null;
  text: string;
}

export interface ImportPart {
  key: ImportSource;
  label: string;
  color: string;
  /** The segment's share, 0 to 1. */
  fraction: number;
  /** "Gas 36%". */
  legend: string;
}

export interface TiesView {
  title: string;
  sub: string;
  /** The net in MW as the big figure; null when no reading says it. */
  figure: string | null;
  /** "coming into Québec" or "going out of Québec". */
  caption: string;
  axisIn: string;
  axisOut: string;
  rows: TieRow[];
  importsTitle: string;
  /** What comes in: null when the latest complete hour brought nothing. */
  imports: ImportPart[] | null;
}

export interface QuebecView {
  now: NowView;
  demand: ChartCardView;
  mix: MixView;
  ties: TiesView;
  exchanges: ChartCardView;
  day: ChartCardView;
  daily: ChartCardView;
  /** "Hydro-Québec · updated 23:15": the bar's sub-line. */
  sub: string;
}

/** The first and last local midnights of the two days the feeds draw: yesterday's start and the end of today. */
export function twoDays(now: number, fmt: Pick<Formatters, 'isoDay'>): {from: number; to: number} {
  const today = startOfDay(fmt.isoDay(now), fmt);
  return {
    from: startOfDay(fmt.isoDay(today - HOUR_MS), fmt),
    to: startOfDay(fmt.isoDay(today + 36 * HOUR_MS), fmt),
  };
}

const RANGE_DAYS: Record<Exclude<Range, 'day'>, number> = {week: 7, month: HOURLY_DAYS, year: DAILY_DAYS};

/** The time axis of a range: the two days of the feeds, or the days back from now. */
function domainOf(range: Range, deps: ModelDeps): {from: number; to: number} {
  if (range === 'day') return twoDays(deps.now, deps.fmt);
  return {from: deps.now - RANGE_DAYS[range] * DAY_MS, to: deps.now};
}

/** The statistics set a range draws from: the hours for a week and a month, the days for a year. */
const setFor = (range: Exclude<Range, 'day'>, history: GridHistoryData): SeriesSet =>
  range === 'year' ? history.daily : history.hourly;

const inDomain = (points: readonly Point[], from: number): Point[] => points.filter(([at]) => at >= from);

/** The words of one range's chart before it has points: waiting on the recorder, the recorder's failure, or where the history starts. */
function emptyNotice(range: Range, state: HistoryState, inputs: GridInputs, deps: ModelDeps): string {
  const {t, fmt} = deps;
  if (range === 'day') return t('quebec.noData');
  if (state.failed) return t('quebec.failed');
  if (!state.data) return t('quebec.loading');
  const first = state.data.first ?? inputs.feeds.demand?.[0]?.at ?? deps.now;
  return t('quebec.historyStarts', {date: fmt.date(first)});
}

/** The span of a chart's figures, for the sentence a screen reader hears: the least and the greatest value, or null with none. */
function spanOf(chart: TimeChart): [number, number] | null {
  const values =
    chart.kind === 'stack'
      ? (chart.series[0]?.points ?? []).map((_, index) =>
          chart.series.reduce((sum, series) => sum + (series.points[index]?.[1] ?? 0), 0),
        )
      : chart.series.flatMap(series => series.points.map(([, value]) => value));
  return values.length ? [Math.min(...values), Math.max(...values)] : null;
}

/** A chart card: the title, the period under it, and the picture's sentence from the data. */
function card(
  title: string,
  sub: string,
  period: string,
  chart: TimeChart | null,
  legend: LegendItem[],
  notice: string,
  deps: ModelDeps,
): ChartCardView {
  const span = chart && spanOf(chart);
  return {
    title,
    sub,
    chart: span ? chart : null,
    legend: span ? legend : [],
    notice: span ? null : notice,
    label: span
      ? deps.t('quebec.chart.range', {
          name: title,
          period,
          low: mwText(deps, span[0]),
          high: mwText(deps, span[1]),
        })
      : deps.t('quebec.chart.label', {name: title, period}),
  };
}

/** The first of the month and of the year at midnight in the house's zone. */
function periodStarts(now: number, fmt: Pick<Formatters, 'isoDay'>): {month: number; year: number} {
  const day = fmt.isoDay(now);
  return {month: startOfDay(`${day.slice(0, 8)}01`, fmt), year: startOfDay(`${day.slice(0, 5)}01-01`, fmt)};
}

/**
 * The demand's greatest value this month or this year: the recorder's maxima (the hours for the month, the days for the year) since the period's start, today's 15-minute rows and the value now; null with none. `since` is
 * the first day the data reaches, when that is after the period's start (a new install, or a package whose history was never loaded): the pill then says "since".
 */
function peakOf(
  key: 'month' | 'year',
  inputs: GridInputs,
  history: GridHistoryData | null,
  {now, fmt}: ModelDeps,
): {value: number | null; since: number | null} {
  const start = periodStarts(now, fmt)[key];
  const rows = inputs.feeds.demand;
  const maxima = history?.peaks[key === 'month' ? 'hourly' : 'daily'] ?? [];
  const values = [
    ...maxima.filter(([at]) => at >= start).map(([, value]) => value),
    ...(rows ?? []).filter(row => row.at >= start).map(row => row.mw),
    ...(inputs.reading.demand === null ? [] : [inputs.reading.demand]),
  ];
  const earliest = Math.min(history?.first ?? Number.POSITIVE_INFINITY, rows?.[0]?.at ?? Number.POSITIVE_INFINITY);
  return {
    value: values.length ? Math.max(...values) : null,
    since: Number.isFinite(earliest) && earliest > start + DAY_MS ? earliest : null,
  };
}

/** The demand card's pills: the last hour's mean, and the month's and the year's peak (each says "since" when the history starts after the period). */
function pillsOf(inputs: GridInputs, history: GridHistoryData | null, deps: ModelDeps): Pill[] {
  const {t, fmt} = deps;
  const last = inputs.feeds.demand?.slice(-4) ?? [];
  const mean = last.length ? last.reduce((sum, row) => sum + row.mw, 0) / last.length : null;
  const peak = (key: 'month' | 'year'): Pill => {
    const {value, since} = peakOf(key, inputs, history, deps);
    return {
      key,
      label: since === null ? t(`quebec.pill.${key}`) : t('quebec.pill.since', {date: fmt.date(since)}),
      value: value === null ? DASH : mwText(deps, value),
    };
  };
  return [
    {key: 'hour', label: t('quebec.pill.hour'), value: mean === null ? DASH : mwText(deps, mean)},
    peak('month'),
    peak('year'),
  ];
}

/** The hero: the demand now, the time it is for and how it compares with the same time yesterday, and the three pills. */
function nowView(inputs: GridInputs, history: GridHistoryData | null, deps: ModelDeps): NowView {
  const {t, fmt} = deps;
  const rows = inputs.feeds.demand;
  const last = rows?.[rows.length - 1];
  const demand = inputs.reading.demand ?? last?.mw ?? null;
  let line = '';
  if (last && demand !== null) {
    const time = fmt.time(last.at);
    // the same wall time on the day before, in the house's zone: a row of that instant, when the feed still has it
    const yesterday = fmt.isoDay(startOfDay(fmt.isoDay(last.at), fmt) - HOUR_MS);
    const then = zonedInstant(`${yesterday} ${fmt.time24(last.at)}`, fmt);
    const before = rows?.find(row => row.at === then);
    const diff = before ? Math.round(demand) - Math.round(before.mw) : 0;
    line = !before
      ? t('quebec.now.at', {time})
      : t(diff === 0 ? 'quebec.now.same' : diff < 0 ? 'quebec.now.less' : 'quebec.now.more', {
          time,
          mw: mwText(deps, Math.abs(diff)),
        });
  }
  return {
    title: t('quebec.now.title'),
    sub: t('quebec.now.sub'),
    figure: demand === null ? null : whole(fmt, demand),
    unit: t('quebec.unit'),
    line,
    pills: pillsOf(inputs, history, deps),
  };
}

/** The ticks of a range's axis, over its domain. */
const ticksOf = (range: Range, domain: {from: number; to: number}, fmt: Formatters): Tick[] =>
  rangeTicks(range, domain.from, domain.to, fmt);

/** The demand card: the 15-minute rows (two days) or the hourly and daily means, the month's peak dashed and, for two days, the outside temperature on its own axis. */
function demandCard(
  inputs: GridInputs,
  state: HistoryState,
  outside: readonly Point[] | null,
  peak: number | null,
  range: Range,
  deps: ModelDeps,
): ChartCardView {
  const {t, fmt} = deps;
  const domain = domainOf(range, deps);
  const points: Point[] =
    range === 'day'
      ? (inputs.feeds.demand ?? []).map(row => [row.at, row.mw])
      : state.data
        ? inDomain(setFor(range, state.data).demand, domain.from)
        : [];
  const showOutside = range === 'day' && !!outside?.length;
  const legend: LegendItem[] = [
    {
      label: t(range === 'day' ? 'quebec.legend.fifteen' : range === 'year' ? 'range.mean.daily' : 'range.mean.hourly'),
      color: DEMAND_COLOR,
      kind: 'line',
    },
    ...(peak === null ? [] : [{label: t('quebec.pill.month'), color: PEAK_COLOR, kind: 'dash' as const}]),
    ...(showOutside ? [{label: t('quebec.legend.outside'), color: OUTSIDE_COLOR, kind: 'line' as const}] : []),
  ];
  const chart: TimeChart = {
    kind: 'line',
    ...domain,
    zero: false,
    series: [{key: 'demand', color: DEMAND_COLOR, points, area: true}],
    rules: peak === null ? [] : [{value: peak, color: PEAK_COLOR, dash: true}],
    outside: showOutside ? {points: inDomain(outside, domain.from), color: OUTSIDE_COLOR} : null,
    band: null,
    marker: range === 'day',
    solidLast: false,
    ticks: ticksOf(range, domain, fmt),
  };
  const period = t(PERIOD_WORDS[range]);
  return card(t('quebec.demand.title'), period, period, chart, legend, emptyNotice(range, state, inputs, deps), deps);
}

/** The stack of the five sources over a range: the feed's published hours (two days), or the recorder's hours and days. */
function mixCard(inputs: GridInputs, state: HistoryState, range: Range, deps: ModelDeps): ChartCardView {
  const {t} = deps;
  const domain = domainOf(range, deps);
  let series: ChartSeries[] = [];
  let band: TimeChart['band'] = null;
  if (range === 'day') {
    const rows = inputs.feeds.production ?? [];
    series = SOURCES.map(name => ({
      key: name,
      color: SOURCE_COLORS[name],
      points: rows.map((row): Point => [row.at, row[name]]),
    }));
    const lastAt = rows[rows.length - 1]?.at;
    // the hours after the last published one are a faint band, never a fall to zero
    if (lastAt !== undefined && lastAt + HALF_HOUR_MS < domain.to)
      band = {from: lastAt + HALF_HOUR_MS, text: t('quebec.mix.unpublished')};
  } else if (state.data) {
    series = stackOf(setFor(range, state.data).sources, domain.from);
  }
  const chart: TimeChart = {
    kind: 'stack',
    ...domain,
    zero: true,
    series,
    rules: [],
    outside: null,
    band,
    marker: false,
    solidLast: false,
    ticks: ticksOf(range, domain, deps.fmt),
  };
  return card(
    t('quebec.mix.title'),
    t('quebec.mix.sub'),
    t(PERIOD_WORDS[range]),
    chart,
    SOURCES.map(name => ({label: t(SOURCE_WORDS[name]), color: SOURCE_COLORS[name], kind: 'swatch' as const})),
    emptyNotice(range, state, inputs, deps),
    deps,
  );
}

/** The sources as stacked series that share their times: the union of every source's times, a source with no row at one counting 0 there. */
function stackOf(sources: Record<Source, Point[]>, from: number): ChartSeries[] {
  const times = [...new Set(SOURCES.flatMap(name => sources[name].map(([at]) => at)))]
    .filter(at => at >= from)
    .sort((a, b) => a - b);
  return SOURCES.map(name => {
    const byTime = new Map(sources[name]);
    return {key: name, color: SOURCE_COLORS[name], points: times.map((at): Point => [at, byTime.get(at) ?? 0])};
  }).filter(series => series.points.length);
}

/** The latest published hour: the total, its time and one row for each source with its share. */
function mixOf(inputs: GridInputs, deps: ModelDeps): Pick<MixView, 'figure' | 'caption' | 'rows'> {
  const {t, fmt, now} = deps;
  const {sources, production} = inputs.reading;
  const known = SOURCES.flatMap(name => (sources[name] === null ? [] : [sources[name]]));
  const sum = known.reduce((total, mw) => total + mw, 0);
  const total = production ?? (known.length ? sum : null);
  const rows = inputs.feeds.production;
  const at = rows?.[rows.length - 1]?.at;
  const caption =
    at === undefined
      ? t('quebec.mix.producedNow')
      : t(now - at > LATE_PRODUCTION_MS ? 'quebec.mix.producedLate' : 'quebec.mix.produced', {time: fmt.time(at)});
  return {
    figure: total === null ? null : whole(fmt, total),
    caption,
    rows: SOURCES.map(name => {
      const mw = sources[name];
      const share = mw === null || sum <= 0 ? 0 : (mw / sum) * 100;
      return {
        key: name,
        label: t(SOURCE_WORDS[name]),
        icon: SOURCE_ICONS[name],
        color: SOURCE_COLORS[name],
        mw: mw === null ? DASH : mwText(deps, mw),
        share: mw === null ? DASH : percentText(deps, share),
        fraction: share / 100,
      };
    }),
  };
}

/** The neighbours now, from the value sensors, and what the latest complete hour's imports are made of, from the exchange feed. */
function tiesView(inputs: GridInputs, deps: ModelDeps): TiesView {
  const {t, fmt} = deps;
  const {neighbours, exchange} = inputs.reading;
  const known = NEIGHBOURS.flatMap(name => (neighbours[name] === null ? [] : [neighbours[name]]));
  // the net sensor, or the neighbours' own sum when it is the one that is missing
  const net = exchange ?? (known.length ? known.reduce((sum, mw) => sum + mw, 0) : null);
  const largest = Math.max(...known.map(Math.abs), 0);
  const scale = Math.max(TIE_SCALE_MW, Math.ceil(largest / TIE_STEP_MW) * TIE_STEP_MW);
  const rows = inputs.feeds.exchanges;
  const last = rows?.[rows.length - 1];
  const mix = last ? IMPORT_SOURCES.map(name => [name, last.imports[name]] as const) : [];
  const imported = mix.reduce((sum, [, mw]) => sum + mw, 0);
  return {
    title: t('quebec.ties.title'),
    sub: last ? t('quebec.ties.sub', {time: fmt.time(last.at)}) : t('quebec.ties.sub.plain'),
    figure: net === null ? null : mwText(deps, Math.abs(net)),
    caption: net === null ? '' : t(net < 0 ? 'quebec.ties.into' : 'quebec.ties.out'),
    axisIn: t('quebec.ties.axisIn'),
    axisOut: t('quebec.ties.axisOut'),
    rows: NEIGHBOURS.map(name => {
      const mw = neighbours[name];
      return {
        key: name,
        label: t(NEIGHBOUR_WORDS[name]),
        color: NEIGHBOUR_COLORS[name],
        fraction: mw === null ? null : Math.max(-1, Math.min(1, mw / scale)),
        text:
          mw === null
            ? t('quebec.ties.none')
            : t(mw < 0 ? 'quebec.ties.in' : 'quebec.ties.outOf', {n: whole(fmt, Math.abs(mw))}),
      };
    }),
    importsTitle: t('quebec.imports.title'),
    imports:
      imported > 0
        ? mix
            .filter(([, mw]) => mw > 0)
            .map(([name, mw]) => ({
              key: name,
              label: t(IMPORT_WORDS[name]),
              color: IMPORT_COLORS[name],
              fraction: mw / imported,
              legend: t('quebec.import.legend', {name: t(IMPORT_WORDS[name]), pct: whole(fmt, (mw / imported) * 100)}),
            }))
        : null,
  };
}

/** One line for each neighbour over a range, with the zero line: below it is into Québec. */
function exchangesCard(inputs: GridInputs, state: HistoryState, range: Range, deps: ModelDeps): ChartCardView {
  const {t} = deps;
  const domain = domainOf(range, deps);
  const rows = inputs.feeds.exchanges ?? [];
  const series: ChartSeries[] = NEIGHBOURS.map(name => ({
    key: name,
    color: NEIGHBOUR_COLORS[name],
    points:
      range === 'day'
        ? rows.flatMap((row): Point[] => (row.neighbours[name] === null ? [] : [[row.at, row.neighbours[name]]]))
        : state.data
          ? inDomain(setFor(range, state.data).neighbours[name], domain.from)
          : [],
  }));
  const chart: TimeChart = {
    kind: 'line',
    ...domain,
    zero: true,
    series,
    rules: [{value: 0, color: 'var(--fg2)', dash: false}],
    outside: null,
    band: null,
    marker: false,
    solidLast: false,
    ticks: ticksOf(range, domain, deps.fmt),
  };
  const period = t(PERIOD_WORDS[range]);
  return card(
    t('quebec.exchanges.title'),
    t('quebec.exchanges.sub', {period}),
    period,
    chart,
    NEIGHBOURS.map(name => ({label: t(NEIGHBOUR_WORDS[name]), color: NEIGHBOUR_COLORS[name], kind: 'line' as const})),
    emptyNotice(range, state, inputs, deps),
    deps,
  );
}

/** The mean of each hour of the day (0 to 23) over some points, for the days named by `keep`; an hour with no point is left out. */
function hourMeans(
  points: readonly Point[],
  keep: (at: number) => boolean,
  fmt: Pick<Formatters, 'dayParts'>,
): Point[] {
  const sums = new Map<number, {sum: number; n: number}>();
  for (const [at, value] of points) {
    if (!keep(at)) continue;
    const hour = fmt.dayParts(at).h;
    const entry = sums.get(hour) ?? {sum: 0, n: 0};
    sums.set(hour, {sum: entry.sum + value, n: entry.n + 1});
  }
  return [...sums].sort(([a], [b]) => a - b).map(([hour, {sum, n}]): Point => [hour * HOUR_MS + HOUR_MS / 2, sum / n]);
}

/** The shape of the day: demand by hour, today against yesterday (from the feed's rows, or the recorder's hours when the feed is out) and the 30-day average of each hour. */
function dayCard(inputs: GridInputs, state: HistoryState, deps: ModelDeps): ChartCardView {
  const {t, fmt, now} = deps;
  const today = fmt.isoDay(now);
  const yesterday = fmt.isoDay(startOfDay(today, fmt) - HOUR_MS);
  const hourly = state.data?.hourly.demand ?? [];
  const feed: Point[] | null = inputs.feeds.demand?.map((row): Point => [row.at, row.mw]) ?? null;
  const own = feed ?? hourly;
  const dayOf = (key: string) => (at: number) => fmt.isoDay(at) === key;
  const average = hourMeans(hourly, () => true, fmt);
  const legend: LegendItem[] = [
    {label: t('quebec.day.today'), color: DEMAND_COLOR, kind: 'line'},
    {label: t('quebec.day.yesterday'), color: 'var(--c-rest)', kind: 'line'},
    {label: t('quebec.day.average'), color: PEAK_COLOR, kind: 'dash'},
  ];
  const chart: TimeChart = {
    kind: 'line',
    from: 0,
    to: 24 * HOUR_MS,
    zero: false,
    series: [
      {key: 'average', color: PEAK_COLOR, points: average, dash: true},
      {key: 'yesterday', color: 'var(--c-rest)', points: hourMeans(own, dayOf(yesterday), fmt)},
      {key: 'today', color: DEMAND_COLOR, points: hourMeans(own, dayOf(today), fmt)},
    ],
    rules: [],
    outside: null,
    band: null,
    marker: false,
    solidLast: false,
    ticks: [0, 6, 12, 18, 24].map(hour => ({at: hour * HOUR_MS, label: fmt.hourOfDay(hour % 24)})),
  };
  const notice =
    !feed && state.failed ? t('quebec.failed') : !feed && !state.data ? t('quebec.loading') : t('quebec.noData');
  return card(t('quebec.day.title'), t('quebec.day.sub'), t('quebec.day.sub'), chart, legend, notice, deps);
}

/** The energy used each day: thirty bars of the day's demand in MWh (the daily mean times 24), the average dashed, today's bar solid. */
function dailyCard(state: HistoryState, deps: ModelDeps): ChartCardView {
  const {t, fmt} = deps;
  const days = (state.data?.daily.demand ?? []).slice(-HOURLY_DAYS);
  // a day's point is its noon: its bar starts at the day's own start
  const bars = days.map(([at, mean]): Point => [at - DAY_MS / 2, mean * 24]);
  const average = bars.length ? bars.reduce((sum, [, mwh]) => sum + mwh, 0) / bars.length : 0;
  const first = bars[0]?.[0] ?? 0;
  const lastBar = bars[bars.length - 1]?.[0] ?? 0;
  const chart: TimeChart = {
    kind: 'bars',
    from: first,
    to: lastBar + DAY_MS,
    zero: true,
    series: [{key: 'daily', color: DEMAND_COLOR, points: bars}],
    rules: bars.length ? [{value: average, color: PEAK_COLOR, dash: true}] : [],
    outside: null,
    band: null,
    marker: false,
    solidLast: true,
    ticks: [0, 10, 20, bars.length - 1]
      .filter(index => index >= 0 && index < bars.length)
      .map(index => ({at: bars[index][0] + DAY_MS / 2, label: fmt.date(bars[index][0] + DAY_MS / 2)})),
  };
  const period = t('quebec.daily.sub', {mwh: whole(fmt, average)});
  const notice = state.failed
    ? t('quebec.failed')
    : !state.data
      ? t('quebec.loading')
      : t('quebec.historyStarts', {date: fmt.date(state.data.first ?? deps.now)});
  return card(t('quebec.daily.title'), period, period, chart, [], notice, deps);
}

/** The bar's sub-line: who publishes the data and when its demand was last updated. */
export const subOf = (inputs: GridInputs, {t, fmt}: ModelDeps): string => {
  const rows = inputs.feeds.demand;
  const last = rows?.[rows.length - 1];
  return last ? t('quebec.sub', {time: fmt.time(last.at)}) : t('quebec.sub.plain');
};

/** The cards of the page, by what the model calls them. */
export type CardKey = Exclude<keyof QuebecView, 'sub'>;

/**
 * One card of the page: what `quebecModel` says of it, worked out alone. An item draws one card and the sheet one chart, so neither works out the six others (the day shape's hourly means and the stacks read every row of the
 * month) at each update.
 */
export function quebecCard<K extends CardKey>(
  key: K,
  inputs: GridInputs,
  state: HistoryState,
  outside: readonly Point[] | null,
  range: Range,
  deps: ModelDeps,
): QuebecView[K] {
  const cards: {[P in CardKey]: () => QuebecView[P]} = {
    now: () => nowView(inputs, state.data, deps),
    demand: () => demandCard(inputs, state, outside, peakOf('month', inputs, state.data, deps).value, range, deps),
    mix: () => ({...mixCard(inputs, state, range, deps), ...mixOf(inputs, deps)}),
    ties: () => tiesView(inputs, deps),
    exchanges: () => exchangesCard(inputs, state, range, deps),
    day: () => dayCard(inputs, state, deps),
    daily: () => dailyCard(state, deps),
  };
  return cards[key]();
}

/**
 * Everything the page says and draws. `range` is the page's one (two days, a week, a month, a year); `history` is what the recorder has given (or why it has not); `outside` the weather entity's temperature over the two days, null while
 * it has none to draw. The month's peak is the demand card's dashed line in every range.
 */
export function quebecModel(
  inputs: GridInputs,
  state: HistoryState,
  outside: readonly Point[] | null,
  range: Range,
  deps: ModelDeps,
): QuebecView {
  const card = <K extends CardKey>(key: K) => quebecCard(key, inputs, state, outside, range, deps);
  return {
    now: card('now'),
    demand: card('demand'),
    mix: card('mix'),
    ties: card('ties'),
    exchanges: card('exchanges'),
    day: card('day'),
    daily: card('daily'),
    sub: subOf(inputs, deps),
  };
}
