// The Costs card and Where it went (spec 45, Review 8): the month's cost against last year, the price of a kWh and where the prices come from; the top uses with everything else adding to 100 %, the over-meter case worded
// once, the sheet's uses ranked with a device's children under it; the cover's cost or its one "no prices" note; the two sheets' charts. An invented house on the panel's own config with a tariff, in UTC; the ids are invented.
import {describe, expect, test} from 'vitest';
import {resolveConfig} from '../../../src/core/config.ts';
import type {StatisticRow} from '../../../src/core/ha.ts';
import {createFormatters} from '../../../src/core/i18n/format.ts';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import {costOptions, usesOptions, type ReviewTokens} from '../../../src/features/review/charts.ts';
import {reviewSources, type HourlyReply} from '../../../src/features/review/core.ts';
import {
  costsFigures,
  costsHeadline,
  costsSheetFigures,
  costsSource,
  hasCost,
} from '../../../src/features/review/costs.ts';
import {reviewLayout} from '../../../src/features/review/dashboard.ts';
import {HOURS_BEFORE, reviewMonth, type MonthPeriod, type ReviewMonth} from '../../../src/features/review/model.ts';
import {useBars, useRows, whereView, wholeShares} from '../../../src/features/review/uses.ts';
import {cash, coverFigures} from '../../../src/features/review/words.ts';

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
const TOKENS: ReviewTokens = {
  grid: '#111',
  solar: '#222',
  battery: '#333',
  returned: '#444',
  card: '#fff',
  accent: '#555',
};

const ENTITIES = {grid_power: 'sensor.grid', water_heater_power: 'sensor.tank', ev_charger_power: 'sensor.plug'};
const PRICED = resolveConfig({entities: ENTITIES, review: {tariff: {price: 0.1, fixed_per_day: 0.5}}});
const UNPRICED = resolveConfig({entities: ENTITIES});
const hourOfDay = (at: number) => new Date(at).getUTCHours();

function power(from: number, to: number, kw: (at: number) => number): StatisticRow[] {
  const rows: StatisticRow[] = [];
  for (let at = from - HOURS_BEFORE * HOUR; at < to; at += HOUR) rows.push({start: at, end: at + HOUR, mean: kw(at)});
  return rows;
}
const OCT_2026 = [Date.parse('2026-10-01T00:00:00Z'), Date.parse('2026-11-01T00:00:00Z')] as const;
const OCT_2025 = [Date.parse('2025-10-01T00:00:00Z'), Date.parse('2025-11-01T00:00:00Z')] as const;

// October 2026: the grid 1.1 kW (818.4 kWh), the water heater 0.3 kW (223.2 kWh), the car 1 kW from midnight to 1 (31 kWh); October 2025: the grid 1 kW (744 kWh), the water heater 0.25 kW (186 kWh)
const month = (config = PRICED, tank = 0.3): ReviewMonth => {
  const sources = reviewSources(null, config, {});
  const hourly: HourlyReply = {
    'sensor.grid': power(...OCT_2026, () => 1.1),
    'sensor.tank': power(...OCT_2026, () => tank),
    'sensor.plug': power(...OCT_2026, at => (hourOfDay(at) === 0 ? 1 : 0)),
  };
  const lastYear: HourlyReply = {
    'sensor.grid': power(...OCT_2025, () => 1),
    'sensor.tank': power(...OCT_2025, () => 0.25),
    'sensor.plug': power(...OCT_2025, () => 0),
  };
  const built = reviewMonth(sources, OCTOBER, {hourly, lastYear, monthly: {}}, {config, zone: FMT, now: NOW});
  if (!built) throw new Error('no month');
  return built;
};

