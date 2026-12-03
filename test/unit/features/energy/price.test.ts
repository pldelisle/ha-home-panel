// pricedToday and alwaysOn: today's cost by load under a two-block daily rate (the first kWh of the day at the lower price, the rest at the other), where the block stands, and the house's lowest overnight draw.
// The hours are literal flow rows `[t, ev, wh, heat, rest, total]`; the tariff is a Rate D shape with round numbers so each sum can be checked by hand; the zone is UTC through a literal `hourNow`.
import {describe, expect, test} from 'vitest';
import type {ReviewTariff} from '../../../../src/core/config.ts';
import {alwaysOn, pricedToday} from '../../../../src/features/energy/price.ts';
import type {FlowRow} from '../../../../src/providers/power-history.ts';

const HOUR = 3_600_000;
const MIDNIGHT = Date.parse('2026-11-07T00:00:00Z');
const TWO_BLOCKS: ReviewTariff = {price: 0.1, firstKwhPerDay: 40, firstPrice: 0.07, fixedPerDay: 0.5, fixedPerMonth: 0};
const ONE_PRICE: ReviewTariff = {...TWO_BLOCKS, firstKwhPerDay: 0, firstPrice: 0.1};

const row = (hour: number, loads: Partial<Record<'ev' | 'wh' | 'heat' | 'rest', number>>, grid?: number): FlowRow => {
  const {ev = 0, wh = 0, heat = 0, rest = 0} = loads;
  return [MIDNIGHT + hour * HOUR, ev, wh, heat, rest, grid ?? ev + wh + heat + rest];
};

describe('pricedToday', () => {
  test('is null without a tariff: the page says no cost', () => {
    expect(pricedToday([row(0, {rest: 1})], null)).toBeNull();
  });

  test('prices the first block at the lower price, splits the hour that crosses it, and says when it ran out', () => {
    const priced = pricedToday([row(0, {rest: 20}), row(1, {heat: 30})], TWO_BLOCKS)!;
    // 20 kWh at 0.07, then 20 at 0.07 and 10 at 0.10; the fixed amounts are left out
    expect(priced.total).toBeCloseTo(1.4 + 2.4);
    expect(priced.loads.rest).toBeCloseTo(1.4);
    expect(priced.loads.heat).toBeCloseTo(2.4);
    expect(priced.kwh).toEqual({heat: 30, wh: 0, ev: 0, rest: 20});
    // the block's last 20 kWh of the 30 the second hour used: two thirds into it
    expect(priced.tier).toEqual({firstKwh: 40, usedKwh: 40, crossedAt: MIDNIGHT + HOUR + 40 * 60_000, priceNow: 0.1});
  });

  test('the loads of an hour share its mean price, so they add up to the meter when the devices do', () => {
    const priced = pricedToday([row(0, {rest: 30}), row(1, {ev: 15, rest: 5})], TWO_BLOCKS)!;
    const loads = Object.values(priced.loads).reduce((sum, cost) => sum + cost, 0);
    expect(loads).toBeCloseTo(priced.total);
    // the second hour: 10 kWh at 0.07 and 10 at 0.10, a mean of 0.085
    expect(priced.loads.ev).toBeCloseTo(15 * 0.085);
  });

  test('while some of the block is left, it says how much and the lower price is the price now', () => {
    const priced = pricedToday([row(0, {wh: 4.5}), row(1, {rest: 1})], TWO_BLOCKS)!;
    expect(priced.tier).toEqual({firstKwh: 40, usedKwh: 5.5, crossedAt: null, priceNow: 0.07});
  });

  test('takes the hours in any order', () => {
    const inOrder = pricedToday([row(0, {rest: 30}), row(1, {heat: 30})], TWO_BLOCKS)!;
    const reversed = pricedToday([row(1, {heat: 30}), row(0, {rest: 30})], TWO_BLOCKS)!;
    expect(reversed).toEqual(inOrder);
  });

  test('an hour with no meter reading prices its loads at what the next kWh would pay', () => {
    const priced = pricedToday([row(0, {rest: 2}, 0)], TWO_BLOCKS)!;
    expect(priced.total).toBe(0);
    expect(priced.loads.rest).toBeCloseTo(2 * 0.07);
  });

  test('a tariff with one price has no block', () => {
    const priced = pricedToday([row(0, {rest: 50})], ONE_PRICE)!;
    expect(priced.total).toBeCloseTo(5);
    expect(priced.tier).toBeNull();
  });
});

describe('alwaysOn', () => {
  const fmt = {hourNow: (t: number) => new Date(t).getUTCHours()};
  const now = MIDNIGHT + 14 * HOUR;

  test("is the lowest rest of the home over the last week's nights, and a year of it at the price past the block", () => {
    const flow = [
      row(1, {rest: 0.4, heat: 2}),
      row(2 - 24, {rest: 0.3}),
      // a day hour is not a night, however low
      row(12, {rest: 0.1}),
      // a rest of zero is the arithmetic's floor, and an hour the meter read nothing is no reading
      row(3, {rest: 0, heat: 3}),
      row(4, {rest: 0.05}, 0),
      // more than a week ago
      row(2 - 8 * 24, {rest: 0.2}),
    ];
    const always = alwaysOn(flow, TWO_BLOCKS, {fmt, now})!;
    expect(always.kw).toBeCloseTo(0.3);
    expect(always.perYear).toBeCloseTo(0.3 * 24 * 365 * 0.1);
  });

  test('has no yearly cost without a tariff, and is null with no night read yet', () => {
    expect(alwaysOn([row(1, {rest: 0.4})], null, {fmt, now})).toEqual({kw: 0.4, perYear: null});
    expect(alwaysOn([row(12, {rest: 0.4})], TWO_BLOCKS, {fmt, now})).toBeNull();
  });
});
