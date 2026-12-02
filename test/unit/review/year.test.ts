// The Review's year as a document (spec 45, Review 12): its days to the end of yesterday while it runs, the reads (the days, the same days last year, the meter's months), what its replies make (the
// electricity from the days' rows, the twelve months beside last year's, the comparison with last year's same days), the year's normal from its months, and the words of a year in English and French.
// An invented house on the panel's own config (a grid power sensor), in UTC; the ids are invented.
import {describe, expect, test} from 'vitest';
import {resolveConfig} from '../../../src/core/config.ts';
import type {StatisticRow} from '../../../src/core/ha.ts';
import {createFormatters} from '../../../src/core/i18n/format.ts';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import {periodKey, reviewEnergy, reviewSources, type HourlyReply} from '../../../src/features/review/core.ts';
import {monthName} from '../../../src/features/review/dashboard.ts';
import {meanAsEnergy} from '../../../src/features/review/meter.ts';
import {MONTHS_FROM} from '../../../src/features/review/model.ts';
import {loadMonthWeather, normalOver, type WeatherSources} from '../../../src/features/review/weather.ts';
import {powerFigures, powerHeadline, stripView} from '../../../src/features/review/words.ts';
import {reviewYear, yearReads, yearWindow, type YearPeriod} from '../../../src/features/review/year.ts';
import type {MonthNormal} from '../../../src/providers/climate-normals.ts';

const DAY = 86_400_000;
const fmtOf = (language: 'en' | 'fr') =>
  createFormatters({
    language,
    tag: `${language}-CA`,
    timeZone: 'UTC',
    numberLocale: `${language}-CA`,
    useGrouping: true,
  });
const FMT = fmtOf('en');
const EN = {t: createMessages({language: 'en', tag: 'en-CA'}).t, fmt: FMT};
const FR = {t: createMessages({language: 'fr', tag: 'fr-CA'}).t, fmt: fmtOf('fr')};
const NOW = Date.parse('2026-12-02T15:20:00Z');
const Y2025: YearPeriod = {kind: 'year', startYear: 2025, startMonth: 1};
const Y2026: YearPeriod = {kind: 'year', startYear: 2026, startMonth: 1};
const SEASON: YearPeriod = {kind: 'year', startYear: 2025, startMonth: 9};

const CONFIG = resolveConfig({entities: {grid_power: 'sensor.grid'}, review: {tariff: {price: 0.1, fixed_per_day: 1}}});
const SOURCES = reviewSources(null, CONFIG, {});
const DEPS = {config: CONFIG, zone: FMT, now: NOW};

/** A power sensor's daily rows over `[from, to)` and the day before, its mean `kw(day start)` in kW. */
function days(from: string, to: string, kw: (at: number) => number): StatisticRow[] {
  const rows: StatisticRow[] = [];
  for (let at = Date.parse(`${from}T00:00:00Z`) - DAY; at < Date.parse(`${to}T00:00:00Z`); at += DAY)
    rows.push({start: at, end: at + DAY, mean: kw(at)});
  return rows;
}
/** The grid's months over `[first, last]`, a mean of `kw(month start)`. */
function months(first: string, last: string, kw: (at: number) => number): StatisticRow[] {
  const rows: StatisticRow[] = [];
  for (let at = Date.parse(`${first}-01T00:00:00Z`); at <= Date.parse(`${last}-01T00:00:00Z`);) {
    const date = new Date(at);
    const end = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
    rows.push({start: at, end, mean: kw(at)});
    at = end;
  }
  return rows;
}
// 1 kW in 2024, 2 kW in 2025, 3 kW in 2026
const byYear = (at: number) => new Date(at).getUTCFullYear() - 2023;

