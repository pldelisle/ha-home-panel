// The Review's weather for a month or a year: what was observed against the normal, and where each came from (spec 45, "Where the numbers come from", Weather; a year's normal is its months', Review 12).
// Pattern: a pure summary (`reviewWeather`) behind a chain of sources tried in order (`loadReviewWeather`, chain of responsibility, Gamma et al.):
// Environment and Climate Change Canada first for the days and the normal (owner, 2026-12-02), Open-Meteo only where no ECCC station answers (a house
// outside Canada) and when `review.open_meteo` allows it, the outdoor sensor's statistics last. Everything is °C and mm here; the
// formatters convert for a house in °F.
// Must not: fetch or read Home Assistant itself (the sources are passed in), read the clock, or word anything.
import type {MonthNormal, ObservedDay, StationNormals} from '../../providers/climate-normals.ts';
import type {OpenMeteoDay} from '../../providers/open-meteo.ts';
import {heatingDegreeDays} from './degree-days.ts';

/** Where a month's observed days came from. */
export type WeatherSourceName = 'eccc' | 'open-meteo' | 'sensor';

/** The observed days a source gave, with the station's name where there is one. */
export interface ObservedMonth {
  source: WeatherSourceName;
  station: string | null;
  days: (ObservedDay & {sunHours?: number | null})[];
}

/** The month's normal and where it came from. */
export interface MonthNormalFrom {
  normal: MonthNormal;
  source: 'eccc' | 'open-meteo';
  station: string | null;
  /** The years the normal was computed over, when the source says. */
  firstYear: number | null;
  lastYear: number | null;
  /** Every month's normal, January first: the gas split finds the months with no heating in it. */
  months?: readonly MonthNormal[];
}

export interface ReviewWeather {
  source: WeatherSourceName;
  station: string | null;
  /** The mean of the days' means, the lowest low, the highest high, °C. */
  mean: number | null;
  lowest: number | null;
  highest: number | null;
  /** Total precipitation, mm; null when no day has it. */
  precip: number | null;
  /** Hours of sunshine; null when the source does not measure it. */
  sunHours: number | null;
  degreeDays: number;
  /** Days of the month the source had no mean for. */
  missingDays: number;
  normal: MonthNormalFrom | null;
  days: ObservedMonth['days'];
}

const known = (v: number | null | undefined): v is number => v !== null && v !== undefined && Number.isFinite(v);
const sumOrNull = (values: (number | null | undefined)[]): number | null => {
  const k = values.filter(known);
  return k.length ? k.reduce((a, b) => a + b, 0) : null;
};

/** The month's figures from its observed days (one row per day of `days`, a missing one counted as missing) and its normal. */
export function reviewWeather(
  observed: ObservedMonth,
  normal: MonthNormalFrom | null,
  days: readonly string[],
): ReviewWeather {
  const byDay = new Map(observed.days.map(d => [d.day, d]));
  const rows = days.map(day => byDay.get(day) ?? {day, mean: null, min: null, max: null, precip: null});
  const means = rows.map(r => r.mean);
  const knownMeans = means.filter(known);
  const {degreeDays, missing} = heatingDegreeDays(means, '°C');
  const lows = rows.map(r => r.min).filter(known);
  const highs = rows.map(r => r.max).filter(known);
  return {
    source: observed.source,
    station: observed.station,
    mean: knownMeans.length ? knownMeans.reduce((a, b) => a + b, 0) / knownMeans.length : null,
    lowest: lows.length ? Math.min(...lows) : null,
    highest: highs.length ? Math.max(...highs) : null,
    precip: sumOrNull(rows.map(r => r.precip)),
    sunHours: sumOrNull(rows.map(r => ('sunHours' in r ? r.sunHours : null))),
    degreeDays,
    missingDays: missing,
    normal,
    days: rows,
  };
}

/** The sources the Review's weather is read from; each may answer null (nothing for this house) or reject (it failed). */
export interface WeatherSources {
  /** ECCC's observed days for `[first, last]`. */
  ecccDays(first: string, last: string): Promise<{station: string; days: ObservedDay[]} | null>;
  /** ECCC's normals of the house's station. */
  ecccNormals(): Promise<StationNormals | null>;
  /** Open-Meteo, or null when `review.open_meteo` is off or the house has no location. */
  openMeteo: {
    days(first: string, last: string): Promise<OpenMeteoDay[]>;
    normals(): Promise<MonthNormal[]>;
  } | null;
  /** The outdoor sensor's daily mean, low and high from the recorder, or null without one. */
  sensorDays(first: string, last: string): Promise<ObservedDay[] | null>;
}

/** The days of the month a day is in. */
const daysInMonth = (day: string): number => new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7), 0)).getUTCDate();

