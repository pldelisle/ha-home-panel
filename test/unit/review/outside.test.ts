// The weather against normal (spec 45, Review 10): the month outside against its normal, or against last year without one, the degree days and precipitation, the source line for each source, the cover's chip, the sheet's
// figures and charts, and the month and last year read through the same chain. An invented station and invented days, in °C and mm.
import {describe, expect, test} from 'vitest';
import {createFormatters} from '../../../src/core/i18n/format.ts';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import type {MonthNormal, ObservedDay} from '../../../src/providers/climate-normals.ts';
import type {ReviewTokens} from '../../../src/features/review/charts.ts';
import type {ReviewMonth} from '../../../src/features/review/model.ts';
import {
  outsideChip,
  precipOptions,
  temperatureOptions,
  weatherFigures,
  weatherHeadline,
  weatherSheetFigures,
  weatherSource,
} from '../../../src/features/review/outside.ts';
import {
  loadMonthWeather,
  reviewWeather,
  type MonthNormalFrom,
  type MonthWeather,
  type WeatherSources,
} from '../../../src/features/review/weather.ts';

const fmtOf = (language: 'en' | 'fr') =>
  createFormatters({
    language,
    tag: `${language}-CA`,
    timeZone: 'UTC',
    numberLocale: `${language}-CA`,
    useGrouping: true,
  });
const EN = {t: createMessages({language: 'en', tag: 'en-CA'}).t, fmt: fmtOf('en')};
const FR = {t: createMessages({language: 'fr', tag: 'fr-CA'}).t, fmt: fmtOf('fr')};
const TOKENS: ReviewTokens = {
  grid: '#111',
  solar: '#222',
  battery: '#333',
  returned: '#444',
  card: '#fff',
  accent: '#555',
};

const DAYS = Array.from({length: 31}, (_, i) => `2026-10-${String(i + 1).padStart(2, '0')}`);
const LAST_DAYS = DAYS.map(day => day.replace('2026', '2025'));
// October 2026: 7 °C every day (5 to 10), 2 mm a day; October 2025: 8 °C
const observed = (days: readonly string[], mean: number): ObservedDay[] =>
  days.map(day => ({day, mean, min: mean - 2, max: mean + 3, precip: 2}));
const NORMAL: MonthNormal = {temp: 8.4, high: 13, low: 3.8, precip: 80, degreeDays: 300, sunHours: 140};
const FROM_ECCC: MonthNormalFrom = {
  normal: NORMAL,
  source: 'eccc',
  station: 'TEST CDA',
  firstYear: 1981,
  lastYear: 2010,
};

// the month's window and period: what the words read of the electricity document
const MONTH = {
  period: {kind: 'month', year: 2026, month: 10},
  window: {sofar: false, days: DAYS},
} as unknown as ReviewMonth;

const weatherOf = (normal: MonthNormalFrom | null, lastYear = true): MonthWeather => ({
  month: reviewWeather({source: 'eccc', station: 'TEST CDA', days: observed(DAYS, 7)}, normal, DAYS),
  lastYear: lastYear
    ? reviewWeather({source: 'eccc', station: 'TEST CDA', days: observed(LAST_DAYS, 8)}, normal, LAST_DAYS)
    : null,
});