describe('the window and the reads', () => {
  test('a past year: its days, each a slot at its midnight', () => {
    const window = yearWindow(Y2025, FMT, NOW);
    expect(window.days).toHaveLength(365);
    expect(window.hours[1]).toBe(Date.parse('2025-01-02T00:00:00Z'));
    expect([window.start, window.end, window.sofar]).toEqual([
      Date.parse('2025-01-01T00:00:00Z'),
      Date.parse('2026-01-01T00:00:00Z'),
      false,
    ]);
  });

  test('a running year: its days to the end of yesterday; on its first day, none', () => {
    const window = yearWindow(Y2026, FMT, NOW);
    expect(window.days.at(-1)).toBe('2026-12-01');
    expect(window.end).toBe(Date.parse('2026-12-02T00:00:00Z'));
    expect(window.sofar).toBe(true);
    const first = yearWindow(Y2026, FMT, Date.parse('2026-01-01T09:00:00Z'));
    expect([first.days, first.end]).toEqual([[], first.start]);
  });

  test('the days from the day before, the same days last year, and the meter’s months', () => {
    const reads = yearReads(SOURCES, Y2026, FMT, NOW);
    expect(reads.hourly).toEqual({
      ids: ['sensor.grid'],
      period: 'day',
      start: Date.parse('2025-12-31T00:00:00Z'),
      end: Date.parse('2026-12-02T00:00:00Z'),
      types: ['sum', 'mean'],
    });
    expect(reads.lastYear).toMatchObject({
      start: Date.parse('2024-12-31T00:00:00Z'),
      end: Date.parse('2025-12-02T00:00:00Z'),
    });
    expect(reads.monthly).toMatchObject({period: 'month', start: MONTHS_FROM});
    // a heating season reaches across the calendar year
    const season = yearReads(SOURCES, SEASON, FMT, NOW);
    expect([season.hourly.start, season.hourly.end]).toEqual([
      Date.parse('2025-08-31T00:00:00Z'),
      Date.parse('2026-09-01T00:00:00Z'),
    ]);
    expect(periodKey(SEASON)).toBe('y2025-09');
  });
});

describe('a year', () => {
  const replies = (period: YearPeriod) => {
    const reads = yearReads(SOURCES, period, FMT, NOW);
    const iso = (at: number) => new Date(at).toISOString().slice(0, 10);
    return {
      hourly: {'sensor.grid': days(iso(reads.hourly.start + DAY), iso(reads.hourly.end!), byYear)} as HourlyReply,
      lastYear: {'sensor.grid': days(iso(reads.lastYear.start + DAY), iso(reads.lastYear.end!), byYear)} as HourlyReply,
      monthly: {'sensor.grid': months('2024-01', '2026-11', byYear)} as HourlyReply,
    };
  };

  test('its electricity from the days, against last year’s; nothing of an hour', () => {
    const year = reviewYear(SOURCES, Y2025, replies(Y2025), DEPS);
    // 2 kW for 365 days against 1 kW for 365 days
    expect(year?.energy.used).toBeCloseTo(2 * 24 * 365);
    expect(year?.lastYear?.used).toBeCloseTo(24 * 365);
    expect(year?.compare.used).toMatchObject({against: 'last-year', direction: 'more', share: 1});
    expect(year?.compare.baseLoad.direction).toBeNull();
    expect(year?.energy).toMatchObject({baseLoadW: null, busiestHour: null, peakImport: null, peakExport: null});
    expect(year?.energy.byHourOfDay.every(v => v === null)).toBe(true);
    // the tariff: 10¢ a kWh and $1 a day
    expect(year?.energy.cost.total).toBeCloseTo(0.1 * 2 * 24 * 365 + 365);
    expect(year?.key).toBe('y2025-01');
  });

  test('the strip: its twelve months, each beside last year’s', () => {
    const year = reviewYear(SOURCES, SEASON, replies(SEASON), DEPS);
    expect(year?.strip.map(bar => bar.key)).toEqual([
      '2025-09',
      '2025-10',
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
    ]);
    expect(year?.strip[0]).toMatchObject({value: 2 * 24 * 30, before: 24 * 30, current: true});
    expect(year?.strip[4]).toMatchObject({value: 3 * 24 * 31, before: 2 * 24 * 31});
    const view = stripView(year?.strip ?? [], EN);
    expect(view.bars[0]).toMatchObject({label: 'Sep', before: (24 * 30) / (3 * 24 * 31)});
    expect(view.spoken.startsWith('Sep 2025: 1,440 kWh, Sep 2024: 720 kWh, ')).toBe(true);
  });

  test('a running year is compared with as many days of last year, and says so', () => {
    const year = reviewYear(SOURCES, Y2026, replies(Y2026), DEPS);
    expect(year?.window.sofar).toBe(true);
    expect(year?.energy.used).toBeCloseTo(3 * 24 * 335);
    expect(year?.lastYear?.used).toBeCloseTo(2 * 24 * 335);
    expect(year?.strip.at(-1)?.value).toBeNull();
    expect(powerHeadline(year!, EN)).toBe('The house used 50% more electricity than the same days last year');
  });

  test('the words: “than last year”, the reference named by the year, in English and French', () => {
    const year = reviewYear(SOURCES, Y2025, replies(Y2025), DEPS)!;
    expect(powerHeadline(year, EN)).toBe('The house used 100% more electricity than last year');
    expect(powerHeadline(year, FR)).toBe('La maison a consommé 100\u00a0% plus d’électricité que l’an dernier');
    expect(powerFigures(year, EN).map(f => [f.key, f.ref])).toEqual([
      ['used', '2024'],
      ['imported', '2024'],
    ]);
    const season = reviewYear(SOURCES, SEASON, replies(SEASON), DEPS)!;
    expect(powerFigures(season, EN)[0]?.ref).toBe('Sep 2024 – Aug 2025');
    expect(monthName(SEASON, FR)).toBe('sept. 2025 – août 2026');
  });

  test('without last year’s days, nothing is compared', () => {
    const year = reviewYear(SOURCES, Y2025, {...replies(Y2025), lastYear: {}, monthly: {}}, DEPS);
    expect([year?.lastYear, year?.compare.used.direction, year?.strip[0]?.before]).toEqual([null, null, null]);
  });

  test('a house with no source has no year', () => {
    const none = {...SOURCES, origin: null};
    expect(reviewYear(none, Y2025, replies(Y2025), DEPS)).toBeNull();
  });
});

