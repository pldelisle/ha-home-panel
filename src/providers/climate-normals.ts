// Environment and Climate Change Canada's climate normals and a station's daily observations, for the Review's weather (spec 45, Review 6).
// Pattern: an adapter behind a port and an anti-corruption layer (Cockburn; Evans, Domain-Driven Design), as `climate-archive.ts` is: the GeoJSON of
// api.weather.gc.ca's `climate-normals` and `climate-daily` collections is read here into the panel's `MonthNormal` and `ObservedDay`, over an injected
// `fetch`. The normals are read by NORMAL_ID (1 mean, 5 mean of the highs, 8 mean of the lows, 56 precipitation, 32 degree days below 18 °C, 102 hours of
// bright sunshine), as recorded from the API on 2026-12-02; their period (1981–2010 then) is read from the reply, never written here.
// Must not: read the clock but through the `now` it is given, touch the DOM, know a feature, or keep a failure (a lookup that failed is asked again).
import {isRecord} from '../core/config.ts';
import {DAY_MS} from '../core/figures.ts';
import type {Fetcher} from './climate-archive.ts';

const API = 'https://api.weather.gc.ca/collections';
/** How far from the house a station may be: the archive's 40 km for the days, further for the normals, which fewer stations have. */
const DAYS_RADIUS_KM = 40;
const NORMALS_RADIUS_KM = 80;
/** A station whose last daily row is older than this says nothing of this month. */
const MAX_AGE_MS = 30 * DAY_MS;
/** How many active stations are tried for the days, nearest first. */
const MAX_DAY_STATIONS = 3;
const KM_PER_DEGREE = 111.32;
const EARTH_KM = 6371;
/** The version of what the device keeps: raise it when `StationNormals` changes shape. */
export const NORMALS_CACHE_VERSION = 1;

/** The normal of one calendar month at a station; a value the station has no normal for is null. */
export interface MonthNormal {
  /** Mean daily temperature, °C. */
  temp: number | null;
  /** Mean of the daily highs and lows, °C. */
  high: number | null;
  low: number | null;
  /** Total precipitation, mm. */
  precip: number | null;
  /** Heating degree days below 18 °C. */
  degreeDays: number | null;
  /** Hours of bright sunshine. */
  sunHours: number | null;
}

/** A station's twelve months of normals (January first), its name and the years they were computed over. */
export interface StationNormals {
  station: string;
  climateId: string;
  firstYear: number | null;
  lastYear: number | null;
  months: MonthNormal[];
}

/** One day as a climate station observed it, in °C and mm; a value the station did not record is null. */
export interface ObservedDay {
  day: string;
  mean: number | null;
  min: number | null;
  max: number | null;
  precip: number | null;
}

/** What the station's days and normals are for, read at each call. */
export interface NormalsHouse {
  latitude: number | null;
  longitude: number | null;
  /** The config's `climate_station`: an ECCC climate identifier, `false` for none, null to look for the nearest. */
  station: string | false | null;
}

/** Where the normals are kept between visits: a small text store (the device's `localStorage` in the panel, a map in a test). */
export interface TextStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

/** A read of the store that cannot fail: a store that throws keeps nothing. */
export const safeGet = (store: TextStore, key: string): string | null => {
  try {
    return store.get(key);
  } catch {
    return null;
  }
};
/** A write of the store that cannot fail. */
export const safeSet = (store: TextStore, key: string, value: string): void => {
  try {
    store.set(key, value);
  } catch {
    // nothing kept: asked again next time
  }
};

/** The device's `localStorage` as a `TextStore`, every access in a try: a private window, blocked storage or a full quota reads as nothing kept. */
export const deviceStore = (): TextStore => ({
  get(key) {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      // nothing kept: the normals are asked again next time
    }
  },
});

export interface ClimateNormalsOptions {
  fetch: Fetcher;
  now: () => number;
  house: () => NormalsHouse | null;
  store: TextStore;
}

export interface ClimateNormals {
  /** The normals of the configured station, else of the nearest station that has them; null when there is none (a house outside Canada) or the station is turned off. */
  normals(): Promise<StationNormals | null>;
  /** The days `[first, last]` (`YYYY-MM-DD`, inclusive) as the configured or the nearest active station observed them, with its name; null when there is none. */
  days(first: string, last: string): Promise<{station: string; days: ObservedDay[]} | null>;
}

