// The cards of the Weather page as plain data: the hours of the Conditions card, and what each reading's card says (UV, Feels like, Averages, Air quality, Wind, Precipitation, Moon, Visibility, Humidity, Pressure).
// Pattern: pure view-model functions (Bernhardt, functional core), the page's humble object `<hp-weather-item>` places what they return: inputs, the forecast and the clock in, strings, numbers and percentages out; every word through `deps.t`,
// every figure through `deps.fmt`. The scales are the readings' own (the UV index and the AQHI have bands, a pressure a gauge from 95 to 106 kPa), a gradient bar's dot is a percentage of it.
// Must not: import Lit or the DOM, read an entity or the clock (the caller hands both), hold a colour (the element's CSS owns the gradients), or word a string but through `t`.
import {capitalise, DASH, DAY_MS, HOUR_MS} from '../../core/figures.ts';
import {fixedOr, forecastTemperature, temperatureFigure, whole, type Formatters} from '../../core/i18n/format.ts';
import type {MessageKey} from '../../core/i18n/en.ts';
import type {Messages} from '../../core/i18n/messages.ts';
import {isDayAt, sunTimes} from '../../core/sun.ts';
import {forecastTime, type ForecastEntry, type WeatherInputs} from '../../providers/weather-source.ts';
import {moonNow, type Phase} from './moon.ts';

type Translate = Messages['t'];

export interface CardDeps {
  now: number;
  fmt: Formatters;
  t: Translate;
  latitude: number;
  longitude: number;
}

/** An amount of precipitation: whole when it is, else to a tenth under 10 and whole above. */
const amountFigure = (fmt: Pick<Formatters, 'fixed'>, n: number): string =>
  fixedOr(fmt, n, Number.isInteger(n) || n >= 10 ? 0 : 1);

// ---------- the Conditions card: the next hours as columns ----------

/** What the Conditions card shows under each hour. */
export type ConditionsMode = 'temperature' | 'precipitation' | 'wind';

export interface ConditionColumn {
  /** The column's instant, the key of a repeated column. */
  key: number;
  /** "Now", the hour ("10 pm"), or the time of the sun event ("7:17 am"). */
  label: string;
  /** The sun event this column marks, else null (an hour). */
  sun: 'rise' | 'set' | null;
  /** The condition word and whether it is day, for the icon of an hour; a sun column has none. */
  condition: string | null;
  day: boolean;
  /** What the column says in each mode; a sun column says its event in every one. */
  values: Record<ConditionsMode, string>;
}

export interface ConditionsView {
  columns: ConditionColumn[];
  /** The modes the forecast has figures for, the temperature first; the toggle offers these. */
  modes: ConditionsMode[];
}

/** The columns of the Conditions card: one for each of the next hours. */
export const CONDITION_HOURS = 12;

/**
 * The next twelve hours as columns, the first "Now", with a sunrise or sunset column where one falls between two hours. A mode is offered only when
 * some hour has a figure for it: the temperature always (a forecast of hours has one), the chance or amount of rain or snow, and the wind.
 */
