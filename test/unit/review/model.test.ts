// The Review's month as a document (spec 45, Review 7): the reads a month asks, what its replies make (the electricity, last year's, the 13-month strip, the comparisons, the first month), the bar, and the
// words of the cover, the electricity card and its sheet in English and French. An invented house on the panel's own config, in UTC; the ids are invented.
import {describe, expect, test} from 'vitest';
import {resolveConfig} from '../../../src/core/config.ts';
import type {StatisticRow} from '../../../src/core/ha.ts';
import {createFormatters} from '../../../src/core/i18n/format.ts';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import {dailyFlows, dailyOptions} from '../../../src/features/review/charts.ts';
import {reviewSources, type HourlyReply} from '../../../src/features/review/core.ts';
import {reviewBar, reviewLayout} from '../../../src/features/review/dashboard.ts';
import {
  HOURS_BEFORE,
  MONTHS_FROM,
  monthReads,
  monthlyUsed,
  reviewMonth,
  type MonthPeriod,
} from '../../../src/features/review/model.ts';
import {
  coverFigures,
  powerFigures,
  powerHeadline,
  powerSheetFigures,
  stripView,
} from '../../../src/features/review/words.ts';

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
const OCTOBER: MonthPeriod = {kind: 'month', year: 2026, month: 10};

const CONFIG = resolveConfig({entities: {grid_power: 'sensor.grid'}});
const SOURCES = reviewSources(null, CONFIG, {});
const hourOfDay = (at: number) => new Date(at).getUTCHours();

/** A power sensor's hourly means, in kW, over `[from, to)` and the hours before it. */
function power(from: number, to: number, kw: (at: number) => number): StatisticRow[] {
  const rows: StatisticRow[] = [];
  for (let at = from - HOURS_BEFORE * HOUR; at < to; at += HOUR) rows.push({start: at, end: at + HOUR, mean: kw(at)});
  return rows;
}
/** The grid's months, a mean of 1 kW from June 2025 to November 2026. */
function months(first = '2025-06', last = '2026-11'): StatisticRow[] {
  const rows: StatisticRow[] = [];
  for (let at = Date.parse(`${first}-01T00:00:00Z`); at <= Date.parse(`${last}-01T00:00:00Z`);) {
    const date = new Date(at);
    const end = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
    rows.push({start: at, end, mean: 1});
    at = end;
  }
  return rows;
}

const OCT_2026 = [Date.parse('2026-10-01T00:00:00Z'), Date.parse('2026-11-01T00:00:00Z')] as const;
const OCT_2025 = [Date.parse('2025-10-01T00:00:00Z'), Date.parse('2025-11-01T00:00:00Z')] as const;
// October 2026: 1 kW, 4 kW at 18:00, so 27 kWh a day, 837 kWh; October 2025: 1 kW, 744 kWh
const HOURLY: HourlyReply = {'sensor.grid': power(...OCT_2026, at => (hourOfDay(at) === 18 ? 4 : 1))};
const LAST_YEAR: HourlyReply = {'sensor.grid': power(...OCT_2025, () => 1)};
const MONTHLY: HourlyReply = {'sensor.grid': months()};
const DEPS = {config: CONFIG, zone: FMT, now: NOW};

describe('the reads of a month', () => {
  const reads = monthReads(SOURCES, OCTOBER, FMT, NOW);

  test('its hours from three before it to its end, the same hours a year earlier, and the meter’s months from 2000', () => {
    expect(reads.hourly).toEqual({
      ids: ['sensor.grid'],
      period: 'hour',
      start: OCT_2026[0] - 3 * HOUR,
      end: OCT_2026[1],
      types: ['sum', 'mean'],
    });
    expect(reads.lastYear).toMatchObject({start: OCT_2025[0] - 3 * HOUR, end: OCT_2025[1]});
    expect(reads.monthly).toEqual({
      ids: ['sensor.grid'],
      period: 'month',
      start: MONTHS_FROM,
      end: null,
      types: ['change', 'mean'],
    });
  });

  test('a running month reads last year’s same hours only', () => {
    const december = monthReads(SOURCES, {kind: 'month', year: 2026, month: 12}, FMT, NOW);
    const start = Date.parse('2026-12-01T00:00:00Z');
    expect(december.hourly.end).toBe(Date.parse('2026-12-02T15:00:00Z'));
    expect(december.lastYear.end).toBe(Date.parse('2025-12-01T00:00:00Z') + (december.hourly.end - start));
  });
});