describe('the card', () => {
  const weather = weatherOf(FROM_ECCC);

  test('the month against its normal, in English and French', () => {
    expect(weatherHeadline(MONTH, weather, EN)).toBe('1.4° colder than normal');
    expect(weatherHeadline(MONTH, weather, FR)).toBe('1,4° plus froid que la normale');
  });

  test('the mean, the degree days and the precipitation against the normal', () => {
    // 31 days at 7 °C: 11 degree days each, 341; 62 mm
    expect(weatherFigures(MONTH, weather, EN).map(f => [f.key, f.value, f.delta])).toEqual([
      ['mean', '7.0°', '−1.4°'],
      ['degreeDays', '341', '+14%'],
      ['precip', '62.0 mm', '−23%'],
    ]);
    expect(weatherFigures(MONTH, weather, EN)[0]?.spoken).toBe('Average outside, 7.0°, 1.4° colder than normal');
  });

  test('the source line names the station and the normals’ years', () => {
    expect(weatherSource(weather, EN)).toBe('Environment Canada, TEST CDA, normal 1981–2010');
    const om = {
      ...weather,
      month: {
        ...weather.month!,
        source: 'open-meteo' as const,
        station: null,
        normal: {...FROM_ECCC, source: 'open-meteo' as const, station: null, firstYear: 1991, lastYear: 2020},
      },
    };
    expect(weatherSource(om, EN)).toBe('Open-Meteo, location rounded to about 10 km, normal 1991–2020');
    const sensor = {...weather, month: {...weather.month!, source: 'sensor' as const, station: null, normal: null}};
    expect(weatherSource(sensor, EN)).toBe('Your outdoor sensor, no normal');
    expect(weatherSource({month: null, lastYear: null}, EN)).toBe('');
  });

  test('without a normal: against last year only', () => {
    const plain = weatherOf(null);
    expect(weatherHeadline(MONTH, plain, EN)).toBe('1.0° colder than October last year');
    expect(weatherFigures(MONTH, plain, EN).map(f => [f.key, f.ref])).toEqual([
      ['mean', 'October 2025'],
      ['degreeDays', 'October 2025'],
      ['precip', 'October 2025'],
    ]);
  });

  test('with nothing to compare, the mean alone; with no weather, says so', () => {
    expect(weatherHeadline(MONTH, weatherOf(null, false), EN)).toBe('Averaged 7.0° outside');
    expect(weatherHeadline(MONTH, {month: null, lastYear: null}, EN)).toBe('No weather was read this month');
    expect(weatherFigures(MONTH, {month: null, lastYear: null}, EN)).toEqual([]);
  });

  test('the cover’s chip', () => {
    expect(outsideChip(weather, EN)).toBe('7.0° average outside');
    expect(outsideChip(null, EN)).toBeNull();
  });
});

describe('the sheet', () => {
  test('every figure: the card’s, the lowest and highest, the degree days against last year, the sunshine where the source has it', () => {
    const weather = weatherOf(FROM_ECCC);
    expect(weatherSheetFigures(MONTH, weather, EN).map(f => f.key)).toEqual([
      'mean',
      'degreeDays',
      'precip',
      'lowest',
      'highest',
      'degreeDaysLastYear',
    ]);
    const sunny: MonthWeather = {...weather, month: {...weather.month!, sunHours: 150.4}};
    expect(weatherSheetFigures(MONTH, sunny, EN).at(-1)).toMatchObject({key: 'sun', value: '150 h', delta: '+7%'});
  });

  test('with no normal and no last year, every figure is the month’s own, with no change and nothing it is against', () => {
    const figures = weatherSheetFigures(MONTH, weatherOf(null, false), EN);
    expect(figures.map(f => [f.key, f.value])).toEqual([
      ['mean', '7.0°'],
      ['degreeDays', '341'],
      ['precip', '62.0 mm'],
      ['lowest', '5.0°'],
      ['highest', '10.0°'],
    ]);
    expect(figures.map(f => [f.delta, f.ref, f.refValue])).toEqual(figures.map(() => ['', '', '']));
    expect(figures[0]?.spoken).toBe('Average outside, 7.0°');
  });

  test('the charts: the band, the mean and the normal; the precipitation per day', () => {
    const own = weatherOf(FROM_ECCC).month!;
    const options = temperatureOptions(own, {...EN, tokens: TOKENS, compact: false});
    const series = options.series as {type: string; data: {y: unknown}[]}[];
    expect(series.map(s => s.type)).toEqual(['rangeArea', 'line', 'line']);
    expect(series[0]?.data[0]?.y).toEqual([5, 10]);
    expect(series[2]?.data[0]?.y).toBe(8.4);
    expect((options.yaxis as {labels: {formatter: (v: number) => string}}).labels.formatter(5)).toBe('5°');
    expect((options.tooltip as {y: {formatter: (v: number) => string}}).y.formatter(5.25)).toBe('5.3°');
    const bare = temperatureOptions(
      {...own, normal: null, days: [{day: DAYS[0], mean: null, min: null, max: null, precip: null}]},
      {...EN, tokens: TOKENS, compact: true},
    );
    expect((bare.series as {data: {y: unknown}[]}[]).map(s => s.data[0]?.y)).toEqual([null, null]);
    const rain = precipOptions(own, {...EN, tokens: TOKENS, compact: true});
    expect((rain.series as {data: number[]}[])[0]?.data).toHaveLength(31);
    expect((rain.yaxis as {labels: {formatter: (v: number) => string}}).labels.formatter(4)).toBe('4 mm');
    expect((rain.tooltip as {y: {formatter: (v: number) => string}}).y.formatter(2)).toBe('2.0 mm');
  });
});