describe('a day’s rows', () => {
  test('a power’s mean is its energy over each of the row’s hours; a meter’s day is capped at 25 hours’ cap', () => {
    const rows = [{start: 0, end: DAY, mean: 2}];
    expect(meanAsEnergy(rows, [0], true).get(0)).toBe(48);
    expect(meanAsEnergy(rows, [0]).get(0)).toBe(2);
    const window = {start: DAY, end: 3 * DAY, hours: [DAY, 2 * DAY], days: ['1970-01-02', '1970-01-03'], sofar: false};
    const meter = {
      'sensor.meter': [
        {start: 0, end: DAY, sum: 0},
        {start: DAY, end: 2 * DAY, sum: 300},
        {start: 2 * DAY, end: 3 * DAY, sum: 1000},
      ],
    };
    const sources = {
      ...reviewSources(null, resolveConfig({}), {}),
      imports: [{stat: 'sensor.meter', kind: 'sum' as const, cost: null}],
    };
    const energy = reviewEnergy({
      sources,
      window,
      reply: meter,
      config: {maxHourKwh: 25, tariff: null},
      zone: FMT,
      slot: 'day',
    });
    // 300 kWh a day is under 25 × 25; 700 is a glitch
    expect([energy.imported, energy.glitches]).toEqual([300, 1]);
  });
});

test('a year’s normal: a temperature the months’ mean by their days, an amount each month’s share; a month without a figure leaves it unknown', () => {
  const normals: MonthNormal[] = Array.from({length: 12}, (_, i) => ({
    temp: i,
    high: i + 5,
    low: i - 5,
    precip: 31,
    degreeDays: 100,
    sunHours: i === 1 ? null : 10,
  }));
  // all of January (31 days at 0°) and the first 10 days of February (at 1°)
  const days = [
    ...Array.from({length: 31}, (_, i) => `2026-01-${String(i + 1).padStart(2, '0')}`),
    ...Array.from({length: 10}, (_, i) => `2026-02-${String(i + 1).padStart(2, '0')}`),
  ];
  const normal = normalOver(normals, days);
  expect(normal.temp).toBeCloseTo(10 / 41);
  expect(normal.precip).toBeCloseTo(31 + (31 * 10) / 28);
  expect(normal.degreeDays).toBeCloseTo(100 + (100 * 10) / 28);
  expect(normal.sunHours).toBeNull();
  expect(normalOver(normals, []).temp).toBeNull();
});

test('a year’s weather is read through the same chain, its normal the months’ its days cover, from ECCC or Open-Meteo', async () => {
  const normals: MonthNormal[] = Array.from({length: 12}, (_, i) => ({
    temp: i,
    high: null,
    low: null,
    precip: 10,
    degreeDays: 10,
    sunHours: null,
  }));
  const dayList = ['2026-01-01', '2026-02-01'];
  const observed = dayList.map(day => ({day, mean: 1, min: 0, max: 2, precip: 1}));
  const sources: WeatherSources = {
    ecccDays: () => Promise.resolve({station: 'TEST', days: observed}),
    ecccNormals: () =>
      Promise.resolve({station: 'TEST', climateId: '7000001', firstYear: 1981, lastYear: 2010, months: normals}),
    openMeteo: null,
    sensorDays: () => Promise.resolve(null),
  };
  const eccc = await loadMonthWeather(sources, null, dayList, dayList);
  expect(eccc.month?.normal?.normal.temp).toBeCloseTo(0.5);
  const om = await loadMonthWeather(
    {
      ...sources,
      ecccNormals: () => Promise.resolve(null),
      openMeteo: {days: () => Promise.resolve([]), normals: () => Promise.resolve(normals)},
    },
    null,
    dayList,
    dayList,
  );
  expect(om.month?.normal).toMatchObject({source: 'open-meteo'});
  expect(om.month?.normal?.normal.precip).toBeCloseTo(10 / 31 + 10 / 28);
});
