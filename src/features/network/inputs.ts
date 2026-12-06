// readNetwork: the UniFi network of the house, read into the inputs the model takes.
// Pattern: a composition of readers (ADR 0025): the UniFi provider today, the health bridge's provider when its ticket comes (`health`), so the feature knows no integration's naming and the model reads one shape.
// Must not: rate or word anything, read the clock, or touch the DOM or `hass`.
import type {HassEntities, Registries} from '../../core/hass.ts';
import type {Names} from '../../core/i18n/names.ts';
import {registriesOf} from '../../core/registry.ts';
import type {PanelStore} from '../../core/store.ts';
import {unifiNetwork, type UnifiInputs} from '../../providers/unifi-network.ts';

export interface NetworkInputs {
  /** The UniFi integration's equipment, Wi-Fi networks and clients; null when the house has no enabled entity of the platform. */
  unifi: UnifiInputs | null;
  /** The health bridge's reading (Internet, DNS, Ad blocking); null until its provider exists, and for a house without the bridge. */
  health: null;
}

/** The inputs of the house at these states. */
export const readNetwork = (states: HassEntities, registries: Registries, names: Names): NetworkInputs => ({
  unifi: unifiNetwork(states, registries, names),
  health: null,
});

// the inputs last read for a hass: the page's items each ask whether the house has them, and every item would read the house again for the same hass (Home Assistant hands over a new one for each change)
const memo = new WeakMap<object, {names: object; inputs: NetworkInputs}>();

/**
 * The house's Network inputs as the store has them now, or null before Home Assistant has answered: `readNetwork` over the store's hass, kept for as long as the hass and the names are the same objects, so a page of a
 * dozen items that each ask "does the house have this" reads the house once for each change.
 */
export function networkOf({hass, names}: Pick<PanelStore, 'hass' | 'names'>): NetworkInputs | null {
  if (!hass) return null;
  const hit = memo.get(hass);
  if (hit && hit.names === names) return hit.inputs;
  const inputs = readNetwork(hass.states, registriesOf(hass), names);
  memo.set(hass, {names, inputs});
  return inputs;
}
