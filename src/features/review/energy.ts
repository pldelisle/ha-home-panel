// reviewEnergy: a period's electricity from the hourly rows of the sources' statistics: what the house used, bought, sold, made and stored, day by day and
// hour of day, where it went and what it cost. Spec 45, Review 5.
// Pattern: a pure function over the recorder's rows into a plain document (Bernhardt, functional core), every hour read once through Review 3's meter:
// a glitch hour of a meter the month adds is skipped everywhere (energy and cost) and counted, a reset is read through. The panel's own house is read
// the way the Energy tab reads it (docs/design.md "One figure, one source").
// Must not: call Home Assistant, read the clock or the zone (the window and `dayParts` are passed in), word anything a person reads, or import another
// feature or the shell (ADR 0017).
import type {ReviewTariff} from '../../core/config.ts';
import type {StatisticRow} from '../../core/ha.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import {addHours, hourlyDeltas, meanAsEnergy, type MeterHours} from './meter.ts';
import type {PeriodWindow} from './period.ts';
import {reviewStorage, type ReviewStorage} from './storage.ts';
import {countedUses, type ReviewSources, type SourceKind} from './sources.ts';
import {reviewUtilities, type ReviewUtilities} from './utilities.ts';

/** The recorder's hourly rows of the sources' statistics, from a few hours before the window. */
export type HourlyReply = Readonly<Record<string, readonly StatisticRow[]>>;

/** A day of the period, in kWh: what came from the grid, from the panels straight in, from the battery, what went back, and what the house used; what the panels made and the battery took. */
export interface ReviewDay {
  day: string;
  grid: number;
  solarDirect: number;
  battery: number;
  solar: number;
  charged: number;
  returned: number;
  used: number;
  /** The day's energy cost with its fixed part; null without a price. */
  cost: number | null;
}

/** One use of the period: kWh, its share of what the house used, and what it cost. */
export interface ReviewUseEnergy {
  key: string;
  name: string | null;
  parent: string | null;
  kwh: number;
  share: number;
  cost: number | null;
}

/** What the period's energy cost: the electricity from the cost statistics, from `review.tariff`, or not known; the gas from its own cost statistic or price. */
export interface ReviewCost {
  bought: number | null;
  sold: number | null;
  fixed: number | null;
  /** The gas's cost; null without gas or without its price. */
  gas: number | null;
  /** The electricity's and the gas's. */
  total: number | null;
  /** The electricity's total over the kWh bought. */
  perKwh: number | null;
  source: 'statistics' | 'tariff' | null;
}

/** A peak hour: its start and its mean power. */
export interface Peak {
  at: number;
  kw: number;
}

/** The period's electricity block. Energies are kWh. */
export interface ReviewEnergy {
  used: number;
  imported: number;
  exported: number;
  solar: number | null;
  fromBattery: number | null;
  toBattery: number | null;
  /** The share of the use that did not come from the grid, when the house has solar or a battery. */
  selfSufficiency: number | null;
  /** The tenth percentile of the hourly use, in W: what the house draws when nothing runs. */
  baseLoadW: number | null;
  daily: ReviewDay[];
  /** The mean kW of each hour of the day, 0 to 23; null for an hour with no reading. */
  byHourOfDay: (number | null)[];
  busiestHour: number | null;
  peakImport: Peak | null;
  peakExport: Peak | null;
  uses: ReviewUseEnergy[];
  /** What the house used beyond the uses, never below zero. */
  rest: number;
  /** The uses add up to more than the house used (a device measured twice, a sensor that reads high). */
  overMeter: boolean;
  cost: ReviewCost;
  /** The hours a meter's step was above the cap, skipped. */
  glitches: number;
  resets: number;
  /** The first hour the grid's meter has, when it starts after the window does. */
  partialFrom: number | null;
  /** The solar panels and the batteries; null for a house with neither. */
  storage: ReviewStorage | null;
  /** The water and the gas the energy dashboard measures. */
  utilities: ReviewUtilities;
}

