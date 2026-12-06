// The model of a Weather detail sheet: for a card's sheet and a day, the figure and its word, the charts of the day, a line that says what they are, and a few related facts.
// Pattern: a table-driven pure function (Bernhardt, functional core). `FIELDS` says where each hourly reading comes from (the forecast's hours for the hours ahead, the recorder's for the hours behind), `KINDS` which charts and facts a card's sheet has; a day is
// the 24 hours of one local day, folded into one value an hour by `hoursOf`, and `chartView` lays them on `chart-model`'s box with every figure formatted here. The element places what comes out and holds only the chosen day, the toggle and the scrub.
// Must not: read an entity, the clock or the recorder (the pane's loader hands the history in), import Lit or the DOM, or hold a colour (a band carries a tone name).
import {DASH, capitalise} from '../../core/figures.ts';
import type {EntityKey} from '../../core/entities.ts';
import {
  fixedOr,
  forecastTemperature,
  noonOf,
  temperatureFigure,
  whole,
  type Formatters,
} from '../../core/i18n/format.ts';
import type {MessageKey} from '../../core/i18n/en.ts';
import type {Messages} from '../../core/i18n/messages.ts';
import {isDayAt} from '../../core/sun.ts';
import {forecastTime, type ForecastEntry, type WeatherInputs} from '../../providers/weather-source.ts';
import type {IconName} from '../../ui/icons.ts';
import {bucketMiddle} from '../../ui/ranges.ts';
import type {ConditionsMode} from './cards.ts';
import {chartModel, intensityBars, type Bar, type ChartModel, type HourPoint} from './sheet-chart.ts';
import {aqhiRisk, uvWord, type CardsView, type IconSpec} from './model.ts';
import type {TileKey} from './tiles.ts';

type Translate = Messages['t'];

/** The sheets of the cards: one kind each. */
export const SHEET_KINDS = [
  'conditions',
  'precipitation',
  'sun',
  'moon',
  'uv',
  'feels',
  'wind',
  'aqhi',
  'hum',
  'pres',
  'vis',
  'avg',
] as const;
export type SheetKind = (typeof SHEET_KINDS)[number];

/** A chart of the Conditions sheet: the Conditions card's three modes. */
export type ChartKey = ConditionsMode;

/** What a card asks of the sheet host: its kind, the day to open on (today by default) and the chart to scroll to. */
export interface SheetRequest {
  kind: SheetKind;
  day?: string;
  chart?: ChartKey;
}

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;
const CHARTS: readonly ChartKey[] = ['temperature', 'precipitation', 'wind'];

/** The request a sheet host's detail is, or none: the detail is whatever its asker sent. */
export function sheetRequestOf(detail: unknown): SheetRequest | undefined {
  const {kind, day, chart} = (detail ?? {}) as {kind?: unknown; day?: unknown; chart?: unknown};
  const found = SHEET_KINDS.find(k => k === kind);
  if (!found) return undefined;
  return {
    kind: found,
    day: typeof day === 'string' && DAY_KEY.test(day) ? day : undefined,
    chart: CHARTS.find(c => c === chart),
  };
}

/** The sheet of each reading's card. */
export const KIND_OF_TILE: Record<TileKey, SheetKind> = {
  wind: 'wind',
  hum: 'hum',
  feels: 'feels',
  pres: 'pres',
  uv: 'uv',
  aqhi: 'aqhi',
  pop: 'precipitation',
  normal: 'avg',
};

/** The tiles whose sensors a sheet's day charts read from the recorder. */
export const TILES_OF_KIND: Record<SheetKind, readonly TileKey[]> = {
  conditions: ['feels', 'pop', 'wind'],
  precipitation: ['pop'],
  sun: [],
  moon: [],
  uv: ['uv'],
  feels: ['feels'],
  wind: ['wind'],
  aqhi: ['aqhi'],
  hum: ['hum'],
  pres: ['pres'],
  vis: [],
  avg: [],
};

/** The tile whose range history (Day, Week, Month, Year) a sheet keeps under its day view: the sheet of the Conditions card keeps the hero's old sheet (the last seven days and the season). */
export const RANGE_TILE: Partial<Record<SheetKind, TileKey>> = {
  precipitation: 'pop',
  uv: 'uv',
  feels: 'feels',
  wind: 'wind',
  aqhi: 'aqhi',
  hum: 'hum',
  pres: 'pres',
  avg: 'normal',
};

