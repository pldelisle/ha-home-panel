// The evaluation of a question: statistics rows in, the series a chart draws or a meter's total out; state history or rows in, the spans of a test out; two windows' rows in, a comparison out
// (the period against the period before, or against the usual band of the 28 days before: spec 36, ADR 0057); every figure computed here and none by a model.
// Pattern: a pure function over values (functional core; ADR 0040, "The model plans, the panel computes"); spec 29, "The evaluation". The comparison reuses the series' and the total's own evaluations for each side.
// `empty` (no rows at all) is its own result, distinct from "no moments matched" (a moments answer with a count of 0): an answer of nothing is not a missing one.
// Must not: fetch, read the clock (the window carries the period's end, the caller `now`), word a figure, or know a plan (it takes a test and a minimum) or a catalog.
import {METER_UNIT} from '../../core/api.ts';
import type {HistoryPoint, StatisticRow, StatisticsPeriod} from '../../core/ha.ts';
import {HOUR_MS, MINUTE_MS, DAY_MS} from '../../core/figures.ts';
import {startOfDay, type Formatters} from '../../core/i18n/format.ts';
import {USUAL_DAYS, usualBand, type UsualBand} from '../../core/usual.ts';
import {addDays, type PeriodWindow} from './period.ts';
import type {Against, Test} from './plan.ts';

/** One bucket of the series: when it starts and its mean. */
export interface SeriesPoint {
  at: number;
  value: number;
}

export interface SeriesAnswer {
  kind: 'series';
  points: SeriesPoint[];
  /** The lowest reading of the period: the smallest `min` of a bucket, else its mean. */
  low: number;
  /** The highest reading of the period: the largest `max` of a bucket, else its mean. */
  high: number;
  /** The mean of the buckets' means. */
  mean: number;
  /** From 0 to 1: the buckets that have a value, of the buckets the period holds. Under 1 the answer says where the history starts. */
  coverage: number;
  /** When the first bucket with a value starts, in milliseconds. */
  from: number;
}

/** No bucket of the window had a value. */
export interface EmptyAnswer {
  kind: 'empty';
}

const BUCKET_MS: Record<StatisticsPeriod, number> = {'5minute': 5 * MINUTE_MS, hour: HOUR_MS, day: DAY_MS};

