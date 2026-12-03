// The gas split (spec 45, Review 15): how much of a period's gas heated the house and how much went to hot water and cooking. Each day's gas against its
// heating degree days is fitted by least squares, gas ≈ base + k × degree days: the base, a day's gas with no heating, is hot water and cooking, the rest
// heating. The fit is used only when it holds (k above zero, R² at least 0.5, degree days spread over at least 5, a base not below zero); else the mean daily
// gas of earlier months with no heating is the base; else the period cannot be split. `review.gas_use: hot_water_only` makes all of it hot water and cooking.
// The earlier months are the twelve before the period whose normal has under one degree day a day (`earlierBase`).
// Pattern: a pure function over plain numbers (Bernhardt, functional core); ordinary least squares on one variable, R² its coefficient of determination.
// Must not: read anything but its arguments, read the clock, convert units, or word anything a person reads.

/** A day's gas (in the meter's unit) and its heating degree days; null where the day has no figure. */
export interface GasDay {
  gas: number | null;
  degreeDays: number | null;
}

/** A fit holds from this R² up. */
export const MIN_R2 = 0.5;
/** The days' degree days must spread over at least this much for a fit to tell heating apart. */
export const MIN_SPREAD = 5;

export interface GasFit {
  /** A day's gas with no heating. */
  base: number;
  /** The gas of one more degree day. */
  k: number;
  r2: number;
  /** The highest day's degree days less the lowest's. */
  spread: number;
}

export interface GasSplit {
  method: 'fit' | 'earlier' | 'hot-water-only';
  heating: number;
  hotWater: number;
  /** A day's hot water and cooking; null for `hot-water-only`. */
  base: number | null;
  k: number | null;
  r2: number | null;
}

const known = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n);

/** The least-squares line of the days that have both figures; null under three of them or with no spread at all. */
export function fitGas(days: readonly GasDay[]): GasFit | null {
  const points = days.flatMap(d => (known(d.gas) && known(d.degreeDays) ? [{x: d.degreeDays, y: d.gas}] : []));
  if (points.length < 3) return null;
  const n = points.length;
  const mx = points.reduce((s, p) => s + p.x, 0) / n;
  const my = points.reduce((s, p) => s + p.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const {x, y} of points) {
    sxx += (x - mx) ** 2;
    sxy += (x - mx) * (y - my);
    syy += (y - my) ** 2;
  }
  if (sxx === 0) return null;
  const k = sxy / sxx;
  const xs = points.map(p => p.x);
  return {
    base: my - k * mx,
    k,
    // a flat gas line is all explained by its mean
    r2: syy === 0 ? 1 : (sxy * sxy) / (sxx * syy),
    spread: Math.max(...xs) - Math.min(...xs),
  };
}

/** What the split needs: the period's gas, its days, `review.gas_use` and the mean daily gas of earlier months with no heating (null without any). */
export interface GasSplitInputs {
  total: number;
  days: readonly GasDay[];
  hotWaterOnly: boolean;
  earlierBase: number | null;
}

/** The period's gas as heating and hot water with cooking; null when it cannot be told apart. */
export function gasSplit({total, days, hotWaterOnly, earlierBase}: GasSplitInputs): GasSplit | null {
  if (hotWaterOnly) return {method: 'hot-water-only', hotWater: total, heating: 0, base: null, k: null, r2: null};
  const metered = days.filter(d => known(d.gas)).length;
  const fit = fitGas(days);
  const of = (base: number) => {
    const hotWater = Math.min(total, base * metered);
    return {hotWater, heating: Math.max(0, total - hotWater)};
  };
  if (fit && fit.k > 0 && fit.r2 >= MIN_R2 && fit.spread >= MIN_SPREAD && fit.base >= 0)
    return {method: 'fit', ...of(fit.base), base: fit.base, k: fit.k, r2: fit.r2};
  if (known(earlierBase)) return {method: 'earlier', ...of(earlierBase), base: earlierBase, k: null, r2: null};
  return null;
}

/** A month whose normal has fewer degree days a day than this has no heating. */
export const NO_HEATING_PER_DAY = 1;

/** The days of a month. */
const daysOf = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate();

/**
 * The mean daily gas of the twelve months before `before` whose normal (`normals`, January first) has under `NO_HEATING_PER_DAY` degree days a day and that
 * the gas counted something in (`gasMonths`, by `2026-07`); null without one.
 */
export function earlierBase(
  gasMonths: Readonly<Record<string, number>>,
  normals: readonly {degreeDays: number | null}[] | undefined,
  before: {year: number; month: number},
): number | null {
  if (!normals || normals.length < 12) return null;
  let gas = 0;
  let days = 0;
  for (let back = 1; back <= 12; back++) {
    const index = before.year * 12 + before.month - 1 - back;
    const [year, month] = [Math.floor(index / 12), (index % 12) + 1];
    const value = gasMonths[`${year}-${String(month).padStart(2, '0')}`];
    const dd = normals[month - 1].degreeDays;
    const length = daysOf(year, month);
    if (!known(value) || value <= 0 || !known(dd) || dd / length >= NO_HEATING_PER_DAY) continue;
    gas += value;
    days += length;
  }
  return days > 0 ? gas / days : null;
}
