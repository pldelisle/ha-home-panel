// pricedToday, alwaysOn: what today's energy cost, load by load, where the day's lower-price block stands, and the house's steady overnight draw, from the hourly flow Energy already loaded.
// Pattern: pure functions over the history's rows (Bernhardt, functional core), priced with the settings' tariff (`review.tariff`, spec 45) the way a two-block daily rate bills: the first `firstKwhPerDay` of the meter's
// kWh each day at `firstPrice`, the rest at `price`. Each hour is priced at the mean price of the meter's kWh in it (an hour that crosses the block is split), and a load's hour at that hour's price, so the loads add up to
// what the meter cost whenever the devices add up to the meter. The fixed amounts are not energy and are left out.
// Must not: import Lit or the DOM, read the clock or the zone (`now` and the formatters are passed in), ask the recorder for anything, word a string, or price a house without a tariff (null: the page says no cost).
import type {ReviewTariff} from '../../core/config.ts';
import {DAY_MS, HOUR_MS} from '../../core/figures.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import type {FlowGroup, FlowRow} from '../../providers/power-history.ts';

/** Where today's lower-price block stands. */
export interface TierToday {
  /** The block's size, in kWh a day. */
  firstKwh: number;
  /** How much of it today has used, in kWh (never more than the block). */
  usedKwh: number;
  /** When the meter used the block up, in epoch milliseconds (within the hour that crossed it); null while some of it is left. */
  crossedAt: number | null;
  /** What a kWh costs now: the block's price while some of it is left, the other price after. */
  priceNow: number;
}

/** What today's energy cost so far, in the tariff's currency. */
export interface PricedToday {
  /** What the meter's kWh cost, the fixed amounts left out. */
  total: number;
  /** What each load's kWh cost, each hour at that hour's price. */
  loads: Record<FlowGroup, number>;
  /** Each load's kWh today. */
  kwh: Record<FlowGroup, number>;
  /** The lower-price block; null for a tariff with one price. */
  tier: TierToday | null;
}

// the row's columns of each load: [t, ev, wh, heat, rest, total]
const COLUMN: Record<FlowGroup, 1 | 2 | 3 | 4> = {ev: 1, wh: 2, heat: 3, rest: 4};

/** Today's cost, its loads' and its block, from today's hours in order; null without a tariff. */
export function pricedToday(hours: readonly FlowRow[], tariff: ReviewTariff | null): PricedToday | null {
  if (!tariff) return null;
  const {price, firstPrice, firstKwhPerDay: first} = tariff;
  const loads: Record<FlowGroup, number> = {heat: 0, wh: 0, ev: 0, rest: 0};
  const kwh: Record<FlowGroup, number> = {heat: 0, wh: 0, ev: 0, rest: 0};
  let used = 0;
  let total = 0;
  let crossedAt: number | null = null;
  for (const row of [...hours].sort((a, b) => a[0] - b[0])) {
    const grid = row[5];
    const below = Math.max(0, Math.min(grid, first - used));
    const cost = below * firstPrice + (grid - below) * price;
    if (crossedAt === null && first > 0 && used + grid >= first && grid > 0) {
      crossedAt = row[0] + Math.round(((first - used) / grid) * HOUR_MS);
    }
    used += grid;
    total += cost;
    // an hour with no meter reading is priced at the price the next kWh would pay
    const perKwh = grid > 0 ? cost / grid : used < first ? firstPrice : price;
    for (const group of Object.keys(COLUMN) as FlowGroup[]) {
      kwh[group] += row[COLUMN[group]];
      loads[group] += row[COLUMN[group]] * perKwh;
    }
  }
  return {
    total,
    loads,
    kwh,
    tier:
      first > 0 && firstPrice !== price
        ? {firstKwh: first, usedKwh: Math.min(used, first), crossedAt, priceNow: used < first ? firstPrice : price}
        : null,
  };
}

/** The steady draw of the house: the lowest hour of the rest of the home overnight, and what that draw costs over a year. */
export interface AlwaysOn {
  /** In kW. */
  kw: number;
  /** A year of it at the tariff's price (the price past the block, which an always-on load pays at the margin); null without a tariff. */
  perYear: number | null;
}

/** The hours that count as overnight: from midnight to 5 a.m., when the house is asleep. */
const NIGHT_HOURS = new Set([0, 1, 2, 3, 4]);

/**
 * The lowest hour of the rest of the home (what the meter reads less the water heater, the charger and the heating) over the nights of the last week, so the heating's cycles do not count; null with no night that has a meter reading.
 * An hour whose meter reads nothing is no reading, and an hour whose devices add up to more than the meter (a rest of zero) is left out too: zero is the arithmetic's floor, not a draw.
 */
export function alwaysOn(
  flow: readonly FlowRow[],
  tariff: ReviewTariff | null,
  {fmt, now}: {fmt: Pick<Formatters, 'hourNow'>; now: number},
): AlwaysOn | null {
  const nights = flow.filter(
    ([t, , , , rest, grid]) =>
      t > now - 7 * DAY_MS && t <= now && grid > 0 && rest > 0 && NIGHT_HOURS.has(fmt.hourNow(t)),
  );
  if (!nights.length) return null;
  const kw = Math.min(...nights.map(row => row[4]));
  return {kw, perYear: tariff ? kw * 24 * 365 * tariff.price : null};
}