export function conditionsView(
  hourly: readonly ForecastEntry[],
  inputs: WeatherInputs,
  deps: CardDeps,
): ConditionsView {
  const {now, fmt, t, latitude, longitude} = deps;
  const hours = hourly.filter(entry => forecastTime(entry) > now - HOUR_MS).slice(0, CONDITION_HOURS);
  if (!hours.length) return {columns: [], modes: []};
  // the entries' wind and precipitation are the weather entity's units; a unit the panel does not know is a dash
  // (absent units are the panel's own; a null factor must not fall back to 1)
  const kmh = inputs.forecastUnits ? inputs.forecastUnits.kmh : 1;
  const mmPer = inputs.forecastUnits ? inputs.forecastUnits.mm : 1;
  const first = forecastTime(hours[0]);
  const last = forecastTime(hours[hours.length - 1]);
  // the sun events of today and tomorrow that fall inside the hours shown
  const events = [fmt.isoDay(now), fmt.isoDay(now + DAY_MS)].flatMap(day => {
    const times = sunTimes(latitude, longitude, day);
    return [
      ...(times.rise === null ? [] : [{at: times.rise, sun: 'rise' as const}]),
      ...(times.set === null ? [] : [{at: times.set, sun: 'set' as const}]),
    ];
  });
  const inside = events.filter(event => event.at > first && event.at < last + HOUR_MS).sort((a, b) => a.at - b.at);
  const hourColumn = (entry: ForecastEntry, index: number): ConditionColumn => {
    const at = forecastTime(entry);
    const chance = entry.precipitation_probability;
    const amount = entry.precipitation == null || mmPer === null ? null : entry.precipitation * mmPer;
    return {
      key: at,
      label: index === 0 ? t('weather.hours.now') : fmt.hour(at),
      sun: null,
      condition: entry.condition ?? null,
      day: isDayAt(at, latitude, longitude, fmt.isoDay(at)),
      values: {
        temperature: entry.temperature == null ? DASH : forecastTemperature(fmt, entry.temperature),
        precipitation:
          chance != null
            ? t('weather.percent', {value: chance})
            : amount != null
              ? t('weather.precip.amount', {n: amountFigure(fmt, amount)})
              : DASH,
        wind: entry.wind_speed == null || kmh === null ? DASH : whole(fmt, entry.wind_speed * kmh),
      },
    };
  };
  const sunColumn = ({at, sun}: (typeof events)[number]): ConditionColumn => {
    const word = t(sun === 'rise' ? 'weather.sunrise' : 'weather.sunset');
    return {
      key: at,
      label: fmt.time(at),
      sun,
      condition: null,
      day: sun === 'rise',
      values: {temperature: word, precipitation: word, wind: word},
    };
  };
  const columns: ConditionColumn[] = [];
  const pending = [...inside];
  hours.forEach((entry, index) => {
    // an event falls before this hour: its column comes first
    while (pending.length && pending[0].at <= forecastTime(entry) && index > 0)
      columns.push(sunColumn(pending.shift()!));
    columns.push(hourColumn(entry, index));
  });
  columns.push(...pending.map(sunColumn));
  const modes: ConditionsMode[] = ['temperature'];
  if (hours.some(entry => entry.precipitation_probability != null || entry.precipitation != null))
    modes.push('precipitation');
  if (hours.some(entry => entry.wind_speed != null)) modes.push('wind');
  return {columns, modes};
}

// ---------- the next sun event, for the narrow Sun card ----------

export interface NextSun {
  /** "Sunrise" or "Sunset", whichever comes next, and its time. */
  label: string;
  time: string;
  /** The other event, "Sunset: 4:10 pm". */
  other: string;
  /** The sun now: how far through the day, 0 to 100, and whether it is up. */
  up: boolean;
}

// ---------- the readings' cards ----------

/** A reading on a bar of a scale: the dot's place, 0 to 100. */
const place = (value: number, from: number, to: number): number =>
  Math.round(Math.min(100, Math.max(0, ((value - from) / (to - from)) * 100)));

const UV_ADVICE: Record<string, MessageKey> = {
  'weather.uv.low': 'weather.uv.advice.low',
  'weather.uv.moderate': 'weather.uv.advice.moderate',
  'weather.uv.high': 'weather.uv.advice.high',
  'weather.uv.veryHigh': 'weather.uv.advice.veryHigh',
  'weather.uv.extreme': 'weather.uv.advice.extreme',
};

export interface BarCard {
  value: string;
  word: string;
  sentence: string;
  /** The dot's place on the gradient bar, 0 to 100. */
  at: number;
}

/** The UV index's card: the figure, its word ("Low"), a sentence of advice, and the dot's place on a bar from 0 to 11. */
export function uvCard(uv: number, uvWord: MessageKey, {fmt, t}: Pick<CardDeps, 'fmt' | 't'>): BarCard {
  return {
    value: fmt.number(uv, 2),
    word: capitalise(t(uvWord)),
    sentence: t(UV_ADVICE[uvWord]),
    at: place(uv, 0, 11),
  };
}

/** The air quality's card: the AQHI, the risk in words, a sentence, and the dot's place on a bar from 1 to 11. */
export function aqhiCard(
  aqhi: number,
  risk: 'low' | 'moderate' | 'high' | 'veryHigh',
  {fmt, t}: Pick<CardDeps, 'fmt' | 't'>,
): BarCard {
  return {
    value: fmt.number(aqhi, 2),
    word: t(`weather.air.${risk}`),
    sentence: t('weather.air.line', {n: fmt.number(aqhi, 2)}),
    at: place(aqhi, 1, 11),
  };
}

/** Feels like: the figure and a sentence that compares it with the air's temperature. */
export function feelsCard(
  inputs: WeatherInputs,
  {fmt, t}: Pick<CardDeps, 'fmt' | 't'>,
): {value: string; sentence: string} | null {
  const feels = inputs.feelsLike?.value ?? inputs.temperature;
  if (feels === null) return null;
  const air = inputs.temperature;
  const difference = air === null ? 0 : feels - air;
  return {
    value: `${temperatureFigure(fmt, feels)}°`,
    sentence: t(
      difference >= 1 ? 'weather.feels.warmer' : difference <= -1 ? 'weather.feels.colder' : 'weather.feels.same',
    ),
  };
}