export const KIND_NAME: Record<SheetKind, MessageKey> = {
  conditions: 'weather.hours.title',
  precipitation: 'weather.cards.precipitation',
  sun: 'weather.detail.sun',
  moon: 'weather.cards.moon',
  uv: 'weather.tile.uv.label',
  feels: 'weather.tile.feels.label',
  wind: 'weather.tile.wind.label',
  aqhi: 'weather.tile.aqhi.label',
  hum: 'weather.tile.hum.label',
  pres: 'weather.tile.pres.label',
  vis: 'weather.cards.visibility',
  avg: 'weather.cards.averages',
};

export const KIND_ICON: Record<SheetKind, IconName> = {
  conditions: 'wx',
  precipitation: 'drop',
  sun: 'sunup',
  moon: 'moon',
  uv: 'sun',
  feels: 'therm',
  wind: 'wind',
  aqhi: 'aq',
  hum: 'hum',
  pres: 'wx',
  vis: 'wx',
  avg: 'cal',
};

// ---------- the hours of a day ----------

export type HourlyField =
  'temperature' | 'feels' | 'pop' | 'amount' | 'wind' | 'gust' | 'hum' | 'dew' | 'pres' | 'uv' | 'aqhi';

interface Units {
  kmh: number | null;
  mm: number | null;
}

interface FieldSource {
  /** The forecast entry's figure, or none. */
  forecast?: (entry: ForecastEntry, units: Units) => number | null | undefined;
  /** The sensors of the recorder it is drawn from, the first that has an hour winning. */
  history: readonly EntityKey[];
}

const times = (n: number | null | undefined, by: number | null): number | null =>
  n == null || by === null ? null : n * by;

/** Where each hourly reading comes from: the table is the answer to "what is drawn for this hour". */
const FIELDS: Record<HourlyField, FieldSource> = {
  temperature: {forecast: e => e.temperature, history: ['outT']},
  feels: {forecast: e => e.apparent_temperature, history: ['chill', 'humidex']},
  pop: {forecast: e => e.precipitation_probability, history: ['pop']},
  amount: {forecast: (e, u) => times(e.precipitation, u.mm), history: []},
  wind: {forecast: (e, u) => times(e.wind_speed, u.kmh), history: ['wind']},
  gust: {forecast: (e, u) => times(e.wind_gust_speed, u.kmh), history: ['gust']},
  hum: {forecast: e => e.humidity, history: ['hum']},
  dew: {forecast: e => e.dew_point, history: ['dew']},
  pres: {history: ['pres']},
  uv: {forecast: e => e.uv_index, history: ['uv']},
  aqhi: {history: ['aqhi']},
};

/** One hour of a day: the local hour (0 to 23), the value, the instant, and whether the recorder or the forecast gave it. */
export interface DayHour extends HourPoint {
  at: number;
  source: 'forecast' | 'history';
}

/** What the hours of a day are read from. */
export interface HoursInput {
  hourly: readonly ForecastEntry[];
  /** The recorder's points by sensor, `[ms, value]`, from the pane's loader. */
  history: Partial<Record<EntityKey, readonly [number, number][]>>;
  units?: WeatherInputs['forecastUnits'];
}

export interface Clock {
  now: number;
  fmt: Pick<Formatters, 'isoDay' | 'hourNow'>;
}

const hourOf = (at: number, fmt: Clock['fmt']): number => Math.floor(fmt.hourNow(at));

/**
 * How far past `now` a recorder point may be dated and still be behind it. The loader draws each row of the week's hourly statistics at the middle of its hour
 * (`bucketMiddle`), so the hour `now` is in has begun, and has its row, while its point is up to half an hour ahead: a point is behind `now` once its hour has begun.
 */
const POINT_LEAD_MS = bucketMiddle('week');

/**
 * The hours of the local `day` for a reading: each hour behind `now` (the one `now` is in included) from the recorder (the forecast's when it has none), each hour ahead from the forecast. A day with
 * neither gives none. Hours are in order.
 */
