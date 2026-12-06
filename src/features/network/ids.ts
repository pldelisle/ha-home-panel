// networkIds, wifiIds: the entity ids the Network page reads, so the store tells it only when one changes.
// Pattern: the union of what the rules read, with no id twice, after the store's per-element subscription (ADR 0012); it takes the store's public members and walks the registries only, never the states: the store ticks on every
// state change and the list must stay cheap.
// Must not: read a state's value or the clock, import a feature or the shell, or name an entity id (the house does).
import {registriesOf} from '../../core/registry.ts';
import type {PanelStore} from '../../core/store.ts';
import {unifiIds} from '../../providers/unifi-network.ts';

/** The translation keys of the entities the Wi-Fi networks' and the access points' tiles read: a network's device count, an access point's state and the devices on it. */
const WIFI_KEYS: ReadonlySet<string> = new Set(['wlan_clients', 'device_state', 'device_clients']);

/** The ids of every enabled entity of the UniFi integration: what the bar (its device count, which is the trackers') and the order of the page's items read; none before the house has been heard. */
export function networkIds({hass}: Pick<PanelStore, 'hass'>): string[] {
  return hass ? unifiIds(registriesOf(hass)) : [];
}

/** The ids the Wi-Fi networks' and the access points' tiles read: each network's device count and each access point's state and device count. */
export function wifiIds({hass}: Pick<PanelStore, 'hass'>): string[] {
  if (!hass) return [];
  const registries = registriesOf(hass);
  return unifiIds(registries).filter(id => WIFI_KEYS.has(registries.entities?.[id]?.translation_key ?? ''));
}
