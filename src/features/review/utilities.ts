// The water's and the gas's period (spec 45, Review 15): what the energy dashboard's water and gas meters counted, in total and day by day, and what the gas
// cost. Water is read in litres, or in US gallons for a meter that counts in gallons or cubic feet, and an hour above 2000 L (500 gal) is a glitch; gas is
// read in its meter's unit (an energy unit arrives in kWh, the unit the API client asks energy in), with no cap. Its cost is its cost statistic's, else the
// energy dashboard's fixed price per unit times what it counted.
// Pattern: a pure model over the recorder's rows (Bernhardt, functional core), every hour read through Review 3's meter (`hourlyDeltas`) as energy.ts reads
// electricity: an hour's rows for a month, a day's for a year (the cap then a day of hours).
// Must not: call Home Assistant, read the clock or the zone (the window and `dayParts` are passed in), word anything a person reads, or import energy.ts (which imports this).
import type {StatisticRow} from '../../core/ha.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import {addHours, hourlyDeltas} from './meter.ts';
import type {PeriodWindow} from './period.ts';
import type {ReviewSources} from './sources.ts';

/** An hour of water above this is a glitch: litres, or US gallons. */
export const WATER_CAP = {L: 2000, gal: 500} as const;

/** Each water unit a meter may count in: what the Review shows it in and what one of it is there. */
const WATER_UNITS: Readonly<Record<string, {unit: 'L' | 'gal'; factor: number}>> = {
  L: {unit: 'L', factor: 1},
  mL: {unit: 'L', factor: 0.001},
  'm³': {unit: 'L', factor: 1000},
  gal: {unit: 'gal', factor: 1},
  'ft³': {unit: 'gal', factor: 7.48052},
  CCF: {unit: 'gal', factor: 748.052},
};

/** The energy units Home Assistant converts to the kWh the API client asks energy in. */
const ENERGY_UNITS = new Set(['Wh', 'kWh', 'MWh', 'GWh', 'MJ', 'GJ', 'cal', 'kcal', 'Mcal', 'Gcal']);

/** A day of the period and what the meters counted in it; null for a day with no reading. */
export interface UtilityDay {
  day: string;
  value: number | null;
}

export interface WaterPeriod {
  /** In `unit`. */
  total: number;
  unit: 'L' | 'gal';
  daily: UtilityDay[];
  /** The hours above the cap, skipped. */
  glitches: number;
}

export interface GasPeriod {
  /** In `unit`. */
  total: number;
  /** The meter's unit (`m³`, `ft³`, `CCF`, `kWh`…); null when its entity names none. */
  unit: string | null;
  daily: UtilityDay[];
  /** What it cost; null without a cost statistic or a price. */
  cost: number | null;
}

export interface ReviewUtilities {
  water: WaterPeriod | null;
  gas: GasPeriod | null;
}

/** What `reviewUtilities` reads. */
export interface UtilityInputs {
  sources: Pick<ReviewSources, 'water' | 'gas'>;
  reply: Readonly<Record<string, readonly StatisticRow[]>>;
  window: Pick<PeriodWindow, 'hours' | 'days'>;
  zone: Pick<Formatters, 'dayParts'>;
  /** The rows' length: an hour's (a month), or a day's (a year). */
  slot: 'hour' | 'day';
}

/** A day's cap is a day of hours at the hour's cap (25 for the day the clocks go back). */
const DAY_HOURS = 25;

/** The unit a water meter is shown in and what one of its own is there; an unknown unit is read as litres. */
export const waterUnitOf = (unit: string | null) => WATER_UNITS[unit ?? ''] ?? WATER_UNITS.L;

/** The unit a gas meter's rows arrive in. */
export const gasUnitOf = (unit: string | null): string | null => (unit && ENERGY_UNITS.has(unit) ? 'kWh' : unit);

const sumOf = (values: Iterable<number>): number => {
  let sum = 0;
  for (const value of values) sum += value;
  return sum;
};

function dailyOf(perHour: ReadonlyMap<number, number>, {window, zone}: Pick<UtilityInputs, 'window' | 'zone'>) {
  const days = new Map<string, number | null>(window.days.map(day => [day, null]));
  for (const [hour, value] of perHour) {
    const day = zone.dayParts(hour).day;
    if (days.has(day)) days.set(day, (days.get(day) ?? 0) + value);
  }
  return [...days].map(([day, value]): UtilityDay => ({day, value}));
}

function waterOf(inputs: UtilityInputs): WaterPeriod | null {
  const {sources, reply, window, slot} = inputs;
  if (sources.water.length === 0) return null;
  // the meters are added in the unit of the first; a second in the other system is converted through litres
  const unit = waterUnitOf(sources.water[0].unit).unit;
  let glitches = 0;
  const parts = sources.water.map(meter => {
    const own = waterUnitOf(meter.unit);
    const toShown = own.unit === unit ? own.factor : own.unit === 'L' ? own.factor / 3.78541 : own.factor * 3.78541;
    const cap = (WATER_CAP[own.unit] / own.factor) * (slot === 'day' ? DAY_HOURS : 1);
    const read = hourlyDeltas(reply[meter.stat] ?? [], window.hours, cap);
    glitches += read.glitches.length;
    return new Map([...read.perHour].map(([hour, value]) => [hour, value * toShown]));
  });
  const perHour = addHours(...parts);
  return {total: sumOf(perHour.values()), unit, daily: dailyOf(perHour, inputs), glitches};
}

function gasOf(inputs: UtilityInputs): GasPeriod | null {
  const {sources, reply, window} = inputs;
  if (sources.gas.length === 0) return null;
  const read = (stat: string) => hourlyDeltas(reply[stat] ?? [], window.hours, null).perHour;
  const meters = sources.gas.map(meter => ({meter, perHour: read(meter.stat)}));
  const perHour = addHours(...meters.map(m => m.perHour));
  const costs = meters.map(({meter, perHour: own}) =>
    meter.cost ? sumOf(read(meter.cost).values()) : meter.price !== null ? meter.price * sumOf(own.values()) : null,
  );
  return {
    total: sumOf(perHour.values()),
    unit: gasUnitOf(sources.gas[0].unit),
    daily: dailyOf(perHour, inputs),
    cost: costs.some(cost => cost !== null) ? sumOf(costs.map(cost => cost ?? 0)) : null,
  };
}

/** The statistics the water and the gas read: the meters and the gas's cost statistics. */
export const utilityIds = (sources: Pick<ReviewSources, 'water' | 'gas'>): string[] => [
  ...sources.water.map(meter => meter.stat),
  ...sources.gas.flatMap(meter => [meter.stat, ...(meter.cost ? [meter.cost] : [])]),
];

/** The period's water and gas; each null for a house without its meter. */
export const reviewUtilities = (inputs: UtilityInputs): ReviewUtilities => ({
  water: waterOf(inputs),
  gas: gasOf(inputs),
});
