// The Review's weather (spec 45, Review 6): ECCC's normals and days, Open-Meteo as the fallback, the outdoor sensor last, and the month's summary.
// The replies are shaped as api.weather.gc.ca and Open-Meteo answered on 2026-12-02; the stations, ids and coordinates are invented.
import {describe, expect, test, vi} from 'vitest';
import {createClimateNormals, deviceStore, type TextStore} from '../../../src/providers/climate-normals.ts';
import {coarse, createOpenMeteo} from '../../../src/providers/open-meteo.ts';
import {loadReviewWeather, reviewWeather, type WeatherSources} from '../../../src/features/review/weather.ts';

const NOW = Date.parse('2026-11-15T12:00:00Z');
const HOUSE = {latitude: 46.123456, longitude: -72.987654, station: null};

const memoryStore = (): TextStore & {map: Map<string, string>} => {
  const map = new Map<string, string>();
  return {map, get: k => map.get(k) ?? null, set: (k, v) => void map.set(k, v)};
};
const brokenStore: TextStore = {
  get: () => {
    throw new Error('blocked');
  },
  set: () => {
    throw new Error('blocked');
  },
};

/** A normals row as the API gives it. */
const normal = (id: string, name: string, normalId: number, month: number, value: number | null, current = 'Y') => ({
  type: 'Feature',
  geometry: {type: 'Point', coordinates: [-73.0, 46.1]},
  properties: {
    CLIMATE_IDENTIFIER: id,
    STATION_NAME: name,
    NORMAL_ID: normalId,
    MONTH: month,
    VALUE: value,
    PERIOD_BEGIN: 1981,
    PERIOD_END: 2010,
    CURRENT_FLAG: current,
  },
});
/** Twelve months of the six normals the Review reads, plus a row it does not (snow depth), the annual row and an old computation. */
const stationNormals = (id: string, name: string) => ({
  type: 'FeatureCollection',
  features: [
    ...Array.from({length: 12}, (_, i) => [
      normal(id, name, 1, i + 1, -9.69 + i),
      normal(id, name, 5, i + 1, -5.29 + i),
      normal(id, name, 8, i + 1, -14.04 + i),
      normal(id, name, 56, i + 1, 77.2),
      normal(id, name, 32, i + 1, 861.67 - i * 10),
      normal(id, name, 102, i + 1, 101.18),
      normal(id, name, 82, i + 1, 13.37),
    ]).flat(),
    normal(id, name, 1, 13, 6.8),
    normal(id, name, 1, 2, 99, 'N'),
  ],
});
const stationsNear = (...ids: [string, string, number, number][]) => ({
  type: 'FeatureCollection',
  features: ids.map(([id, name, lat, lon]) => ({
    type: 'Feature',
    geometry: {type: 'Point', coordinates: [lon, lat]},
    properties: {
      CLIMATE_IDENTIFIER: id,
      STATION_NAME: name,
      DLY_LAST_DATE: '2026-11-14 00:00:00',
      HAS_DAILY_DATA: 'Y',
      NORMAL_ID: 1,
      MONTH: 1,
    },
  })),
});
const dailyRows = (days: [string, number | null][]) => ({
  type: 'FeatureCollection',
  features: days.map(([day, mean]) => ({
    type: 'Feature',
    properties: {
      LOCAL_DATE: `${day} 00:00:00`,
      MEAN_TEMPERATURE: mean,
      MIN_TEMPERATURE: mean === null ? null : mean - 4,
      MAX_TEMPERATURE: mean === null ? null : mean + 4,
      TOTAL_PRECIPITATION: mean === null ? null : 2,
    },
  })),
});

/** A fetch that answers by the collection and the query. */
function eccc(routes: (url: URL) => unknown) {
  return vi.fn((url: string) => Promise.resolve(routes(new URL(url))));
}

