// The household's own figures in words (spec 45, Review 16): the value in its unit or as a count, the sentence against last year (in degrees for a temperature),
// the sheet's figures and chart. Invented figures in English and French.
import {describe, expect, test} from 'vitest';
import type {OwnFigureSpec} from '../../../src/core/config.ts';
import {createFormatters} from '../../../src/core/i18n/format.ts';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import type {ReviewTokens} from '../../../src/features/review/charts.ts';
import {
  figureComparison,
  figureHeadline,
  figureOptions,
  figureSheetFigures,
  howWords,
  valueWords,
} from '../../../src/features/review/figure-words.ts';
import type {FigurePeriod, ReviewFigure} from '../../../src/features/review/figures.ts';
import type {ReviewMonth} from '../../../src/features/review/model.ts';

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
const MONTH = {period: {kind: 'month', year: 2026, month: 11}, window: {sofar: false}} as unknown as ReviewMonth;
const DAYS = ['2026-11-01', '2026-11-02', '2026-11-03'];

const period = (value: number | null, unit: string | null, daily = [1, 3, 2]): FigurePeriod => ({
  value,
  unit,
  daily: DAYS.map((day, i) => ({day, value: daily[i] ?? null})),
});
const fig = (
  how: OwnFigureSpec['how'],
  now: FigurePeriod | null,
  lastYear: FigurePeriod | null = null,
  over: Partial<ReviewFigure['source']> = {},
): ReviewFigure => ({
  source: {
    spec: {
      name: 'Dryer',
      statistic: 'sensor.dryer',
      how,
      threshold: how.endsWith('above') || how === 'runs' ? 100 : null,
      gapMinutes: 30,
      icon: null,
    },
    unit: now?.unit ?? null,
    statistics: true,
    ...over,
  },
  now,
  lastYear,
});

describe('the value', () => {
  test('a count of hours, days or times; an amount in its unit', () => {
    expect(valueWords(fig('runs', period(4, null)), 4, EN)).toBe('4 times');
    expect(valueWords(fig('runs', period(1, null)), 1, FR)).toBe('1 fois');
    expect(valueWords(fig('hours_above', period(12, null)), 12, EN)).toBe('12 hours');
    expect(valueWords(fig('days_above', period(1, null)), 1, EN)).toBe('1 day');
    expect(valueWords(fig('total', period(1234.5, 'kWh')), 1234.5, EN)).toBe('1,235 kWh');
    expect(valueWords(fig('mean', period(4.25, null)), 4.25, EN)).toBe('4.3');
    // no unit now: last year's
    expect(valueWords(fig('mean', null, period(2, 'ppm')), 2, EN)).toBe('2.0 ppm');
  });

  test('what it is: "Times above 100"', () => {
    expect(howWords(fig('runs', period(4, null)), EN)).toBe('Times above 100');
    expect(howWords(fig('mean', period(4, null)), FR)).toBe('Moyenne');
  });
});

describe('the sentence', () => {
  test('higher or lower than last year in percent', () => {
    expect(figureHeadline(MONTH, fig('runs', period(4, null), period(5, null)), EN)).toBe(
      '4 times, 20% lower than November last year',
    );
    expect(figureHeadline(MONTH, fig('total', period(120, 'kWh'), period(100, 'kWh')), FR)).toBe(
      '120 kWh, 20 % de plus qu’en novembre l’an dernier',
    );
    expect(figureHeadline(MONTH, fig('runs', period(4, null)), EN)).toBe('4 times');
  });

  test('a temperature in degrees', () => {
    expect(figureHeadline(MONTH, fig('mean', period(21.4, '°C'), period(20.2, '°C')), EN)).toBe(
      '21.4 °C, 1.2 °C higher than November last year',
    );
    expect(figureComparison(fig('mean', period(21.4, '°C'), period(21.4, '°C'))).direction).toBe('same');
  });

  test('no statistics, or nothing read', () => {
    expect(figureHeadline(MONTH, fig('mean', null, null, {statistics: false}), EN)).toBe(
      'No statistics for this sensor',
    );
    expect(figureHeadline(MONTH, fig('mean', null), EN)).toBe('Nothing was read this month');
    expect(figureComparison(fig('mean', null)).direction).toBeNull();
  });
});

describe('the sheet', () => {
  test('the value against last year, then the highest day', () => {
    const rows = figureSheetFigures(MONTH, fig('runs', period(6, null), period(5, null)), EN);
    expect(rows.map(r => [r.key, r.label, r.value, r.refValue, r.delta])).toEqual([
      ['value', 'Times above 100', '6 times', '5 times', '+20%'],
      ['topDay', 'Highest day', 'Nov 2, 3 times', '', ''],
    ]);
    // one day: no highest day; nothing: nothing
    expect(figureSheetFigures(MONTH, fig('runs', period(1, null, [1])), EN).map(r => r.key)).toEqual(['value']);
    expect(figureSheetFigures(MONTH, fig('runs', null), EN)).toEqual([]);
  });

  test('a temperature’s change in degrees', () => {
    const [warmer] = figureSheetFigures(MONTH, fig('max', period(24, '°C'), period(22, '°C')), EN);
    expect(warmer?.delta).toBe('+2.0 °C');
    const [cooler] = figureSheetFigures(MONTH, fig('min', period(18, '°C'), period(19.5, '°C')), EN);
    expect(cooler?.delta).toBe('−1.5 °C');
    const [same] = figureSheetFigures(MONTH, fig('mean', period(20, '°C'), period(20.1, '°C')), EN);
    expect(same?.delta).toBe('≈');
    const [alone] = figureSheetFigures(MONTH, fig('mean', period(20, '°C')), EN);
    expect(alone?.delta).toBe('');
  });

  test('the chart: the value of each day', () => {
    const options = figureOptions(fig('total', period(6, 'kWh', [1.234, 3])), {...EN, tokens: TOKENS, compact: false});
    expect((options.series as {data: (number | null)[]}[])[0]?.data).toEqual([1.23, 3, null]);
    expect((options.yaxis as {labels: {formatter: (v: number) => string}}).labels.formatter(2)).toBe('2.0 kWh');
    const empty = figureOptions(fig('total', null), {...EN, tokens: TOKENS, compact: true});
    expect((empty.series as {data: unknown[]}[])[0]?.data).toEqual([]);
  });
});