export function hoursOf(field: HourlyField, day: string, input: HoursInput, {now, fmt}: Clock): DayHour[] {
  const source = FIELDS[field];
  const units = input.units ?? {kmh: 1, mm: 1};
  const byHour = new Map<number, DayHour>();
  for (const entry of input.hourly) {
    const at = forecastTime(entry);
    const value = source.forecast?.(entry, units);
    if (value != null && fmt.isoDay(at) === day)
      byHour.set(hourOf(at, fmt), {hour: hourOf(at, fmt), value, at, source: 'forecast'});
  }
  for (const key of [...source.history].reverse()) {
    for (const [at, value] of input.history[key] ?? []) {
      if (at - POINT_LEAD_MS <= now && fmt.isoDay(at) === day)
        byHour.set(hourOf(at, fmt), {hour: hourOf(at, fmt), value, at, source: 'history'});
    }
  }
  return [...byHour.values()].sort((a, b) => a.hour - b.hour);
}

/** The low, the high, the mean and the hour of the high of some hours; null for none. */
export function stats(hours: readonly DayHour[]): {min: number; max: number; mean: number; maxHour: number} | null {
  if (!hours.length) return null;
  const peak = hours.reduce((best, h) => (h.value > best.value ? h : best));
  return {
    min: Math.min(...hours.map(h => h.value)),
    max: peak.value,
    mean: hours.reduce((sum, h) => sum + h.value, 0) / hours.length,
    maxHour: peak.hour,
  };
}

/** The mean of some compass bearings (degrees): the direction of the vectors' sum, null for none. */
export function meanBearing(bearings: readonly number[]): number | null {
  if (!bearings.length) return null;
  const x = bearings.reduce((sum, b) => sum + Math.cos((b * Math.PI) / 180), 0);
  const y = bearings.reduce((sum, b) => sum + Math.sin((b * Math.PI) / 180), 0);
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
}

// ---------- the words of a figure ----------

interface Words {
  /** The figure on an axis, short ("5°", "20%"), and a reading in full ("5°", "20 %", "12 km/h"). */
  axis: (n: number) => string;
  reading: (n: number) => string;
}

function wordsOf(field: HourlyField, fmt: Formatters, t: Translate): Words {
  const number = (n: number) => fmt.number(n, 1);
  switch (field) {
    case 'temperature':
    case 'feels':
    case 'dew':
      return {axis: n => forecastTemperature(fmt, n), reading: n => forecastTemperature(fmt, n)};
    case 'pop':
    case 'hum':
      return {
        axis: n => t('weather.percent', {value: whole(fmt, n)}),
        reading: n => t('weather.percent', {value: whole(fmt, n)}),
      };
    case 'amount':
      return {axis: n => number(n), reading: n => t('weather.precip.amount', {n: number(n)})};
    case 'wind':
    case 'gust':
      return {axis: n => whole(fmt, n), reading: n => `${whole(fmt, n)} km/h`};
    case 'pres':
      return {axis: n => fmt.number(n, 1), reading: n => `${fixedOr(fmt, n, 1)} kPa`};
    case 'uv':
    case 'aqhi':
      return {axis: n => whole(fmt, n), reading: n => fmt.number(n, 1)};
  }
}

// ---------- the charts ----------

/** One line or bars of a chart: what it is called, what it is for, its geometry and the words of every node. */
export interface ChartVariant {
  key: string;
  /** The toggle's word ("Actual"), and the sentence under the toggle. */
  label: string;
  explain: string;
  model: ChartModel;
  /** The y ticks' words (parallel to `model.yTicks`), and for each node the time and the reading ("10:00 am", "3°"). */
  yLabels: string[];
  times: string[];
  readings: string[];
  /** The tone names of the bands, kept with their words. */
  bandWords: string[];
  /** The "H" and "L" of a line chart: the readings. */
  highText: string;
  lowText: string;
  /** Intensity bars (the precipitation amount): the heights are bands, so the y labels are the three bands' names. */
  intensity: {bars: Bar[]; baseline: number; bands: number[]; labels: string[]} | null;
}

export interface ChartView {
  key: string;
  title: string;
  /** The line under the title: "Friday's chance: 30%". */
  sub: string;
  variants: ChartVariant[];
  /** The hour labels of the x axis (12 am, 6 am, 12 pm, 6 pm) at their x in the box. */
  xLabels: {x: number; text: string}[];
  /** Where now is on the box when the day is today and the chart has hours behind and ahead, else null. */
  now: number | null;
  /** The condition icons along the top (every second hour), for the temperature chart. */
  icons: {x: number; condition: string | null; day: boolean; label: string}[];
  /** The letters of a line chart's highest and lowest hour ("H" and "L"; "H" and "B" in French). */
  marks: {high: string; low: string};
  /** No hour of this day has a figure for any variant. */
  empty: boolean;
  /** The chart is the one the request asked to scroll to. */
  focus: boolean;
}