/**
 * The normal of the days a period has, over several months (a year): each month weighted by the share of its days the period has, a temperature the mean
 * of the months' by their days, an amount the sum of each month's share. A figure a month lacks is not known for the period.
 */
export function normalOver(normals: readonly MonthNormal[], days: readonly string[]): MonthNormal {
  const counts = new Map<string, number>();
  for (const day of days) counts.set(day.slice(0, 7), (counts.get(day.slice(0, 7)) ?? 0) + 1);
  const parts = [...counts].map(([month, count]) => ({
    normal: normals[Number(month.slice(5)) - 1],
    count,
    share: count / daysInMonth(`${month}-01`),
  }));
  const all = (pick: (n: MonthNormal) => number | null) => parts.every(part => known(pick(part.normal)));
  const mean = (pick: (n: MonthNormal) => number | null) =>
    parts.length && all(pick)
      ? parts.reduce((sum, part) => sum + pick(part.normal)! * part.count, 0) /
        parts.reduce((sum, part) => sum + part.count, 0)
      : null;
  const sum = (pick: (n: MonthNormal) => number | null) =>
    parts.length && all(pick) ? parts.reduce((total, part) => total + pick(part.normal)! * part.share, 0) : null;
  return {
    temp: mean(n => n.temp),
    high: mean(n => n.high),
    low: mean(n => n.low),
    precip: sum(n => n.precip),
    degreeDays: sum(n => n.degreeDays),
    sunHours: sum(n => n.sunHours),
  };
}

const quietly = <T>(promise: Promise<T>): Promise<T | null> => promise.catch(() => null);
/** A source answers for the month when it has a mean for at least half its days. */
const covers = (days: readonly ObservedDay[] | null | undefined, count: number): boolean =>
  !!days && days.filter(d => known(d.mean)).length >= Math.max(1, count / 2);

/**
 * The month `month` (1 to 12) whose days are `days` (in the house's zone), or a year (`month` null: the normal is the months' the days cover, `normalOver`): ECCC's days and normal first; Open-Meteo for whichever of the two ECCC has
 * nothing for; the outdoor sensor last for the days. Null when no source answers. A source that fails counts as one that has nothing.
 */
export async function loadReviewWeather(
  sources: WeatherSources,
  month: number | null,
  days: readonly string[],
): Promise<ReviewWeather | null> {
  const normalOf = (normals: readonly MonthNormal[]) =>
    month === null ? normalOver(normals, days) : normals[month - 1];
  if (!days.length) return null;
  const [first, last] = [days[0], days[days.length - 1]];
  const [ecccDays, ecccNormals] = await Promise.all([
    quietly(sources.ecccDays(first, last)),
    quietly(sources.ecccNormals()),
  ]);
  let observed: ObservedMonth | null = covers(ecccDays?.days, days.length)
    ? {source: 'eccc', station: ecccDays!.station, days: ecccDays!.days}
    : null;
  let normal: MonthNormalFrom | null = ecccNormals
    ? {
        normal: normalOf(ecccNormals.months),
        source: 'eccc',
        station: ecccNormals.station,
        firstYear: ecccNormals.firstYear,
        lastYear: ecccNormals.lastYear,
        months: ecccNormals.months,
      }
    : null;
  const om = sources.openMeteo;
  if (om && (!observed || !normal)) {
    const [omDays, omNormals] = await Promise.all([
      observed ? null : quietly(om.days(first, last)),
      normal ? null : quietly(om.normals()),
    ]);
    if (!observed && covers(omDays, days.length)) observed = {source: 'open-meteo', station: null, days: omDays!};
    if (!normal && omNormals)
      normal = {
        normal: normalOf(omNormals),
        source: 'open-meteo',
        station: null,
        firstYear: 1991,
        lastYear: 2020,
        months: omNormals,
      };
  }
  if (!observed) {
    const sensor = await quietly(sources.sensorDays(first, last));
    if (covers(sensor, days.length)) observed = {source: 'sensor', station: null, days: sensor!};
  }
  if (!observed) return null;
  return reviewWeather(observed, normal, days);
}

/** A month's weather on the Review: the month's own, and the same days last year's (for its degree days), each null when no source answers. */
export interface MonthWeather {
  month: ReviewWeather | null;
  lastYear: ReviewWeather | null;
}

/**
 * The weather of `month` (1 to 12; null for a year) over `days`, and of the same days a year earlier (`lastYearDays`: the whole month, or as many of its first days as `days` has
 * while the month runs), read through the same chain.
 */
export async function loadMonthWeather(
  sources: WeatherSources,
  month: number | null,
  days: readonly string[],
  lastYearDays: readonly string[],
): Promise<MonthWeather> {
  const [now, before] = await Promise.all([
    loadReviewWeather(sources, month, days),
    loadReviewWeather(sources, month, lastYearDays.slice(0, days.length)),
  ]);
  return {month: now, lastYear: before};
}