/** Averages: today's high against the normal high, as a signed figure, a sentence and the two rows. */
export function averagesCard(
  inputs: WeatherInputs,
  {fmt, t}: Pick<CardDeps, 'fmt' | 't'>,
): {value: string; sentence: string; today: string; average: string} | null {
  const {hi: normal} = inputs.normals;
  if (normal === null) return null;
  const today = inputs.today.hi;
  const difference = today === null ? 0 : Math.round(today) - Math.round(normal);
  const n = Math.abs(difference);
  return {
    value:
      today === null ? forecastTemperature(fmt, normal) : `${difference > 0 ? '+' : difference < 0 ? '−' : ''}${n}°`,
    sentence: t(
      today === null
        ? 'weather.avg.only'
        : difference > 0
          ? 'weather.avg.above'
          : difference < 0
            ? 'weather.avg.below'
            : 'weather.avg.same',
    ),
    today: today === null ? DASH : t('weather.avg.high', {temp: forecastTemperature(fmt, today)}),
    average: t('weather.avg.high', {temp: forecastTemperature(fmt, normal)}),
  };
}

export interface WindCard {
  rows: {key: 'speed' | 'gusts' | 'direction'; label: string; value: string}[];
  /** The compass's centre: the speed, and the arrow's bearing in degrees (where the wind blows to), null when the house reads none. */
  speed: string;
  arrow: number | null;
  /** The four points the compass names, in the user's language. */
  points: {n: string; e: string; s: string; w: string};
}

export function windCard({wind}: WeatherInputs, {fmt, t}: Pick<CardDeps, 'fmt' | 't'>): WindCard {
  const speed = wind.speed === null ? DASH : whole(fmt, wind.speed);
  const direction =
    wind.bearing === null
      ? wind.direction
        ? t('weather.compass', {point: wind.direction})
        : DASH
      : `${whole(fmt, wind.bearing)}°${wind.direction ? ` ${t('weather.compass', {point: wind.direction})}` : ''}`;
  return {
    rows: [
      {key: 'speed', label: t('weather.wind.speed'), value: wind.speed === null ? DASH : `${speed} km/h`},
      ...(wind.gust === null
        ? []
        : [{key: 'gusts' as const, label: t('weather.wind.gusts'), value: `${whole(fmt, wind.gust)} km/h`}]),
      {key: 'direction', label: t('weather.wind.direction'), value: direction},
    ],
    speed,
    // the arrow points where the wind blows to: the bearing it comes from, turned half a circle
    arrow: wind.bearing === null ? null : (wind.bearing + 180) % 360,
    points: {
      n: t('weather.wind.pointN'),
      e: t('weather.wind.pointE'),
      s: t('weather.wind.pointS'),
      w: t('weather.wind.pointW'),
    },
  };
}

/** Humidity: the figure and the sentence about the dew point. */
export function humidityCard(
  inputs: WeatherInputs,
  {fmt, t}: Pick<CardDeps, 'fmt' | 't'>,
): {value: string; sentence: string} | null {
  if (inputs.humidity === null) return null;
  return {
    value: fmt.number(inputs.humidity, 2),
    sentence: inputs.dewPoint === null ? '' : t('weather.hum.dew', {temp: temperatureFigure(fmt, inputs.dewPoint)}),
  };
}

/** Visibility: the distance in kilometres and a sentence for how far it is. */
export function visibilityCard(
  inputs: WeatherInputs,
  {fmt, t}: Pick<CardDeps, 'fmt' | 't'>,
): {value: string; sentence: string} | null {
  const km = inputs.visibility;
  if (km === null) return null;
  return {
    value: whole(fmt, km),
    sentence: t(
      km >= 20
        ? 'weather.vis.clear'
        : km >= 10
          ? 'weather.vis.good'
          : km >= 4
            ? 'weather.vis.reduced'
            : 'weather.vis.poor',
    ),
  };
}

export type Tendency = 'rising' | 'falling' | 'steady';

export interface PressureCard {
  value: string;
  /** The needle's place on the gauge from 95 to 106 kPa, 0 to 100. */
  at: number;
  tendency: Tendency | null;
  word: string;
}