interface VariantSpec {
  key: string;
  field: HourlyField;
  label: MessageKey;
  explain: MessageKey;
}

interface ChartSpec {
  key: string;
  title: MessageKey;
  variants: readonly VariantSpec[];
  shape: 'line' | 'bars';
  min?: number;
  max?: number;
  bands?: readonly {from: number; to: number; tone: string}[];
  /** Bars drawn by the intensity of the rain. */
  intensity?: boolean;
  /** The conditions' modes this chart answers, for the Conditions card's toggle. */
  mode?: ChartKey;
}

const TEMPERATURE: ChartSpec = {
  key: 'temperature',
  title: 'weather.hours.temperature',
  shape: 'line',
  mode: 'temperature',
  variants: [
    {key: 'actual', field: 'temperature', label: 'weather.sheet.actual', explain: 'weather.sheet.explain.actual'},
    {key: 'feels', field: 'feels', label: 'weather.sheet.feelsLike', explain: 'weather.sheet.explain.feels'},
  ],
};
const CHANCE: ChartSpec = {
  key: 'precipitation',
  title: 'weather.hours.precipitation',
  shape: 'bars',
  min: 0,
  max: 100,
  mode: 'precipitation',
  variants: [
    {key: 'chance', field: 'pop', label: 'weather.hours.precipitation', explain: 'weather.sheet.explain.chance'},
  ],
};
const WIND: ChartSpec = {
  key: 'wind',
  title: 'weather.hours.wind',
  shape: 'line',
  min: 0,
  mode: 'wind',
  variants: [
    {key: 'wind', field: 'wind', label: 'weather.wind.speed', explain: 'weather.sheet.explain.wind'},
    {key: 'gust', field: 'gust', label: 'weather.wind.gusts', explain: 'weather.sheet.explain.gusts'},
  ],
};

/** The charts of each sheet, in the order they are drawn. */
const CHARTS_OF: Record<SheetKind, readonly ChartSpec[]> = {
  conditions: [TEMPERATURE, CHANCE, WIND],
  precipitation: [
    {
      key: 'amount',
      title: 'weather.sheet.amountTitle',
      shape: 'bars',
      intensity: true,
      variants: [
        {key: 'amount', field: 'amount', label: 'weather.sheet.amountTitle', explain: 'weather.sheet.explain.amount'},
      ],
    },
    CHANCE,
  ],
  sun: [],
  moon: [],
  uv: [
    {
      key: 'uv',
      title: 'weather.tile.uv.label',
      shape: 'bars',
      min: 0,
      max: 11,
      bands: [
        {from: 0, to: 2.99, tone: 'ok'},
        {from: 3, to: 5.99, tone: 'warn'},
        {from: 6, to: 11, tone: 'crit'},
      ],
      variants: [{key: 'uv', field: 'uv', label: 'weather.tile.uv.label', explain: 'weather.sheet.explain.uv'}],
    },
  ],
  feels: [{...TEMPERATURE, variants: [TEMPERATURE.variants[1], TEMPERATURE.variants[0]]}],
  wind: [WIND],
  aqhi: [
    {
      key: 'aqhi',
      title: 'weather.tile.aqhi.label',
      shape: 'bars',
      min: 0,
      max: 10,
      bands: [
        {from: 0, to: 3.99, tone: 'ok'},
        {from: 4, to: 6.99, tone: 'warn'},
        {from: 7, to: 10, tone: 'crit'},
      ],
      variants: [{key: 'aqhi', field: 'aqhi', label: 'weather.tile.aqhi.label', explain: 'weather.sheet.explain.aqhi'}],
    },
  ],
  hum: [
    {
      key: 'hum',
      title: 'weather.tile.hum.label',
      shape: 'line',
      variants: [
        {key: 'hum', field: 'hum', label: 'weather.tile.hum.label', explain: 'weather.sheet.explain.hum'},
        {key: 'dew', field: 'dew', label: 'weather.series.dewPoint', explain: 'weather.sheet.explain.dew'},
      ],
    },
  ],
  pres: [
    {
      key: 'pres',
      title: 'weather.tile.pres.label',
      shape: 'line',
      variants: [{key: 'pres', field: 'pres', label: 'weather.tile.pres.label', explain: 'weather.sheet.explain.pres'}],
    },
  ],
  vis: [],
  avg: [],
};

