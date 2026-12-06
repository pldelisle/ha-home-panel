// The Network rules: the named pure functions the model and the bar read, each with its own test (spec 27, "The rules and the model").
// Pattern: small pure functions over plain data at the language seam (ADR 0013; Bernhardt, functional core): inputs in, a number or a span out, the instant passed in; the words are the model's.
// `firmwareCount` is the number of firmware updates waiting; `uptimeSpan` cuts the time since a device came up into a unit and a whole count.
// Must not: import Lit, the DOM or the shell, read the clock (`now` is an argument), word a string, or read an entity (`readNetwork` does).
import {DAY_MS, HOUR_MS, MINUTE_MS} from '../../core/figures.ts';
import type {UnifiInputs} from '../../providers/unifi-network.ts';

/** The number of firmware updates waiting, the access points' counted too. An update that is installing is still waiting: Home Assistant keeps its entity `on` until it is done. */
export const firmwareCount = (unifi: UnifiInputs | null): number =>
  unifi ? unifi.updates.filter(update => update.available).length : 0;

/** How long a device has been up, as the unit the household reads it in and a whole count of it. */
export interface UptimeSpan {
  unit: 'days' | 'hours' | 'minutes';
  n: number;
}

/**
 * How long a device has been up at `now`: whole days from a day, whole hours from an hour, else whole minutes (a minute at least, so a device that has just come up does not read "0"); null when it has no known start
 * (the uptime sensor is a timestamp, which a device may lack). A start after `now` (the device's clock and the panel's differ) is a minute.
 */
export function uptimeSpan(upSince: number | null, now: number): UptimeSpan | null {
  if (upSince === null) return null;
  const span = Math.max(0, now - upSince);
  if (span >= DAY_MS) return {unit: 'days', n: Math.floor(span / DAY_MS)};
  if (span >= HOUR_MS) return {unit: 'hours', n: Math.floor(span / HOUR_MS)};
  return {unit: 'minutes', n: Math.max(1, Math.floor(span / MINUTE_MS))};
}
