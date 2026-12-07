// energyBar, energyLayout and the item keys: what Energy is as a dashboard (spec 44, ADR 0047): the header bar's properties and the default items of the page, from the house's inputs.
// Pattern: pure functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), the shape Climate's `dashboard.ts` set: `<subject>Bar(inputs, deps): HeaderBarView`, `<subject>Layout(inputs): LayoutItem[]` and the keys
// the item kinds (`kinds.ts`) are named by; every word goes through `deps.t`, so the page's order and its chips are a table test in Node.
// The page is the "Right now" hero (the home's power, the house's picture), Hilo's tile, the Today tile of the energy rings (spec 38) for a house that measures heating, its water heater or its car, today's chart card, the card that draws where the power goes, a figure tile for each load the house has (the water heater, the car's charger,
// the room heating, the rest of the home), Always on and Bill estimate; a house with no meter and no load has none of them, one with no Hilo has no Grid tile, one with no projected bill no Bill estimate.
// Must not: import Lit or the DOM, read an entity (`readEnergy` does), read the clock, word a string but through `deps.t`, or know the shell: a feature never imports it (ADR 0017).
import {fixedOr, power, type Formatters} from '../../core/i18n/format.ts';
import type {MessageKey} from '../../core/i18n/en.ts';
import type {Item, Size} from '../../core/layout.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {HiloTier} from '../../providers/hilo.ts';
import type {Chip} from '../../ui/card-parts.ts';
import type {HeaderBarView} from '../../ui/feature.ts';
import {RANGES} from '../../ui/ranges.ts';
import type {EnergyRange} from './charts.ts';
import type {EnergyInputs} from './inputs.ts';
import {RING_KEYS} from './rings.ts';

/** The keys of the items that are one of a kind: the "Right now" hero, Hilo's tile, today's chart card and the card that draws where the power goes. */
export const NOW_KEY = 'energy:now';
export const GRID_KEY = 'energy:grid';
export const TODAY_KEY = 'energy:today';
export const FLOW_KEY = 'energy:flow';
/** The Today tile: the energy rings of heating, the water heater and the car against their typical day (spec 38). */
export const RINGS_KEY = 'energy:rings';
/** The Always on tile (the house's lowest overnight draw) and the Bill estimate tile (Hydro-Québec's projected bill). */
export const ALWAYS_KEY = 'energy:alwayson';
export const BILL_KEY = 'energy:bill';

/** The loads, in the order the page draws their figure tiles: each is the key `energy:load:<id>`, and the use it is in the history's columns. */
export const LOADS = ['wh', 'ev', 'heat', 'rest'] as const;
export type LoadId = (typeof LOADS)[number];

export const LOAD_PREFIX = 'energy:load:';
export const loadKey = (id: LoadId): string => `${LOAD_PREFIX}${id}`;
/** The load a key names, or undefined for a key that names none. */
export const loadOf = (key: string): LoadId | undefined => LOADS.find(id => loadKey(id) === key);

/** The tier's short word in a chip: "low rate", the same words the pane's sub-line reads. */
const TIER_SHORT: Record<HiloTier, MessageKey> = {
  low: 'energy.rate.low',
  medium: 'energy.rate.medium',
  challenge: 'energy.rate.challenge',
  current: 'energy.rate.current',
  unknown: 'energy.rate.unknown',
};

/** What a range is in a sub-line or a sentence ("since midnight", "last 7 days"): the kit's words for the four it has (Now is the kit's Day, the last 24 hours the card draws), Energy's own for Today. */
export const PERIOD_WORDS: Record<EnergyRange, MessageKey> = {
  now: RANGES.day.labelKey,
  today: 'energy.period.today',
  week: RANGES.week.labelKey,
  month: RANGES.month.labelKey,
  year: RANGES.year.labelKey,
};

/** What the bar's chips are worded with. */
export interface EnergyBarDeps {
  t: Translate;
  fmt: Formatters;
}

