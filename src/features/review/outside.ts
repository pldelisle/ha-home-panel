// The Weather card's and sheet's words (spec 45, Review 10): the month outside against its normal ("1.4° colder than normal"), or against last year when no normal answers, its heating degree days and precipitation, the
// source line that names the station and the normals' years, the cover's "outside" chip, and the sheet's charts (the daily mean in its low-to-high band beside the normal, precipitation per day).
// Pattern: functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), as words.ts: the month's weather (Review 6's `reviewWeather`) in, worded view models out; a comparison is the core's `compare`
// (0.3° for a temperature, 3 % for an amount), so the card's sentence and its figures cannot disagree. Everything is °C and mm, as the sources give it.
// Must not: import Lit or the DOM, fetch or read a source (the hub reads), read the clock, or word a string but through `t`.
import {noonOf} from '../../core/i18n/format.ts';
import {mergeOptions, type ChartOptions} from '../../ui/chart-options.ts';
import {thinCategories} from '../../ui/thin-axis.ts';
import type {ReviewChartDeps} from './charts.ts';
import {monthName} from './dashboard.ts';
import {compare, sameLastYear, type Comparison} from './core.ts';
import type {ReviewMonth} from './model.ts';
import type {MonthWeather, ReviewWeather} from './weather.ts';
import {NONE, pctOf, thanWords, type FigureView, type WordDeps} from './words.ts';

/** A temperature with one decimal and the degree sign: "6.2°". */
export const tempWords = (value: number, {fmt}: Pick<WordDeps, 'fmt'>): string => `${fmt.fixed(value, 1)}°`;

/** What the month is compared with: its normal when a source gave one, else the same days last year. */
function against(
  weather: ReviewWeather,
  lastYear: ReviewWeather | null,
  pick: (w: ReviewWeather) => number | null,
  normal: number | null,
  kind: 'amount' | 'temperature',
) {
  const value = pick(weather);
  if (normal !== null) return {comparison: compare(value, normal, [], kind), toNormal: true};
  return {comparison: lastYear ? compare(value, pick(lastYear), [], kind) : NONE, toNormal: false};
}

/** "than normal" ("que la normale"), or "than October last year" when the comparison is last year's. */
function thanOf(
  month: ReviewMonth,
  comparison: Comparison,
  toNormal: boolean,
  deps: WordDeps,
  word: 'than' | 'as' = 'than',
): string {
  if (toNormal) return deps.t(word === 'than' ? 'review.weather.thanNormal' : 'review.weather.asNormal');
  return thanWords(month, comparison, deps, word);
}

/** The card's sentence: "1.4° colder than normal", "About as warm as October last year", or the month's mean when nothing is compared. */
export function weatherHeadline(month: ReviewMonth, weather: MonthWeather, deps: WordDeps): string {
  const {t} = deps;
  const own = weather.month;
  if (!own || own.mean === null) return t('review.weather.none');
  const {comparison, toNormal} = against(
    own,
    weather.lastYear,
    w => w.mean,
    own.normal?.normal.temp ?? null,
    'temperature',
  );
  const direction =
    comparison.direction === 'more'
      ? 'warmer'
      : comparison.direction === 'less'
        ? 'colder'
        : (comparison.direction ?? 'none');
  return t('review.weather.headline', {
    direction,
    diff: tempWords(Math.abs(comparison.delta ?? 0), deps),
    mean: tempWords(own.mean, deps),
    than: thanOf(month, comparison, toNormal, deps),
    as: thanOf(month, comparison, toNormal, deps, 'as'),
  });
}

/** Where the month's days and its normal come from: "Environment Canada, Ottawa CDA, normal 1981–2010", "Your outdoor sensor, no normal". */
export function weatherSource(weather: MonthWeather, {t}: WordDeps): string {
  const own = weather.month;
  if (!own) return '';
  const from = t('review.weather.from', {
    source: own.source === 'open-meteo' ? 'openMeteo' : own.source,
    station: own.station ?? own.normal?.station ?? '',
  });
  const normal = own.normal;
  const years =
    normal && normal.firstYear !== null && normal.lastYear !== null
      ? t('review.weather.normalYears', {first: String(normal.firstYear), last: String(normal.lastYear)})
      : t('review.weather.noNormal');
  return `${from}, ${years}`;
}

