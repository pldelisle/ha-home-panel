// todayBars, hourAxis, tierMeter, loadCostLine, alwaysOnTile and billTile: the words and shapes of today's bars, the lower-price block's line, a load's cost and the Always on and Bill estimate tiles, in English and French.
// The formatters are the test house's (Toronto); the priced day and the inputs are literals, so each line is checked as the household reads it.
import {describe, expect, test} from 'vitest';
import {
  TODAY_BAR_COLORS,
  alwaysOnTile,
  billTile,
  hourAxis,
  kwhToday,
  loadCostLine,
  tierMeter,
  todayBars,
} from '../../../../src/features/energy/cost-view.ts';
import type {PricedToday} from '../../../../src/features/energy/price.ts';
import type {HydroQuebecInputs} from '../../../../src/providers/hydro-quebec.ts';
import type {FlowRow} from '../../../../src/providers/power-history.ts';
import {depsOf, fullHouse, NOW} from '../media/support.ts';

const en = depsOf(fullHouse, 'en');
const fr = depsOf(fullHouse, 'fr');
const HOUR = 3_600_000;

const PRICED: PricedToday = {
  total: 4.12,
  loads: {heat: 2.5, wh: 0.4, ev: 1, rest: 0.22},
  kwh: {heat: 34.6, wh: 5.7, ev: 14.3, rest: 3.1},
  tier: {firstKwh: 40, usedKwh: 22.5, crossedAt: null, priceNow: 0.0691},
};

const HQ: HydroQuebecInputs = {
  balance: null,
  peakNow: false,
  peakUpcoming: false,
  balancePresent: false,
  balanceUpdated: null,
  peakReporting: false,
  projectedBill: 142.37,
  billSoFar: 61.08,
};

describe("today's bars", () => {
  test('stack the heating, the water heater, the car and the rest of the home bottom up, in their colours, the hours in order', () => {
    const rows: FlowRow[] = [
      [NOW, 3, 2, 1, 4, 10],
      [NOW - HOUR, 0, 0, 5, 1, 6],
    ];
    expect(todayBars(rows)).toEqual([{parts: [5, 0, 0, 1]}, {parts: [1, 2, 3, 4]}]);
    expect(TODAY_BAR_COLORS).toEqual(['var(--c-heat)', 'var(--c-wh)', 'var(--c-ev)', 'var(--c-rest)']);
  });

  test("the axis is the day's midnight, 6, noon, 18 and midnight again", () => {
    expect(hourAxis(en.fmt)).toEqual(['12 am', '6 am', '12 pm', '6 pm', '12 am']);
    expect(hourAxis(fr.fmt)).toEqual(['0 h', '6 h', '12 h', '18 h', '0 h']);
  });
});

describe('the lower-price block', () => {
  test('while some is left: how much of it today used and the price now, the bar filled to its share', () => {
    expect(tierMeter(PRICED.tier, en)).toEqual({
      text: '22.5 of 40 kWh at the lower price today',
      aside: '6.91 ¢/kWh now',
      fraction: 22.5 / 40,
    });
    expect(tierMeter(PRICED.tier, fr)?.text).toBe("22,5 sur 40 kWh au prix bas aujourd'hui");
  });

  test('once used up: when it ran out and the price until midnight, the bar full', () => {
    const tier = {firstKwh: 40, usedKwh: 40, crossedAt: NOW - 2 * HOUR, priceNow: 0.1057};
    expect(tierMeter(tier, en)).toEqual({
      text: 'Lower-price 40 kWh used up at 12:00 pm',
      aside: '10.57 ¢/kWh until midnight',
      fraction: 1,
    });
    expect(tierMeter(tier, fr)?.aside).toBe("10,57 ¢/kWh jusqu'à minuit");
  });

  test('a tariff with one price has no line', () => {
    expect(tierMeter(null, en)).toBeNull();
  });
});

describe("a load's line", () => {
  test("what it cost today and its kWh, in the house's language", () => {
    expect(loadCostLine('heat', PRICED, null, en)).toBe('$2.50 today · 34.6 kWh');
    expect(loadCostLine('heat', PRICED, null, fr)).toBe("2,50 $ aujourd'hui · 34,6 kWh");
  });

  test('without a tariff its kWh alone, and nothing before the history has loaded', () => {
    const rows: FlowRow[] = [
      [NOW, 1.5, 0, 0, 0.5, 2],
      [NOW - HOUR, 2, 0, 0, 0, 2],
    ];
    expect(kwhToday(rows)).toEqual({wh: 0, ev: 3.5, heat: 0, rest: 0.5});
    expect(loadCostLine('ev', null, kwhToday(rows), en)).toBe('3.5 kWh today');
    expect(loadCostLine('ev', null, null, en)).toBeNull();
  });
});

describe('Always on', () => {
  test('the lowest overnight draw, and what a year of it costs', () => {
    expect(alwaysOnTile({kw: 0.31, perYear: 271.56}, en)).toEqual({
      name: 'Always on',
      kind: 'Lowest overnight draw',
      state: '310\u00a0W',
      line: 'About $272 a year',
    });
    expect(alwaysOnTile({kw: 0.31, perYear: 271.56}, fr).line).toBe('Environ 272 $ par année');
  });

  test('no yearly cost without a tariff, and "No night yet" before one is read', () => {
    expect(alwaysOnTile({kw: 0.31, perYear: null}, en).line).toBe('');
    expect(alwaysOnTile(null, en)).toMatchObject({state: 'No night yet', line: ''});
  });
});

describe('Bill estimate', () => {
  test("Hydro-Québec's projected bill, and what the period cost so far", () => {
    expect(billTile(HQ, en)).toEqual({
      name: 'Bill estimate',
      kind: 'This billing period',
      state: '$142',
      line: '$61.08 so far',
    });
    expect(billTile(HQ, fr)).toMatchObject({state: '142 $', line: '61,08 $ à ce jour'});
  });

  test('no tile without a projection, and no line without the bill so far', () => {
    expect(billTile(null, en)).toBeNull();
    expect(billTile({...HQ, projectedBill: null}, en)).toBeNull();
    expect(billTile({...HQ, billSoFar: null}, en)?.line).toBe('');
  });
});
