// The Network rules: the named pure functions the model and the bar read, each with its own test (spec 27, "The rules and the model").
// Pattern: small pure functions over plain data at the language seam (ADR 0013; Bernhardt, functional core): inputs in, a number, a span or a list out, the instant passed in; the words are the model's. A named function for each rule, tested at known inputs
// (spec 27, user story 41; Fowler, Refactoring, "Extract Function"), with a table of what each domain says online in place of a branch for each, so adding a rule is one function and one test.
// `firmwareCount` is the number of firmware updates waiting; `uptimeSpan` cuts the time since a device came up into a unit and a whole count; `adminHints` is what an admin is told to turn on in Home Assistant when a device
// has no port sensors or the gateway no latency sensors; `watchList` is the devices the config names, each online or not, with its wired link speed when known.
// Must not: import Lit, the DOM or the shell, read the clock (`now` is an argument), word a string, or read an entity (`readNetwork` does) of a domain it does not name: a watched id of any other domain is unknown, not guessed at.
import {DAY_MS, HOUR_MS, MINUTE_MS} from '../../core/figures.ts';
import type {HassEntities, Registries} from '../../core/hass.ts';
import type {Names} from '../../core/i18n/names.ts';
import {nameOwner} from '../../core/registry.ts';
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

/**
 * What an admin may turn on in Home Assistant: `ports` for a gateway or a switch that has no port sensors, `latency` for the gateway when the house has no line latency sensor. Home Assistant lists only the enabled
 * entities, so a sensor that is off and one that is absent look the same: the words say "turn on ... if you want", never that something is disabled. Nobody else is told anything: a household member cannot turn a sensor on.
 */
export interface AdminHint {
  hint: 'ports' | 'latency';
  /** The device registry id of the device the hint is about. */
  device: string;
}

export function adminHints(unifi: UnifiInputs | null, user: {isAdmin: boolean}): AdminHint[] {
  if (!unifi || !user.isAdmin) return [];
  const equipment = unifi.devices.filter(device => device.kind !== 'ap');
  const gateway = unifi.devices.find(device => device.kind === 'gateway');
  return [
    ...equipment.filter(device => device.ports.length === 0).map(({id}): AdminHint => ({hint: 'ports', device: id})),
    ...(gateway && unifi.latency.length === 0 ? [{hint: 'latency' as const, device: gateway.id}] : []),
  ];
}

/** Whether a watched device is reachable: `unknown` when its entity says neither (unavailable, unknown) or is of a domain the rule does not read. */
export type WatchState = 'online' | 'offline' | 'unknown';

/** One row of the Devices card. */
export interface WatchedDevice {
  /** The entity id the config names. */
  id: string;
  /** The display name, through the resolver (the household's rename, else Home Assistant's). */
  name: string;
  state: WatchState;
  /** The wired link speed in megabits a second; null for a device that is not online, is not wired, or has no reading. */
  mbps: number | null;
}

/** What each domain a watched id may have says online: the state that means it, for a tracker (`home`) and a binary sensor (`on`), and the one that means it is not (a tracker in any other zone, a binary sensor `off`). */
const READS: Record<string, {online: string; offline: (state: string) => boolean}> = {
  device_tracker: {online: 'home', offline: state => state !== 'unavailable' && state !== 'unknown'},
  binary_sensor: {online: 'on', offline: state => state === 'off'},
};

const domainOf = (id: string): string => id.slice(0, id.indexOf('.'));

function stateOf(id: string, states: HassEntities): WatchState {
  const reads = Object.hasOwn(READS, domainOf(id)) ? READS[domainOf(id)] : undefined;
  const state = states[id]?.state ?? '';
  if (!reads) return 'unknown';
  if (state === reads.online) return 'online';
  return reads.offline(state) ? 'offline' : 'unknown';
}

/**
 * The watched devices, in the config's order: each id the house has, with its display name, whether it is online and, for a device that is online and wired, its link speed. An id the house does not have has no
 * row (the config card names it, `checkHouse`). The speed is joined from `unifi.wired` by the name of the tracker's device (`nameOwner`, as the provider names the wired sensor), the client's own, so a rename of the
 * tracker alone in `names:` still joins; without the registries, or for a tracker with no named device, the tracker's own display name.
 */
export function watchList(
  watch: readonly string[],
  states: HassEntities,
  names: Names,
  unifi: Pick<UnifiInputs, 'wired'> | null,
  registries: Registries = {},
): WatchedDevice[] {
  return watch
    .filter(id => Object.hasOwn(states, id))
    .map(id => {
      const name = names.name(id);
      const state = stateOf(id, states);
      const owner = names.name(nameOwner(id, registries));
      const mbps = state === 'online' ? (unifi?.wired.find(client => client.name === owner)?.mbps ?? null) : null;
      return {id, name, state, mbps: mbps !== null && mbps > 0 ? mbps : null};
    });
}
