// networkIds, threadIds, wifiIds, equipmentIds, mapIds, switchIds, apIds, tileIds, deviceIds, healthTileIds, internetIds, dnsIds: the entity ids the Network page reads, so the store tells it only when one changes.
// Pattern: the union of what the rules read, with no id twice, after the store's per-element subscription (ADR 0012); it takes the store's public members and walks the registries only, never the states: the store ticks on every
// state change and the list must stay cheap.
// Must not: read a state's value or the clock, import a feature or the shell, or name an entity id (the house does).
import {registriesOf} from '../../core/registry.ts';
import type {PanelStore} from '../../core/store.ts';
import {AP_KEYS, COUNT_KEYS, DNS_KEYS, INTERNET_KEYS, healthIds} from '../../providers/home-health.ts';
import {threadRssiIds} from '../../providers/thread-rssi.ts';
import {unifiIds} from '../../providers/unifi-network.ts';

/** The translation keys of the entities the Wi-Fi networks' and the access points' tiles read: a network's device count, an access point's state and the devices on it. */
const WIFI_KEYS: ReadonlySet<string> = new Set(['wlan_clients', 'device_state', 'device_clients']);

/** The translation keys of the entities an equipment card reads: a device's state, its CPU and memory and its temperature. Its uptime has none, and its temperature may have none in an older release. */
const EQUIPMENT_KEYS: ReadonlySet<string> = new Set([
  'device_state',
  'device_cpu_utilization',
  'device_memory_utilization',
  'device_sub_temperature',
]);

/** The translation keys of the entities the map reads: each device's state, which marks it offline, and the MAC of the device above it, which places it. */
const MAP_KEYS: ReadonlySet<string> = new Set(['device_state', 'device_uplink_mac']);

/** The scope sensors and the issues sensor of the bridge: all the health tiles read. */
const TILE_KEYS = [
  'home_health_internet',
  'home_health_dns',
  'home_health_pihole',
  'home_health_unifi',
  'home_health_issues',
] as const;

/** The ids of the health bridge's five sensors the tiles read, where the config puts them: the four scopes and the issues (not the internet's sensors, which no tile reads yet). They need no registry, and a house without the bridge has none of them, so listening to them costs nothing. */
export function healthTileIds({config}: Pick<PanelStore, 'config'>): string[] {
  const ids = healthIds(config);
  return TILE_KEYS.map(key => ids[key]);
}

/**
 * The ids of every enabled entity of the UniFi integration and the bridge's sensors: what the bar (its device count, which is the trackers', whether the house can check at all, and the internet's state and response time, which
 * the web checks, the lines and the response times decide) and the order of the page's items (the Internet card is there while any of the internet's sensors is, the DNS card while either of DNS's) read; none before the house has been heard.
 */
export function networkIds({hass, config}: Pick<PanelStore, 'hass' | 'config'>): string[] {
  if (!hass) return [];
  const ids = healthIds(config);
  return [
    ...unifiIds(registriesOf(hass)),
    ...healthTileIds({config}),
    ...INTERNET_KEYS.map(key => ids[key]),
    ...DNS_KEYS.map(key => ids[key]),
    ...AP_KEYS.map(key => ids[key]),
    ...COUNT_KEYS.map(key => ids[key]),
  ];
}

/** The ids the DNS card reads: the bridge's two sensors of DNS, where the config puts them. They need no registry, and a house without the package has none of them, so listening to them costs nothing. */
export function dnsIds({hass, config}: Pick<PanelStore, 'hass' | 'config'>): string[] {
  if (!hass) return [];
  const ids = healthIds(config);
  return DNS_KEYS.map(key => ids[key]);
}

/**
 * The ids the Internet card reads: the Internet scope and the issues (the state is the rules'), the bridge's sensors of the internet where the config puts them, and the integration's line latency, which stands in for the bridge
 * (a house without the package has only those). The bridge's ids need no registry; the latency is found by its translation key, so this reads the registries only, never a state.
 */
export function internetIds({hass, config}: Pick<PanelStore, 'hass' | 'config'>): string[] {
  if (!hass) return [];
  const ids = healthIds(config);
  const registries = registriesOf(hass);
  const latency = unifiIds(registries).filter(id => registries.entities?.[id]?.translation_key === 'wan_latency');
  return [ids.home_health_internet, ids.home_health_issues, ...INTERNET_KEYS.map(key => ids[key]), ...latency];
}

/** The translation key of a wired client's link speed: the one sensor of the integration the Devices card reads besides the trackers. */
const WIRED_KEY = 'wired_client_link_speed';

