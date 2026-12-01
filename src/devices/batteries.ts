// The house's batteries (spec 31, ticket B11): what the entity-kinds provider counts, which are low, and what the one house tile and its list say.
// Pattern: inputs read by a provider (ADR 0025) and pure view functions over them (ADR 0044), table-tested in Node. A battery is a `sensor` of class
// `battery` (a percent) or a `binary_sensor` of class `battery` (on means low). Low is `devices.battery_low` percent or less (20 by default), compared before rounding; a door's or motion sensor's battery counts too.
// There is one tile for the house, drawn only while at least one battery is low: it says how many and names the lowest; a tap opens the list of
// every battery, lowest first. Nothing is sent: there is no command.
// Must not: send a command, read the clock or the DOM, or give a tile when no battery is low.
import type {ResolvedConfig} from '../core/config.ts';
import type {PanelHass} from '../core/hass.ts';
import type {Translate} from '../core/i18n/messages.ts';
import type {Names} from '../core/i18n/names.ts';
import {registriesOf} from '../core/registry.ts';
import {isAvailable, numberOf} from '../core/states.ts';
import {doorMotionSensors} from '../providers/door-motion.ts';
import {entityKinds} from '../providers/entity-kinds.ts';
import type {TileModel} from '../ui/device-tile-view.ts';

/** One battery as the tile and the list read it. */
export interface BatteryInputs {
  id: string;
  name: string;
  areaId: string | null;
  /** The percent a `sensor` reports, rounded; null for a battery that says only low or normal, or that cannot be read. */
  level: number | null;
  /** At or under the threshold, or a battery `binary_sensor` that is on. */
  low: boolean;
  available: boolean;
}

/** The batteries that count (entity-kinds) and those of the door and motion sensors (Security reads those, so entity-kinds leaves them out), with their names and whether each is low at the config's threshold. */
export function readBatteries(
  hass: Pick<PanelHass, 'states' | 'entities' | 'devices' | 'areas'>,
  config: ResolvedConfig,
  names: Names,
): BatteryInputs[] {
  const {states} = hass;
  const registries = registriesOf(hass);
  const read = (id: string, areaId: string | null, name: string): BatteryInputs => {
    const percent = id.startsWith('sensor.') ? numberOf(states, id) : null;
    return {
      id,
      name,
      areaId,
      level: percent === null ? null : Math.round(percent),
      // the raw percent is compared, the rounded one is only shown
      low: percent === null ? states[id].state === 'on' : percent <= config.devices.batteryLow,
      available: isAvailable(states[id]),
    };
  };
  const counted = entityKinds(states, registries, config).battery.map(({id, areaId, nameOwner}) =>
    read(id, areaId, names.name(nameOwner)),
  );
  const seen = new Set(counted.map(battery => battery.id));
  const ofSensors = doorMotionSensors(states, registries, names).flatMap(sensor =>
    sensor.batteryId && states[sensor.batteryId] && !seen.has(sensor.batteryId) && seen.add(sensor.batteryId)
      ? [read(sensor.batteryId, sensor.areaId, sensor.name)]
      : [],
  );
  return [...counted, ...ofSensors];
}

/** The ids the batteries read: each battery. */
export const batteryIds = (batteries: readonly BatteryInputs[]): string[] => batteries.map(battery => battery.id);

/** Where a battery stands in the list, lowest first: its percent; a battery that says only low sits at 0 and one that says normal at 100; one that cannot be read, last. */
const rank = (battery: BatteryInputs): number => {
  if (!battery.available) return Infinity;
  return battery.level ?? (battery.low ? 0 : 100);
};

/** Every battery, the lowest first, one that cannot be read last; ties keep the order the states come in. */
export const lowestFirst = (batteries: readonly BatteryInputs[]): BatteryInputs[] =>
  [...batteries].sort((a, b) => rank(a) - rank(b));

/** The batteries that are low, the lowest first. */
export const lowBatteries = (batteries: readonly BatteryInputs[]): BatteryInputs[] =>
  lowestFirst(batteries).filter(battery => battery.low);

/** A battery's figure: its percent, or Low or Normal when it says no more, or Unavailable. */
export function figure(battery: BatteryInputs, t: Translate): string {
  if (!battery.available) return t('devices.battery.unavailable');
  if (battery.level !== null) return t('devices.battery.percent', {n: battery.level});
  return t(battery.low ? 'devices.battery.low' : 'devices.battery.ok');
}

/**
 * The house's tile, or null while no battery is low (it is not drawn then). Its kind line says how many are low, its name is the lowest battery's and its
 * state that battery's figure. A tap opens the list. It asks for a look, and takes the warning's colour.
 */
export function batteryTile(batteries: readonly BatteryInputs[], t: Translate): TileModel | null {
  const low = lowBatteries(batteries);
  if (!low.length) return null;
  const [lowest] = low;
  return {
    kind: t('devices.battery.kind', {n: low.length}),
    name: lowest.name,
    state: figure(lowest, t),
    tone: 'warn',
    active: true,
    attention: true,
    icon: 'bolt',
    acts: true,
    hint: t('devices.battery.hint'),
  };
}

export interface BatterySheet {
  heading: string;
  sub: string;
  /** Every battery, the lowest first; `low` marks the ones at or under the threshold. */
  rows: {id: string; name: string; figure: string; low: boolean}[];
}

/** The list's sheet: every battery, lowest first, with its figure; the low ones marked. */
export function batterySheet(batteries: readonly BatteryInputs[], t: Translate): BatterySheet {
  const rows = lowestFirst(batteries);
  return {
    heading: t('devices.battery.title'),
    sub: t('devices.battery.sheetSub', {n: rows.length}),
    rows: rows.map(battery => ({id: battery.id, name: battery.name, figure: figure(battery, t), low: battery.low})),
  };
}