describe('the edges', () => {
  test('warmer than normal; a running month against the same days; the sheet with no normal and no last year', () => {
    const warm = weatherOf({...FROM_ECCC, normal: {...NORMAL, temp: 5}});
    expect(weatherHeadline(MONTH, warm, EN)).toBe('2.0° warmer than normal');
    const sofar = {...MONTH, window: {...MONTH.window, sofar: true}};
    const plain = weatherOf(null);
    expect(weatherFigures(sofar, plain, EN)[0]?.ref).toBe('The same days of October 2025');
    // as warm as last year: about the same
    const same: MonthWeather = {...plain, lastYear: plain.month};
    expect(weatherFigures(MONTH, same, EN)[0]?.delta).toBe('≈');
    const lone = weatherOf(null, false);
    expect(weatherSheetFigures(MONTH, lone, EN).map(f => [f.key, f.delta, f.refValue])).toEqual([
      ['mean', '', ''],
      ['degreeDays', '', ''],
      ['precip', '', ''],
      ['lowest', '', ''],
      ['highest', '', ''],
    ]);
  });

  test('a hundred millimetres and more are written whole; a day with no precipitation is drawn at zero', () => {
    const wet = reviewWeather(
      {source: 'eccc', station: 'TEST CDA', days: DAYS.map(day => ({day, mean: 7, min: 5, max: 10, precip: 4}))},
      null,
      DAYS,
    );
    expect(weatherFigures(MONTH, {month: wet, lastYear: null}, EN).at(-1)?.value).toBe('124 mm');
    const dry = {...wet, days: wet.days.map(row => ({...row, precip: null}))};
    const rain = precipOptions(dry, {...EN, tokens: TOKENS, compact: false});
    expect((rain.series as {data: number[]}[])[0]?.data[0]).toBe(0);
    expect((rain.stroke as {width: number}).width).toBe(2);
    expect((rain.yaxis as {labels: {formatter: (v: number) => string}}).labels.formatter(2.5)).toBe('2.5 mm');
  });
});

test('the month and last year’s same days are read through the same chain; a running month compares as many days', async () => {
  const asked: string[] = [];
  const sources: WeatherSources = {
    ecccDays: (first, last) => {
      asked.push(`${first}/${last}`);
      return Promise.resolve({station: 'TEST CDA', days: observed(first.startsWith('2026') ? DAYS : LAST_DAYS, 7)});
    },
    ecccNormals: () => Promise.resolve(null),
    openMeteo: null,
    sensorDays: () => Promise.resolve(null),
  };
  const read = await loadMonthWeather(sources, 10, DAYS.slice(0, 7), LAST_DAYS);
  expect(asked).toEqual(['2026-10-01/2026-10-07', '2025-10-01/2025-10-07']);
  expect(read.month?.days).toHaveLength(7);
  expect(read.lastYear?.source).toBe('eccc');
});