describe('a month with last year', () => {
  const month = reviewMonth(SOURCES, OCTOBER, {hourly: HOURLY, lastYear: LAST_YEAR, monthly: MONTHLY}, DEPS);

  test('its electricity, last year’s, and the comparison against last year', () => {
    expect(month).not.toBeNull();
    expect(month?.origin).toBe('panel-config');
    expect(month?.energy.used).toBeCloseTo(837);
    expect(month?.lastYear?.used).toBeCloseTo(744);
    expect(month?.compare.used).toMatchObject({against: 'last-year', direction: 'more'});
    expect(month?.compare.used.share).toBeCloseTo(93 / 744);
    expect(month?.compare.baseLoad.direction).toBe('same');
    expect(month?.window.sofar).toBe(false);
  });

  test('the strip: the month and the twelve before it, the month’s own figure read by the hour', () => {
    const strip = month?.strip ?? [];
    expect(strip.map(bar => bar.key)).toEqual([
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
      '2026-09',
      '2026-10',
    ]);
    expect(strip[12]).toMatchObject({current: true});
    expect(strip[12].value).toBeCloseTo(837);
    // a month of the recorder: 1 kW over its hours
    expect(strip[1].value).toBeCloseTo(720);
    expect(month?.firstMonth).toEqual({year: 2025, month: 6});
  });

  test('the words: the sentence, the cover’s figures and the card’s, in English and French', () => {
    if (!month) throw new Error('no month');
    expect(powerHeadline(month, EN)).toBe('The house used 13% more electricity than October last year');
    expect(powerHeadline(month, FR)).toBe('La maison a consommé 13 % plus d’électricité qu’en octobre l’an dernier');
    expect(coverFigures(month, EN)).toEqual([
      {icon: 'bolt', text: '837 kWh used'},
      {icon: 'coin', text: 'No prices: add a tariff in the settings'},
    ]);
    const [used, imported, base] = powerFigures(month, EN);
    expect(used).toMatchObject({
      label: 'Used',
      value: '837 kWh',
      delta: '+13%',
      ref: 'October 2025',
      refValue: '744 kWh',
    });
    expect(used.spoken).toBe('Used, 837 kWh, 13% more than October last year');
    expect(imported.label).toBe('From the grid');
    expect(base).toMatchObject({label: 'Base load', value: '1.0\u00a0kW', delta: '≈'});
    const sheet = powerSheetFigures(month, EN).map(figure => figure.key);
    expect(sheet).toEqual(['used', 'imported', 'baseLoad', 'perDay', 'peakImport']);
  });

  test('the strip in words', () => {
    const view = stripView(month?.strip ?? [], EN);
    expect(view.bars).toHaveLength(13);
    expect(view.bars[12]).toMatchObject({current: true, height: 1, label: 'Oct'});
    expect(view.spoken.startsWith('Oct 2025: 744 kWh, Nov 2025: 720 kWh')).toBe(true);
  });
});

describe('a month with no last year', () => {
  const hourly: HourlyReply = {'sensor.grid': power(...OCT_2026, () => 1)};
  const month = reviewMonth(
    SOURCES,
    OCTOBER,
    {hourly, lastYear: {}, monthly: {'sensor.grid': months('2025-11')}},
    DEPS,
  );

  test('is compared with the mean of the twelve months before', () => {
    expect(month?.lastYear).toBeNull();
    expect(month?.compare.used.against).toBe('twelve-months');
    expect(powerHeadline(month!, EN)).toBe('The house used about as much electricity as the 12-month average');
  });

  test('with fewer than three months known, nothing is compared and the sentence says what it used', () => {
    const lone = reviewMonth(
      SOURCES,
      OCTOBER,
      {hourly, lastYear: {}, monthly: {'sensor.grid': months('2026-09')}},
      DEPS,
    );
    expect(lone?.compare.used.against).toBeNull();
    expect(powerHeadline(lone!, EN)).toBe('The house used 744 kWh of electricity');
    expect(powerFigures(lone!, EN)[0]).toMatchObject({delta: '', ref: ''});
  });

  test('a month the recorder has with no mean is not a month of the strip', () => {
    const gap = months('2025-11').map((row, i) => (i === 3 ? {...row, mean: null} : row));
    const holed = reviewMonth(SOURCES, OCTOBER, {hourly, lastYear: {}, monthly: {'sensor.grid': gap}}, DEPS);
    expect(holed?.strip.filter(bar => bar.value === null).map(bar => bar.key)).toEqual(['2025-10', '2026-02']);
  });
});

test('a house with no electricity source has no month', () => {
  expect(
    reviewMonth(
      reviewSources(null, resolveConfig({entities: {energy_total: null}}), {}),
      OCTOBER,
      {hourly: {}, lastYear: {}, monthly: {}},
      DEPS,
    ),
  ).toBeNull();
});

