// The Water and Gas cards and sheets in words (spec 45, Review 15): against last year, per day and per degree day, the split or why there is none, the gas's
// cost, and the sheets' charts. An invented month in litres and cubic metres; the weather is invented days.
import {describe, expect, test} from 'vitest';
import {createFormatters} from '../../../src/core/i18n/format.ts';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import type {ReviewTokens} from '../../../src/features/review/charts.ts';
import type {GasPeriod, ReviewUtilities, WaterPeriod} from '../../../src/features/review/core.ts';
import type {ReviewMonth} from '../../../src/features/review/model.ts';
import {
  amountOf,
  gasDays,
  gasFigures,
  gasHeadline,
  gasOptions,
  gasSheetFigures,
  gasSplitNote,
  hasGas,
  hasWater,
  splitOf,
  waterFigures,
  waterHeadline,
  waterOptions,
} from '../../../src/features/review/utility-words.ts';
import type {MonthWeather, ReviewWeather} from '../../../src/features/review/weather.ts';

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
const CHART = {...EN, tokens: TOKENS, compact: false};

const DAYS = Array.from({length: 30}, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);
const LAST = DAYS.map(day => day.replace('2026', '2025'));
// November: the day's mean falls from 17 °C to −12 °C, one degree a day: 1 to 30 degree days
const MEANS = DAYS.map((_, i) => 17 - i);
// gas: 2 m³ a day of hot water and cooking, 0.3 m³ a degree day of heating (± 0.05 so the line is not exact)
const GAS = MEANS.map((mean, i) => 2 + 0.3 * (18 - mean) + (i % 2 ? 0.05 : -0.05));
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

const water = (days: string[], perDay: number): WaterPeriod => ({
  total: perDay * days.length,
  unit: 'L',
  daily: days.map(day => ({day, value: perDay})),
  glitches: 0,
});
const gas = (days: string[], values: (number | null)[], cost: number | null = null): GasPeriod => ({
  total: sum(values.map(v => v ?? 0)),
  unit: 'm³',
  daily: days.map((day, i) => ({day, value: values[i]})),
  cost,
});

const monthOf = (
  now: ReviewUtilities,
  last: ReviewUtilities,
  {gasCost = null, lastGasCost = null, gasMonths = {}} = {},
): ReviewMonth =>
  ({
    period: {kind: 'month', year: 2026, month: 11},
    window: {sofar: false, days: DAYS},
    energy: {utilities: now, cost: {gas: gasCost}},
    lastYear: {cost: {gas: lastGasCost}},
    utilities: {lastYear: last, gasMonths},
  }) as unknown as ReviewMonth;

const weatherOf = (
  means: (number | null)[],
  degreeDays: number | null,
  lastDegreeDays: number | null,
): MonthWeather => ({
  month: {
    days: DAYS.map((day, i) => ({day, mean: means[i], min: null, max: null, precip: null})),
    degreeDays,
    normal: null,
  } as unknown as ReviewWeather,
  lastYear: lastDegreeDays === null ? null : ({degreeDays: lastDegreeDays} as unknown as ReviewWeather),
});

const NOVEMBER = monthOf(
  {water: water(DAYS, 300), gas: gas(DAYS, GAS)},
  {
    water: water(LAST, 330),
    gas: gas(
      LAST,
      GAS.map(v => v * 1.2),
    ),
  },
  {gasCost: 120.5, lastGasCost: 140},
);
const WEATHER = weatherOf(MEANS, sum(MEANS.map(m => 18 - m)), 400);

