// The UniFi Network integration: its gateways, switches and access points, Wi-Fi networks, line latency, ports, wired links, firmware and trackers,
// read from the registries into the generic inputs of spec 27, not a view.
// Pattern: registry-driven discovery by `translation_key` (never by entity id), the shape Mila and UniFi Protect follow, as an anti-corruption layer
// (Evans); the rules are spec 27's "The UniFi provider".
// What a client's tracker gives (Home Assistant's `unifi/device_tracker.py`, read for the connection map, spec 54 ticket 4), and what it does not: the tracker is a `device_tracker` (disabled by default) on a device whose
// `connections` hold the client's MAC (`['mac', ...]`; Home Assistant merges it into the device of another integration that has the same MAC, which is how a speaker, a bulb or a Bluetooth proxy that is a client has a tracker). While the client is
// connected its attributes are `mac`, `name`, `oui`, `ip`, `vlan`, `essid`, `radio`, `radio_proto`, `ap_mac` and a few flags; when it is not, only `mac`, `name` and `oui`. A wireless client therefore says its access point (`ap_mac`, the MAC of the
// access point's device: the join is by MAC, never by name) and its network (`essid`); a wired client has neither, and there is no `is_wired`, no switch MAC and no switch port in any attribute, so a wired client's switch and port are NOT known (the
// `wired_client_link_speed` sensor on the client's device, when enabled, only says it is on a cable). A client that is not connected says nothing of how it was: it is wired only when that sensor is there, else its link is not known.
// Must not: word anything a person reads, rate a number, read the clock, match on an entity id or a name, or look past the registries and the states.
import type {EntityRegistryEntry, HassEntities, Registries} from '../core/hass.ts';
import type {Names} from '../core/i18n/names.ts';
import {nameOwner} from '../core/registry.ts';
import {attributeOf, numberOf, textAttributeOf, textOf} from '../core/states.ts';

export type UnifiKind = 'gateway' | 'switch' | 'ap';
export type UnifiState = 'online' | 'offline' | 'upgrading' | 'unknown';
export type LatencyLine = 'primary' | 'backup';
export type LatencyTarget = 'cloudflare' | 'google' | 'microsoft';

export interface UnifiPort {
  /** `p3` for `Port 3`, `sfp1` for `SFP 1`, `n:<entity id>` for a port the household named (it has no number in anything `hass` gives). */
  key: string;
  label: string;
  /** The link speed; 0 is down, null when the sensor has no value. */
  mbps: number | null;
  id: string;
}

export interface UnifiDevice {
  /** The device registry id. */
  id: string;
  kind: UnifiKind;
  /** Through the display-name resolver. */
  name: string;
  /** The controller's own name for the device (Home Assistant's `name`, never the household's `name_by_user`): what the bridge's series call it. Empty when the registry has none. */
  controllerName: string;
  /** Lower-case with colons, from the device's connections, for the join with the bridge; null when it has none. */
  mac: string | null;
  model: string | null;
  state: UnifiState;
  /** When the device came up (the uptime sensor is a timestamp, not a duration), in milliseconds; null when it has none or is not a date. */
  upSince: number | null;
  cpu: number | null;
  memory: number | null;
  /** The hottest of the device's temperature sensors. */
  temperature: number | null;
  /** `device_clients`, disabled by default. */
  clients: number | null;
  /** The MAC of the device this one hangs off (`device_uplink_mac`), lower-case with colons. */
  uplink: string | null;
  ports: UnifiPort[];
}

/**
 * A client of the equipment, from its tracker and its device (`unifiClients`): the cable or Wi-Fi it is on where the tracker says, and the access point it is on where it is on Wi-Fi.
 */
