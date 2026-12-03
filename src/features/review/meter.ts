// What a meter counted in each hour of a window, from the recorder's hourly rows: the sums' differences, with the resets read through and the glitches set aside.
// Pattern: pure functions over the recorder's rows (`StatisticRow`, ADR 0028's shape), like src/providers/power-history.ts. Spec 45, Review 3 and
// design.md "One figure, one source": the Review and the Energy tab read a meter the same way.
// Must not: call Home Assistant, read the clock, or decide what a glitch is worth (the cap is passed in).
import {HOUR_MS} from '../../core/figures.ts';
import type {StatisticRow} from '../../core/ha.ts';

/** A meter's hours: kWh (or the meter's unit) per hour start, the hours set aside as glitches, and how many times the meter started again from near zero. */
export interface MeterHours {
  perHour: Map<number, number>;
  glitches: number[];
  resets: number;
}

/**
 * The meter's count in each hour of `hours`, from hourly rows of its `sum` that start up to a few hours before the window (the row before the first hour
 * gives the first hour its starting point). An hour whose sum went down is a reset (a meter that restarts, a charger's session counter): it counts as
 * nothing and the next hour counts from the new sum. An hour whose count is above `cap` is a glitch: it is set aside and listed. An hour with no row, or
 * with no row before it, has no entry.
 */
export function hourlyDeltas(rows: readonly StatisticRow[], hours: readonly number[], cap: number | null): MeterHours {
  const wanted = new Set(hours);
  const perHour = new Map<number, number>();
  const glitches: number[] = [];
  let resets = 0;
  let previous: number | null = null;
  const sorted = [...rows].sort((a, b) => a.start - b.start);
  for (const row of sorted) {
    const sum = row.sum;
    if (sum === null || sum === undefined || !Number.isFinite(sum)) continue;
    if (previous !== null && wanted.has(row.start)) {
      const count = sum - previous;
      if (count < 0) resets++;
      else if (cap !== null && count > cap) glitches.push(row.start);
      else perHour.set(row.start, count);
    }
    previous = sum;
  }
  return {perHour, glitches, resets};
}

/**
 * A power sensor's hourly means read as energy per hour: the recorder answers power in kW (the API client asks for it), so a mean of 1.2 kW over an hour is
 * 1.2 kWh; with `byRow`, a longer row (a day's) is its mean times its hours. For the uses the panel's own config measures by power (a room's heating, the water heater, the charger).
 */
export function meanAsEnergy(
  rows: readonly StatisticRow[],
  hours: readonly number[],
  byRow = false,
): Map<number, number> {
  const wanted = new Set(hours);
  const perHour = new Map<number, number>();
  for (const row of rows) {
    const mean = row.mean;
    // a longer row (a day's) is its mean over each of its hours
    const length = byRow ? (row.end - row.start) / HOUR_MS : 1;
    if (wanted.has(row.start) && mean !== null && mean !== undefined && Number.isFinite(mean))
      perHour.set(row.start, Math.max(0, mean) * length);
  }
  return perHour;
}

/** The sum of `perHour` over `hours`; an hour with no entry adds nothing. */
export const total = (perHour: ReadonlyMap<number, number>, hours: readonly number[]): number =>
  hours.reduce((sum, hour) => sum + (perHour.get(hour) ?? 0), 0);

/** Several meters' hours added together (two import tariffs, a battery's two charge statistics). */
export function addHours(...parts: readonly ReadonlyMap<number, number>[]): Map<number, number> {
  const out = new Map<number, number>();
  for (const part of parts) for (const [hour, count] of part) out.set(hour, (out.get(hour) ?? 0) + count);
  return out;
}