describe('the water', () => {
  test('against last year, in English and French', () => {
    expect(hasWater(NOVEMBER)).toBe(true);
    expect(waterHeadline(NOVEMBER, EN)).toBe('9,000 L of water, 9% less than November last year');
    expect(waterHeadline(NOVEMBER, FR)).toBe('9 000 L d’eau, 9 % de moins qu’en novembre l’an dernier');
    expect(waterFigures(NOVEMBER, EN).map(f => [f.key, f.value, f.refValue, f.delta])).toEqual([
      ['used', '9,000 L', '9,900 L', '−9%'],
      ['perDay', '300 L', '330 L', '−9%'],
    ]);
  });

  test("last year's meter read nothing, or another unit: no comparison; no water at all", () => {
    const blank = monthOf(
      {water: water(DAYS, 2.5), gas: null},
      {water: {...water(LAST, 0), daily: LAST.map(day => ({day, value: null}))}, gas: null},
    );
    expect(waterHeadline(blank, EN)).toBe('75.0 L of water');
    expect(waterFigures(blank, EN)[1]).toMatchObject({value: '2.5 L', refValue: '', delta: ''});
    const gallons = monthOf(
      {water: water(DAYS, 300), gas: null},
      {water: {...water(LAST, 80), unit: 'gal'}, gas: null},
    );
    expect(waterFigures(gallons, EN)[0]?.delta).toBe('');
    const none = monthOf({water: null, gas: null}, {water: null, gas: null});
    expect(hasWater(none)).toBe(false);
    expect(hasGas(none)).toBe(false);
    expect(waterFigures(none, EN)).toEqual([]);
    expect(waterHeadline(none, EN)).toBe('0.0 of water');
  });

  test('the chart: a bar a day; a day with no reading is a gap', () => {
    const gap = monthOf(
      {water: {...water(DAYS, 300), daily: DAYS.map((day, i) => ({day, value: i ? 300.4 : null}))}, gas: null},
      {water: null, gas: null},
    );
    const options = waterOptions(gap, CHART);
    expect((options.series as {data: (number | null)[]}[])[0]?.data.slice(0, 2)).toEqual([null, 300]);
    expect((options.yaxis as {labels: {formatter: (v: number) => string}}).labels.formatter(1200)).toBe('1,200 L');
    expect((options.tooltip as {y: {formatter: (v: number) => string}}).y.formatter(300)).toBe('300 L');
    const none = waterOptions(monthOf({water: null, gas: null}, {water: null, gas: null}), {...CHART, compact: true});
    expect((none.series as {data: unknown[]}[])[0]?.data).toEqual([]);
  });
});

