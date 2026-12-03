// The solar panels' and the batteries' period (spec 45, Review 14): what the panels made and the share of it the house used, their highest power, and for each
// battery what it took and gave, its round trip, its cycles (the rises of its state of charge, a hundred points a cycle), the days it was full, its highest power
// each way and what it was worth. The energies and the worth come from the meters, read once by `reviewEnergy`; the rest from the state of charge and the power
// sensors, in the same reply (an hour's rows, or a year's days: a day's mean says nothing of the rises within it, so a year has no cycles).
// Pattern: a pure model over plain data (Bernhardt, functional core), as appliances.ts; a power sensor is read the way the energy dashboard reads it (`PowerRate`:
// one signed sensor, positive producing or discharging, flipped when `inverted`; or one per direction).
// Must not: import Lit or the DOM, read the clock, call Home Assistant, word anything a person reads, or import energy.ts (which imports this).
import type {PowerRate, StatisticRow} from '../../core/ha.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import type {PeriodWindow} from './period.ts';
import type {ReviewSources} from './sources.ts';

/** A state of charge at or above this is full. */
export const FULL_PERCENT = 99.5;
/** A round trip is only worded when the battery took at least this much, in kWh: less is a rounding of nothing. */
export const MIN_CHARGED_KWH = 0.5;

type Reply = Readonly<Record<string, readonly StatisticRow[]>>;

/** The panels' period. kWh, kW. */
export interface SolarPeriod {
  produced: number;
  /** The share of what they made that the house used rather than sent back, 0 to 1; null when they made nothing. */
  usedAtHome: number | null;
  /** The highest power of the period; null without a power sensor. */
  peakKw: number | null;
}

/** One battery's period. kWh, kW. */
export interface BatteryPeriod {
  name: string | null;
  charged: number;
  discharged: number;
  /** What it gave over what it took; null until more than `MIN_CHARGED_KWH` was taken. */
  efficiency: number | null;
  /** The rises of its state of charge, a hundred points a cycle; null without one, or for a year. */
  cycles: number | null;
  /** The days it was full at least once; null without a state of charge. */
  fullDays: number | null;
  peakChargeKw: number | null;
  peakDischargeKw: number | null;
  /** What it was worth: each hour's discharge less its charge, at the hour's price; null without a price. */
  value: number | null;
}

export interface ReviewStorage {
  solar: SolarPeriod | null;
  batteries: BatteryPeriod[];
}

/** What `reviewStorage` reads beside the reply. */
export interface StorageInputs {
  sources: Pick<ReviewSources, 'solar' | 'solarPower' | 'batteries'>;
  reply: Reply;
  window: Pick<PeriodWindow, 'start' | 'end'>;
  zone: Pick<Formatters, 'dayParts'>;
  slot: 'hour' | 'day';
  /** The period's solar and what went back to the grid, from `reviewEnergy`. */
  energy: {solar: number | null; exported: number};
  /** Each battery's meters (in `sources.batteries`' order) and worth, from `reviewEnergy`. */
  batteries: readonly {charged: number; discharged: number; value: number | null}[];
}

const known = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n);

const statsOf = (rate: PowerRate | null): string[] =>
  rate === null ? [] : rate.kind === 'signed' ? [rate.stat] : [rate.from, rate.to].filter((id): id is string => !!id);

/** The state-of-charge and power sensors a period reads beside its meters: their means, lows and highs. */
export function storageIds(sources: Pick<ReviewSources, 'solarPower' | 'batteries'>): string[] {
  return [
    ...sources.solarPower.flatMap(statsOf),
    ...sources.batteries.flatMap(battery => [...(battery.soc ? [battery.soc] : []), ...statsOf(battery.power)]),
  ].filter((id, i, all) => all.indexOf(id) === i);
}

const inside = (reply: Reply, id: string, window: StorageInputs['window']) =>
  (reply[id] ?? []).filter(row => row.start >= window.start && row.start < window.end);

const highest = (values: number[]): number | null => {
  const positive = values.filter(v => v > 0);
  return positive.length ? Math.max(...positive) : null;
};

/** The highest power each way: `out` producing or discharging, `into` charging; a signed sensor's lows are the other way. */
function peaksOf(rate: PowerRate | null, reply: Reply, window: StorageInputs['window']) {
  if (rate === null) return {out: null, into: null};
  if (rate.kind === 'split') {
    const max = (id: string | null) =>
      id
        ? highest(
            inside(reply, id, window).flatMap(row => (known(row.max) ? [row.max] : known(row.mean) ? [row.mean] : [])),
          )
        : null;
    return {out: max(rate.from), into: max(rate.to)};
  }
  const sign = rate.inverted ? -1 : 1;
  const rows = inside(reply, rate.stat, window);
  const ends = (row: StatisticRow) => [row.max, row.min, row.mean].filter(known).map(v => v * sign);
  return {
    out: highest(rows.flatMap(ends)),
    into: highest(rows.flatMap(ends).map(v => -v)),
  };
}

/** The rises of the hourly means, from the last one before the period. */
function cyclesOf(reply: Reply, soc: string, window: StorageInputs['window']): number | null {
  const rows = (reply[soc] ?? [])
    .filter(row => row.start < window.end && known(row.mean))
    .sort((a, b) => a.start - b.start);
  const before = rows.filter(row => row.start < window.start).at(-1);
  const during = rows.filter(row => row.start >= window.start);
  if (during.length === 0) return null;
  let last = before?.mean ?? during[0].mean!;
  let rise = 0;
  for (const row of during) {
    rise += Math.max(0, row.mean! - last);
    last = row.mean!;
  }
  return rise / 100;
}

function fullDaysOf(reply: Reply, soc: string, window: StorageInputs['window'], zone: StorageInputs['zone']) {
  const rows = inside(reply, soc, window);
  if (rows.length === 0) return null;
  const days = new Set<string>();
  for (const row of rows) {
    const top = known(row.max) ? row.max : row.mean;
    if (known(top) && top >= FULL_PERCENT) days.add(zone.dayParts(row.start).day);
  }
  return days.size;
}

/** The period's panels and batteries; null for a house with neither. */
export function reviewStorage({
  sources,
  reply,
  window,
  zone,
  slot,
  energy,
  batteries,
}: StorageInputs): ReviewStorage | null {
  if (sources.solar.length === 0 && sources.batteries.length === 0) return null;
  const produced = energy.solar ?? 0;
  const solarPeaks = sources.solarPower.map(rate => peaksOf(rate, reply, window).out).filter(known);
  return {
    solar:
      sources.solar.length > 0
        ? {
            produced,
            usedAtHome: produced > 0 ? Math.min(1, Math.max(0, (produced - energy.exported) / produced)) : null,
            peakKw: solarPeaks.length ? Math.max(...solarPeaks) : null,
          }
        : null,
    batteries: sources.batteries.map((battery, i) => {
      const {charged = 0, discharged = 0, value = null} = batteries[i] ?? {};
      const peaks = peaksOf(battery.power, reply, window);
      return {
        name: battery.name,
        charged,
        discharged,
        efficiency: charged > MIN_CHARGED_KWH ? discharged / charged : null,
        cycles: battery.soc && slot === 'hour' ? cyclesOf(reply, battery.soc, window) : null,
        fullDays: battery.soc ? fullDaysOf(reply, battery.soc, window, zone) : null,
        peakChargeKw: peaks.into,
        peakDischargeKw: peaks.out,
        value,
      };
    }),
  };
}