/** Whether the house has this load: the water heater's sensors, the charger, a thermostat with its room, or the meter the rest is what is left of (whatever it reads: a meter that reads nothing for a while keeps its tile, which says so). */
export function hasLoad(inputs: EnergyInputs, id: LoadId): boolean {
  switch (id) {
    case 'wh':
      return inputs.water.present;
    case 'ev':
      return inputs.wallbox.present || inputs.power.ev !== null;
    case 'heat':
      return inputs.power.rooms.length > 0;
    case 'rest':
      return inputs.metered;
  }
}

/** The house has something to say about its power: a meter (whatever it reads) or any load. A house with neither has no hero, no chart and no flow. */
export const hasPower = (inputs: EnergyInputs): boolean => inputs.metered || LOADS.some(id => hasLoad(inputs, id));

/** The house measures one of the uses a ring is drawn for (a room's power, the water heater's, the charger's): it has the Today tile. */
export const hasRings = (inputs: EnergyInputs): boolean => RING_KEYS.some(key => inputs.rings[key]);

/** The house has a bill to show: Hydro-Québec's integration projects the period's bill. */
export const hasBill = (inputs: EnergyInputs): boolean => (inputs.hydroQuebec?.projectedBill ?? null) !== null;

/** Hilo's rate in cents per kilowatt hour as the page writes it, null while the rate sensor reads nothing. */
export const centsOf = (fmt: Pick<Formatters, 'fixed'>, rate: number | null): string | null =>
  fixedOr(fmt, rate === null ? null : rate * 100, 2);

/**
 * The bar of the page: the Energy badge and name and the chips "3.2 kW" (the grid's power now, left out while the meter reads nothing) and "7.32 ¢/kWh · low rate" (Hilo's rate, left out for a house with no Hilo or no reading of it).
 * The page has no range of its own in the bar: the chart card has its chips, and the sheets their tabs.
 */
export function energyBar(inputs: EnergyInputs, {t, fmt}: EnergyBarDeps): HeaderBarView {
  const {grid} = inputs.power;
  const rate = inputs.hiloPresent ? centsOf(fmt, inputs.hilo.current) : null;
  const chips: Chip[] = [
    ...(grid === null ? [] : [{icon: 'bolt' as const, text: power(fmt, grid * 1000)}]),
    ...(rate === null
      ? []
      : [{icon: 'clock' as const, text: t('energy.chip.rate', {rate, tier: t(TIER_SHORT[inputs.hilo.tier])})}]),
  ];
  return {icon: 'bolt', color: 'var(--c-grid)', heading: t('energy.title'), chips};
}

const item = (key: string, size: Size): Item => ({key, size});

/**
 * The items of the page with nothing saved, the same for a phone, a tablet and a wide screen (a `w` and an `l` are the phone's full width): the "Right now" hero (`l`), Hilo's tile (`w`) when the house has Hilo, the Today tile of the rings (`w`)
 * when it measures one of their uses, today's chart card (`l`),
 * the card of where the power goes (`l`), a figure tile (`s`) for each load the house has, the Always on tile (`s`) for a house with a meter and the Bill estimate tile (`s`) for one whose Hydro-Québec projects its bill.
 * An empty house has none of them.
 */
export function energyLayout(inputs: EnergyInputs): Item[] {
  const house = hasPower(inputs);
  return [
    ...(house ? [item(NOW_KEY, 'l')] : []),
    ...(inputs.hiloPresent ? [item(GRID_KEY, 'w')] : []),
    ...(hasRings(inputs) ? [item(RINGS_KEY, 'w')] : []),
    ...(house ? [item(TODAY_KEY, 'l'), item(FLOW_KEY, 'l')] : []),
    ...LOADS.filter(id => hasLoad(inputs, id)).map(id => item(loadKey(id), 's')),
    ...(inputs.metered ? [item(ALWAYS_KEY, 's')] : []),
    ...(hasBill(inputs) ? [item(BILL_KEY, 's')] : []),
  ];
}