/** The chart specs of a sheet, for the loader to know which of the day's hours to ask the recorder for, and for the day strip to know it has charts at all. */
export const hasCharts = (kind: SheetKind): boolean => CHARTS_OF[kind].length > 0;

export interface SheetDeps {
  now: number;
  fmt: Formatters;
  t: Translate;
  latitude: number;
  longitude: number;
}

/** What a sheet is built from: the model's cards and inputs, the forecast and the recorder's hours. */
export interface SheetInput extends HoursInput {
  inputs: WeatherInputs;
  cards: CardsView;
  daily: readonly ForecastEntry[];
}

const HOUR_LABELS = [0, 6, 12, 18];

function variantOf(spec: ChartSpec, variant: VariantSpec, hours: DayHour[], deps: SheetDeps): ChartVariant {
  const {fmt, t} = deps;
  const words = wordsOf(variant.field, fmt, t);
  const points = hours.map(({hour, value}) => ({hour, value}));
  const intensity = spec.intensity ? intensityBars(points) : null;
  const model = chartModel(points, {shape: spec.shape, min: spec.min, max: spec.max, bands: spec.bands, ticks: 5});
  return {
    key: variant.key,
    label: t(variant.label),
    explain: t(variant.explain),
    model,
    yLabels: model.yTicks.map(tick => words.axis(tick.value)),
    times: hours.map(h => fmt.clock(h.hour, 0)),
    readings: hours.map(h => words.reading(h.value)),
    bandWords: [],
    highText: model.high ? words.reading(model.high.value) : '',
    lowText: model.low ? words.reading(model.low.value) : '',
    intensity: intensity && {
      ...intensity,
      labels: [t('weather.sheet.light'), t('weather.sheet.moderate'), t('weather.sheet.heavy')],
    },
  };
}

/** The chart a spec describes for a day: every variant of it, with the icons along the top and the mark of now. */
export function chartView(
  spec: ChartSpec,
  day: string,
  input: SheetInput,
  deps: SheetDeps,
  focus: ChartKey | undefined,
): ChartView {
  const {fmt, t, now, latitude, longitude} = deps;
  const clock = {now, fmt};
  const variants = spec.variants.map(variant =>
    variantOf(spec, variant, hoursOf(variant.field, day, input, clock), deps),
  );
  const main = hoursOf(spec.variants[0].field, day, input, clock);
  const chance = hoursOf('pop', day, input, clock);
  const peak = stats(chance)?.max;
  const dayAt = noonOf(day, fmt);
  const icons = (spec.key === 'temperature' ? input.hourly : [])
    .filter(entry => fmt.isoDay(forecastTime(entry)) === day && hourOf(forecastTime(entry), fmt) % 2 === 0)
    .map(entry => {
      const at = forecastTime(entry);
      return {
        x: (hourOf(at, fmt) + 0.5) * (560 / 24),
        condition: entry.condition ?? null,
        day: isDayAt(at, latitude, longitude, day),
        label: entry.condition ?? '',
      };
    });
  const today = fmt.isoDay(now) === day;
  const hourNow = fmt.hourNow(now);
  return {
    key: spec.key,
    title: t(spec.title),
    sub:
      spec.key === 'precipitation' && peak !== undefined
        ? t(today ? 'weather.sheet.chanceToday' : 'weather.sheet.chanceDay', {
            day: capitalise(fmt.weekday(dayAt, 'long')),
            value: t('weather.percent', {value: whole(fmt, peak)}),
          })
        : '',
    variants,
    xLabels: HOUR_LABELS.map(hour => ({x: Math.round((hour * 560) / 24), text: fmt.hourOfDay(hour)})),
    now: today && main.length > 0 ? Math.round((hourNow / 24) * 560) : null,
    icons,
    marks: {high: t('weather.sheet.high'), low: t('weather.sheet.low')},
    empty: variants.every(v => v.model.nodes.length === 0),
    focus: focus !== undefined && spec.mode === focus,
  };
}