test('the months’ used electricity adds solar and the battery and takes off what went back', () => {
  const sources = {
    ...SOURCES,
    imports: [{stat: 'in', cost: null, kind: 'sum' as const}],
    exports: [{stat: 'out', compensation: null}],
    solar: ['sun'],
    batteries: [{name: null, charge: ['bin'], discharge: ['bout'], soc: null, power: null}],
  };
  const row = (change: number): StatisticRow[] => [
    {start: Date.parse('2026-09-01T00:00:00Z'), end: Date.parse('2026-10-01T00:00:00Z'), change},
  ];
  const used = monthlyUsed(sources, {in: row(100), out: row(30), sun: row(50), bin: row(20), bout: row(15)}, FMT);
  expect(used.get('2026-09')).toBeCloseTo(100 - 30 + 50 - 20 + 15);
  // a row with no change, and a month only the export has, add nothing
  const august: StatisticRow = {start: Date.parse('2026-08-01T00:00:00Z'), end: Date.parse('2026-09-01T00:00:00Z')};
  const sparse = monthlyUsed(sources, {in: [august, ...row(10)], out: [{...august, change: 5}]}, FMT);
  expect([...sparse.keys()]).toEqual(['2026-09']);
});

test('a running month is compared with the same days last year, and never with twelve whole months', () => {
  const december: MonthPeriod = {kind: 'month', year: 2026, month: 12};
  const DEC = [Date.parse('2026-12-01T00:00:00Z'), Date.parse('2026-12-02T15:00:00Z')] as const;
  const DEC_LAST = [Date.parse('2025-12-01T00:00:00Z'), Date.parse('2025-12-02T15:00:00Z')] as const;
  const month = reviewMonth(
    SOURCES,
    december,
    {
      hourly: {'sensor.grid': power(...DEC, () => 2)},
      lastYear: {'sensor.grid': power(...DEC_LAST, () => 1)},
      monthly: MONTHLY,
    },
    DEPS,
  );
  expect(month?.window.sofar).toBe(true);
  expect(month?.compare.used).toMatchObject({against: 'last-year', direction: 'more'});
  expect(powerHeadline(month!, EN)).toBe('The house used 100% more electricity than the same days last year');
  expect(powerFigures(month!, EN)[0].ref).toBe('The same days of December 2025');
  const alone = reviewMonth(
    SOURCES,
    december,
    {hourly: {'sensor.grid': power(...DEC, () => 2)}, lastYear: {}, monthly: MONTHLY},
    DEPS,
  );
  expect(alone?.compare.used.against).toBeNull();
});

describe('the bar and the page', () => {
  test('the bar: Review, the period as its sub-line, the stepper named and Month chosen; a tab asks for a month or a year', () => {
    const previous = () => undefined;
    const asked: string[] = [];
    const bar = reviewBar({period: OCTOBER, previous, kind: k => asked.push(k)}, {...EN, now: NOW});
    expect(bar).toMatchObject({heading: 'Review', sub: 'October 2026', icon: 'calcheck', range: 'month'});
    expect(bar.ranges).toEqual([
      {range: 'month', label: 'Month'},
      {range: 'year', label: 'Year'},
    ]);
    bar.onRange?.('year');
    bar.onRange?.('day');
    expect(asked).toEqual(['year']);
    expect(bar.period).toMatchObject({label: 'October 2026', previousLabel: 'Previous month', nextLabel: 'Next month'});
    expect(bar.period?.previous).toBe(previous);
    expect(bar.period?.next).toBeUndefined();
  });

  test('a running month reads “1 to 2 December”, and in French “1er au 2 décembre”', () => {
    const december: MonthPeriod = {kind: 'month', year: 2026, month: 12};
    expect(reviewBar({period: december}, {...EN, now: NOW}).sub).toBe('1 to 2 December');
    expect(reviewBar({period: december}, {...FR, now: NOW}).sub).toBe('1er au 2 décembre');
    expect(reviewBar({period: OCTOBER}, {...FR, now: NOW}).heading).toBe('Bilan');
  });

  test('a year: “2026”, “Sep 2025 – Aug 2026”, “so far” while it runs, and the stepper by a year', () => {
    const calendar = reviewBar({period: {kind: 'year', startYear: 2025, startMonth: 1}}, {...EN, now: NOW});
    expect(calendar).toMatchObject({sub: '2025', range: 'year'});
    expect(calendar.period).toMatchObject({previousLabel: 'Previous year', nextLabel: 'Next year'});
    expect(reviewBar({period: {kind: 'year', startYear: 2025, startMonth: 9}}, {...EN, now: NOW}).sub).toBe(
      'Sep 2025 – Aug 2026',
    );
    expect(reviewBar({period: {kind: 'year', startYear: 2026, startMonth: 1}}, {...EN, now: NOW}).sub).toBe(
      '2026, so far',
    );
    expect(reviewBar({period: {kind: 'year', startYear: 2026, startMonth: 9}}, {...FR, now: NOW}).sub).toBe(
      'sept. 2026 – août 2027, jusqu’ici',
    );
  });

  test('the default page: the cover across the row, the summary under it, the electricity card, the costs, where it went and the rhythm', () => {
    expect(reviewLayout()).toEqual([
      {key: 'review:cover', size: 'row'},
      {key: 'review:summary', size: 'row'},
      {key: 'review:power', size: 'l'},
      {key: 'review:costs', size: 'w'},
      {key: 'review:devices', size: 'l'},
      {key: 'review:rhythm', size: 'w'},
      {key: 'review:weather', size: 'l'},
      {key: 'review:indoor', size: 'l'},
      {key: 'review:heat-pump', size: 'w'},
      {key: 'review:car', size: 'w'},
      {key: 'review:solar', size: 'w'},
      {key: 'review:battery', size: 'w'},
      {key: 'review:water', size: 's'},
      {key: 'review:gas', size: 'w'},
    ]);
    // the household's own figures after them, small
    expect(reviewLayout(2).slice(-2)).toEqual([
      {key: 'review:figure:0', size: 's'},
      {key: 'review:figure:1', size: 's'},
    ]);
  });
});