const finite = (value: number | null | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/**
 * The series a window's rows make. A row outside `[start, end)` or with no mean is left out. Coverage counts the buckets that have a value
 * against the whole buckets the window holds, so the bucket still running at `now` is not a missing one.
 */
export function evaluateSeries(rows: readonly StatisticRow[], window: PeriodWindow): SeriesAnswer | EmptyAnswer {
  const start = window.start.getTime();
  const end = window.end.getTime();
  const kept = rows
    .filter(row => row.start >= start && row.start < end && finite(row.mean))
    .sort((a, b) => a.start - b.start);
  if (kept.length === 0) return {kind: 'empty'};
  const means = kept.map(row => row.mean as number);
  const whole = Math.max(1, Math.floor((end - start) / BUCKET_MS[window.statistic]));
  return {
    kind: 'series',
    points: kept.map((row, i) => ({at: row.start, value: means[i]})),
    low: Math.min(...kept.map((row, i) => (finite(row.min) ? row.min : means[i]))),
    high: Math.max(...kept.map((row, i) => (finite(row.max) ? row.max : means[i]))),
    mean: means.reduce((sum, mean) => sum + mean, 0) / means.length,
    coverage: Math.min(1, kept.length / whole),
    from: kept[0].start,
  };
}

/** One stretch of time the test held, in milliseconds. */
export interface Moment {
  start: number;
  end: number;
  /** The stretch was still going when the period ended and the period reaches now: "still". */
  ongoing: boolean;
}

/** The spans that met a test: each, how many, how long in all, and how much of the period the recorder covered. */
export interface MomentsAnswer {
  kind: 'moments';
  /** In time order; only the spans that lasted the plan's minimum. */
  spans: Moment[];
  count: number;
  totalMs: number;
  /** From 0 to 1: the part of the period the recorder had rows for. Under 1 the answer says where the history starts. */
  coverage: number;
  /** When the history the answer covers begins, in milliseconds. */
  from: number;
}

/** What a moments question asks of the history: the test, and the shortest span in minutes (null for none). */
export interface MomentsQuery {
  test: Test;
  longerThanMin: number | null;
}

/** What the recorder gave: a binary sensor's state history, or a measure's statistics rows. */
export type MomentsInput = {history: readonly HistoryPoint[]} | {statistics: readonly StatisticRow[]};

/** A state that says nothing about the sensor: it ends a span, and counts as neither side of the test. */
const GAPS: ReadonlySet<string> = new Set(['unavailable', 'unknown', '']);

/** The threshold tests of a measure. */
type Threshold = Exclude<Test, {on: boolean}>;

/** Whether a measure's bucket mean meets a threshold; a threshold exactly met is met. */
const meets = (test: Threshold, mean: number): boolean => ('above' in test ? mean >= test.above : mean <= test.below);

/** A stretch of the window and whether the test held for it; null for a gap. */
interface Segment {
  from: number;
  to: number;
  holds: boolean | null;
}

/** The spans of the contiguous segments where the test held, as `[start, end)` pairs, in order; a gap or a segment where it did not hold ends one. */
function joined(segments: readonly Segment[]): [number, number][] {
  const spans: [number, number][] = [];
  for (const {from, to, holds} of segments) {
    if (!holds) continue;
    const last = spans[spans.length - 1];
    if (last && last[1] === from) last[1] = to;
    else spans.push([from, to]);
  }
  return spans;
}

/** The answer of spans: the ones of at least the minimum length, marked `ongoing` when they reach a window end that is not before `now`. */
function answerOf(
  spans: readonly [number, number][],
  query: MomentsQuery,
  window: PeriodWindow,
  now: number,
  covered: {coverage: number; from: number},
): MomentsAnswer {
  const end = window.end.getTime();
  const shortest = (query.longerThanMin ?? 0) * MINUTE_MS;
  const kept = spans
    .filter(([from, to]) => to - from >= shortest)
    .map(([from, to]): Moment => ({start: from, end: to, ongoing: to === end && now <= end}));
  const totalMs = kept.reduce((sum, moment) => sum + moment.end - moment.start, 0);
  return {kind: 'moments', spans: kept, count: kept.length, totalMs, ...covered};
}

/**
 * A binary sensor's state history: each point holds from its change to the next, the first one from the window start if it came before it.
 * This is Security's `segments()` (src/features/security/history.ts) generalised, with one deliberate difference: there, any state that is not `on`
 * ends a run; here `unavailable` and `unknown` are neither side of the test, so a gap is not "off" and is not counted (spec 29, "The evaluation").
 */
function momentsOfHistory(
  points: readonly HistoryPoint[],
  test: {on: boolean},
  query: MomentsQuery,
  window: PeriodWindow,
  now: number,
): MomentsAnswer | EmptyAnswer {
  const start = window.start.getTime();
  const end = window.end.getTime();
  const known = points.filter(point => point.lastChanged < end).sort((a, b) => a.lastChanged - b.lastChanged);
  if (known.length === 0) return {kind: 'empty'};
  const segments = known.map((point, i): Segment => {
    const holds = GAPS.has(point.state) ? null : (point.state === 'on' || point.state === 'home') === test.on;
    return {from: Math.max(start, point.lastChanged), to: Math.min(end, known[i + 1]?.lastChanged ?? end), holds};
  });
  const from = Math.max(start, known[0].lastChanged);
  return answerOf(joined(segments), query, window, now, {coverage: Math.min(1, (end - from) / (end - start)), from});
}

/** A measure's statistics rows: a bucket holds when its mean meets the threshold, and a bucket with no value or no row is a gap. */
function momentsOfStatistics(
  rows: readonly StatisticRow[],
  test: Threshold,
  query: MomentsQuery,
  window: PeriodWindow,
  now: number,
): MomentsAnswer | EmptyAnswer {
  const series = evaluateSeries(rows, window);
  if (series.kind === 'empty') return series;
  const bucket = BUCKET_MS[window.statistic];
  const end = window.end.getTime();
  // a window that ends now has no bucket the recorder has closed after the newest it wrote (an hourly row is written after its hour): a run that includes the newest bucket is taken to go on to now
  const newest = series.points[series.points.length - 1].at;
  const segments = series.points.map((point): Segment => ({
    from: point.at,
    to: point.at === newest && end >= now ? end : Math.min(end, point.at + bucket),
    holds: meets(test, point.value),
  }));
  return answerOf(joined(segments), query, window, now, {coverage: series.coverage, from: series.from});
}

/**
 * The spans of a period where a test held, from the history that suits the sensor: a binary sensor's states (`on` is open, on or home; its opposite is every
 * other state but a gap) or a measure's bucket means against a threshold. `now` says whether a span that reaches the window's end is still going. Data that does not go with the test is empty.
 */
export function evaluateMoments(
  input: MomentsInput,
  query: MomentsQuery,
  window: PeriodWindow,
  now: number,
): MomentsAnswer | EmptyAnswer {
  const {test} = query;
  if ('history' in input)
    return 'on' in test ? momentsOfHistory(input.history, test, query, window, now) : {kind: 'empty'};
  return 'on' in test ? {kind: 'empty'} : momentsOfStatistics(input.statistics, test, query, window, now);
}

/** One bucket of a total: when it starts and what the meter grew by in it; null for a day the recorder has no row for, which the chart leaves as a gap. */
export interface TotalBar {
  at: number;
  value: number | null;
  /** The window ends inside this bucket (today, in "this week"): the bar is what there is so far, and is kept. */
  partial: boolean;
}

/** What a meter used over a period, and by which bucket. A total of 0 is an answer: the meter was read and did not move. */
export interface TotalAnswer {
  kind: 'total';
  /** The sum of the buckets' changes, in `unit`. */
  total: number;
  unit: string;
  /** In time order. A day inside the history with no value is a bar with a null value (a gap, not a zero); an hour with none is left out, and the time axis shows it. */
  bars: TotalBar[];
  /** The length of a bar: an hour for a period of a day or less, else a day. */
  bucket: 'hour' | 'day';
  /** From 0 to 1: the whole buckets that have a value, of the whole buckets the window holds. Under 1 the answer says where the history starts. */
  coverage: number;
  /** When the first bucket with a value starts, in milliseconds. */
  from: number;
}

/** The day keys from `from` up to and not including `to`. */
function daysBetween(from: string, to: string): string[] {
  const keys: string[] = [];
  for (let key = from; key < to; key = addDays(key, 1)) keys.push(key);
  return keys;
}

/**
 * A meter's total from the buckets' `change`, which the recorder keeps from the meter's `sum` and which absorbs a reset (a difference of two sums would
 * not). A row outside `[start, end)` or with no change is left out. The whole buckets a window holds are counted in the house's own days (`fmt` holds its zone: a
 * day of 23 or 25 hours is one day), so the bucket still running at `now` (which has no row yet, or a partial one) is neither missing nor extra.
 */
export function evaluateTotal(
  rows: readonly StatisticRow[],
  window: PeriodWindow,
  fmt: Pick<Formatters, 'isoDay'>,
): TotalAnswer | EmptyAnswer {
  const start = window.start.getTime();
  const end = window.end.getTime();
  const kept = rows
    .filter(row => row.start >= start && row.start < end && finite(row.change))
    .sort((a, b) => a.start - b.start);
  if (kept.length === 0) return {kind: 'empty'};
  const bar = (row: StatisticRow): TotalBar => ({at: row.start, value: row.change as number, partial: row.end > end});
  const daily = window.statistic === 'day';
  // a day is told by the key of the instant its row starts at; an hour is a whole hour of the clock
  const keyed = new Map(kept.map(row => [fmt.isoDay(row.start), row]));
  const wholeDays = daily ? daysBetween(fmt.isoDay(start), fmt.isoDay(end)) : [];
  // the days from the first with a value to the last the window holds: a day with no row keeps its place as a gap, and the day still running is there only if it has a row
  const bars = daily
    ? daysBetween(fmt.isoDay(kept[0].start), addDays(fmt.isoDay(end - 1), 1)).flatMap((key): TotalBar[] => {
        const row = keyed.get(key);
        if (row) return [bar(row)];
        return wholeDays.includes(key) ? [{at: startOfDay(key, fmt), value: null, partial: false}] : [];
      })
    : kept.map(bar);
  const covered = daily ? wholeDays.filter(key => keyed.has(key)).length : kept.filter(row => row.end <= end).length;
  const whole = daily ? wholeDays.length : Math.floor((end - start) / BUCKET_MS[window.statistic]);
  return {
    kind: 'total',
    total: bars.reduce((sum, item) => sum + (item.value ?? 0), 0),
    unit: METER_UNIT,
    bars,
    bucket: daily ? 'day' : 'hour',
    coverage: Math.min(1, covered / Math.max(1, whole)),
    from: kept[0].start,
  };
}

/** What a comparison says of the period: higher, lower or about the same as the period before; within, above or below the usual band, or `unknown` with too little history for one. */
export type Verdict = 'higher' | 'lower' | 'same' | 'usual' | 'above_usual' | 'below_usual' | 'unknown';

/** A comparison: the period's figures, the other side's, the difference and the verdict, and both sides' points on the period's own axis (spec 36, "The comparison"). */
export interface CompareAnswer {
  kind: 'compare';
  against: Against;
  /** `mean` for a measure, `total` for a meter. */
  figure: 'mean' | 'total';
  /** A measure's lowest and highest reading over the period; null for a meter. */
  low: number | null;
  high: number | null;
  /** The period's mean or total. */
  value: number;
  /** The period before's mean or total; null against the usual (the band says it), or when the period before has no rows. */
  other: number | null;
  /** Against the usual: the period's figure for one day (its mean, or its total over its days); null against the period before. */
  perDay: number | null;
  /** `value - other`; null when there is no other. */
  delta: number | null;
  /** `value / other - 1`; null when the other is 0 or missing. */
  ratio: number | null;
  /** The usual band of the 28 days before; null against the period before, or with fewer than fourteen days of history. */
  band: UsualBand | null;
  verdict: Verdict;
  /** The period, as the series' means or the total's bars (a day with no row is left out). */
  points: SeriesPoint[];
  /** The period before's, each moved forward by the distance between the two starts, so both lie on the period's axis; none against the usual. */
  otherPoints: SeriesPoint[];
  /** From 0 to 1: how much of the period the recorder covered. */
  coverage: number;
  /** From 0 to 1: how much of the other side it covered (the share of the 28 days with a row, against the usual); null when it has no rows at all. */
  otherCoverage: number | null;
  /** When the first bucket of the period with a value starts, in milliseconds. */
  from: number;
}

/** What a comparison is computed from: both windows and their rows, as the loader read them (a meter's already in kWh), and the calendar of the house. */
export interface CompareInput {
  against: Against;
  kind: 'measure' | 'meter';
  window: PeriodWindow;
  rows: readonly StatisticRow[];
  /** The period before, or the 28 days of the usual band. */
  other: PeriodWindow;
  otherRows: readonly StatisticRow[];
  fmt: Pick<Formatters, 'isoDay'>;
  /**
   * Against the usual, for a day still going: how far into each day the 28 days are read, in milliseconds after its midnight (this morning to 9 am against each morning to 9 am).
   * Absent or null reads each day whole.
   */
  dayCut?: number | null;
}

/** A difference that rounds to nothing at the figure's one displayed decimal is no change. */
const SAME_UNDER = 0.05;

/** One side of a comparison: its figure, its extremes, its points and its coverage. */
interface Side {
  value: number;
  low: number | null;
  high: number | null;
  points: SeriesPoint[];
  coverage: number;
  from: number;
}

/** A side as the series (a measure) or the total (a meter) evaluates it, so a comparison reads its figures the way the other answers do; null for a side with no rows. */
function sideOf(
  kind: CompareInput['kind'],
  rows: readonly StatisticRow[],
  window: PeriodWindow,
  fmt: CompareInput['fmt'],
): Side | null {
  if (kind === 'measure') {
    const series = evaluateSeries(rows, window);
    if (series.kind === 'empty') return null;
    const {mean, low, high, points, coverage, from} = series;
    return {value: mean, low, high, points, coverage, from};
  }
  const total = evaluateTotal(rows, window, fmt);
  if (total.kind === 'empty') return null;
  const points = total.bars.flatMap(bar => (bar.value === null ? [] : [{at: bar.at, value: bar.value}]));
  return {value: total.total, low: null, high: null, points, coverage: total.coverage, from: total.from};
}

/**
 * The 28 days' figures, one per day of the house's calendar: a measure's mean of its buckets' means, a meter's sum of their changes. A bucket outside the window, with no value, or (for a
 * day still going) past the same hour of its own day is left out.
 */
function dailyFigures({other, otherRows, fmt, kind, dayCut}: CompareInput): number[] {
  const start = other.start.getTime();
  const end = other.end.getTime();
  const days = new Map<string, number[]>();
  for (const row of otherRows) {
    const value = kind === 'measure' ? row.mean : row.change;
    if (row.start < start || row.start >= end || !finite(value)) continue;
    const key = fmt.isoDay(row.start);
    if (typeof dayCut === 'number' && row.start - startOfDay(key, fmt) >= dayCut) continue;
    days.set(key, [...(days.get(key) ?? []), value]);
  }
  return [...days.values()].map(values => {
    const sum = values.reduce((total, value) => total + value, 0);
    return kind === 'measure' ? sum / values.length : sum;
  });
}

/** The verdict of a figure for one day against the band: within it, above it or below it; `unknown` without a band. */
function usualVerdict(perDay: number, band: UsualBand | null): Verdict {
  if (!band) return 'unknown';
  if (perDay > band.high) return 'above_usual';
  return perDay < band.low ? 'below_usual' : 'usual';
}

/**
 * A comparison of a period (spec 36, "The comparison"). The figure compared is a measure's mean or a meter's total. Against the period before, the other window is evaluated the same way
 * and the verdict is the sign of the difference, `same` when it rounds to nothing. Against the usual, the 28 days give one figure a day and the usual band (the core's `usualBand`), and the
 * period's own figure for a day (its mean, or its total over its days, a day still going counting as one) is placed against it. No rows for the period is `empty`; no rows for the other side
 * is an answer whose other figure is null and whose verdict is `unknown`.
 */
export function evaluateCompare(input: CompareInput): CompareAnswer | EmptyAnswer {
  const {against, kind, window, fmt} = input;
  const period = sideOf(kind, input.rows, window, fmt);
  if (!period) return {kind: 'empty'};
  const shared = {
    kind: 'compare' as const,
    against,
    figure: kind === 'measure' ? ('mean' as const) : ('total' as const),
    low: period.low,
    high: period.high,
    value: period.value,
    points: period.points,
    coverage: period.coverage,
    from: period.from,
  };
  const none = {other: null, perDay: null, delta: null, ratio: null, band: null, otherPoints: []};
  if (against === 'usual') {
    const daily = dailyFigures(input);
    const band = usualBand(daily);
    const days = Math.max(1, (window.end.getTime() - window.start.getTime()) / DAY_MS);
    const perDay = kind === 'measure' ? period.value : period.value / days;
    return {
      ...shared,
      ...none,
      perDay,
      band,
      verdict: usualVerdict(perDay, band),
      otherCoverage: daily.length ? Math.min(1, daily.length / USUAL_DAYS) : null,
    };
  }
  const before = sideOf(kind, input.otherRows, input.other, fmt);
  if (!before) return {...shared, ...none, verdict: 'unknown', otherCoverage: null};
  const delta = period.value - before.value;
  const shift = window.start.getTime() - input.other.start.getTime();
  return {
    ...shared,
    other: before.value,
    perDay: null,
    delta,
    ratio: before.value === 0 ? null : period.value / before.value - 1,
    band: null,
    verdict: Math.abs(delta) < SAME_UNDER ? 'same' : delta > 0 ? 'higher' : 'lower',
    otherPoints: before.points.map(point => ({at: point.at + shift, value: point.value})),
    otherCoverage: before.coverage,
  };
}