export interface UnifiClient {
  /** The device registry id of the device that has the client's MAC: the tracker's own device, which Home Assistant merges with another integration's when they share the MAC. */
  id: string;
  /** Lower-case with colons. */
  mac: string;
  /** `wifi` when connected through an access point, `ethernet` when connected with none or when its wired link speed is there, null when it is not connected and says nothing else. */
  link: 'ethernet' | 'wifi' | null;
  /** The device registry id of the access point (`ap_mac` joined to the equipment's MAC); null when it is wired, not connected, or the access point is not one of the equipment. */
  accessPoint: string | null;
  /** `home` or not: whether the tracker says it is connected; null when its state is `unavailable` or `unknown`. */
  connected: boolean | null;
  /** The newest state of the tracker, in milliseconds (when it last updated while connected, when it went away otherwise); null when it has none. */
  lastSeen: number | null;
}

export interface UnifiInputs {
  /** Gateways, then switches, then access points, each by name. */
  devices: UnifiDevice[];
  wlans: {id: string; name: string; clients: number | null}[];
  /** `[]` when the sensors are disabled. */
  latency: {line: LatencyLine; target: LatencyTarget; id: string; ms: number | null}[];
  /** The unifi `device_tracker`s of the clients (not those of the equipment itself): those `home` over all. */
  clients: {connected: number; total: number};
  /** `wired_client_link_speed`, by the client's name. */
  wired: {id: string; name: string; mbps: number | null}[];
  /** The firmware entities: `device` is the device registry id of the device they belong to (`''` when they have none). */
  updates: {id: string; device: string; available: boolean; installing: boolean}[];
}

/** The `translation_key`s that make a device a gateway, a switch or an access point; a client's or a Wi-Fi network's device has none of them. */
const DEVICE_KEYS = new Set([
  'device_state',
  'device_cpu_utilization',
  'device_memory_utilization',
  'device_uplink_mac',
  'device_clients',
  'device_sub_temperature',
  'wan_latency',
  'port_link_speed',
]);

/** What `device_state` says, as the four states the panel keeps; any other value, `unknown` and `unavailable` included, is `unknown`. */
const STATES: Record<string, UnifiState> = {
  connected: 'online',
  upgrading: 'upgrading',
  provisioning: 'upgrading',
  adopting: 'upgrading',
  disconnected: 'offline',
  heartbeat_missed: 'offline',
  isolated: 'offline',
  inform_error: 'offline',
};

/**
 * The model table, in order: `UDMB` (the BeaconHD) is an access point though its code starts with `UDM`, and `USG` a gateway
 * though it starts with `US`. `UDR` (Dream Router), `UDW` (Dream Wall) and `UX` (Express) are gateways with switch ports, which
 * the structural fallback would call switches.
 */
const MODEL_KINDS: [RegExp, UnifiKind][] = [
  [/^UDMB/, 'ap'],
  [/^(UDM|UDR|UDW|UCG|UXG|UX|UGW|USG)/, 'gateway'],
  [/^US/, 'switch'],
  [/^(U6|U7|UAP)/, 'ap'],
];

const KIND_ORDER: Record<UnifiKind, number> = {gateway: 0, switch: 1, ap: 2};

const LATENCY = /(cloudflare|google|microsoft) (wan2?) latency/i;
const NUMBERED_PORT = /^(port|sfp)\+?\s*(\d+)$/i;

/**
 * The role an entity plays: its `translation_key`, else, for a sensor, what its device class says (`uptime`, `temperature`);
 * null when it has none. The uptime's class is `timestamp` in older Home Assistant releases and `uptime` in recent ones.
 */
function roleOf(entry: EntityRegistryEntry, states: HassEntities): string | null {
  const key = entry.translation_key;
  if (key) return key === 'device_sub_temperature' ? 'temperature' : key;
  if (!entry.entity_id.startsWith('sensor.')) return null;
  const deviceClass = attributeOf(states, entry.entity_id, 'device_class');
  if (deviceClass === 'timestamp' || deviceClass === 'uptime') return 'uptime';
  return deviceClass === 'temperature' ? 'temperature' : null;
}

/** The enabled entities of the platform, in the registry's order. */
const unifiEntries = ({entities}: Registries): EntityRegistryEntry[] =>
  Object.values(entities ?? {}).filter(entry => entry.platform === 'unifi' && !entry.disabled_by);