/** One figure against the normal (or last year), worded: the change in degrees for a temperature, in percent for an amount. */
function weatherFigure(
  key: string,
  label: string,
  month: ReviewMonth,
  weather: MonthWeather,
  pick: (w: ReviewWeather) => number | null,
  normal: number | null,
  kind: 'amount' | 'temperature',
  write: (n: number) => string,
  deps: WordDeps,
  forceLastYear = false,
): FigureView | null {
  const own = weather.month;
  const value = own ? pick(own) : null;
  if (!own || value === null) return null;
  const {t} = deps;
  const {comparison, toNormal} = forceLastYear
    ? {comparison: weather.lastYear ? compare(value, pick(weather.lastYear), [], kind) : NONE, toNormal: false}
    : against(own, weather.lastYear, pick, normal, kind);
  const delta =
    comparison.direction === null
      ? ''
      : kind === 'temperature'
        ? comparison.direction === 'same'
          ? '≈'
          : `${comparison.direction === 'more' ? '+' : '−'}${tempWords(Math.abs(comparison.delta ?? 0), deps)}`
        : t('review.delta', {direction: comparison.direction, pct: pctOf(comparison)});
  const said =
    comparison.direction === null
      ? ''
      : t('review.change', {
          direction: comparison.direction,
          pct: pctOf(comparison),
          than: thanOf(month, comparison, toNormal, deps),
          as: thanOf(month, comparison, toNormal, deps, 'as'),
        });
  const ref =
    comparison.ref === null
      ? ''
      : toNormal
        ? t('review.weather.normal')
        : t('review.ref', {
            against: month.window.sofar ? 'sameDays' : 'lastYear',
            month: monthName(sameLastYear(month.period), deps),
          });
  // a temperature's change said with its direction ("0.8° colder than normal"), as the card's sentence says it
  const spokenChange =
    kind === 'temperature' && comparison.direction !== null
      ? t('review.weather.headline', {
          direction: comparison.direction === 'more' ? 'warmer' : comparison.direction === 'less' ? 'colder' : 'same',
          diff: tempWords(Math.abs(comparison.delta ?? 0), deps),
          than: thanOf(month, comparison, toNormal, deps),
          as: thanOf(month, comparison, toNormal, deps, 'as'),
          mean: '',
        })
      : said;
  return {
    key,
    label,
    value: write(value),
    delta,
    direction: comparison.direction,
    ref,
    refValue: comparison.ref === null ? '' : write(comparison.ref),
    spoken: [label, write(value), spokenChange].filter(Boolean).join(', '),
  };
}

const mm = (deps: WordDeps) => (n: number) => `${deps.fmt.fixed(n, n >= 100 ? 0 : 1)} mm`;
const dd = (deps: WordDeps) => (n: number) => deps.fmt.integer(Math.round(n));

/** The card's figures: the mean outside, the heating degree days and the precipitation, each against the normal (or last year). */
export function weatherFigures(month: ReviewMonth, weather: MonthWeather, deps: WordDeps): FigureView[] {
  const {t} = deps;
  const normal = weather.month?.normal?.normal ?? null;
  return [
    weatherFigure(
      'mean',
      t('review.fig.outside'),
      month,
      weather,
      w => w.mean,
      normal?.temp ?? null,
      'temperature',
      n => tempWords(n, deps),
      deps,
    ),
    weatherFigure(
      'degreeDays',
      t('review.fig.degreeDays'),
      month,
      weather,
      w => w.degreeDays,
      normal?.degreeDays ?? null,
      'amount',
      dd(deps),
      deps,
    ),
    weatherFigure(
      'precip',
      t('review.fig.precip'),
      month,
      weather,
      w => w.precip,
      normal?.precip ?? null,
      'amount',
      mm(deps),
      deps,
    ),
  ].filter((figure): figure is FigureView => figure !== null);
}

