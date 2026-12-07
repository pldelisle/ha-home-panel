// networkIds, wifiIds, equipmentIds, mapIds, switchIds, deviceIds: the entity ids the Network page reads, so the store tells it only when one changes.
// Pattern: the union of what the rules read, with no id twice, after the store's per-element subscription (ADR 0012); it takes the store's public members and walks the registries only, never the states: the store ticks on every
// state change and the list must stay cheap.
// Must not: read a state's value or the clock, import a feature or the shell, or name an entity id (the house does).
import {registriesOf} from '../../core/registry.ts';
import type {PanelStore} from '../../core/store.ts';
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

/** The ids of every enabled entity of the UniFi integration: what the bar (its device count, which is the trackers') and the order of the page's items read; none before the house has been heard. */
export function networkIds({hass}: Pick<PanelStore, 'hass'>): string[] {
  return hass ? unifiIds(registriesOf(hass)) : [];
}

/** The translation key of a wired client's link speed: the one sensor of the integration the Devices card reads besides the trackers. */
const WIRED_KEY = 'wired_client_link_speed';

/** The ids the Wi-Fi networks' and the access points' tiles read: each network's device count and each access point's state and device count. */
export function wifiIds({hass}: Pick<PanelStore, 'hass'>): string[] {
  if (!hass) return [];
  const registries = registriesOf(hass);
  return unifiIds(registries).filter(id => WIFI_KEYS.has(registries.entities?.[id]?.translation_key ?? ''));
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
 * The ids the Devices card reads: the integration's trackers (the count of those that are home), the wired clients' link speeds and the config's watched devices, and nothing else. About sixty trackers change often, so
 * only this card listens to them.
 */
export function deviceIds({hass, config}: Pick<PanelStore, 'hass' | 'config'>): string[] {
  if (!hass) return [];
  const registries = registriesOf(hass);
  const own = unifiIds(registries).filter(
    id => id.startsWith('device_tracker.') || registries.entities?.[id]?.translation_key === WIRED_KEY,
  );
  return [...new Set([...own, ...config.network.watch])];
}