/** A MAC address as the panel keeps it, lower-case with colons, from colons, dashes or bare hex; null when it is none. */
export const normalMac = (mac: string | null | undefined): string | null => {
  const hex = (mac ?? '').toLowerCase().replace(/[^0-9a-f]/g, '');
  return hex.length === 12 ? (hex.match(/../g) as string[]).join(':') : null;
};

const kindOf = (model: string | null, roles: Map<string, string[]>): UnifiKind => {
  const code = (model ?? '').toUpperCase();
  const known = MODEL_KINDS.find(([pattern]) => pattern.test(code));
  if (known) return known[1];
  if (roles.has('wan_latency')) return 'gateway';
  return roles.has('port_link_speed') ? 'switch' : 'ap';
};

/** A device's name as Home Assistant prefixes its entities' friendly names with: the household's rename, else its own. */
const haNameOf = (registries: Registries, id: string): string => {
  const row = registries.devices?.[id];
  return row?.name_by_user || row?.name || '';
};

/**
 * A port's key and label. In recent Home Assistant releases a port is a child device named after the port (`Port 3`, `SFP+ 1`
 * or the household's name for it), and that name is the label; in older ones the sensor sits on the switch itself, and the
 * label is its friendly name less the switch's Home Assistant name and the trailing `Link speed`.
 */
function portOf(id: string, states: HassEntities, registries: Registries, switchId: string): Omit<UnifiPort, 'mbps'> {
  const own = registries.entities?.[id]?.device_id;
  let label = own && own !== switchId ? haNameOf(registries, own) : '';
  if (!label) {
    const friendly = attributeOf(states, id, 'friendly_name');
    label = typeof friendly === 'string' ? friendly : '';
    const deviceName = haNameOf(registries, switchId);
    if (deviceName && label.startsWith(`${deviceName} `)) label = label.slice(deviceName.length + 1);
  }
  label = label.replace(/\s*link speed$/i, '').trim();
  const numbered = NUMBERED_PORT.exec(label);
  if (!numbered) return {key: `n:${id}`, label: label || id, id};
  const sfp = numbered[1].toLowerCase() === 'sfp';
  return {
    key: `${sfp ? 'sfp' : 'p'}${Number(numbered[2])}`,
    label: `${sfp ? 'SFP' : 'Port'} ${Number(numbered[2])}`,
    id,
  };
}

/** The devices that are network equipment, one per registry device that carries a role of one, by the entities it has. */
function equipmentOf(
  entries: EntityRegistryEntry[],
  states: HassEntities,
  registries: Registries,
  names: Names,
): UnifiDevice[] {
  const byDevice = new Map<string, Map<string, string[]>>();
  for (const entry of entries) {
    const role = entry.device_id ? roleOf(entry, states) : null;
    if (!entry.device_id || !role) continue;
    // a port's child device belongs to its switch: its sensors are the switch's
    const owner = registries.devices?.[entry.device_id]?.parent_device_id || entry.device_id;
    const roles = byDevice.get(owner) ?? new Map<string, string[]>();
    roles.set(role, [...(roles.get(role) ?? []), entry.entity_id]);
    byDevice.set(owner, roles);
  }
  const devices: UnifiDevice[] = [];
  for (const [id, roles] of byDevice) {
    // an uptime or a temperature alone is a client's, not equipment's: one of the device keys must be there
    if (![...roles.keys()].some(role => DEVICE_KEYS.has(role))) continue;
    const row = registries.devices?.[id];
    const first = (role: string): string | undefined => roles.get(role)?.[0];
    const mac = row?.connections?.find(([type]) => type === 'mac')?.[1];
    const uplink = textOf(states, first('device_uplink_mac'));
    const temperatures = (roles.get('temperature') ?? [])
      .map(sensor => numberOf(states, sensor))
      .filter((n): n is number => n !== null);
    const name = names.name(id);
    const upSince = Date.parse(textOf(states, first('uptime')) ?? '');
    const model = row?.model ?? null;
    devices.push({
      id,
      kind: kindOf(model, roles),
      name,
      controllerName: row?.name ?? '',
      mac: normalMac(mac),
      model,
      state: STATES[textOf(states, first('device_state')) ?? ''] ?? 'unknown',
      upSince: Number.isNaN(upSince) ? null : upSince,
      cpu: numberOf(states, first('device_cpu_utilization')),
      memory: numberOf(states, first('device_memory_utilization')),
      temperature: temperatures.length ? Math.max(...temperatures) : null,
      clients: numberOf(states, first('device_clients')),
      uplink: normalMac(uplink),
      ports: (roles.get('port_link_speed') ?? []).map(sensor => ({
        ...portOf(sensor, states, registries, id),
        mbps: numberOf(states, sensor),
      })),
    });
  }
  return devices.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.name.localeCompare(b.name));
}