/** What `reviewEnergy` needs beside the rows. */
export interface EnergyInputs {
  sources: ReviewSources;
  window: PeriodWindow;
  reply: HourlyReply;
  /** `review.max_hour_kwh` and `review.tariff`. */
  config: {maxHourKwh: number; tariff: ReviewTariff | null};
  zone: Pick<Formatters, 'dayParts'>;
  /** The rows' length: an hour (a month's), or a day (a year's, from the recorder's daily rows, whose slots are the days' starts; the hour-of-day figures are then not known). */
  slot?: 'hour' | 'day';
}

/** A day's cap is a day of hours at the hour's cap (25 for the day the clocks go back). */
const DAY_HOURS = 25;

type Hours = Map<number, number>;

const sumOf = (values: Iterable<number>): number => {
  let sum = 0;
  for (const value of values) sum += value;
  return sum;
};

/** The tenth percentile, by the nearest rank. */
function tenthPercentile(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * 0.1) - 1)];
}

function peakOf(perHour: Hours): Peak | null {
  let peak: Peak | null = null;
  for (const [at, kw] of perHour) if (kw > 0 && (peak === null || kw > peak.kw)) peak = {at, kw};
  return peak;
}

/** The days of the month a day is in. */
function daysInMonth(day: string): number {
  const [year, month] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** How many months the days make, each month the share of its days the window has: 1 for a whole month, a share of one for a month that runs, 12 for a year. */
function monthsOf(days: readonly string[]): number {
  const counts = new Map<string, number>();
  for (const day of days) counts.set(day.slice(0, 7), (counts.get(day.slice(0, 7)) ?? 0) + 1);
  let months = 0;
  for (const [month, count] of counts) months += count / daysInMonth(`${month}-01`);
  return months;
}

/** The meter's readings: a sum's differences under the cap, or a power's means. */
class Reader {
  glitchHours = new Set<number>();
  glitches = 0;
  resets = 0;

  constructor(
    readonly reply: HourlyReply,
    readonly hours: readonly number[],
    readonly cap: number | null,
    readonly byRow = false,
  ) {}

  /** One statistic's hours; `shared` marks a meter whose glitch hours are skipped everywhere. */
  read(stat: string, kind: SourceKind, shared: boolean): Hours {
    const rows = this.reply[stat] ?? [];
    if (kind === 'mean-power') return meanAsEnergy(rows, this.hours, this.byRow);
    const meter: MeterHours = hourlyDeltas(rows, this.hours, this.cap);
    this.glitches += meter.glitches.length;
    this.resets += meter.resets;
    if (shared) for (const hour of meter.glitches) this.glitchHours.add(hour);
    return meter.perHour;
  }

  /** Several statistics added; null when there are none. */
  readAll(stats: readonly string[], kind: SourceKind, shared: boolean): Hours | null {
    return stats.length > 0 ? addHours(...stats.map(stat => this.read(stat, kind, shared))) : null;
  }
}

const without = (perHour: Hours | null, skipped: ReadonlySet<number>): Hours => {
  const out: Hours = new Map();
  if (perHour) for (const [hour, value] of perHour) if (!skipped.has(hour)) out.set(hour, value);
  return out;
};

/** The period's electricity: every hour of `window` read from `reply`, with the sources' kinds, priced by the cost statistics or the tariff. */
export function reviewEnergy({sources, window, reply, config, zone, slot = 'hour'}: EnergyInputs): ReviewEnergy {
  const {hours} = window;
  const daily = slot === 'day';
  const reader = new Reader(reply, hours, config.maxHourKwh * (daily ? DAY_HOURS : 1), daily);
  const importKind = (kind: SourceKind) =>
    sources.imports.filter(source => source.kind === kind).map(source => source.stat);
  const rawImport = addHours(
    reader.readAll(importKind('sum'), 'sum', true) ?? new Map(),
    reader.readAll(importKind('mean-power'), 'mean-power', true) ?? new Map(),
  );
  const rawExport = reader.readAll(
    sources.exports.map(source => source.stat),
    'sum',
    true,
  );
  const rawSolar = reader.readAll(sources.solar, 'sum', true);
  const batteries = sources.batteries.length > 0;
  const rawFrom = batteries
    ? reader.readAll(
        sources.batteries.flatMap(battery => battery.discharge),
        'sum',
        true,
      )
    : null;
  const rawTo = batteries
    ? reader.readAll(
        sources.batteries.flatMap(battery => battery.charge),
        'sum',
        true,
      )
    : null;

  const skipped = reader.glitchHours;
  const imported = without(rawImport, skipped);
  const exported = without(rawExport, skipped);
  const solar = without(rawSolar, skipped);
  const fromBattery = without(rawFrom, skipped);
  const toBattery = without(rawTo, skipped);

  // the hours the grid answered: an hour with no import reading is not an hour of use
  const used: Hours = new Map();
  for (const [hour, grid] of imported) {
    const value =
      grid -
      (exported.get(hour) ?? 0) +
      (solar.get(hour) ?? 0) +
      (fromBattery.get(hour) ?? 0) -
      (toBattery.get(hour) ?? 0);
    used.set(hour, Math.max(0, value));
  }

  const price = priceOf(sources, reader, imported, skipped, window, config.tariff, zone);
  const usedTotal = sumOf(used.values());
  const importedTotal = sumOf(imported.values());
  const hasStorage = sources.solar.length > 0 || batteries;

  const uses = sources.uses.map(use => {
    const perHour = without(reader.readAll(use.stats, use.kind, false), skipped);
    const kwh = sumOf(perHour.values());
    let cost: number | null = null;
    if (price.hourly) {
      cost = 0;
      for (const [hour, value] of perHour) cost += value * (price.hourly.get(hour) ?? 0);
    }
    return {key: use.key, name: use.name, parent: use.parent, kwh, share: usedTotal > 0 ? kwh / usedTotal : 0, cost};
  });
  const counted = new Set(countedUses(sources).map(use => use.key));
  const restRaw = usedTotal - sumOf(uses.filter(use => counted.has(use.key)).map(use => use.kwh));

  // each battery on its own, through a reader of its own (the shared one has counted their glitches once already)
  const solo = new Reader(reply, hours, reader.cap, daily);
  const perBattery = sources.batteries.map(battery => {
    const out = without(solo.readAll(battery.discharge, 'sum', false), skipped);
    const into = without(solo.readAll(battery.charge, 'sum', false), skipped);
    let value: number | null = null;
    const hourly = price.hourly;
    if (hourly) {
      // the cost statistics price only the hours the house bought in; an hour the battery covered on its own is worth the period's price of a kWh bought
      const average = importedTotal > 0 && price.cost.bought !== null ? price.cost.bought / importedTotal : 0;
      const at = (hour: number) => hourly.get(hour) ?? average;
      value = 0;
      for (const [hour, kwh] of out) value += kwh * at(hour);
      for (const [hour, kwh] of into) value -= kwh * at(hour);
    }
    return {charged: sumOf(into.values()), discharged: sumOf(out.values()), value};
  });
  const exportedTotal = sumOf(exported.values());
  const solarTotal = sources.solar.length > 0 ? sumOf(solar.values()) : null;

  const utilities = reviewUtilities({sources, reply, window, zone, slot});
  const gasCost = utilities.gas?.cost ?? null;
  const cost: ReviewCost =
    gasCost === null
      ? {...price.cost, gas: null}
      : {
          ...price.cost,
          gas: gasCost,
          total: (price.cost.total ?? 0) + gasCost,
          source: price.cost.source ?? 'statistics',
        };

  const firstImport = Math.min(...imported.keys());
  return {
    used: usedTotal,
    imported: importedTotal,
    exported: exportedTotal,
    solar: solarTotal,
    fromBattery: batteries ? sumOf(fromBattery.values()) : null,
    toBattery: batteries ? sumOf(toBattery.values()) : null,
    selfSufficiency:
      hasStorage && usedTotal > 0 ? Math.min(1, Math.max(0, (usedTotal - importedTotal) / usedTotal)) : null,
    daily: dailyOf(window, zone, {imported, exported, solar, fromBattery, toBattery, used}, price.daily),
    // a day's rows say nothing of an hour: no base load, no hours of the day, no peak hour
    ...(daily
      ? {
          baseLoadW: null,
          byHourOfDay: Array.from({length: 24}, () => null),
          busiestHour: null,
          peakImport: null,
          peakExport: null,
        }
      : {
          baseLoadW: ((p: number | null) => (p === null ? null : p * 1000))(tenthPercentile([...used.values()])),
          ...rhythmOf(used, zone),
          peakImport: peakOf(imported),
          peakExport: peakOf(exported),
        }),
    uses,
    rest: Math.max(0, restRaw),
    overMeter: restRaw < 0,
    cost,
    glitches: reader.glitches + (utilities.water?.glitches ?? 0),
    resets: reader.resets,
    partialFrom: imported.size > 0 && firstImport > window.start ? firstImport : null,
    storage: reviewStorage({
      sources,
      reply,
      window,
      zone,
      slot,
      energy: {solar: solarTotal, exported: exportedTotal},
      batteries: perBattery,
    }),
    utilities,
  };
}

interface Flows {
  imported: Hours;
  exported: Hours;
  solar: Hours;
  fromBattery: Hours;
  toBattery: Hours;
  used: Hours;
}

function dailyOf(
  window: PeriodWindow,
  zone: Pick<Formatters, 'dayParts'>,
  flows: Flows,
  dayCost: ReadonlyMap<string, number> | null,
): ReviewDay[] {
  const days = new Map<string, ReviewDay>(
    window.days.map(day => [
      day,
      {
        day,
        grid: 0,
        solarDirect: 0,
        battery: 0,
        solar: 0,
        charged: 0,
        returned: 0,
        used: 0,
        cost: dayCost ? (dayCost.get(day) ?? 0) : null,
      },
    ]),
  );
  for (const hour of window.hours) {
    const row = days.get(zone.dayParts(hour).day);
    if (!row) continue;
    const grid = flows.imported.get(hour) ?? 0;
    const battery = flows.fromBattery.get(hour) ?? 0;
    const used = flows.used.get(hour) ?? 0;
    row.grid += grid;
    row.battery += battery;
    row.solar += flows.solar.get(hour) ?? 0;
    row.charged += flows.toBattery.get(hour) ?? 0;
    row.returned += flows.exported.get(hour) ?? 0;
    row.used += used;
    if (flows.solar.size > 0) row.solarDirect += Math.max(0, used - grid - battery);
  }
  return [...days.values()];
}

function rhythmOf(used: Hours, zone: Pick<Formatters, 'dayParts'>): Pick<ReviewEnergy, 'byHourOfDay' | 'busiestHour'> {
  const sums = Array.from({length: 24}, () => 0);
  const counts = Array.from({length: 24}, () => 0);
  for (const [hour, kwh] of used) {
    const h = zone.dayParts(hour).h;
    sums[h] += kwh;
    counts[h]++;
  }
  const byHourOfDay = sums.map((sum, h) => (counts[h] > 0 ? sum / counts[h] : null));
  let busiestHour: number | null = null;
  let busiest = -Infinity;
  byHourOfDay.forEach((kw, h) => {
    if (kw !== null && kw > busiest) [busiest, busiestHour] = [kw, h];
  });
  return {byHourOfDay, busiestHour};
}

interface Price {
  cost: ReviewCost;
  /** The price of each hour, per kWh, for the uses' cost; null without a price. */
  hourly: Map<number, number> | null;
  /** Each day's cost, its fixed part included; null without a price. */
  daily: Map<string, number> | null;
}

const NO_PRICE: Price = {
  cost: {bought: null, sold: null, fixed: null, gas: null, total: null, perKwh: null, source: null},
  hourly: null,
  daily: null,
};

function priceOf(
  sources: ReviewSources,
  reader: Reader,
  imported: Hours,
  skipped: ReadonlySet<number>,
  window: PeriodWindow,
  tariff: ReviewTariff | null,
  zone: Pick<Formatters, 'dayParts'>,
): Price {
  const costStats = sources.imports.flatMap(source => source.cost ?? []);
  if (costStats.length > 0) return fromStatistics(sources, costStats, reader, imported, skipped, window, zone);
  if (tariff) return fromTariff(tariff, imported, window, zone);
  return NO_PRICE;
}

/** The cost statistics' own hours, with no cap (a price is not a meter), and the meter's glitch hours left out. */
function fromStatistics(
  sources: ReviewSources,
  costStats: readonly string[],
  reader: Reader,
  imported: Hours,
  skipped: ReadonlySet<number>,
  window: PeriodWindow,
  zone: Pick<Formatters, 'dayParts'>,
): Price {
  const uncapped = new Reader(reader.reply, window.hours, null, reader.byRow);
  const bought = without(uncapped.readAll(costStats, 'sum', false), skipped);
  const compensation = sources.exports.flatMap(source => source.compensation ?? []);
  const sold =
    compensation.length > 0 ? sumOf(without(uncapped.readAll(compensation, 'sum', false), skipped).values()) : null;
  const hourly = new Map<number, number>();
  const daily = new Map<string, number>();
  for (const [hour, cost] of bought) {
    const kwh = imported.get(hour) ?? 0;
    if (kwh > 0) hourly.set(hour, cost / kwh);
    const day = zone.dayParts(hour).day;
    daily.set(day, (daily.get(day) ?? 0) + cost);
  }
  const boughtTotal = sumOf(bought.values());
  const importedTotal = sumOf(imported.values());
  return {
    cost: {
      bought: boughtTotal,
      sold,
      fixed: null,
      gas: null,
      total: boughtTotal - (sold ?? 0),
      perKwh: importedTotal > 0 ? boughtTotal / importedTotal : null,
      source: 'statistics',
    },
    hourly,
    daily,
  };
}

/** The tariff, day by day: the first block at its price, the rest at the price, the fixed amounts; each month pays the share of the monthly fixed part its days are. */
function fromTariff(
  tariff: ReviewTariff,
  imported: Hours,
  window: PeriodWindow,
  zone: Pick<Formatters, 'dayParts'>,
): Price {
  const kwhOf = new Map<string, number>(window.days.map(day => [day, 0]));
  for (const [hour, kwh] of imported) {
    const day = zone.dayParts(hour).day;
    if (kwhOf.has(day)) kwhOf.set(day, (kwhOf.get(day) ?? 0) + kwh);
  }
  const monthShare = monthsOf(window.days);
  const monthlyPerDay = (tariff.fixedPerMonth * monthShare) / Math.max(1, window.days.length);
  const dayPrice = new Map<string, number>();
  const daily = new Map<string, number>();
  let bought = 0;
  for (const [day, kwh] of kwhOf) {
    const first = Math.min(kwh, tariff.firstKwhPerDay);
    const energy = first * tariff.firstPrice + (kwh - first) * tariff.price;
    bought += energy;
    dayPrice.set(day, kwh > 0 ? energy / kwh : tariff.price);
    daily.set(day, energy + tariff.fixedPerDay + monthlyPerDay);
  }
  const hourly = new Map<number, number>();
  for (const hour of window.hours) hourly.set(hour, dayPrice.get(zone.dayParts(hour).day) ?? tariff.price);
  const fixed = tariff.fixedPerDay * window.days.length + tariff.fixedPerMonth * monthShare;
  const importedTotal = sumOf(imported.values());
  return {
    cost: {
      bought,
      sold: null,
      fixed,
      gas: null,
      total: bought + fixed,
      perKwh: importedTotal > 0 ? (bought + fixed) / importedTotal : null,
      source: 'tariff',
    },
    hourly,
    daily,
  };
}