/** NORMAL_ID → the field of `MonthNormal` it fills. */
const NORMAL_FIELDS: Readonly<Record<number, keyof MonthNormal>> = {
  1: 'temp',
  5: 'high',
  8: 'low',
  56: 'precip',
  32: 'degreeDays',
  102: 'sunHours',
};
const EMPTY_MONTH: MonthNormal = {temp: null, high: null, low: null, precip: null, degreeDays: null, sunHours: null};

const numberOf = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const textOf = (value: unknown, fallback: string): string =>
  typeof value === 'string' ? value : typeof value === 'number' ? String(value) : fallback;
const props = (feature: unknown): Record<string, unknown> =>
  isRecord(feature) && isRecord(feature.properties) ? feature.properties : {};
const pointOf = (feature: unknown): [number, number] | null => {
  const geometry = isRecord(feature) && isRecord(feature.geometry) ? feature.geometry : null;
  const c = geometry && Array.isArray(geometry.coordinates) ? geometry.coordinates : null;
  return c && typeof c[0] === 'number' && typeof c[1] === 'number' ? [c[1], c[0]] : null;
};
const kilometres = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(a));
};
const bboxAround = (latitude: number, longitude: number, km: number): string => {
  const dLat = km / KM_PER_DEGREE;
  const dLon = km / (KM_PER_DEGREE * Math.cos((latitude * Math.PI) / 180));
  return [longitude - dLon, latitude - dLat, longitude + dLon, latitude + dLat].map(n => n.toFixed(4)).join(',');
};