/** The firmware entities among the platform's: the `update` domain, in the registry's order. */
const updateEntries = (entries: EntityRegistryEntry[]): EntityRegistryEntry[] =>
  entries.filter(entry => entry.entity_id.startsWith('update.'));

/** The firmware rows of these entries: available while the entity is `on`, installing from its `in_progress` attribute. */
const updatesOf = (entries: EntityRegistryEntry[], states: HassEntities): UnifiInputs['updates'] =>
  updateEntries(entries).map(({entity_id: id, device_id}) => ({
    id,
    device: device_id ?? '',
    available: states[id]?.state === 'on',
    installing: attributeOf(states, id, 'in_progress') === true,
  }));

/** The unifi entities of a role, in the registry's order. */
const withKey = (entries: EntityRegistryEntry[], key: string): string[] =>
  entries.filter(entry => entry.translation_key === key).map(entry => entry.entity_id);

/** The entities of the roles that carry a count or a speed and a name of their own device (a Wi-Fi network, a wired client), by that name. */
const namedBy = (ids: string[], states: HassEntities, registries: Registries, names: Names) =>
  ids
    .map(id => ({id, name: names.name(nameOwner(id, registries)), value: numberOf(states, id)}))
    .sort((a, b) => a.name.localeCompare(b.name));

/** The line and the target a latency sensor measures, from its friendly name; null when the name is neither. */
function latencyOf(id: string, states: HassEntities): {line: LatencyLine; target: LatencyTarget} | null {
  const friendly = attributeOf(states, id, 'friendly_name');
  const found = typeof friendly === 'string' ? LATENCY.exec(friendly) : null;
  if (!found) return null;
  return {
    line: found[2].toLowerCase() === 'wan2' ? 'backup' : 'primary',
    target: found[1].toLowerCase() as LatencyTarget,
  };
}

/** Every enabled entity of the platform: what a reader of the UniFi network subscribes to. */
export const unifiIds = (registries: Registries): string[] => unifiEntries(registries).map(entry => entry.entity_id);

/** The firmware entities only: what the header's stack subscribes to for the evening's "network updates waiting" filler. */
export const unifiUpdateIds = (registries: Registries): string[] =>
  updateEntries(unifiEntries(registries)).map(entry => entry.entity_id);

/** The firmware of the equipment, read from these entities alone; `[]` when the integration is not there. */
export const unifiUpdates = (states: HassEntities, registries: Registries): UnifiInputs['updates'] =>
  updatesOf(unifiEntries(registries), states);

/** The `device_state` sensors only: what the header's reader subscribes to. */
export const unifiDeviceStateIds = (registries: Registries): string[] =>
  withKey(unifiEntries(registries), 'device_state');

/** The `wan_latency` sensors only: what the header's stack subscribes to for the internet's state, which the integration's latency stands in for the bridge. */
export const wanLatencyIds = (registries: Registries): string[] => withKey(unifiEntries(registries), 'wan_latency');

/** The line latency of the gateway(s), read from these sensors alone; `[]` when the sensors are disabled or the integration is not there. */
export function wanLatency(states: HassEntities, registries: Registries): UnifiInputs['latency'] {
  return wanLatencyIds(registries).flatMap(id => {
    const found = latencyOf(id, states);
    return found ? [{...found, id, ms: numberOf(states, id)}] : [];
  });
}

