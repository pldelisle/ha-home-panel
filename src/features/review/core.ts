// The Review's pure core in one import: the periods, the meter's hours, the comparisons, the degree days (spec 45, Review 3), the sources (Review 4), the energy (Review 5), the panels and batteries (Review 14), and the water, the gas and its split (Review 15).
// Pattern: a facade module (Gamma et al.) that the month's model and the tab's loader import from, so a pure module of the core is never imported from
// two places with two spellings; it re-exports and adds nothing.
// Must not: hold logic or state, or re-export anything but the pure core of this folder.
export {compare, MIN_MONTHS_FOR_AVERAGE, SAME_DEGREES, SAME_SHARE, type Comparison} from './compare.ts';
export {DEGREE_DAY_BASE, heatingDegreeDays} from './degree-days.ts';
export {addHours, hourlyDeltas, meanAsEnergy, total, type MeterHours} from './meter.ts';
export {
  addMonths,
  firstDay,
  lastCompleteMonth,
  monthKey,
  monthsOf,
  periodKey,
  periodWindow,
  sameLastYear,
  step,
  twelveBefore,
  yearOf,
  type PeriodWindow,
  type ReviewPeriod,
} from './period.ts';
export {
  countedUses,
  reviewSources,
  type ReviewSources,
  type ReviewUse,
  type SetupIssue,
  type SourceKind,
} from './sources.ts';
export {
  reviewEnergy,
  type EnergyInputs,
  type HourlyReply,
  type ReviewCost,
  type ReviewDay,
  type ReviewEnergy,
  type ReviewUseEnergy,
} from './energy.ts';
export {
  FULL_PERCENT,
  MIN_CHARGED_KWH,
  reviewStorage,
  storageIds,
  type BatteryPeriod,
  type ReviewStorage,
  type SolarPeriod,
} from './storage.ts';
export {
  gasUnitOf,
  reviewUtilities,
  utilityIds,
  WATER_CAP,
  waterUnitOf,
  type GasPeriod,
  type ReviewUtilities,
  type UtilityDay,
  type WaterPeriod,
} from './utilities.ts';
export {
  earlierBase,
  fitGas,
  gasSplit,
  MIN_R2,
  MIN_SPREAD,
  NO_HEATING_PER_DAY,
  type GasDay,
  type GasFit,
  type GasSplit,
} from './gas.ts';