/** The charts of a sheet for a day. */
export function chartsOf(
  kind: SheetKind,
  day: string,
  input: SheetInput,
  deps: SheetDeps,
  focus?: ChartKey,
): ChartView[] {
  return CHARTS_OF[kind].map(spec => chartView(spec, day, input, deps, focus));
}

// ---------- the figure, its word and the facts ----------

export interface SheetHead {
  /** The big figure ("5°", "12 km/h", "0 mm") and the second one beside it (the low), a word under it, and the condition's icon. */
  value: string;
  secondary: string;
  word: string;
  icon: IconSpec | null;
}

export interface Fact {
  label: string;
  value: string;
}

export interface SheetBody {
  head: SheetHead;
  explain: string;
  facts: Fact[];
}

const NONE: SheetHead = {value: DASH, secondary: '', word: '', icon: null};

/** The condition of a day: the daily forecast's, else the hourly one nearest noon. */
export function dayCondition(day: string, input: SheetInput, deps: SheetDeps): string | null {
  const {fmt} = deps;
  const entry = input.daily.find(e => fmt.isoDay(forecastTime(e)) === day && e.condition);
  if (entry) return entry.condition ?? null;
  const hours = input.hourly.filter(e => fmt.isoDay(forecastTime(e)) === day && e.condition);
  if (!hours.length) return null;
  const noon = hours.reduce((best, e) =>
    Math.abs(fmt.hourNow(forecastTime(e)) - 12) < Math.abs(fmt.hourNow(forecastTime(best)) - 12) ? e : best,
  );
  return noon.condition ?? null;
}

const celsius = (fmt: Formatters, n: number | null | undefined): string =>
  n == null ? DASH : forecastTemperature(fmt, n);

/** The day's high and low: the hours' extremes, else the daily forecast's, else (today) the reading's own. */
function highLow(day: string, input: SheetInput, deps: SheetDeps): {hi: number | null; lo: number | null} {
  const clock = {now: deps.now, fmt: deps.fmt};
  const own = stats(hoursOf('temperature', day, input, clock));
  if (own) return {hi: own.max, lo: own.min};
  const entry = input.daily.find(e => deps.fmt.isoDay(forecastTime(e)) === day);
  if (entry && (entry.temperature != null || entry.templow != null))
    return {hi: entry.temperature ?? null, lo: entry.templow ?? null};
  return day === deps.fmt.isoDay(deps.now)
    ? {hi: input.inputs.today.hi, lo: input.inputs.today.lo}
    : {hi: null, lo: null};
}

/** The total of a day's precipitation: the daily forecast's amount, else the hours', else none. */
export function dayAmount(day: string, input: SheetInput, deps: SheetDeps): number | null {
  const mm = input.units?.mm === undefined ? 1 : input.units.mm;
  const entry = input.daily.find(e => deps.fmt.isoDay(forecastTime(e)) === day && e.precipitation != null);
  if (entry && mm !== null) return (entry.precipitation ?? 0) * mm;
  const hours = hoursOf('amount', day, input, {now: deps.now, fmt: deps.fmt});
  return hours.length ? hours.reduce((sum, h) => sum + h.value, 0) : null;
}

