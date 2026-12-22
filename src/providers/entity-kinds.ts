// Which entities the device tiles show (spec 31): per kind, every entity that counts, with its area, its device and the id its name is asked by, and none that another subject already reads.
// Pattern: a specification (Evans and Fowler, "Specifications") applied once over the states and the registries; the claims of the other providers are unioned
// and subtracted (ADR 0025: a shared reading lives in a provider), so "is this switch already the charger's" has one answer. The water heater's switch
// (water-heater-switch.ts) counts as a water heater, the kind of what it drives.
// The sensitive kinds (`sensitive`, spec 41 D16) are left out too when the store says the person may not see them (`config.devices.hideSensitive`); the live pill's
// attention reads them all again (`withSensitive`), by name and with no control.
// Must not: word anything, read the clock or the DOM, draw a tile, or count an entity another subject claims, whatever the config's `show` says.
import type {ResolvedConfig} from '../core/config.ts';
import type {HassEntities, Registries} from '../core/hass.ts';
import {areaOf, entitiesByDevice, isHidden, nameOwner} from '../core/registry.ts';
import {claimed as adaptiveLighting} from './adaptive-lighting.ts';
import {claimed as doorMotion} from './door-motion.ts';
import {claimed as environmentCanada} from './environment-canada.ts';
import {claimed as fordpass} from './fordpass.ts';
import {claimed as hilo} from './hilo.ts';
import {claimed as homeTemperatures} from './home-temperatures.ts';
import {claimed as hydroQuebec} from './hydro-quebec.ts';
import {claimed as infraMonitoring} from './infra-monitoring.ts';
import {claimed as mila} from './mila.ts';
import {claimed as power} from './power.ts';
import {claimed as sun} from './sun.ts';
import {claimed as unifiProtect} from './unifi-protect.ts';
import {claimed as wallbox} from './wallbox.ts';
import {waterHeaterSwitchId} from './water-heater-switch.ts';

/** The kinds of device spec 31 draws, in the order of its table. */
export const DEVICE_KINDS = [
  'lock',
  'cover',
  'switch',
  'fan',
  'vacuum',
  'alarm',
  'humidifier',
  'waterHeater',
  'valve',
  'timer',
  'battery',
  'leak',
  'calendar',
  'todo',
] as const;
export type DeviceKind = (typeof DEVICE_KINDS)[number];

/** One entity that counts: its kind, where it sits and whose name it goes by. */
export interface CountedEntity {
  id: string;
  kind: DeviceKind;
  /** Its area, else its device's; null when it has none (it shows in Devices only). */
  areaId: string | null;
  deviceId: string | null;
  /** The id the name resolver is asked for it (its device's when the device is named, else its own). */
  nameOwner: string;
}

/** The kinds whose domain alone decides: every entity of the domain is one. */
const BY_DOMAIN: Readonly<Record<string, DeviceKind>> = {
  lock: 'lock',
  cover: 'cover',
  switch: 'switch',
  input_boolean: 'switch',
  fan: 'fan',
  vacuum: 'vacuum',
  alarm_control_panel: 'alarm',
  humidifier: 'humidifier',
  water_heater: 'waterHeater',
  valve: 'valve',
  timer: 'timer',
  calendar: 'calendar',
  todo: 'todo',
};

const domainOf = (id: string): string => id.slice(0, id.indexOf('.'));

/** The garage doors and gates among the covers: what a lock keeps closed. */
const GATED = new Set(['garage', 'gate']);

/**
 * The kinds a house may keep from people who are not admins (spec 41, D16): a lock, a cover of class garage or gate, the alarm and a camera. `kind` is a device kind of
 * spec 31, or `camera`; `deviceClass` is the entity's own.
 */
export function sensitive(kind: DeviceKind | 'camera', deviceClass: unknown): boolean {
  if (kind === 'lock' || kind === 'alarm' || kind === 'camera') return true;
  return kind === 'cover' && typeof deviceClass === 'string' && GATED.has(deviceClass);
}

/** The config with every sensitive kind shown: what the attention of the live pill reads, whoever is signed in, so a triggered alarm still reaches it by name. */
export function withSensitive<C extends Pick<ResolvedConfig, 'devices'>>(config: C): C {
  return config.devices.hideSensitive ? {...config, devices: {...config.devices, hideSensitive: false}} : config;
}

/** The kind of `id`, or null: a domain of the table, a battery (`sensor` or `binary_sensor` of class battery) or a leak (`binary_sensor` of class moisture). */
export function kindOf(id: string, states: HassEntities): DeviceKind | null {
  const domain = domainOf(id);
  if (Object.hasOwn(BY_DOMAIN, domain)) return BY_DOMAIN[domain];
  const deviceClass = states[id]?.attributes.device_class;
  if ((domain === 'sensor' || domain === 'binary_sensor') && deviceClass === 'battery') return 'battery';
  if (domain === 'binary_sensor' && deviceClass === 'moisture') return 'leak';
  return null;
}

/** A claim: the ids one subject reads. Each provider that reads a switch, lock, fan, cover, sensor or binary sensor exports one as `claimed`. */
export type Claim = (states: HassEntities, registries: Registries, config: ResolvedConfig) => readonly string[];

