// Heating degree days: how far each day's mean outside temperature fell below the base, added up; a month's sum says how much heating its weather called for.
// Pattern: a pure function (CONTEXT.md, Degree day). The base is 18 °C, or 65 °F for a house in °F, unweighted (spec 45, "Out of Scope": no weighting, no other base).
// Must not: read anything but its arguments, or convert units (the day means are in the unit named).

export const DEGREE_DAY_BASE = {'°C': 18, '°F': 65} as const;

/** The month's heating degree days, and how many days had no mean (left out, not counted as zero). */
export function heatingDegreeDays(
  dailyMeans: readonly (number | null)[],
  unit: '°C' | '°F',
): {degreeDays: number; missing: number} {
  const base = DEGREE_DAY_BASE[unit];
  let degreeDays = 0;
  let missing = 0;
  for (const mean of dailyMeans) {
    if (mean === null || !Number.isFinite(mean)) missing++;
    else degreeDays += Math.max(0, base - mean);
  }
  return {degreeDays, missing};
}