describe('ECCC normals', () => {
  test("the configured station's six normals by month, the period from the reply, an old computation and the annual row left out", async () => {
    const fetch = eccc(() => stationNormals('7000001', 'LAKESIDE INTL A'));
    const normals = createClimateNormals({
      fetch,
      now: () => NOW,
      house: () => ({...HOUSE, station: '7000001'}),
      store: memoryStore(),
    });
    const found = await normals.normals();
    expect(found).toMatchObject({station: 'LAKESIDE INTL A', climateId: '7000001', firstYear: 1981, lastYear: 2010});
    expect(found?.months).toHaveLength(12);
    expect(found?.months[0]).toEqual({
      temp: -9.69,
      high: -5.29,
      low: -14.04,
      precip: 77.2,
      degreeDays: 861.67,
      sunHours: 101.18,
    });
    expect(found?.months[1].temp).toBeCloseTo(-8.69);
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get('CLIMATE_IDENTIFIER')).toBe('7000001');
  });

  test('with no station configured, the nearest station that has normals; one without them gives way to the next', async () => {
    const fetch = eccc(url => {
      const id = url.searchParams.get('CLIMATE_IDENTIFIER');
      if (url.searchParams.has('bbox'))
        return stationsNear(['7000002', 'NEAR NO NORMALS', 46.13, -72.99], ['7000001', 'LAKESIDE INTL A', 46.3, -73.1]);
      return id === '7000001' ? stationNormals(id, 'LAKESIDE INTL A') : {type: 'FeatureCollection', features: []};
    });
    const normals = createClimateNormals({fetch, now: () => NOW, house: () => HOUSE, store: memoryStore()});
    expect((await normals.normals())?.station).toBe('LAKESIDE INTL A');
  });

  test('kept on the device: read before asking, written after; a store that throws is no store', async () => {
    const store = memoryStore();
    const fetch = eccc(() => stationNormals('7000001', 'LAKESIDE INTL A'));
    const house = () => ({...HOUSE, station: '7000001'});
    await createClimateNormals({fetch, now: () => NOW, house, store}).normals();
    expect(store.map.size).toBe(1);
    const again = eccc(() => {
      throw new Error('not asked');
    });
    expect((await createClimateNormals({fetch: again, now: () => NOW, house, store}).normals())?.station).toBe(
      'LAKESIDE INTL A',
    );
    expect(again).not.toHaveBeenCalled();
    const withBroken = createClimateNormals({
      fetch,
      now: () => NOW,
      house,
      store: brokenStore,
    });
    expect((await withBroken.normals())?.station).toBe('LAKESIDE INTL A');
    const om = createOpenMeteo({
      fetch: vi.fn(() => Promise.resolve({daily: {time: []}})),
      now: () => NOW,
      store: brokenStore,
    });
    expect(await om.normals(46, -73)).toHaveLength(12);
  });

  test('climate_station: false asks nothing', async () => {
    const fetch = eccc(() => ({}));
    const none = createClimateNormals({
      fetch,
      now: () => NOW,
      house: () => ({...HOUSE, station: false}),
      store: memoryStore(),
    });
    expect(await none.normals()).toBeNull();
    expect(await none.days('2026-10-01', '2026-10-02')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('ECCC days', () => {
  test('a station that lists the days with empty values gives way to the next active one', async () => {
    const fetch = eccc(url => {
      if (url.pathname.endsWith('climate-stations/items'))
        return stationsNear(['7000003', 'HOURLY ONLY', 46.12, -72.98], ['7000001', 'LAKESIDE INTL A', 46.2, -73.0]);
      const id = url.searchParams.get('CLIMATE_IDENTIFIER');
      return dailyRows(
        id === '7000003'
          ? [
              ['2026-10-01', null],
              ['2026-10-02', null],
            ]
          : [
              ['2026-10-01', 8],
              ['2026-10-02', 10],
            ],
      );
    });
    const normals = createClimateNormals({fetch, now: () => NOW, house: () => HOUSE, store: memoryStore()});
    const got = await normals.days('2026-10-01', '2026-10-02');
    expect(got).toEqual({
      station: 'LAKESIDE INTL A',
      days: [
        {day: '2026-10-01', mean: 8, min: 4, max: 12, precip: 2},
        {day: '2026-10-02', mean: 10, min: 6, max: 14, precip: 2},
      ],
    });
    const daily = fetch.mock.calls.map(c => new URL(c[0])).find(u => u.pathname.endsWith('climate-daily/items'));
    expect(daily?.searchParams.get('datetime')).toBe('2026-10-01/2026-10-02');
  });
});

describe('Open-Meteo', () => {
  const reply = (days: string[], mean: (i: number) => number | null) => ({
    daily: {
      time: days,
      temperature_2m_mean: days.map((_, i) => mean(i)),
      temperature_2m_min: days.map((_, i) => (mean(i) === null ? null : mean(i)! - 3)),
      temperature_2m_max: days.map((_, i) => (mean(i) === null ? null : mean(i)! + 3)),
      precipitation_sum: days.map(() => 1),
      sunshine_duration: days.map(() => 7200),
    },
  });

  test('every request carries the location rounded to 0.1°', async () => {
    const fetch = vi.fn<(url: string) => Promise<unknown>>(() => Promise.resolve(reply(['2026-10-01'], () => 5)));
    const om = createOpenMeteo({fetch, now: () => NOW, store: memoryStore()});
    await om.days(HOUSE.latitude, HOUSE.longitude, '2026-10-01', '2026-10-01', 'America/Toronto');
    await om.normals(HOUSE.latitude, HOUSE.longitude);
    for (const [url] of fetch.mock.calls) {
      const params = new URL(url).searchParams;
      expect(params.get('latitude')).toBe('46.1');
      expect(params.get('longitude')).toBe('-73');
    }
    expect(coarse(-72.96)).toBe(-73);
  });

  test("the last days the archive has not filled are asked of the forecast's past days", async () => {
    const days = ['2026-11-12', '2026-11-13', '2026-11-14'];
    const fetch = vi.fn((url: string) =>
      Promise.resolve(
        url.includes('archive-api')
          ? reply(days, i => (i === 0 ? 3 : null))
          : reply(['2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15'], () => 9),
      ),
    );
    const got = await createOpenMeteo({fetch, now: () => NOW, store: memoryStore()}).days(
      46,
      -73,
      days[0],
      days[2],
      'UTC',
    );
    expect(got.map(d => d.mean)).toEqual([3, 9, 9]);
    expect(got[0].sunHours).toBe(2);
    expect(new URL(fetch.mock.calls[1][0]).searchParams.get('past_days')).toBe('3');
  });

  test('normals: each calendar month averaged over thirty years, kept on the device', async () => {
    const days = ['1991-01-01', '1991-01-02', '2020-07-01'];
    const fetch = vi.fn<(url: string) => Promise<unknown>>(() => Promise.resolve(reply(days, i => [-10, -12, 20][i])));
    const store = memoryStore();
    const normals = await createOpenMeteo({fetch, now: () => NOW, store}).normals(46, -73);
    expect(normals[0].temp).toBe(-11);
    expect(normals[0].degreeDays).toBeCloseTo((28 + 30) / 30);
    expect(normals[6]).toMatchObject({temp: 20, high: 23, low: 17});
    expect(normals[1].temp).toBeNull();
    expect(store.map.size).toBe(1);
  });
});

describe('the month', () => {
  const OCT = Array.from({length: 31}, (_, i) => `2026-10-${String(i + 1).padStart(2, '0')}`);
  const days = (mean: number) => OCT.map(day => ({day, mean, min: mean - 5, max: mean + 5, precip: 2}));
  const NORMAL = {temp: 9, high: 14, low: 4, precip: 90, degreeDays: 280, sunHours: 140};
  const station = {
    station: 'LAKESIDE INTL A',
    climateId: '7000001',
    firstYear: 1981,
    lastYear: 2010,
    months: Array.from({length: 12}, () => NORMAL),
  };

  const sources = (over: Partial<WeatherSources> = {}): WeatherSources => ({
    ecccDays: () => Promise.resolve({station: 'LAKESIDE INTL A', days: days(8)}),
    ecccNormals: () => Promise.resolve(station),
    openMeteo: {
      days: vi.fn(() => Promise.resolve(days(7))),
      normals: vi.fn(() => Promise.resolve(Array.from({length: 12}, () => NORMAL))),
    },
    sensorDays: () => Promise.resolve(days(6)),
    ...over,
  });

  test('summed: the mean, the extremes, the precipitation and the degree days', () => {
    const w = reviewWeather({source: 'eccc', station: 'X', days: days(8)}, null, OCT);
    expect(w).toMatchObject({
      mean: 8,
      lowest: 3,
      highest: 13,
      precip: 62,
      degreeDays: 310,
      missingDays: 0,
      sunHours: null,
    });
  });

  test('a day the source does not have is missing, not zero', () => {
    const w = reviewWeather({source: 'eccc', station: 'X', days: days(8).slice(1)}, null, OCT);
    expect(w).toMatchObject({missingDays: 1, degreeDays: 300});
  });

  test('a Canadian house reads ECCC for both, and Open-Meteo is never asked', async () => {
    const omDays = vi.fn(() => Promise.resolve(days(7)));
    const omNormals = vi.fn(() => Promise.resolve(Array.from({length: 12}, () => NORMAL)));
    const w = await loadReviewWeather(sources({openMeteo: {days: omDays, normals: omNormals}}), 10, OCT);
    expect(w).toMatchObject({
      source: 'eccc',
      station: 'LAKESIDE INTL A',
      normal: {source: 'eccc', firstYear: 1981, lastYear: 2010},
    });
    expect(omDays).not.toHaveBeenCalled();
    expect(omNormals).not.toHaveBeenCalled();
  });

  test('outside Canada (no ECCC station), Open-Meteo for both; a failing ECCC counts as none', async () => {
    const w = await loadReviewWeather(
      sources({ecccDays: () => Promise.reject(new Error('down')), ecccNormals: () => Promise.resolve(null)}),
      10,
      OCT,
    );
    expect(w).toMatchObject({source: 'open-meteo', mean: 7, normal: {source: 'open-meteo', firstYear: 1991}});
  });

  test('with open_meteo off and no ECCC, the outdoor sensor, and no normal', async () => {
    const w = await loadReviewWeather(
      sources({ecccDays: () => Promise.resolve(null), ecccNormals: () => Promise.resolve(null), openMeteo: null}),
      10,
      OCT,
    );
    expect(w).toMatchObject({source: 'sensor', mean: 6, normal: null});
  });

  test('a month with no reading at all: no mean, no extremes', () => {
    expect(reviewWeather({source: 'sensor', station: null, days: []}, null, OCT)).toMatchObject({
      mean: null,
      lowest: null,
      highest: null,
      missingDays: 31,
    });
  });

  test('Open-Meteo fills only what ECCC lacks: the normal beside ECCC’s days, or the days beside ECCC’s normal', async () => {
    const omDays = vi.fn(() => Promise.resolve(days(7)));
    const omNormals = vi.fn(() => Promise.resolve(Array.from({length: 12}, () => NORMAL)));
    const om = {days: omDays, normals: omNormals};
    const a = await loadReviewWeather(sources({ecccNormals: () => Promise.resolve(null), openMeteo: om}), 10, OCT);
    expect(a).toMatchObject({source: 'eccc', mean: 8, normal: {source: 'open-meteo'}});
    expect(omDays).not.toHaveBeenCalled();
    const b = await loadReviewWeather(sources({ecccDays: () => Promise.resolve(null), openMeteo: om}), 10, OCT);
    expect(b).toMatchObject({source: 'open-meteo', mean: 7, normal: {source: 'eccc'}});
    expect(omNormals).toHaveBeenCalledTimes(1);
    // Open-Meteo has too few days and no normals: the outdoor sensor's days, and no normal
    const thin = sources({
      ecccDays: () => Promise.resolve(null),
      ecccNormals: () => Promise.resolve(null),
      openMeteo: {days: () => Promise.resolve(days(7).slice(0, 3)), normals: () => Promise.resolve(null)},
    });
    expect(await loadReviewWeather(thin, 10, OCT)).toMatchObject({source: 'sensor', mean: 6, normal: null});
  });

  test('nothing answers: no weather', async () => {
    const none = () => Promise.resolve(null);
    expect(
      await loadReviewWeather({ecccDays: none, ecccNormals: none, openMeteo: null, sensorDays: none}, 10, OCT),
    ).toBeNull();
  });
});

describe('the edges of the ECCC provider', () => {
  const empty = {type: 'FeatureCollection', features: []};

  test("the device's store: localStorage when there is one; none, or one that throws, keeps nothing", () => {
    const map = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => map.set(k, v),
    });
    deviceStore().set('k', 'v');
    expect(deviceStore().get('k')).toBe('v');
    expect(deviceStore().get('other')).toBeNull();
    const fail = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', {getItem: fail, setItem: fail});
    expect(() => deviceStore().set('k', 'v')).not.toThrow();
    expect(deviceStore().get('k')).toBeNull();
    vi.stubGlobal('localStorage', undefined);
    expect(deviceStore().get('k')).toBeNull();
    vi.unstubAllGlobals();
  });

  test('no house: nothing is asked', async () => {
    const fetch = eccc(() => empty);
    const normals = createClimateNormals({fetch, now: () => NOW, house: () => null, store: memoryStore()});
    expect(await normals.normals()).toBeNull();
    expect(await normals.days('2026-10-01', '2026-10-02')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  test('a lookup is shared while it runs and kept once done; a failed one is forgotten and asked again', async () => {
    let fail = true;
    const fetch = eccc(() => {
      if (fail) return {error: 'down'};
      return stationNormals('7000001', 'LAKESIDE INTL A');
    });
    const normals = createClimateNormals({
      fetch,
      now: () => NOW,
      house: () => ({...HOUSE, station: '7000001'}),
      store: memoryStore(),
    });
    await expect(normals.normals()).rejects.toThrow('ECCC climate-normals');
    fail = false;
    const [a, b] = await Promise.all([normals.normals(), normals.normals()]);
    expect(a).toBe(b);
    expect(a?.station).toBe('LAKESIDE INTL A');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test('a station listed twice, one with no place and one too far are each looked at once, or not at all', async () => {
    const fetch = eccc(url => {
      if (url.searchParams.has('bbox'))
        return {
          features: [
            ...stationsNear(
              ['7000001', 'LAKESIDE INTL A', 46.13, -72.99],
              ['7000001', 'LAKESIDE INTL A', 46.13, -72.99],
            ).features,
            {type: 'Feature', properties: {CLIMATE_IDENTIFIER: '7000004'}},
            ...stationsNear(['7000005', 'FAR AWAY', 48.5, -72.99]).features,
          ],
        };
      return empty;
    });
    const normals = createClimateNormals({fetch, now: () => NOW, house: () => HOUSE, store: memoryStore()});
    expect(await normals.normals()).toBeNull();
    const asked = fetch.mock.calls.map(c => new URL(c[0])).filter(u => !u.searchParams.has('bbox'));
    expect(asked.map(u => u.searchParams.get('CLIMATE_IDENTIFIER'))).toEqual(['7000001']);
  });

  test("the configured station's days, by its own name; a station ECCC does not know has none; days out of the range are left out", async () => {
    const fetch = eccc(url => {
      const id = url.searchParams.get('CLIMATE_IDENTIFIER');
      if (url.pathname.endsWith('climate-stations/items'))
        return id === '7000001' ? stationsNear(['7000001', 'LAKESIDE INTL A', 46.2, -73]) : empty;
      return dailyRows([
        ['2026-09-30', 1],
        ['2026-10-01', 8],
      ]);
    });
    const at = (station: string) =>
      createClimateNormals({fetch, now: () => NOW, house: () => ({...HOUSE, station}), store: memoryStore()});
    expect(await at('7000001').days('2026-10-01', '2026-10-01')).toEqual({
      station: 'LAKESIDE INTL A',
      days: [{day: '2026-10-01', mean: 8, min: 4, max: 12, precip: 2}],
    });
    expect(await at('7999999').days('2026-10-01', '2026-10-01')).toBeNull();
  });

  test('no house position and no station: no days, nothing asked', async () => {
    const fetch = eccc(() => empty);
    const normals = createClimateNormals({
      fetch,
      now: () => NOW,
      house: () => ({latitude: null, longitude: null, station: null}),
      store: memoryStore(),
    });
    expect(await normals.days('2026-10-01', '2026-10-02')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('the edges of Open-Meteo and the month', () => {
  test('a reply without its daily block fails; a value kept by something else is asked again; a row of no month is skipped', async () => {
    const bad = createOpenMeteo({fetch: () => Promise.resolve({}), now: () => NOW, store: memoryStore()});
    await expect(bad.days(46, -73, '2026-10-01', '2026-10-01', 'UTC')).rejects.toThrow('Open-Meteo');
    const store = memoryStore();
    store.set('home-panel:normals:om:v1:46,-73', '{not json');
    const fetch = vi.fn(() =>
      Promise.resolve({daily: {time: ['1991-01-01', 'nonsense'], temperature_2m_mean: [-10, 5]}}),
    );
    const normals = await createOpenMeteo({fetch, now: () => NOW, store}).normals(46, -73);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(normals[0].temp).toBe(-10);
  });

  test('a month of no days has no weather', async () => {
    const none = () => Promise.resolve(null);
    expect(
      await loadReviewWeather({ecccDays: none, ecccNormals: none, openMeteo: null, sensorDays: none}, 10, []),
    ).toBeNull();
  });
});