describe('the Costs card', () => {
  const october = month();

  test('the month’s cost against last year’s, in the house’s currency', () => {
    expect(hasCost(october)).toBe(true);
    // 818.4 kWh at 10¢ and 31 days at 50¢ is $97.34; last year 744 kWh and the same fixed part, $89.90
    expect(october.energy.cost.total).toBeCloseTo(97.34);
    expect(costsHeadline(october, EN)).toBe('Energy cost $97, $7 more than October last year');
    expect(costsHeadline(october, FR)).toBe('L’énergie a coûté 97 $, 7 $ de plus qu’en octobre l’an dernier');
    expect(costsHeadline(october, {...EN, currency: 'EUR'})).toBe(
      'Energy cost 97 EUR, 7 EUR more than October last year',
    );
    expect(costsSource(october, EN)).toBe('From the tariff in the settings');
  });

  test('the card’s figures: the total with its change, the price of a kWh and the cost per day', () => {
    const figures = costsFigures(october, EN);
    expect(figures.map(f => [f.key, f.label, f.value, f.delta])).toEqual([
      ['total', 'Total', '$97', '+8%'],
      ['perKwh', 'Per kWh', '$0.12', '≈'],
      ['perDay', 'Per day', '$3.14', '+8%'],
    ]);
    expect(figures[0]?.spoken).toBe('Total, $97, 8% more than October last year');
  });

  test('the sheet adds what was bought and the fixed costs', () => {
    expect(costsSheetFigures(october, EN).map(f => [f.key, f.value])).toEqual([
      ['bought', '$81.84'],
      ['fixed', '$15.50'],
      ['total', '$97'],
      ['perKwh', '$0.12'],
      ['perDay', '$3.14'],
    ]);
  });

  test('a month that earned is worded as earned, and not compared', () => {
    const earned: ReviewMonth = {...october, energy: {...october.energy, cost: {...october.energy.cost, total: -20}}};
    expect(costsHeadline(earned, EN)).toBe('The house earned $20');
    expect(costsFigures(earned, EN)[0]).toMatchObject({label: 'Earned', value: '$20', delta: ''});
    expect(coverFigures(earned, EN)[1]?.text).toBe('$20 earned');
  });

  test('a house with no price has no cost, and the cover says so once', () => {
    const unpriced = month(UNPRICED);
    expect(hasCost(unpriced)).toBe(false);
    expect(costsHeadline(unpriced, EN)).toBe('The month has no price');
    expect(costsFigures(unpriced, EN)).toEqual([]);
    expect(costsSheetFigures(unpriced, EN)).toEqual([]);
    expect(costsSource(unpriced, EN)).toBe('');
    expect(coverFigures(unpriced, EN).map(chip => chip.text)).toEqual([
      '818 kWh used',
      'No prices: add a tariff in the settings',
    ]);
    expect(coverFigures(october, FR)[1]?.text).toBe('97 $ d’énergie');
  });

  test('the chart: a bar a day, its amounts in the currency', () => {
    const options = costOptions(october, {...EN, tokens: TOKENS, compact: false});
    const data = (options.series as {data: number[]}[])[0]?.data ?? [];
    expect(data).toHaveLength(31);
    expect(data[0]).toBeCloseTo(3.14);
    expect(options.colors).toEqual(['#555']);
    const y = options.yaxis as {labels: {formatter: (v: number) => string}};
    expect(y.labels.formatter(3)).toBe('$3');
    const tip = options.tooltip as {y: {formatter: (v: number) => string}};
    expect(tip.y.formatter(3.14)).toBe('$3.14');
  });

  test('the meter’s first month: nothing to compare, nothing sold, the days that have no price drawn at zero', () => {
    const first: ReviewMonth = {
      ...october,
      lastYear: null,
      energy: {...october.energy, cost: {...october.energy.cost, sold: 0, fixed: null}},
    };
    expect(costsHeadline(first, EN)).toBe('Energy cost $97');
    const heated: ReviewMonth = {...first, energy: {...first.energy, cost: {...first.energy.cost, gas: 12.5}}};
    expect(costsSheetFigures(heated, EN).find(f => f.key === 'gas')).toMatchObject({label: 'Gas', value: '$12.50'});
    expect(costsSheetFigures(first, EN).map(f => [f.key, f.refValue, f.delta])).toEqual([
      ['bought', '', ''],
      ['total', '', ''],
      ['perKwh', '', ''],
      ['perDay', '', ''],
    ]);
    const blank: ReviewMonth = {
      ...first,
      energy: {...first.energy, daily: first.energy.daily.map(row => ({...row, cost: null}))},
    };
    const options = costOptions(blank, {...EN, tokens: TOKENS, compact: true});
    expect((options.series as {data: number[]}[])[0]?.data[0]).toBe(0);
    expect((options.stroke as {width: number}).width).toBe(1);
  });

  test('money: dollars and a house with no currency read $, another currency is named', () => {
    expect(cash(1234.5, 'headline', EN)).toBe('$1,235');
    expect(cash(2.5, 'cents', {...FR, currency: 'CAD'})).toBe('2,50 $');
    expect(cash(2.5, 'cents', {...EN, currency: 'EUR'})).toBe('2.50 EUR');
  });
});

