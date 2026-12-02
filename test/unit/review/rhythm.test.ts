// The day's rhythm (spec 45, Review 9): the month's 24 hours as the card's curve, the busiest hour worded in each language's clock, the curve in words, the sheet's figures (the busiest hour, the highest hours of import and
// export, export hidden without any) and its chart beside the month before, dashed. An invented house on the panel's own config, in UTC; the ids are invented.
import {describe, expect, test} from 'vitest';
import {resolveConfig} from '../../../src/core/config.ts';
import type {StatisticRow} from '../../../src/core/ha.ts';
import {createFormatters} from '../../../src/core/i18n/format.ts';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import type {ReviewTokens} from '../../../src/features/review/charts.ts';
import {reviewSources, type HourlyReply} from '../../../src/features/review/core.ts';
import {HOURS_BEFORE, reviewMonth, type MonthPeriod, type ReviewMonth} from '../../../src/features/review/model.ts';
import {
  hourWords,
  meanPower,
  RHYTHM_DAY,
  rhythmFigures,
  rhythmHeadline,
  rhythmOptions,
  rhythmPoints,
  rhythmSummary,
} from '../../../src/features/review/rhythm.ts';

const HOUR = 3_600_000;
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
const TOKENS: ReviewTokens = {
  grid: '#111',
  solar: '#222',
  battery: '#333',
  returned: '#444',
  card: '#fff',
  accent: '#555',
};
const CONFIG = resolveConfig({entities: {grid_power: 'sensor.grid'}});
const SOURCES = reviewSources(null, CONFIG, {});
const hourOfDay = (at: number) => new Date(at).getUTCHours();

function power(from: number, to: number, kw: (at: number) => number): StatisticRow[] {
  const rows: StatisticRow[] = [];
  for (let at = from - HOURS_BEFORE * HOUR; at < to; at += HOUR) rows.push({start: at, end: at + HOUR, mean: kw(at)});
  return rows;
}

/** A month whose grid is 1 kW, `peak` kW at 6 p.m. and 0.5 kW at 4 a.m. */
function month(year: number, m: number, peak: number): ReviewMonth {
  const from = Date.UTC(year, m - 1, 1);
  const to = Date.UTC(year, m, 1);
  const kw = (at: number) => (hourOfDay(at) === 18 ? peak : hourOfDay(at) === 4 ? 0.5 : 1);
  const hourly: HourlyReply = {'sensor.grid': power(from, to, kw)};
  const period: MonthPeriod = {kind: 'month', year, month: m};
  const built = reviewMonth(
    SOURCES,
    period,
    {hourly, lastYear: {}, monthly: {}},
    {config: CONFIG, zone: FMT, now: NOW},
  );
  if (!built) throw new Error('no month');
  return built;
}

const OCTOBER = month(2026, 10, 4);
const SEPTEMBER = month(2026, 9, 3);

describe('the card', () => {
  test('24 points, an hour of the curve’s day each, in kW', () => {
    const points = rhythmPoints(OCTOBER);
    expect(points).toHaveLength(24);
    expect(points[18]).toEqual({t: RHYTHM_DAY + 18 * HOUR, v: 4});
    expect(points[4]?.v).toBe(0.5);
    expect(hourWords(points[18]?.t ?? 0, EN)).toBe(FMT.hourOfDay(18));
  });

  test('the busiest hour in each language’s clock', () => {
    expect(rhythmHeadline(OCTOBER, EN)).toBe(`Busiest around ${FMT.hourOfDay(18)}`);
    expect(rhythmHeadline(OCTOBER, FR)).toBe(`Plus forte consommation vers ${FR.fmt.hourOfDay(18)}`);
    expect(FR.fmt.hourOfDay(18)).toMatch(/18/);
  });

  test('the month’s mean power, and the curve in words', () => {
    // 22 hours at 1 kW, one at 4 and one at 0.5: 26.5 kWh a day
    expect(meanPower(OCTOBER)).toBeCloseTo(26.5 / 24);
    // a running month: its used hours over the hours it has had, not over its days' whole hours
    const start = Date.UTC(2026, 11, 1);
    const running: ReviewMonth = {
      ...OCTOBER,
      window: {...OCTOBER.window, start, end: start + 39 * 3_600_000, sofar: true, days: ['2026-12-01', '2026-12-02']},
      energy: {...OCTOBER.energy, used: 39},
    };
    expect(meanPower(running)).toBe(1);
    expect(rhythmSummary(OCTOBER, EN)).toBe(
      `Lowest 500\u00a0W at ${FMT.hourOfDay(4)}, highest 4.0\u00a0kW at ${FMT.hourOfDay(18)}`,
    );
  });

  test('a month with no hour read says so and draws nothing', () => {
    const empty: ReviewMonth = {
      ...OCTOBER,
      energy: {
        ...OCTOBER.energy,
        byHourOfDay: Array.from({length: 24}, () => null),
        busiestHour: null,
        peakImport: null,
      },
    };
    expect(rhythmPoints(empty)).toEqual([]);
    expect(meanPower(empty)).toBeNull();
    expect(rhythmSummary(empty, EN)).toBe('');
    expect(rhythmHeadline(empty, EN)).toBe('No hour was read this month');
    expect(rhythmFigures(empty, EN)).toEqual([]);
  });
});

describe('the sheet', () => {
  test('the busiest hour and the highest hour of import; export hidden without any', () => {
    const figures = rhythmFigures(OCTOBER, EN);
    expect(figures.map(f => f.key)).toEqual(['busiest', 'peakImport']);
    expect(figures[0]?.value).toBe(`4.0\u00a0kW around ${FMT.hourOfDay(18)}`);
    expect(figures[1]?.value).toMatch(/^4\.0\u00a0kW, /);
  });

  test('the highest hour of export when anything went back', () => {
    const exporting: ReviewMonth = {
      ...OCTOBER,
      energy: {...OCTOBER.energy, exported: 12, peakExport: {at: Date.UTC(2026, 9, 12, 13), kw: 2.5}},
    };
    expect(rhythmFigures(exporting, EN).map(f => f.key)).toEqual(['busiest', 'peakImport', 'peakExport']);
  });

  test('the chart: the month, and the month before dashed beside it', () => {
    const options = rhythmOptions(OCTOBER, SEPTEMBER, {...EN, tokens: TOKENS, compact: false});
    const series = options.series as {name: string; data: (number | null)[]}[];
    expect(series.map(s => s.name)).toEqual(['October 2026', 'September 2026']);
    expect(series[1]?.data[18]).toBe(3);
    expect((options.stroke as {dashArray: number[]}).dashArray).toEqual([0, 6]);
    expect((options.xaxis as {categories: string[]}).categories).toHaveLength(24);
    const y = options.yaxis as {labels: {formatter: (v: number) => string}};
    expect(y.labels.formatter(1.5)).toBe('1.5\u00a0kW');
    expect((options.tooltip as {y: {formatter: (v: number) => string}}).y.formatter(4)).toBe('4.0\u00a0kW');
    const alone = rhythmOptions(OCTOBER, null, {...EN, tokens: TOKENS, compact: true});
    expect((alone.series as unknown[]).length).toBe(1);
    expect(alone.legend).toEqual({show: false});
  });
});
