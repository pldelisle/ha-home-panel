// Open-Meteo's weather archive, the Review's weather outside Canada (spec 45, Review 6): a month's observed days and the 1991–2020 monthly normals.
// Pattern: an adapter and an anti-corruption layer (Cockburn; Evans, Domain-Driven Design) over an injected `fetch`, as `climate-normals.ts` is. The house's
// location is rounded to 0.1° (about 10 km) before any request and nothing else about the house is sent; the normals are kept on the device.
// Must not: send an unrounded coordinate, read the clock but through the `now` it is given, touch the DOM, or know a feature.
import {isRecord} from '../core/config.ts';
import {DAY_MS} from '../core/figures.ts';
import type {Fetcher} from './climate-archive.ts';
import {safeGet, safeSet, type MonthNormal, type ObservedDay, type TextStore} from './climate-normals.ts';

const ARCHIVE = 'https://archive-api.open-meteo.com/v1/archive';
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const DAILY = 'temperature_2m_mean,temperature_2m_min,temperature_2m_max,precipitation_sum,sunshine_duration';
/** The archive runs a few days behind: days this recent are asked of the forecast API's past days. */
const ARCHIVE_LAG_DAYS = 5;
const MAX_PAST_DAYS = 92;
/** The version of what the device keeps: raise it when `MonthNormal` changes shape. */
export const OPEN_METEO_CACHE_VERSION = 1;

/** A coordinate as Open-Meteo receives it: to one decimal, about 10 km. */
export const coarse = (degrees: number): number => Math.round(degrees * 10) / 10;

/** An observed day, with the hours of sunshine Open-Meteo also gives. */
export type OpenMeteoDay = ObservedDay & {sunHours: number | null};

export interface OpenMeteoOptions {
  fetch: Fetcher;
  now: () => number;
  store: TextStore;
}

export interface OpenMeteo {
  /** The days `[first, last]` (inclusive, `YYYY-MM-DD`) in the house's zone. */
  days(latitude: number, longitude: number, first: string, last: string, timeZone: string): Promise<OpenMeteoDay[]>;
  /** Twelve months of 1991–2020 normals, January first: the daily archive averaged per calendar month. */
  normals(latitude: number, longitude: number): Promise<MonthNormal[]>;
}

const series = (daily: Record<string, unknown>, key: string): unknown[] =>
  Array.isArray(daily[key]) ? daily[key] : [];
const numberOf = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/** The reply's `daily` block as rows, sunshine in hours. */
function rowsOf(reply: unknown): OpenMeteoDay[] {
  if (!isRecord(reply) || !isRecord(reply.daily)) throw new Error('Open-Meteo: unexpected reply');
  const daily = reply.daily;
  const [mean, min, max, precip, sun] = DAILY.split(',').map(key => series(daily, key));
  return series(daily, 'time').map((time, i) => {
    const seconds = numberOf(sun[i]);
    return {
      day: String(time),
      mean: numberOf(mean[i]),
      min: numberOf(min[i]),
      max: numberOf(max[i]),
      precip: numberOf(precip[i]),
      sunHours: seconds === null ? null : seconds / 3600,
    };
  });
}

const dayNumber = (day: string): number => Date.parse(`${day}T00:00:00Z`) / DAY_MS;

export function createOpenMeteo({fetch: get, now, store}: OpenMeteoOptions): OpenMeteo {
  const url = (base: string, params: Record<string, string | number>) =>
    `${base}?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}`;

  return {
    async days(latitude, longitude, first, last, timeZone) {
      const place = {latitude: coarse(latitude), longitude: coarse(longitude), daily: DAILY, timezone: timeZone};
      const rows = rowsOf(await get(url(ARCHIVE, {...place, start_date: first, end_date: last})));
      const today = new Date(now()).toISOString().slice(0, 10);
      const missing = rows.filter(r => r.mean === null && dayNumber(today) - dayNumber(r.day) <= ARCHIVE_LAG_DAYS + 1);
      if (!missing.length) return rows;
      // the archive has not filled its last days yet: the forecast API keeps the recent past
      const pastDays = Math.min(MAX_PAST_DAYS, Math.ceil(dayNumber(today) - dayNumber(missing[0].day)) + 1);
      const recent = new Map(
        rowsOf(await get(url(FORECAST, {...place, past_days: pastDays, forecast_days: 1}))).map(r => [r.day, r]),
      );
      return rows.map(r => (r.mean === null ? (recent.get(r.day) ?? r) : r));
    },

    async normals(latitude, longitude) {
      const [lat, lon] = [coarse(latitude), coarse(longitude)];
      const key = `home-panel:normals:om:v${OPEN_METEO_CACHE_VERSION}:${lat},${lon}`;
      const kept = safeGet(store, key);
      if (kept) {
        try {
          return JSON.parse(kept) as MonthNormal[];
        } catch {
          // a value kept by something else: asked again below
        }
      }
      const rows = rowsOf(
        await get(
          url(ARCHIVE, {
            latitude: lat,
            longitude: lon,
            start_date: '1991-01-01',
            end_date: '2020-12-31',
            daily: DAILY,
            timezone: 'GMT',
          }),
        ),
      );
      const sums = Array.from({length: 12}, () => ({
        temp: 0,
        high: 0,
        low: 0,
        n: 0,
        nHigh: 0,
        nLow: 0,
        precip: 0,
        sun: 0,
        degreeDays: 0,
      }));
      for (const r of rows) {
        const m = sums[Number(r.day.slice(5, 7)) - 1];
        if (!m) continue;
        if (r.mean !== null)
          [m.temp, m.n, m.degreeDays] = [m.temp + r.mean, m.n + 1, m.degreeDays + Math.max(0, 18 - r.mean)];
        if (r.max !== null) [m.high, m.nHigh] = [m.high + r.max, m.nHigh + 1];
        if (r.min !== null) [m.low, m.nLow] = [m.low + r.min, m.nLow + 1];
        m.precip += r.precip ?? 0;
        m.sun += r.sunHours ?? 0;
      }
      const years = 30;
      const normals: MonthNormal[] = sums.map(m => ({
        temp: m.n ? m.temp / m.n : null,
        high: m.nHigh ? m.high / m.nHigh : null,
        low: m.nLow ? m.low / m.nLow : null,
        precip: m.precip / years,
        degreeDays: m.n ? m.degreeDays / years : null,
        sunHours: m.sun / years,
      }));
      safeSet(store, key, JSON.stringify(normals));
      return normals;
    },
  };
}
