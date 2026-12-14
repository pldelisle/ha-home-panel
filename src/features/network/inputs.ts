// readNetwork: the UniFi network of the house, its health bridge, its watched devices and its Thread signal, read into the inputs the model takes.
// Pattern: a composition of readers (ADR 0025): the UniFi provider (`unifi`), the health bridge's provider (`health`), the watched devices (`watch`) and the Thread RSSI provider (`thread`, spec 56), so the feature knows no integration's naming and the model reads one shape.
// Must not: rate or word anything, read the clock, or touch the DOM or `hass`.
import type {ResolvedConfig} from '../../core/config.ts';
import type {HassEntities, Registries} from '../../core/hass.ts';
import type {Names} from '../../core/i18n/names.ts';
import {registriesOf} from '../../core/registry.ts';
import type {PanelStore} from '../../core/store.ts';
import {homeHealth, type HealthInputs} from '../../providers/home-health.ts';
import {threadRssi, type ThreadInputs} from '../../providers/thread-rssi.ts';
import {unifiNetwork, type UnifiInputs} from '../../providers/unifi-network.ts';
import {watchList, type WatchedDevice} from './rules.ts';

export interface NetworkInputs {
  /** The UniFi integration's equipment, Wi-Fi networks and clients; null when the house has no enabled entity of the platform. */
  unifi: UnifiInputs | null;
  /** The health bridge's reading (Internet, DNS, Network and Ad blocking); null for a house without the bridge. */
  health: HealthInputs | null;
  /** The devices the config's `network.watch` names, each online or not (`watchList`); empty without the option. */
  watch: WatchedDevice[];
  /** The Thread RSSI integration's devices, their links and signal sensors (spec 56); null for a house without the integration. */
  thread: ThreadInputs | null;
}

/** The inputs of the house at these states, with the watched devices the config names (`network.watch`) and the bridge's sensors where its `entities` put them. */
export function readNetwork(
  states: HassEntities,
  registries: Registries,
  config: Pick<ResolvedConfig, 'entities' | 'network'>,
  names: Names,
): NetworkInputs {
  const unifi = unifiNetwork(states, registries, names);
  return {
    unifi,
    health: homeHealth(states, config),
    watch: watchList(config.network.watch, states, names, unifi, registries),
    thread: threadRssi(states, registries, names, config),
  };
}

// the inputs last read for a hass: the page's items each ask whether the house has them, and every item would read the house again for the same hass (Home Assistant hands over a new one for each change)
const memo = new WeakMap<object, {names: object; config: object; inputs: NetworkInputs}>();

/**
 * The house's Network inputs as the store has them now, or null before Home Assistant has answered: `readNetwork` over the store's hass, kept for as long as the hass, the names and the config are the same objects, so a page of a
 * dozen items that each ask "does the house have this" reads the house once for each change.
 */
export function networkOf({hass, names, config}: Pick<PanelStore, 'hass' | 'names' | 'config'>): NetworkInputs | null {
  if (!hass) return null;
  const hit = memo.get(hass);
  if (hit && hit.names === names && hit.config === config) return hit.inputs;
  const inputs = readNetwork(hass.states, registriesOf(hass), config, names);
  memo.set(hass, {names, config, inputs});
  return inputs;
}
