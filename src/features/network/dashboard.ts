// networkBar, networkLayout and the item keys: what Network is as a dashboard (spec 44, ADR 0047): the header bar's properties and the default items of the page, from the house's inputs.
// Pattern: pure functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), after Air's `dashboard.ts`: inputs in, the bar and the ordered keys of the page out, every word through `deps.t`.
// The page is a tile (`s`) for each Wi-Fi network, then a tile for each access point; a house with no UniFi has none of them. The bar says "Network" and, under it, how many devices are on the network, when the house can tell.
// Must not: import Lit or the DOM, read an entity (`readNetwork` does), read the clock, word a string but through `deps.t`, or know the shell: a feature never imports it (ADR 0017).
import type {Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {Item, Size} from '../../core/layout.ts';
import type {HeaderBarView} from '../../ui/feature.ts';
import type {NetworkInputs} from './inputs.ts';
import {networkModel} from './model.ts';

export const WIFI_PREFIX = 'network:wifi:';
export const AP_PREFIX = 'network:ap:';

/** The key of a Wi-Fi network's tile (the entity id of its device count names it) and the network a key names. */
export const wifiKey = (id: string): string => `${WIFI_PREFIX}${id}`;
export const wifiOfKey = (key: string): string => key.slice(WIFI_PREFIX.length);

/** The key of an access point's tile (its device registry id names it) and the access point a key names. */
export const apKey = (id: string): string => `${AP_PREFIX}${id}`;
export const apOfKey = (key: string): string => key.slice(AP_PREFIX.length);

/** What the bar's words are made with. */
export interface NetworkBarDeps {
  t: Translate;
  fmt: Formatters;
}

/** The bar of the page: the Network badge and name, and the number of devices on the network under it; no chips yet. */
export function networkBar(inputs: NetworkInputs, deps: NetworkBarDeps): HeaderBarView {
  const {line} = networkModel(inputs, deps);
  return {
    icon: 'wifi',
    color: 'var(--m-teal)',
    heading: deps.t('network.title'),
    ...(line && {sub: line}),
    chips: [],
  };
}

const item = (key: string, size: Size): Item => ({key, size});

/** The items of the page with nothing saved, the same for a phone, a tablet and a wide screen: a tile for each Wi-Fi network, then one for each access point, each `s`. */
export function networkLayout(inputs: NetworkInputs): Item[] {
  const {unifi} = inputs;
  if (!unifi) return [];
  return [
    ...unifi.wlans.map(({id}) => item(wifiKey(id), 's')),
    ...unifi.devices.filter(device => device.kind === 'ap').map(({id}) => item(apKey(id), 's')),
  ];
}
