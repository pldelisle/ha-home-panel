// todayBars, tierMeter, loadCostLine, alwaysOnTile, billTile: today's hours as stacked bars in the loads' colours, the line of the day's lower-price block under them, a load's cost today, and the words of the Always on and Bill estimate tiles.
// Pattern: pure view functions over the priced day (`price.ts`) and the inputs (Meszaros, the humble object's other half): `<hp-energy-item>` hands what they return to `<hp-chart-card>` and `<hp-device-tile>` and holds none of it, so what
// each says is a table test in Node (ADR 0005). The colours are the loads' tokens (`--c-heat`, `--c-wh`, `--c-ev`, `--c-rest`), the same the flow and the history's charts wear; nothing here is red or green (docs/energy-display-ideas-reddit-2026-12-02.md).
// Must not: import Lit or the DOM, read an entity (`readEnergy` did), read the clock (`now` is passed in), price anything (`price.ts` does), or word a string but through `deps.t` and the formatters.
import {money, power, whole, type Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {FlowRow} from '../../providers/power-history.ts';
import type {HydroQuebecInputs} from '../../providers/hydro-quebec.ts';
import type {StackedBar} from '../../ui/bar-layout.ts';
import type {ChartMeter} from '../../ui/chart-card.ts';
import {COLUMN} from './charts.ts';
import type {LoadId} from './dashboard.ts';
import type {AlwaysOn, PricedToday, TierToday} from './price.ts';

/** What the words are written with. */
export interface CostDeps {
  t: Translate;
  fmt: Formatters;
}

/** The parts of a bar, bottom up: the heating, the water heater, the car, the rest of the home, the order of the history's stacked charts. */
const PARTS = ['heat', 'wh', 'ev', 'rest'] as const;

/** Each part's colour, by its index in a bar. */
export const TODAY_BAR_COLORS: readonly string[] = PARTS.map(part => `var(--c-${part})`);

/** A day's 24 hours. */
export const DAY_SLOTS = 24;

/** Today's hours as stacked bars, the loads bottom up. */
export const todayBars = (hours: readonly FlowRow[]): StackedBar[] =>
  [...hours].sort((a, b) => a[0] - b[0]).map(row => ({parts: PARTS.map(part => row[COLUMN[part]])}));

/** The words under a day's bars: midnight, 6, noon, 18 and midnight again, spread from the first hour's left to the last one's right. */
export const hourAxis = (fmt: Pick<Formatters, 'hourOfDay'>): string[] =>
  [0, 6, 12, 18, 0].map(hour => fmt.hourOfDay(hour));

/** An amount of the tariff's currency, to the cent ("$4.12", "4,12 $"). */
export const cents = (n: number, {t, fmt}: CostDeps): string => t('energy.money', {amount: money(fmt, n, 'cents')});

/** An amount of the tariff's currency, whole ("$142"). */
export const dollars = (n: number, {t, fmt}: CostDeps): string =>
  t('energy.money', {amount: money(fmt, n, 'headline')});

/** A price per kWh in cents ("6.90"). */
const centsPerKwh = (price: number, fmt: Formatters): string => fmt.fixed(price * 100, 2);

/** A kWh figure the way the loads write it: one decimal under 100, whole above. */
const kwhOf = (kwh: number, fmt: Formatters): string => (kwh >= 100 ? whole(fmt, kwh) : fmt.fixed(kwh, 1));

/**
 * The line under today's bars: how much of the lower-price block today has used and the price now, or when it ran out and the price until midnight; the bar fills as the block is used.
 * Null for a tariff with one price.
 */
export function tierMeter(tier: TierToday | null, {t, fmt}: CostDeps): ChartMeter | null {
  if (!tier) return null;
  const first = whole(fmt, tier.firstKwh);
  const price = centsPerKwh(tier.priceNow, fmt);
  if (tier.crossedAt === null) {
    return {
      text: t('energy.tier.before', {used: fmt.fixed(tier.usedKwh, 1), first}),
      aside: t('energy.tier.beforeAside', {price}),
      fraction: tier.firstKwh > 0 ? tier.usedKwh / tier.firstKwh : 0,
    };
  }
  return {
    text: t('energy.tier.after', {first, time: fmt.time(tier.crossedAt)}),
    aside: t('energy.tier.afterAside', {price}),
    fraction: 1,
  };
}

/** A load's line under its figure: what it cost today and its kWh, or its kWh alone without a tariff; null before the history has loaded. */
export function loadCostLine(
  id: LoadId,
  priced: PricedToday | null,
  kwh: Record<LoadId, number> | null,
  deps: CostDeps,
): string | null {
  if (priced) {
    return deps.t('energy.load.costLine', {cost: cents(priced.loads[id], deps), kwh: kwhOf(priced.kwh[id], deps.fmt)});
  }
  return kwh ? deps.t('energy.load.kwhLine', {kwh: kwhOf(kwh[id], deps.fmt)}) : null;
}

/** Each load's kWh over today's hours, for a house with no tariff. */
export function kwhToday(hours: readonly FlowRow[]): Record<LoadId, number> {
  const sum = (id: LoadId) => hours.reduce((total, row) => total + row[COLUMN[id]], 0);
  return {wh: sum('wh'), ev: sum('ev'), heat: sum('heat'), rest: sum('rest')};
}

/** What a figure tile of Energy's own says. */
export interface FigureTile {
  name: string;
  kind: string;
  state: string;
  /** The grey line under the figure; empty for none. */
  line: string;
}

/** The Always on tile: the lowest overnight draw and what it costs over a year; "No night yet" before the history has a night with a reading. */
export function alwaysOnTile(always: AlwaysOn | null, deps: CostDeps): FigureTile {
  const {t, fmt} = deps;
  return {
    name: t('energy.alwaysOn.name'),
    kind: t('energy.alwaysOn.kind'),
    state: always ? power(fmt, always.kw * 1000) : t('energy.alwaysOn.none'),
    line: always?.perYear != null ? t('energy.alwaysOn.perYear', {cost: dollars(always.perYear, deps)}) : '',
  };
}

/** The Bill estimate tile: the period's bill as Hydro-Québec's integration projects it, and what the period has cost so far; null without a projected bill. */
export function billTile(hq: HydroQuebecInputs | null, deps: CostDeps): FigureTile | null {
  if (!hq || hq.projectedBill === null) return null;
  const {t} = deps;
  return {
    name: t('energy.bill.name'),
    kind: t('energy.bill.kind'),
    state: dollars(hq.projectedBill, deps),
    line: hq.billSoFar === null ? '' : t('energy.bill.soFar', {cost: cents(hq.billSoFar, deps)}),
  };
}
