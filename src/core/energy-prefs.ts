// readEnergyPrefs: Home Assistant's energy dashboard settings (`energy/get_prefs`) read into the panel's own `EnergySources`, the one shape the Review reads.
// Pattern: tolerant reader (Fowler) at the anti-corruption layer (Evans, Domain-Driven Design), table-driven by source type: each kind of source has one
// reader, and an unknown kind or field is skipped. The shapes are Home Assistant's: the grid as `flow_from`/`flow_to` lists (before 2026) or with its
// statistics on the source itself, a battery's totals or its four per-direction statistics (2026.12), and a power sensor as `stat_rate` or under
// `power_config` (signed, inverted, or one per direction). Spec 45, Review 2.
// Must not: throw, call Home Assistant, touch the DOM or a global, or keep a field the panel does not read.
import type {EnergySources, MeterSource, PowerRate} from './ha.ts';

type Wire = Readonly<Record<string, unknown>>;

const isWire = (value: unknown): value is Wire => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === 'string' && value.length > 0 ? value : null);
const amount = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const records = (value: unknown): Wire[] => (Array.isArray(value) ? value.filter(isWire) : []);
const texts = (wire: Wire, keys: readonly string[]): string[] => keys.flatMap(key => text(wire[key]) ?? []);

/** Nothing configured: what a house without an energy dashboard reads as. */
export const NO_ENERGY_SOURCES: EnergySources = {
  grid: {imports: [], exports: [], power: []},
  solar: [],
  batteries: [],
  water: [],
  gas: [],
  devices: [],
};

/**
 * A source's power sensor(s), or null. With one sensor per direction, that pair. With an inverted sensor, Home Assistant keeps the house's own sensor in
 * `power_config.stat_rate_inverted` and puts a derived, already inverted one in `stat_rate`: the house's own is read (its history is longer) and marked
 * inverted, so the reader of its rows flips it once.
 */
export function powerRate(source: Wire): PowerRate | null {
  const config = isWire(source.power_config) ? source.power_config : {};
  const [from, to] = [text(config.stat_rate_from), text(config.stat_rate_to)];
  if (from !== null || to !== null) return {kind: 'split', from, to};
  const own = text(config.stat_rate_inverted);
  if (own !== null) return {kind: 'signed', stat: own, inverted: true};
  const stat = text(config.stat_rate) ?? text(source.stat_rate);
  return stat === null ? null : {kind: 'signed', stat, inverted: false};
}

/** Which statistics a battery charges and discharges through: its two totals when it has them, else its per-direction ones (any may be missing). */
export function batteryStats(source: Wire): {charge: string[]; discharge: string[]} {
  const totals = text(source.stat_energy_from) !== null;
  return totals
    ? {charge: texts(source, ['stat_energy_to']), discharge: texts(source, ['stat_energy_from'])}
    : {
        charge: texts(source, ['stat_energy_from_grid', 'stat_energy_from_solar']),
        discharge: texts(source, ['stat_energy_to_home', 'stat_energy_to_grid']),
      };
}

/** The keys a priced flow keeps its statistic, cost and prices under, and the suffix of the cost statistic Home Assistant derives when only a price is set. */
interface PricedKeys {
  stat: string;
  cost: string;
  priceEntity: string;
  priceNumber: string;
  derived: string;
}
const IMPORT: PricedKeys = {
  stat: 'stat_energy_from',
  cost: 'stat_cost',
  priceEntity: 'entity_energy_price',
  priceNumber: 'number_energy_price',
  derived: 'cost',
};
const EXPORT: PricedKeys = {
  stat: 'stat_energy_to',
  cost: 'stat_compensation',
  priceEntity: 'entity_energy_price_export',
  priceNumber: 'number_energy_price_export',
  derived: 'compensation',
};

/** A metered flow, or null without its statistic. Its cost is its own cost statistic, else the one Home Assistant derives (`<stat>_cost`) when a price is set. */
function priced(flow: Wire, keys: PricedKeys): MeterSource | null {
  const stat = text(flow[keys.stat]);
  if (stat === null) return null;
  const price = amount(flow[keys.priceNumber]);
  const hasPrice = price !== null || text(flow[keys.priceEntity]) !== null;
  return {stat, cost: text(flow[keys.cost]) ?? (hasPrice ? `${stat}_${keys.derived}` : null), price};
}

type Mutable = {-readonly [K in keyof EnergySources]: EnergySources[K]};

/** One reader per kind of source; each adds what it finds to the settings being built. */
const READERS: Readonly<Record<string, (source: Wire, into: Mutable) => void>> = {
  grid(source, into) {
    const rate = powerRate(source);
    if (rate) into.grid.power.push(rate);
    const sides: [unknown, PricedKeys, MeterSource[]][] = [
      [source.flow_from, IMPORT, into.grid.imports],
      [source.flow_to, EXPORT, into.grid.exports],
    ];
    for (const [flows, keys, target] of sides) {
      // a list of flows is the older format; without one, the statistics sit on the source itself
      const read = (Array.isArray(flows) ? records(flows) : [source]).map(flow => priced(flow, keys));
      target.push(...read.filter((m): m is MeterSource => m !== null));
    }
  },
  solar(source, into) {
    const stat = text(source.stat_energy_from);
    if (stat !== null) into.solar.push({stat, name: text(source.name), power: powerRate(source)});
  },
  battery(source, into) {
    const {charge, discharge} = batteryStats(source);
    // a battery that never discharges gives nothing back to the house, so the Review has nothing to say of it
    if (discharge.length > 0)
      into.batteries.push({
        name: text(source.name),
        charge,
        discharge,
        soc: text(source.stat_soc),
        power: powerRate(source),
      });
  },
  gas(source, into) {
    const meter = priced(source, IMPORT);
    if (meter) into.gas.push(meter);
  },
  water(source, into) {
    const meter = priced(source, IMPORT);
    if (meter) into.water.push(meter);
  },
};

/** The energy dashboard's settings as the panel reads them; anything that is not a settings object reads as nothing configured. */
export function readEnergyPrefs(wire: unknown): EnergySources {
  if (!isWire(wire)) return NO_ENERGY_SOURCES;
  const into: Mutable = {
    grid: {imports: [], exports: [], power: []},
    solar: [],
    batteries: [],
    water: [],
    gas: [],
    devices: [],
  };
  for (const source of records(wire.energy_sources)) {
    const reader =
      typeof source.type === 'string' && Object.hasOwn(READERS, source.type) ? READERS[source.type] : undefined;
    reader?.(source, into);
  }
  into.devices = records(wire.device_consumption).flatMap(device => {
    const stat = text(device.stat_consumption);
    return stat === null ? [] : [{stat, name: text(device.name), parent: text(device.included_in_stat)}];
  });
  return into;
}