/** The UniFi network read from the registries; null when the house has no enabled entity of the platform. */
export function unifiNetwork(states: HassEntities, registries: Registries, names: Names): UnifiInputs | null {
  const entries = unifiEntries(registries);
  if (!entries.length) return null;
  const inDomain = (domain: string) => entries.filter(entry => entry.entity_id.startsWith(`${domain}.`));
  const devices = equipmentOf(entries, states, registries, names);
  // the integration tracks the gateway, the switches and the access points too: they are not clients
  const equipment = new Set(devices.map(device => device.id));
  const trackers = inDomain('device_tracker').filter(entry => !equipment.has(entry.device_id ?? ''));
  return {
    devices,
    wlans: namedBy(withKey(entries, 'wlan_clients'), states, registries, names).map(({id, name, value}) => ({
      id,
      name,
      clients: value,
    })),
    latency: wanLatency(states, registries),
    clients: {connected: trackers.filter(t => states[t.entity_id]?.state === 'home').length, total: trackers.length},
    wired: namedBy(withKey(entries, 'wired_client_link_speed'), states, registries, names).map(({id, name, value}) => ({
      id,
      name,
      mbps: value,
    })),
    updates: updatesOf(entries, states),
  };
}

const moment = (iso: string | undefined): number | null => {
  const ms = Date.parse(iso ?? '');
  return Number.isNaN(ms) ? null : ms;
};

/**
 * The clients of the equipment, from the enabled unifi `device_tracker`s that are no equipment's own (`equipment`: the devices `unifiNetwork` found): each joined by its MAC to the device that has it
 * (the tracker's `mac` attribute, else the MAC of its device, against the `connections` of the device registry), and by `ap_mac` to its access point. `[]` when the integration is not there.
 * What a tracker does not say (a wired client's switch and port) is not here.
 */
export function unifiClients(
  states: HassEntities,
  registries: Registries,
  equipment: readonly Pick<UnifiDevice, 'id' | 'mac'>[],
): UnifiClient[] {
  const entries = unifiEntries(registries);
  const own = new Set(equipment.map(device => device.id));
  const accessPoints = new Map(equipment.flatMap(device => (device.mac ? [[device.mac, device.id] as const] : [])));
  const macsOf = (id: string): string[] =>
    (registries.devices?.[id]?.connections ?? []).flatMap(([type, mac]) => {
      const normal = type === 'mac' ? normalMac(mac) : null;
      return normal ? [normal] : [];
    });
  const holders = new Map<string, string[]>();
  for (const device of Object.values(registries.devices ?? {})) {
    for (const mac of macsOf(device.id)) holders.set(mac, [...(holders.get(mac) ?? []), device.id]);
  }
  // a wired client's device carries the link speed sensor: the one thing besides a connected tracker's lack of an access point that says it is on a cable
  const cabled = new Set(withKey(entries, 'wired_client_link_speed').map(id => registries.entities?.[id]?.device_id));
  const clients: UnifiClient[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const device = entry.device_id;
    if (!entry.entity_id.startsWith('device_tracker.') || !device || own.has(device)) continue;
    const tracker = states[entry.entity_id];
    const mac = normalMac(textAttributeOf(states, entry.entity_id, 'mac')) ?? macsOf(device)[0] ?? null;
    if (!mac) continue;
    const found = holders.get(mac) ?? [];
    const id = found.includes(device) ? device : (found[0] ?? device);
    if (seen.has(id) || own.has(id)) continue;
    seen.add(id);
    const connected = tracker?.state === 'home' ? true : tracker?.state === 'not_home' ? false : null;
    const accessPoint = normalMac(textAttributeOf(states, entry.entity_id, 'ap_mac'));
    const wireless =
      connected === true && (accessPoint !== null || !!textAttributeOf(states, entry.entity_id, 'essid'));
    clients.push({
      id,
      mac,
      link: wireless ? 'wifi' : connected === true || cabled.has(device) ? 'ethernet' : null,
      accessPoint: wireless && accessPoint ? (accessPoints.get(accessPoint) ?? null) : null,
      connected,
      lastSeen: moment(connected === false ? tracker?.last_changed : tracker?.last_updated),
    });
  }
  return clients;
}