/** The ids the Wi-Fi networks' and the access points' tiles read: each network's device count, each access point's state and device count, and the bridge's airtime and retries of the access points (which need no registry, and a house without the package has none of them). */
export function wifiIds({hass, config}: Pick<PanelStore, 'hass' | 'config'>): string[] {
  if (!hass) return [];
  const registries = registriesOf(hass);
  const ids = healthIds(config);
  return [
    ...unifiIds(registries).filter(id => WIFI_KEYS.has(registries.entities?.[id]?.translation_key ?? '')),
    ...AP_KEYS.map(key => ids[key]),
  ];
}

/**
 * The ids the equipment cards read: each device's state, CPU, memory and temperature, and the enabled sensors of the integration that have no translation key (a device's uptime and, in older releases, its temperature), which
 * the provider finds by their class once the states are read. This reads the registries only, never a state.
 */
export function equipmentIds({hass}: Pick<PanelStore, 'hass'>): string[] {
  if (!hass) return [];
  const registries = registriesOf(hass);
  return unifiIds(registries).filter(id => {
    const key = registries.entities?.[id]?.translation_key;
    return key ? EQUIPMENT_KEYS.has(key) : id.startsWith('sensor.');
  });
}

/** The ids the map reads: each device's state and uplink. */
export function mapIds({hass}: Pick<PanelStore, 'hass'>): string[] {
  if (!hass) return [];
  const registries = registriesOf(hass);
  return unifiIds(registries).filter(id => MAP_KEYS.has(registries.entities?.[id]?.translation_key ?? ''));
}

/** The translation keys of the entities the switch sheet reads: a device's state and each port's link speed. */
const SWITCH_KEYS: ReadonlySet<string> = new Set(['device_state', 'port_link_speed']);

/** The ids the switch sheet reads: each device's state and every port's link speed, so a port that flaps redraws the sheet while it is open and nothing else. This reads the registries only, never a state. */
export function switchIds({hass}: Pick<PanelStore, 'hass'>): string[] {
  if (!hass) return [];
  const registries = registriesOf(hass);
  return unifiIds(registries).filter(id => SWITCH_KEYS.has(registries.entities?.[id]?.translation_key ?? ''));
}

/**
 * The ids the Devices card reads: the integration's trackers (the count of those that are home), the wired clients' link speeds, the config's watched devices and the bridge's three counts (the weak signals, the VPN users and
 * the DHCP pools), and nothing else. About sixty trackers change often, so only this card listens to them.
 */
export function deviceIds({hass, config}: Pick<PanelStore, 'hass' | 'config'>): string[] {
  if (!hass) return [];
  const registries = registriesOf(hass);
  const own = unifiIds(registries).filter(
    id => id.startsWith('device_tracker.') || registries.entities?.[id]?.translation_key === WIRED_KEY,
  );
  const ids = healthIds(config);
  return [...new Set([...own, ...config.network.watch, ...COUNT_KEYS.map(key => ids[key])])];
}

/** The translation keys of the entities an access point's sheet reads: its state, the devices on it, its CPU and its memory. */
const AP_SHEET_KEYS: ReadonlySet<string> = new Set([
  'device_state',
  'device_clients',
  'device_cpu_utilization',
  'device_memory_utilization',
]);

/**
 * The ids the access point's sheet reads: each device's state, devices, CPU and memory, the enabled sensors of the integration that have no translation key (a device's uptime, which the provider finds by its class once the states are read), its firmware
 * entities, and the bridge's airtime and retries (which need no registry). So one reading's change redraws the open sheet and nothing else. This reads the registries only, never a state.
 */
export function apIds({hass, config}: Pick<PanelStore, 'hass' | 'config'>): string[] {
  if (!hass) return [];
  const registries = registriesOf(hass);
  const ids = healthIds(config);
  const own = unifiIds(registries).filter(id => {
    const key = registries.entities?.[id]?.translation_key;
    if (id.startsWith('update.')) return true;
    return key ? AP_SHEET_KEYS.has(key) : id.startsWith('sensor.');
  });
  return [...own, ...AP_KEYS.map(key => ids[key])];
}

/** The ids a Wi-Fi network's history sheet reads: the network's own device count, which the sheet names ("4 devices now") beside the chart. The chart's rows are the recorder's, through the cache, not an entity's states. */
export const tileIds = (key: string | undefined): string[] => (key ? [key] : []);

/**
 * The ids the Thread tile, card and sheets read: every enabled sensor of the Thread RSSI integration (a device's status and its links, and the signal sensors, which change when it polls, every ten minutes by default). It reads the registries only, never a state,
 * and a house without the integration has none, so listening costs nothing.
 */
export function threadIds({hass}: Pick<PanelStore, 'hass'>): string[] {
  if (!hass) return [];
  return threadRssiIds(registriesOf(hass));
}