describe('Where it went', () => {
  const october = month();

  test('the top uses and everything else, their shares adding to 100 %', () => {
    const view = whereView(october, EN);
    expect(view.headline).toBe('Water heater used the most, 27% of the house');
    expect(view.bars.map(bar => [bar.name, bar.kwh, bar.share])).toEqual([
      ['Water heater', '223 kWh', '27%'],
      ['Car charging', '31.0 kWh', '4%'],
    ]);
    expect(view.rest).toMatchObject({name: 'Everything else', kwh: '564 kWh', share: '69%'});
    expect([...view.bars, view.rest!].reduce((sum, bar) => sum + bar.pct, 0)).toBe(100);
    expect(view.rest?.width).toBe(1);
    expect(view.overMeter).toBe(false);
    expect(whereView(october, FR).bars[0]?.spoken).toBe('Chauffe-eau : 223 kWh, 27 %');
  });

  test('the devices reporting more than the meter: no rest, and the note once', () => {
    const over = month(PRICED, 2);
    const view = whereView(over, EN);
    expect(view.overMeter).toBe(true);
    expect(view.rest).toBeNull();
    expect(useRows(over, EN).some(row => row.key === 'rest')).toBe(false);
    expect(useBars(over, EN).names).toEqual(['Water heater', 'Car charging']);
  });

  test('a month with no use measured says so', () => {
    const none: ReviewMonth = {...october, energy: {...october.energy, uses: []}};
    expect(whereView(none, EN)).toMatchObject({headline: 'No device was measured this month', bars: [], rest: null});
  });

  test('more than five uses: the sixth goes with everything else, and the shares still add to 100 %', () => {
    const use = (key: string, kwh: number) => ({key, name: key, parent: null, kwh, share: kwh / 818.4, cost: null});
    const many: ReviewMonth = {
      ...october,
      energy: {
        ...october.energy,
        uses: [use('a', 200), use('b', 150), use('c', 100), use('d', 80), use('e', 60), use('f', 40)],
        rest: 188.4,
      },
    };
    const view = whereView(many, EN);
    expect(view.bars.map(bar => bar.key)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(view.rest?.kwh).toBe('228 kWh');
    expect([...view.bars, view.rest!].reduce((sum, bar) => sum + bar.pct, 0)).toBe(100);
  });

  test('the sheet ranks every use, a device’s children under it, each with its share, cost and change', () => {
    const child = {key: 'jets', name: 'Jets', parent: 'sensor.tub', kwh: 40, share: 0.05, cost: 4};
    const tub = {key: 'sensor.tub', name: 'Hot tub', parent: null, kwh: 300, share: 0.37, cost: 30};
    const lone = {key: 'lone', name: 'Lone', parent: 'gone', kwh: 5, share: 0.01, cost: null};
    const ranked: ReviewMonth = {
      ...october,
      energy: {...october.energy, uses: [...october.energy.uses, child, tub, lone]},
    };
    const rows = useRows(ranked, EN);
    expect(rows.map(row => [row.name, row.depth])).toEqual([
      ['Hot tub', 0],
      ['Jets', 1],
      ['Water heater', 0],
      ['Car charging', 0],
      ['Lone', 0],
      ['Everything else', 0],
    ]);
    const tank = rows.find(row => row.key === 'wh');
    expect(tank).toMatchObject({kwh: '223 kWh', share: '27%', delta: '+20%', direction: 'more'});
    expect(tank?.cost).toBe('$22.32');
    expect(tank?.spoken).toBe('Water heater, 223 kWh, 27%, 20% more than October last year');
    expect(rows.find(row => row.key === 'ev')?.delta).toBe('');
  });

  test('the chart: the uses and everything else as horizontal bars', () => {
    const options = usesOptions(october, {...EN, tokens: TOKENS, compact: true});
    expect((options.plotOptions as {bar: {horizontal: boolean}}).bar.horizontal).toBe(true);
    expect((options.xaxis as {categories: string[]}).categories).toEqual([
      'Water heater',
      'Car charging',
      'Everything else',
    ]);
    expect((options.series as {data: number[]}[])[0]?.data).toEqual([223.2, 31, 564.2]);
    const axis = options.xaxis as {labels: {formatter: (v: string) => string}};
    expect(axis.labels.formatter('200')).toBe('200');
    expect((options.tooltip as {y: {formatter: (v: number) => string}}).y.formatter(31)).toBe('31.0 kWh');
  });

  test('a month that used nothing: no widths, no shares; a use that used nothing last year is not compared', () => {
    const idle: ReviewMonth = {
      ...october,
      energy: {...october.energy, used: 0, rest: 0, uses: october.energy.uses.map(use => ({...use, kwh: 0, share: 0}))},
      lastYear: october.lastYear && {...october.lastYear, uses: october.lastYear.uses.map(use => ({...use, kwh: 0}))},
    };
    const view = whereView(idle, EN);
    expect(view.bars).toEqual([]);
    const rows = useRows(idle, EN);
    expect(rows.map(row => [row.share, row.delta])).toEqual([
      ['0%', ''],
      ['0%', ''],
      ['0%', ''],
    ]);
    const options = usesOptions(october, {...EN, tokens: TOKENS, compact: false});
    expect((options.xaxis as {tickAmount: number}).tickAmount).toBe(5);
    expect((options.stroke as {width: number}).width).toBe(2);
  });

  test('whole shares round by the largest remainder', () => {
    expect(wholeShares([1, 1, 1], 3)).toEqual([34, 33, 33]);
    expect(wholeShares([1, 2], 0)).toEqual([0, 0]);
  });
});

test('the default layout holds the costs and where it went after the electricity card', () => {
  expect(reviewLayout().map(item => [item.key, item.size])).toEqual([
    ['review:cover', 'row'],
    ['review:summary', 'row'],
    ['review:power', 'l'],
    ['review:costs', 'w'],
    ['review:devices', 'l'],
    ['review:rhythm', 'w'],
    ['review:weather', 'l'],
    ['review:indoor', 'l'],
    ['review:heat-pump', 'w'],
    ['review:car', 'w'],
    ['review:solar', 'w'],
    ['review:battery', 'w'],
    ['review:water', 's'],
    ['review:gas', 'w'],
  ]);
});