/** Every provider's claim, the union of which no device tile draws. A new subject that reads such an entity adds its claim here. */
export const CLAIMS: readonly Claim[] = [
  adaptiveLighting,
  doorMotion,
  environmentCanada,
  fordpass,
  hilo,
  homeTemperatures,
  hydroQuebec,
  infraMonitoring,
  mila,
  power,
  sun,
  unifiProtect,
  wallbox,
];

/** What the config gives to another subject: the Home modes and scenes, the light links' switches, the Away and Night mode switches, the heat pumps. */
const configClaim: Claim = (_states, _registries, config) => [
  ...config.modes,
  ...config.scenes,
  ...config.lightLinks.flatMap(link => (link.sw ? [link.sw] : [])),
  ...[config.entities.away, config.entities.night].filter((id): id is string => !!id),
  ...config.heatPumps.map(pump => pump.climate),
];

/** Every id another subject reads: the union of the claims. */
export function claimedIds(
  states: HassEntities,
  registries: Registries,
  config: ResolvedConfig,
  claims: readonly Claim[] = CLAIMS,
): Set<string> {
  return new Set([...claims, configClaim].flatMap(claim => claim(states, registries, config)));
}

/** A `hide` entry as a test: an entity id, or a glob whose `*` stands for any run of characters. */
export function matcher(pattern: string): (id: string) => boolean {
  if (!pattern.includes('*')) return id => id === pattern;
  const re = new RegExp(
    '^' +
      pattern
        .split('*')
        .map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
        .join('.*') +
      '$',
  );
  return id => re.test(id);
}

/** Why the default rule leaves an entity out, or null when it counts: hidden, a configuration or diagnostic entity, a light's or a thermostat's relay, a helper with no area. */
function leftOutByDefault(
  id: string,
  kind: DeviceKind,
  registries: Registries,
  byDevice: Map<string, string[]>,
): string | null {
  const entry = registries.entities?.[id];
  if (isHidden(id, registries)) return 'hidden';
  if (entry?.entity_category) return 'category';
  if (kind === 'switch' && domainOf(id) === 'switch' && entry?.device_id) {
    const siblings = byDevice.get(entry.device_id) ?? [];
    if (siblings.some(sibling => sibling.startsWith('light.') || sibling.startsWith('climate.'))) return 'relay';
  }
  if (domainOf(id) === 'input_boolean' && !areaOf(id, registries)) return 'no-area';
  return null;
}

/**
 * Per kind, the entities that count, in the order of the states: an entity of a kind that is not hidden, not a configuration or
 * diagnostic entity, not a switch on a device with a light or a thermostat, not an `input_boolean` with no area, not in `devices.hide`,
 * and not read by another subject. `devices.show` wins over the default rule and over `hide`, never over another subject's claim, nor over `hideSensitive`.
 */
export function entityKinds(
  states: HassEntities,
  registries: Registries,
  config: ResolvedConfig,
  claims: readonly Claim[] = CLAIMS,
): Record<DeviceKind, CountedEntity[]> {
  const out = Object.fromEntries(DEVICE_KINDS.map(kind => [kind, [] as CountedEntity[]])) as Record<
    DeviceKind,
    CountedEntity[]
  >;
  const claimed = claimedIds(states, registries, config, claims);
  // the switch of a water heater that has no `water_heater` entity (a load controller's) is that water heater, not a plug
  const heaterSwitch = waterHeaterSwitchId(states, registries, config);
  const byDevice = entitiesByDevice(registries);
  const shown = new Set(config.devices.show);
  const hidden = config.devices.hide.map(matcher);
  for (const id of Object.keys(states)) {
    const kind = id === heaterSwitch ? 'waterHeater' : kindOf(id, states);
    if (!kind || claimed.has(id)) continue;
    if (config.devices.hideSensitive && sensitive(kind, states[id]?.attributes.device_class)) continue;
    if (
      !shown.has(id) &&
      (leftOutByDefault(id, kind, registries, byDevice) !== null || hidden.some(matches => matches(id)))
    )
      continue;
    out[kind].push({
      id,
      kind,
      areaId: areaOf(id, registries) || null,
      deviceId: registries.entities?.[id]?.device_id || null,
      nameOwner: nameOwner(id, registries),
    });
  }
  return out;
}

/**
 * Every entity `devices.hide` and `devices.show` choose among (spec 42, Install 12): an entity of a kind that no other subject reads, whatever the default rule
 * and the config's lists say, in the order of the states. Another subject's claim is left out because neither list reaches it.
 */
export function deviceCandidates(
  states: HassEntities,
  registries: Registries,
  config: ResolvedConfig,
  claims: readonly Claim[] = CLAIMS,
): string[] {
  const claimed = claimedIds(states, registries, config, claims);
  return Object.keys(states).filter(id => kindOf(id, states) !== null && !claimed.has(id));
}

/** How many of `ids` a `hide` entry matches: one id, or as many as its glob does. */
export const matchCount = (pattern: string, ids: readonly string[]): number => ids.filter(matcher(pattern)).length;