/** The figure, its word, the sentence and the facts of a reading's sheet on a day. */
export function sheetBody(kind: SheetKind, day: string, input: SheetInput, deps: SheetDeps): SheetBody {
  const {fmt, t, now} = deps;
  const {cards, inputs} = input;
  const today = fmt.isoDay(now) === day;
  const clock = {now, fmt};
  const hours = (field: HourlyField) => hoursOf(field, day, input, clock);
  const amount = (n: number | null) =>
    n === null ? DASH : t('weather.precip.amount', {n: fixedOr(fmt, n, Number.isInteger(n) || n >= 10 ? 0 : 1)});
  const facts = (...rows: [MessageKey, string | null][]): Fact[] =>
    rows.flatMap(([key, value]) => (value === null || value === DASH ? [] : [{label: t(key), value}]));
  switch (kind) {
    case 'conditions': {
      const {hi, lo} = highLow(day, input, deps);
      const condition = dayCondition(day, input, deps) ?? (today ? inputs.condition : null);
      const peak = stats(hours('pop'));
      return {
        head: {
          value: celsius(fmt, hi),
          secondary: celsius(fmt, lo),
          word: t('weather.hours.temperature'),
          icon: condition === null ? null : {condition, day: true, label: ''},
        },
        explain: t('weather.sheet.explain.conditions'),
        facts: facts(
          ['weather.sheet.fact.chance', peak ? t('weather.percent', {value: whole(fmt, peak.max)}) : null],
          [
            'weather.sheet.fact.amount',
            dayAmount(day, input, deps) === null ? null : amount(dayAmount(day, input, deps)),
          ],
          [
            'weather.sheet.fact.peakWind',
            stats(hours('wind')) ? `${whole(fmt, stats(hours('wind'))!.max)} km/h` : null,
          ],
        ),
      };
    }
    case 'precipitation': {
      const total = dayAmount(day, input, deps);
      const peak = stats(hours('pop'));
      const wet = stats(hours('amount'));
      return {
        head: {value: amount(total), secondary: '', word: t('weather.sheet.totalDay'), icon: null},
        explain: t('weather.sheet.explain.precipitation'),
        facts: facts(
          ['weather.sheet.fact.chance', peak ? t('weather.percent', {value: whole(fmt, peak.max)}) : null],
          ['weather.sheet.fact.wettest', wet && wet.max > 0 ? fmt.hourOfDay(wet.maxHour) : null],
        ),
      };
    }
    case 'uv': {
      const peak = stats(hours('uv'));
      const value = today ? inputs.uv : (peak?.max ?? null);
      return {
        head:
          value === null
            ? NONE
            : {value: fmt.number(value, 1), secondary: '', word: capitalise(t(uvWord(value))), icon: null},
        explain:
          value === null
            ? t('weather.sheet.noReading')
            : cards.uv && today
              ? cards.uv.sentence
              : t('weather.sheet.explain.uv'),
        facts: facts(
          ['weather.sheet.fact.peak', peak ? fmt.number(peak.max, 1) : null],
          ['weather.sheet.fact.peakAt', peak ? fmt.hourOfDay(peak.maxHour) : null],
        ),
      };
    }
    case 'aqhi': {
      const peak = stats(hours('aqhi'));
      const value = today ? inputs.aqhi : (peak?.max ?? null);
      return {
        head:
          value === null
            ? NONE
            : {value: fmt.number(value, 1), secondary: '', word: t(`weather.air.${aqhiRisk(value)}`), icon: null},
        explain: value === null ? t('weather.sheet.noReading') : t('weather.air.line', {n: fmt.number(value, 1)}),
        facts: facts(
          ['weather.sheet.fact.peak', peak ? fmt.number(peak.max, 1) : null],
          ['weather.sheet.fact.low', stats(hours('aqhi')) ? fmt.number(stats(hours('aqhi'))!.min, 1) : null],
        ),
      };
    }
    case 'feels': {
      const own = stats(hours('feels'));
      const value = today ? (inputs.feelsLike?.value ?? inputs.temperature) : (own?.mean ?? null);
      const air = stats(hours('temperature'));
      return {
        head:
          value === null
            ? NONE
            : {
                value: `${temperatureFigure(fmt, value)}°`,
                secondary: '',
                word: t('weather.sheet.feelsWord'),
                icon: null,
              },
        explain: today && cards.feels ? cards.feels.sentence : t('weather.sheet.explain.feels'),
        facts: facts(
          ['weather.sheet.fact.air', today ? celsius(fmt, inputs.temperature) : air ? celsius(fmt, air.mean) : null],
          ['weather.sheet.fact.high', own ? celsius(fmt, own.max) : null],
          ['weather.sheet.fact.low', own ? celsius(fmt, own.min) : null],
          [
            'weather.sheet.fact.humidity',
            today && inputs.humidity !== null ? t('weather.percent', {value: whole(fmt, inputs.humidity)}) : null,
          ],
        ),
      };
    }
    case 'wind': {
      const speeds = stats(hours('wind'));
      const gusts = stats(hours('gust'));
      const bearing = today
        ? inputs.wind.bearing
        : meanBearing(
            input.hourly
              .filter(e => fmt.isoDay(forecastTime(e)) === day)
              .flatMap(e => (typeof e.wind_bearing === 'number' ? [e.wind_bearing] : [])),
          );
      const speed = today ? inputs.wind.speed : (speeds?.mean ?? null);
      const point = today && inputs.wind.direction ? ` ${t('weather.compass', {point: inputs.wind.direction})}` : '';
      return {
        head: speed === null ? NONE : {value: whole(fmt, speed), secondary: '', word: 'km/h', icon: null},
        explain: t('weather.sheet.explain.wind'),
        facts: facts(
          [
            'weather.wind.gusts',
            today && inputs.wind.gust !== null
              ? `${whole(fmt, inputs.wind.gust)} km/h`
              : gusts
                ? `${whole(fmt, gusts.max)} km/h`
                : null,
          ],
          ['weather.wind.direction', bearing === null ? null : `${whole(fmt, bearing)}°${point}`],
          ['weather.sheet.fact.peakWind', speeds ? `${whole(fmt, speeds.max)} km/h` : null],
        ),
      };
    }
    case 'hum': {
      const own = stats(hours('hum'));
      const dew = stats(hours('dew'));
      const value = today ? inputs.humidity : (own?.mean ?? null);
      return {
        head: value === null ? NONE : {value: `${fmt.number(value, 1)}%`, secondary: '', word: '', icon: null},
        explain: today && cards.humidity?.sentence ? cards.humidity.sentence : t('weather.sheet.explain.hum'),
        facts: facts(
          [
            'weather.sheet.fact.dew',
            today && inputs.dewPoint !== null ? celsius(fmt, inputs.dewPoint) : dew ? celsius(fmt, dew.mean) : null,
          ],
          ['weather.sheet.fact.low', own ? `${whole(fmt, own.min)}%` : null],
          ['weather.sheet.fact.high', own ? `${whole(fmt, own.max)}%` : null],
        ),
      };
    }
    case 'pres': {
      const own = stats(hours('pres'));
      const value = today ? inputs.pressure.kpa : (own?.mean ?? null);
      return {
        head: value === null ? NONE : {value: fixedOr(fmt, value, 1), secondary: '', word: 'kPa', icon: null},
        explain: t('weather.sheet.explain.pres'),
        facts: facts(
          ['weather.sheet.fact.tendency', today && cards.pressure?.word ? capitalise(cards.pressure.word) : null],
          ['weather.sheet.fact.low', own ? `${fixedOr(fmt, own.min, 1)} kPa` : null],
          ['weather.sheet.fact.high', own ? `${fixedOr(fmt, own.max, 1)} kPa` : null],
        ),
      };
    }
    case 'vis':
      return {
        head: cards.visibility ? {value: cards.visibility.value, secondary: '', word: 'km', icon: null} : NONE,
        explain: cards.visibility?.sentence ?? t('weather.sheet.noReading'),
        facts: facts(
          [
            'weather.sheet.fact.humidity',
            inputs.humidity === null ? null : t('weather.percent', {value: whole(fmt, inputs.humidity)}),
          ],
          ['weather.sheet.fact.dew', inputs.dewPoint === null ? null : celsius(fmt, inputs.dewPoint)],
        ),
      };
    case 'avg': {
      const {hi, lo} = highLow(day, input, deps);
      const {hi: normalHi, lo: normalLo} = inputs.normals;
      const gap = hi !== null && normalHi !== null ? Math.round(hi) - Math.round(normalHi) : null;
      return {
        head:
          gap === null
            ? {value: celsius(fmt, normalHi), secondary: '', word: t('weather.avg.only'), icon: null}
            : {
                value: `${gap > 0 ? '+' : gap < 0 ? '−' : ''}${Math.abs(gap)}°`,
                secondary: '',
                word: t(gap > 0 ? 'weather.avg.above' : gap < 0 ? 'weather.avg.below' : 'weather.avg.same'),
                icon: null,
              },
        explain: t('weather.sheet.explain.avg'),
        facts: facts(
          ['weather.sheet.fact.forecastHigh', celsius(fmt, hi)],
          ['weather.sheet.fact.normalHigh', celsius(fmt, normalHi)],
          ['weather.sheet.fact.forecastLow', celsius(fmt, lo)],
          ['weather.sheet.fact.normalLow', celsius(fmt, normalLo)],
        ),
      };
    }
    case 'sun':
    case 'moon':
      return {head: NONE, explain: '', facts: []};
  }
}

// ---------- the days of a sheet ----------

/** The local days the forecast covers, hourly and daily, for the strip. */
export function forecastDays(
  hourly: readonly ForecastEntry[],
  daily: readonly ForecastEntry[],
  isoDay: (ms: number) => string,
): string[] {
  return [...new Set([...hourly, ...daily].map(entry => isoDay(forecastTime(entry))))].sort();
}