export function pressureCard(inputs: WeatherInputs, {fmt, t}: Pick<CardDeps, 'fmt' | 't'>): PressureCard | null {
  const {kpa, tendency} = inputs.pressure;
  if (kpa === null) return null;
  const word = tendency?.toLowerCase() ?? '';
  const kind: Tendency | null = word === 'rising' || word === 'falling' || word === 'steady' ? word : null;
  return {
    value: fixedOr(fmt, kpa, 1),
    at: place(kpa, 95, 106),
    tendency: kind,
    word: tendency ? t('weather.tendency', {tendency: word}) : '',
  };
}

export interface PrecipitationCard {
  /** Today's total ("0 mm"), or the chance of it ("30%") when the forecast gives no amount. */
  value: string;
  /** "Today", or what the figure is when it is a chance. */
  label: string;
  /** "Next expected is 9 mm Sat.", or that none is expected in the days forecast. */
  sentence: string;
}

/** Precipitation: today's amount from the daily forecast (else today's chance) and the next day that has any. */
export function precipitationCard(
  inputs: WeatherInputs,
  daily: readonly ForecastEntry[],
  {now, fmt, t}: Pick<CardDeps, 'now' | 'fmt' | 't'>,
): PrecipitationCard | null {
  const today = fmt.isoDay(now);
  // the entries' amounts are in the weather entity's unit; one the panel does not know gives none
  const mmPer = inputs.forecastUnits ? inputs.forecastUnits.mm : 1;
  const amounts = daily.flatMap(entry =>
    entry.precipitation == null || mmPer === null ? [] : [{at: forecastTime(entry), n: entry.precipitation * mmPer}],
  );
  const mm = (n: number) => t('weather.precip.amount', {n: amountFigure(fmt, n)});
  if (amounts.length === 0) {
    const chance = inputs.today.pop;
    return chance === null
      ? null
      : {value: t('weather.percent', {value: chance}), label: t('weather.precip.chance'), sentence: ''};
  }
  const own = amounts.find(({at}) => fmt.isoDay(at) === today);
  const next = amounts.find(({at, n}) => fmt.isoDay(at) > today && n > 0);
  return {
    value: mm(own?.n ?? 0),
    label: t('weather.today'),
    sentence: next
      ? t('weather.precip.next', {amount: mm(next.n), day: capitalise(fmt.weekday(next.at, 'short'))})
      : t('weather.precip.none'),
  };
}

export interface MoonCard {
  phase: Phase;
  name: string;
  /** The lit part, as a percentage figure ("31%"). */
  illumination: string;
  /** The moon's age in days, for the drawing. */
  age: number;
  nextFull: string;
  nextNew: string;
}

const whenIn = (days: number, t: Translate): string =>
  days <= 0 ? t('weather.moon.today') : days === 1 ? t('weather.moon.tomorrow') : t('weather.moon.inDays', {n: days});

/** The moon, from its place against the sun's: no sensor needed. */
export function moonCard({now, t, fmt}: Pick<CardDeps, 'now' | 't' | 'fmt'>): MoonCard {
  const moon = moonNow(now);
  return {
    phase: moon.phase,
    name: t(`weather.moon.${moon.phase}`),
    illumination: t('weather.percent', {value: fmt.integer(Math.round(moon.illumination * 100))}),
    age: moon.age,
    nextFull: whenIn(moon.daysToFull, t),
    nextNew: whenIn(moon.daysToNew, t),
  };
}

/** The narrow Sun card: the next event and the other one. */
export function nextSun({now, t, fmt, latitude, longitude}: CardDeps): NextSun | null {
  const today = sunTimes(latitude, longitude, fmt.isoDay(now));
  const tomorrow = sunTimes(latitude, longitude, fmt.isoDay(now + DAY_MS));
  if (today.rise === null || today.set === null) return null;
  const up = now > today.rise && now < today.set;
  const [first, second] = up
    ? [
        {key: 'weather.sunset' as const, at: today.set},
        {key: 'weather.sunrise' as const, at: tomorrow.rise ?? today.rise + DAY_MS},
      ]
    : now <= today.rise
      ? [
          {key: 'weather.sunrise' as const, at: today.rise},
          {key: 'weather.sunset' as const, at: today.set},
        ]
      : [
          {key: 'weather.sunrise' as const, at: tomorrow.rise ?? today.rise + DAY_MS},
          {key: 'weather.sunset' as const, at: tomorrow.set ?? today.set + DAY_MS},
        ];
  return {
    label: t(first.key),
    time: fmt.time(first.at),
    other: t('weather.sun.other', {event: t(second.key), time: fmt.time(second.at)}),
    up,
  };
}
