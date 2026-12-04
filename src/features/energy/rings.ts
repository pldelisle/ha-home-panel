// Energy rings' readings (spec 38, ADR 0063): today's kWh so far of heating, the water heater and the car, each with its goal, the house's own typical day of that use.
// Pattern: functional core (Bernhardt, Boundaries) over the daily rows Energy's history already derives and the core's typical day (spec 37, `src/core/typical.ts`): one definition of "typical" in the panel.
// The result is a closed type (a goal is typical, learning or none), so the element that draws it has no arithmetic and no missing-value branch. It runs where the history is derived, once per load.
// Must not: read the clock (today's key is passed in), call the cache, word anything (the model does), or know the DOM.
import {DAY_MS} from '../../core/figures.ts';
import {REFERENCE_DAYS, typicalDay} from '../../core/typical.ts';
import type {FlowIds} from '../../providers/power-history.ts';

/** The three uses a ring is drawn for, outermost first. */
export const RING_KEYS = ['heat', 'wh', 'ev'] as const;
export type RingKey = (typeof RING_KEYS)[number];

/** What a ring fills against: a typical day of so many kWh, not enough reference days yet, or a typical day of nothing. */
export type RingGoal =
  {kind: 'typical'; kwh: number} | {kind: 'learning'; days: number; needed: number} | {kind: 'none'};

/** One use's ring: today's kWh so far and its goal. */
export interface RingReading {
  key: RingKey;
  today: number;
  goal: RingGoal;
}

/** Heating and the water heater need this many reference days for a goal. */
export const MIN_RING_DAYS = 7;
/** The car needs this many charging days among the reference days. */
export const MIN_CHARGING_DAYS = 3;
/** A day the car charged: at least this many kWh. */
export const CHARGING_DAY_KWH = 0.5;
/** A typical day under this is no goal (heating in summer). */
export const NO_GOAL_KWH = 0.5;

/** What a reading needs of one of history.ts's daily rows (a `DailyRow`; history.ts imports this module, so the type is restated here). */
export type RingRow = {day: string} & Record<RingKey, number>;

/** The uses the house measures: a room's power sensor (the heating), the water heater's, the charger's. */
export const ringHas = (ids: FlowIds): Record<RingKey, boolean> => ({
  heat: ids.rooms.some(Boolean),
  wh: Boolean(ids.waterHeater),
  ev: Boolean(ids.ev),
});

/** The key of the day `days` calendar days before a `2026-11-21` key: the window is calendar days, so a day with no row shrinks it and never shifts it. */
const daysBefore = (key: string, days: number): string =>
  new Date(Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)) - days * DAY_MS)
    .toISOString()
    .slice(0, 10);

/** The goal of a list of reference values, with the fewest it takes. */
function goalOf(values: readonly number[], needed: number): RingGoal {
  const typical = typicalDay(values, needed);
  if (!typical) return {kind: 'learning', days: values.length, needed};
  return typical.median < NO_GOAL_KWH ? {kind: 'none'} : {kind: 'typical', kwh: typical.median};
}

/**
 * The readings of the uses the house has, heating, the water heater, then the car: today's row's value (0 with no row), and the goal over the thirty calendar days before today
 * (`REFERENCE_DAYS`; a day with no row is not one), at least `MIN_RING_DAYS`; the car's over its charging days only, at least `MIN_CHARGING_DAYS`.
 */
export function ringReadings(
  daily: readonly RingRow[],
  todayKey: string,
  has: Record<RingKey, boolean>,
): RingReading[] {
  const today = daily.find(row => row.day === todayKey);
  const since = daysBefore(todayKey, REFERENCE_DAYS);
  const reference = daily.filter(row => row.day >= since && row.day < todayKey);
  return RING_KEYS.filter(key => has[key]).map(key => {
    const values = reference.map(row => row[key]);
    const goal =
      key === 'ev'
        ? goalOf(
            values.filter(kwh => kwh >= CHARGING_DAY_KWH),
            MIN_CHARGING_DAYS,
          )
        : goalOf(values, MIN_RING_DAYS);
    return {key, today: today?.[key] ?? 0, goal};
  });
}