/** The sheet's figures: the card's, the lowest and highest of the month, the degree days against last year beside the normal, and the sunshine where the source has it. */
export function weatherSheetFigures(month: ReviewMonth, weather: MonthWeather, deps: WordDeps): FigureView[] {
  const {t} = deps;
  const normal = weather.month?.normal?.normal ?? null;
  const rows = [
    ...weatherFigures(month, weather, deps),
    weatherFigure(
      'lowest',
      t('review.fig.lowest'),
      month,
      weather,
      w => w.lowest,
      normal?.low ?? null,
      'temperature',
      n => tempWords(n, deps),
      deps,
    ),
    weatherFigure(
      'highest',
      t('review.fig.highest'),
      month,
      weather,
      w => w.highest,
      normal?.high ?? null,
      'temperature',
      n => tempWords(n, deps),
      deps,
    ),
    normal?.degreeDays != null && weather.lastYear
      ? weatherFigure(
          'degreeDaysLastYear',
          t('review.fig.degreeDaysLastYear'),
          month,
          weather,
          w => w.degreeDays,
          null,
          'amount',
          dd(deps),
          deps,
          true,
        )
      : null,
    sunFigure(month, weather, deps),
  ];
  return rows.filter((figure): figure is FigureView => figure !== null);
}

/** The hours of sunshine against the normal (else last year), where the source measures them; null where it does not. The Solar card shows it too. */
export function sunFigure(month: ReviewMonth, weather: MonthWeather, deps: WordDeps): FigureView | null {
  return weatherFigure(
    'sun',
    deps.t('review.fig.sun'),
    month,
    weather,
    w => w.sunHours,
    weather.month?.normal?.normal.sunHours ?? null,
    'amount',
    n => deps.t('review.hours', {n: Math.round(n)}),
    deps,
  );
}

/** The cover's chip: the month's mean outside; null without one. */
export function outsideChip(weather: MonthWeather | null, deps: WordDeps): string | null {
  const mean = weather?.month?.mean ?? null;
  return mean === null ? null : deps.t('review.cover.outside', {temp: tempWords(mean, deps)});
}

/** The sheet's first chart: the daily mean as a line in its low-to-high band, and the normal's mean as a flat line. */
export function temperatureOptions(weather: ReviewWeather, {fmt, t, tokens, compact}: ReviewChartDeps): ChartOptions {
  const days = weather.days.map(row => fmt.date(noonOf(row.day, fmt)));
  const normal = weather.normal?.normal.temp ?? null;
  const round = (n: number | null) => (n === null ? null : +n.toFixed(1));
  const series = [
    {
      type: 'rangeArea',
      name: t('review.series.band'),
      data: weather.days.map((row, i) => ({
        x: days[i],
        y: row.min === null || row.max === null ? null : [round(row.min), round(row.max)],
      })),
    },
    {
      type: 'line',
      name: t('review.series.mean'),
      data: weather.days.map((row, i) => ({x: days[i], y: round(row.mean)})),
    },
    ...(normal === null
      ? []
      : [{type: 'line', name: t('review.weather.normal'), data: days.map(x => ({x, y: round(normal)}))}]),
  ];
  return mergeOptions(
    {
      chart: {type: 'rangeArea'},
      series,
      colors: [tokens.grid, tokens.grid, tokens.accent],
      fill: {opacity: [0.24, 1, 1]},
      stroke: {curve: 'smooth', width: [0, compact ? 2 : 3, 2], dashArray: [0, 0, 6]},
      legend: {show: true},
      markers: {size: 0},
      dataLabels: {enabled: false},
      yaxis: {labels: {formatter: (v: number) => `${fmt.fixed(v, 0)}°`}},
      tooltip: {shared: true, intersect: false, y: {formatter: (v: number) => `${fmt.fixed(v, 1)}°`}},
    },
    thinCategories(days, 5, days.length, compact),
  );
}

/** The sheet's second chart: the precipitation of each day, in mm. */
export function precipOptions(weather: ReviewWeather, {fmt, t, tokens, compact}: ReviewChartDeps): ChartOptions {
  const days = weather.days.map(row => fmt.date(noonOf(row.day, fmt)));
  return mergeOptions(
    {
      chart: {type: 'bar'},
      series: [{name: t('review.fig.precip'), data: weather.days.map(row => +(row.precip ?? 0).toFixed(1))}],
      colors: [tokens.returned],
      plotOptions: {bar: {borderRadius: 3, borderRadiusApplication: 'end', columnWidth: '64%'}},
      stroke: {show: true, colors: [tokens.card], width: compact ? 1 : 2},
      legend: {show: false},
      dataLabels: {enabled: false},
      yaxis: {labels: {formatter: (v: number) => `${fmt.fixed(v, Number.isInteger(v) ? 0 : 1)} mm`}},
      tooltip: {y: {formatter: (v: number) => `${fmt.fixed(v, 1)} mm`}},
    },
    thinCategories(days, 5, days.length, compact),
  );
}