describe('a house on the energy dashboard', () => {
  const sources = {
    ...SOURCES,
    origin: 'energy-dashboard' as const,
    imports: [{stat: 'in', cost: 'in_cost', kind: 'sum' as const}],
    exports: [{stat: 'out', compensation: 'out_comp'}],
    solar: ['sun'],
    batteries: [{name: null, charge: ['bin'], discharge: ['bout'], soc: null, power: null}],
    uses: [{key: 'oven', name: 'Oven', stats: ['oven'], kind: 'sum' as const, parent: null}],
  };

  test('reads its meters by month, and its prices and uses with them by the hour', () => {
    const reads = monthReads(sources, OCTOBER, FMT, NOW);
    expect(reads.monthly.ids).toEqual(['in', 'out', 'sun', 'bin', 'bout']);
    expect(reads.hourly.ids).toEqual(['in', 'out', 'sun', 'bin', 'bout', 'in_cost', 'out_comp', 'oven']);
  });

  test('its sheet’s chart stacks the grid, solar and the battery, and draws what went back under the axis', () => {
    const meter = (kwh: (at: number) => number): StatisticRow[] => {
      let sum = 0;
      const rows: StatisticRow[] = [];
      for (let at = OCT_2026[0] - HOURS_BEFORE * HOUR; at < OCT_2026[1]; at += HOUR) {
        sum += kwh(at);
        rows.push({start: at, end: at + HOUR, sum});
      }
      return rows;
    };
    const noon = (at: number) => hourOfDay(at) === 12;
    const hourly: HourlyReply = {
      in: meter(() => 1),
      out: meter(at => (noon(at) ? 0.5 : 0)),
      sun: meter(at => (noon(at) ? 2 : 0)),
      bin: meter(() => 0),
      bout: meter(at => (hourOfDay(at) === 20 ? 1 : 0)),
    };
    const month = reviewMonth(sources, OCTOBER, {hourly, lastYear: {}, monthly: {}}, DEPS);
    if (!month) throw new Error('no month');
    const tokens = {grid: 'g', solar: 's', battery: 'b', returned: 'r', card: 'c'};
    const options = dailyOptions(month, {...EN, tokens, compact: false});
    expect(dailyFlows(month)).toEqual(['grid', 'solar', 'battery', 'returned']);
    const series = options.series as {name: string; data: number[]}[];
    expect(series.map(s => s.name)).toEqual(['From the grid', 'Solar used directly', 'From the battery', 'Returned']);
    expect(series.map(s => s.data[0])).toEqual([24, 1.5, 1, -0.5]);
    expect(options.colors).toEqual(['g', 's', 'b', 'r']);
    const tooltip = options.tooltip as {y: {formatter: (v: number) => string}};
    expect(tooltip.y.formatter(-0.5)).toBe('0.5 kWh');
    const yaxis = options.yaxis as {labels: {formatter: (v: number) => string}};
    expect(yaxis.labels.formatter(24)).toBe('24 kWh');
    // the panel's own house: the grid alone, no legend
    const panel = reviewMonth(SOURCES, OCTOBER, {hourly: HOURLY, lastYear: {}, monthly: {}}, DEPS);
    expect(dailyFlows(panel!)).toEqual(['grid']);
    expect(dailyOptions(panel!, {...EN, tokens, compact: true}).legend).toEqual({show: false});
  });
});