describe('the gas', () => {
  test('against last year and per degree day; the split by the fit', () => {
    expect(gasHeadline(NOVEMBER, EN)).toBe(
      '199 of gas, 17% less than November last year'.replace('199', amountOf(EN, sum(GAS), 'm³')),
    );
    const split = splitOf(NOVEMBER, WEATHER, false)!;
    expect(split.method).toBe('fit');
    expect(split.hotWater).toBeCloseTo(60, 0);
    const figures = gasFigures(NOVEMBER, WEATHER, split, EN);
    expect(figures.map(f => f.key)).toEqual(['used', 'perDegreeDay', 'heating', 'hotWater']);
    expect(figures[1]).toMatchObject({value: '0.43 m³', delta: '−28%'});
    expect(figures[3]?.value).toBe('59.8 m³ (30%)');
    expect(gasSplitNote(NOVEMBER, split, EN)).toBe('');
  });

  test('the sheet: the cost against last year, a day of hot water, how well the line holds', () => {
    const split = splitOf(NOVEMBER, WEATHER, false);
    const sheet = gasSheetFigures(NOVEMBER, WEATHER, split, EN);
    expect(sheet.map(f => f.key)).toEqual(['used', 'perDegreeDay', 'heating', 'hotWater', 'cost', 'base', 'fit']);
    expect(sheet[4]).toMatchObject({value: '$120.50', refValue: '$140.00', delta: '−14%'});
    expect(sheet[5]?.value).toBe('2.0 m³');
    // hot water only: no base worded, no fit
    const only = splitOf(NOVEMBER, WEATHER, true);
    expect(gasSheetFigures(NOVEMBER, WEATHER, only, EN).map(f => f.key)).toEqual([
      'used',
      'perDegreeDay',
      'heating',
      'hotWater',
      'cost',
    ]);
    const unpriced = monthOf(NOVEMBER.energy.utilities, NOVEMBER.utilities.lastYear);
    expect(gasSheetFigures(unpriced, WEATHER, null, EN).map(f => f.key)).toEqual(['used', 'perDegreeDay']);
  });

  test('no weather: no degree days, no split, and the card says it cannot be told apart, for a month or a year', () => {
    expect(gasDays(NOVEMBER.energy.utilities.gas!, null)[0]).toEqual({gas: GAS[0], degreeDays: null});
    expect(splitOf(NOVEMBER, null, false)).toBeNull();
    expect(gasFigures(NOVEMBER, null, null, EN).map(f => f.key)).toEqual(['used']);
    expect(gasSplitNote(NOVEMBER, null, EN)).toBe("Heating and hot water can't be told apart this month");
    const year = {...NOVEMBER, period: {kind: 'year', startYear: 2026, startMonth: 1}} as unknown as ReviewMonth;
    expect(gasSplitNote(year, null, FR)).toBe(
      'Le chauffage et l’eau chaude ne peuvent pas être départagés cette année',
    );
    expect(splitOf(year, WEATHER, false)?.method).toBe('fit');
  });

  test('a summer month: the earlier months with no heating give the base', () => {
    const summer = monthOf(
      {
        water: null,
        gas: gas(
          DAYS,
          DAYS.map(() => 1.5),
        ),
      },
      {water: null, gas: null},
      {gasMonths: {'2026-07': 31 * 1.4}},
    );
    const normals = Array.from({length: 12}, (_, i) => ({degreeDays: i === 6 ? 0 : 400}));
    const warm = weatherOf(
      DAYS.map(() => 20),
      0,
      null,
    );
    warm.month = {...warm.month!, normal: {months: normals} as unknown as ReviewWeather['normal']};
    const split = splitOf(summer, warm, false)!;
    expect(split).toMatchObject({method: 'earlier', base: 1.4});
    expect(gasFigures(summer, warm, split, EN).map(f => f.key)).toEqual(['used', 'heating', 'hotWater']);
    expect(gasSheetFigures(summer, warm, split, EN).at(-1)?.key).toBe('base');
  });

  test('no gas: nothing to split, no note, no figures; a meter with no unit', () => {
    const none = monthOf({water: null, gas: null}, {water: null, gas: null});
    expect(splitOf(none, WEATHER, false)).toBeNull();
    expect(gasSplitNote(none, null, EN)).toBe('');
    expect(gasFigures(none, WEATHER, null, EN)).toEqual([]);
    expect(gasSheetFigures(none, WEATHER, null, EN)).toEqual([]);
    expect(gasHeadline(none, EN)).toBe('0.0 of gas');
    const bare = monthOf({water: null, gas: {...gas(DAYS, GAS), unit: null}}, {water: null, gas: null});
    expect(gasFigures(bare, WEATHER, null, EN)[1]?.value).toBe('0.43');
    expect(
      gasFigures(
        monthOf(
          {
            water: null,
            gas: gas(
              DAYS,
              DAYS.map(() => 0),
            ),
          },
          {water: null, gas: null},
        ),
        WEATHER,
        {method: 'fit', heating: 0, hotWater: 0, base: 0, k: 1, r2: 1},
        EN,
      )[2]?.value,
    ).toBe('0.0 m³ (0%)');
  });

  test('the chart: each day against its degree days, and the fitted line', () => {
    const split = splitOf(NOVEMBER, WEATHER, false);
    const options = gasOptions(NOVEMBER, WEATHER, split, CHART);
    const series = options.series as {type: string; data: number[][]}[];
    expect(series.map(s => s.type)).toEqual(['scatter', 'line']);
    expect(series[0]?.data[0]).toEqual([1, +GAS[0].toFixed(2)]);
    expect(series[1]?.data.map(([x]) => x)).toEqual([1, 30]);
    expect((options.yaxis as {labels: {formatter: (v: number) => string}}).labels.formatter(4)).toBe('4.0 m³');
    expect((options.xaxis as {labels: {formatter: (v: string) => string}}).labels.formatter('12.4')).toBe('12');
    expect((options.legend as {show: boolean}).show).toBe(true);
    // no split by the fit: the days alone; no gas: nothing
    const alone = gasOptions(NOVEMBER, WEATHER, null, {...CHART, compact: true});
    expect((alone.series as unknown[]).length).toBe(1);
    const none = gasOptions(monthOf({water: null, gas: null}, {water: null, gas: null}), WEATHER, null, CHART);
    expect((none.series as {data: unknown[]}[])[0]?.data).toEqual([]);
    const unitless = monthOf({water: null, gas: {...gas(DAYS, GAS), unit: null}}, {water: null, gas: null});
    expect(
      (gasOptions(unitless, null, null, CHART).yaxis as {labels: {formatter: (v: number) => string}}).labels.formatter(
        4,
      ),
    ).toBe('4.0');
  });
});