export function createClimateNormals({fetch: get, now, house, store}: ClimateNormalsOptions): ClimateNormals {
  async function features(collection: string, params: Record<string, string>): Promise<unknown[]> {
    const reply = await get(`${API}/${collection}/items?f=json&${new URLSearchParams(params)}`);
    if (!isRecord(reply) || !Array.isArray(reply.features)) throw new Error(`ECCC ${collection}: unexpected reply`);
    return reply.features as unknown[];
  }

  /** Features near the house, nearest first, each with the climate id it is for; one per station. */
  async function nearby(
    collection: string,
    params: Record<string, string>,
    km: number,
    at: {latitude: number; longitude: number},
  ) {
    const found = await features(collection, {
      ...params,
      bbox: bboxAround(at.latitude, at.longitude, km),
      limit: '500',
    });
    const seen = new Set<string>();
    return found
      .flatMap(feature => {
        const id = textOf(props(feature).CLIMATE_IDENTIFIER, '');
        const point = pointOf(feature);
        if (!id || !point || seen.has(id)) return [];
        seen.add(id);
        const distance = kilometres(at.latitude, at.longitude, point[0], point[1]);
        return distance <= km ? [{id, feature, distance}] : [];
      })
      .sort((a, b) => a.distance - b.distance);
  }

  /** Every normal of one station, read into twelve months; null when it has no mean temperature normal. */
  async function normalsOf(climateId: string): Promise<StationNormals | null> {
    const rows = await features('climate-normals', {
      CLIMATE_IDENTIFIER: climateId,
      limit: '2000',
      properties: 'NORMAL_ID,MONTH,VALUE,STATION_NAME,PERIOD_BEGIN,PERIOD_END,CURRENT_FLAG',
    });
    const months = Array.from({length: 12}, () => ({...EMPTY_MONTH}));
    let station = '';
    let firstYear: number | null = null;
    let lastYear: number | null = null;
    for (const feature of rows) {
      const p = props(feature);
      const field = NORMAL_FIELDS[numberOf(p.NORMAL_ID) ?? -1];
      const month = numberOf(p.MONTH);
      // MONTH 13 is the year; a row that is not the current normal is an older computation
      if (!field || month === null || month < 1 || month > 12 || p.CURRENT_FLAG === 'N') continue;
      months[month - 1][field] = numberOf(p.VALUE);
      station ||= typeof p.STATION_NAME === 'string' ? p.STATION_NAME : '';
      firstYear ??= numberOf(p.PERIOD_BEGIN);
      lastYear ??= numberOf(p.PERIOD_END);
    }
    if (!months.some(m => m.temp !== null)) return null;
    return {station, climateId, firstYear, lastYear, months};
  }

  // a lookup in flight or done is shared by every caller for the house it was made for; one that failed is forgotten
  let normalsLookup: {key: string; result: Promise<StationNormals | null>} | undefined;

  async function lookUpNormals({station, latitude, longitude}: NormalsHouse): Promise<StationNormals | null> {
    if (station === false) return null;
    const cacheKey = `home-panel:normals:eccc:v${NORMALS_CACHE_VERSION}:${station ?? `${latitude?.toFixed(2)},${longitude?.toFixed(2)}`}`;
    const kept = safeGet(store, cacheKey);
    if (kept) {
      try {
        return JSON.parse(kept) as StationNormals;
      } catch {
        // a value kept by something else: asked again below
      }
    }
    let found: StationNormals | null = null;
    if (typeof station === 'string') found = await normalsOf(station);
    if (!found && latitude !== null && longitude !== null) {
      // the stations that have a mean temperature normal for January, nearest first: one row each
      const candidates = await nearby('climate-normals', {NORMAL_ID: '1', MONTH: '1'}, NORMALS_RADIUS_KM, {
        latitude,
        longitude,
      });
      for (const {id} of candidates.slice(0, 5)) {
        found = await normalsOf(id);
        if (found) break;
      }
    }
    if (found) safeSet(store, cacheKey, JSON.stringify(found));
    return found;
  }

  let daysStations: {key: string; result: Promise<{id: string; name: string}[]>} | undefined;

  /** The configured station, else the active stations within reach, nearest first (a few: a station can list a day and leave its values empty). */
  async function lookUpDaysStations({
    station,
    latitude,
    longitude,
  }: NormalsHouse): Promise<{id: string; name: string}[]> {
    if (station === false) return [];
    const params = {properties: 'CLIMATE_IDENTIFIER,STATION_NAME,DLY_LAST_DATE,HAS_DAILY_DATA'};
    if (typeof station === 'string') {
      const found = await features('climate-stations', {...params, CLIMATE_IDENTIFIER: station});
      return found.length ? [{id: station, name: textOf(props(found[0]).STATION_NAME, station)}] : [];
    }
    if (latitude === null || longitude === null) return [];
    const candidates = await nearby('climate-stations', params, DAYS_RADIUS_KM, {latitude, longitude});
    return candidates
      .filter(({feature}) => {
        const p = props(feature);
        const last = Date.parse(`${String(p.DLY_LAST_DATE).replace(' ', 'T')}Z`);
        return p.HAS_DAILY_DATA !== 'N' && now() - last <= MAX_AGE_MS;
      })
      .slice(0, MAX_DAY_STATIONS)
      .map(({id, feature}) => ({id, name: textOf(props(feature).STATION_NAME, id)}));
  }

  async function daysAt(id: string, first: string, last: string): Promise<ObservedDay[]> {
    const rows = await features('climate-daily', {
      CLIMATE_IDENTIFIER: id,
      datetime: `${first}/${last}`,
      sortby: 'LOCAL_DATE',
      limit: '400',
      properties: 'LOCAL_DATE,MEAN_TEMPERATURE,MIN_TEMPERATURE,MAX_TEMPERATURE,TOTAL_PRECIPITATION',
    });
    return rows.flatMap(feature => {
      const p = props(feature);
      const day = textOf(p.LOCAL_DATE, '').slice(0, 10);
      if (day < first || day > last) return [];
      return [
        {
          day,
          mean: numberOf(p.MEAN_TEMPERATURE),
          min: numberOf(p.MIN_TEMPERATURE),
          max: numberOf(p.MAX_TEMPERATURE),
          precip: numberOf(p.TOTAL_PRECIPITATION),
        },
      ];
    });
  }

  /** Shares one lookup per house and forgets it when it fails. */
  function shared<T>(
    slot: {key: string; result: Promise<T>} | undefined,
    key: string,
    run: () => Promise<T>,
    keep: (s: {key: string; result: Promise<T>} | undefined) => void,
  ) {
    if (slot?.key === key) return slot.result;
    const entry = {key, result: run()};
    keep(entry);
    entry.result.catch(() => keep(undefined));
    return entry.result;
  }

  return {
    normals() {
      const h = house();
      if (!h) return Promise.resolve(null);
      return shared(
        normalsLookup,
        JSON.stringify(h),
        () => lookUpNormals(h),
        s => (normalsLookup = s),
      );
    },
    async days(first, last) {
      const h = house();
      if (!h) return null;
      const stations = await shared(
        daysStations,
        JSON.stringify(h),
        () => lookUpDaysStations(h),
        s => (daysStations = s),
      );
      // a station that lists the days with their values empty (an hourly-only station) gives way to the next one
      for (const station of stations) {
        const days = await daysAt(station.id, first, last);
        const withMean = days.filter(d => d.mean !== null).length;
        if (withMean > 0 && withMean >= days.length / 2) return {station: station.name, days};
      }
      return null;
    },
  };
}
