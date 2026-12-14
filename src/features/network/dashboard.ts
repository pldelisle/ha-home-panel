// networkBar, networkLayout and the item keys: what Network is as a dashboard (spec 44, ADR 0047): the header bar's properties and the default items of the page, from the house's inputs.
// Pattern: pure functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), after Air's `dashboard.ts`: inputs in, the bar and the ordered keys of the page out, every word through `deps.t`.
// The page is the health tiles first (`network:health:<scope>`, `s`, one for each area the house's rules have) and the Thread health tile (`s`) where the house has the Thread RSSI integration (spec 56), then the Internet card (`l`) where the house has any sign of the internet, then the DNS card (`w`) where it has a DNS sensor of the bridge, then the Thread card (`w`) where it has the Thread RSSI integration, then a tile (`s`) for each Wi-Fi network, then a tile for each access point, then a card (`w`) for the gateway and for each switch, then the Devices card (`w`) where the house has one, then the map (`row`) while the house has a gateway, which ends the page; a house with no bridge has no health tile and a house with no UniFi has no other.
// The bar says "Network" and, under it, whether the internet works with how many devices are on the network and how fast it answers ("Online · 9 devices · 12 ms"), or that it can't check when every area of the bridge is unknown, and carries a chip when firmware updates are waiting.
// Must not: import Lit or the DOM, read an entity (`readNetwork` does), read the clock, word a string but through `deps.t`, or know the shell: a feature never imports it (ADR 0017).
import type {Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {Item, Size} from '../../core/layout.ts';
import type {ScopeKey} from '../../providers/home-health.ts';
import type {UnifiInputs} from '../../providers/unifi-network.ts';
import type {HeaderBarView} from '../../ui/feature.ts';
import type {NetworkInputs} from './inputs.ts';
import {hasDevices, hasDns, hasInternet, hasThread, networkLine} from './model.ts';
import {HEALTH_SCOPES, firmwareCount} from './rules.ts';

export const WIFI_PREFIX = 'network:wifi:';
export const AP_PREFIX = 'network:ap:';
export const DEVICE_PREFIX = 'network:device:';
export const HEALTH_PREFIX = 'network:health:';
/** The key of the map: one item, the full width. */
export const MAP_KEY = 'network:map';
/** The key of the Internet card: the one item of its kind. */
export const INTERNET_KEY = 'network:internet';
/** The key of the DNS card: the one item of its kind. */
export const DNS_KEY = 'network:dns';
/** The key of the Devices card: the one item of its kind. */
export const DEVICES_KEY = 'network:devices';
/** The key of the Thread card (spec 56): the one item of its kind. */
export const THREAD_KEY = 'network:thread';
/** The key of the Thread health tile (spec 56): an area's tile whose area is Thread, not a scope of the bridge. */
export const THREAD_TILE_KEY = `${HEALTH_PREFIX}thread`;
/** The `which` of a health tile that is Thread's. */
export const THREAD_AREA = 'thread';

/** The key of a Wi-Fi network's tile (the entity id of its device count names it) and the network a key names. */
export const wifiKey = (id: string): string => `${WIFI_PREFIX}${id}`;
export const wifiOfKey = (key: string): string => key.slice(WIFI_PREFIX.length);

/** The key of an access point's tile (its device registry id names it) and the access point a key names. */
export const apKey = (id: string): string => `${AP_PREFIX}${id}`;
export const apOfKey = (key: string): string => key.slice(AP_PREFIX.length);

/** The key of a gateway's or a switch's card (its device registry id names it) and the device a key names. */
export const deviceKey = (id: string): string => `${DEVICE_PREFIX}${id}`;
export const deviceOfKey = (key: string): string => key.slice(DEVICE_PREFIX.length);

/** The key of an area's health tile (the scope's name, `internet`, `dns`, `unifi` or `pihole`) and the scope a key names. */
export const healthKey = (scope: ScopeKey): string => `${HEALTH_PREFIX}${scope}`;
export const healthOfKey = (key: string): string => key.slice(HEALTH_PREFIX.length);

/** What the bar's words are made with. */
export interface NetworkBarDeps {
  t: Translate;
  fmt: Formatters;
  /** The instant the line tells "down for 4 min" against, in milliseconds: the bar reads no clock. */
  now: number;
}

/** The bar of the page: the Network badge and name, the internet's state with the devices and the response time under it ("Online · 9 devices · 12 ms"; "Can't check the network right now" when every area of the bridge is unknown), and a chip "2 updates" while firmware updates wait (the access points' too). */
export function networkBar(inputs: NetworkInputs, deps: NetworkBarDeps): HeaderBarView {
  const {t} = deps;
  const line = networkLine(inputs, deps);
  const firmware = firmwareCount(inputs.unifi);
  return {
    icon: 'wifi',
    color: 'var(--m-teal)',
    heading: t('network.title'),
    ...(line && {sub: line}),
    chips: firmware
      ? [{icon: 'download', text: t('network.updates', {n: firmware}), label: t('network.updatesLabel', {n: firmware})}]
      : [],
  };
}

/** Whether the house has a gateway, which the map hangs everything from. */
export const hasGateway = (unifi: UnifiInputs): boolean => unifi.devices.some(device => device.kind === 'gateway');

const item = (key: string, size: Size): Item => ({key, size});

/** The items of the page with nothing saved, the same for a phone, a tablet and a wide screen: the health tiles first (Internet, DNS, Network, Ad blocking), each `s`, then the Internet card, `l`, where the house has any sign of the internet, then the DNS card, `w`, where it has a DNS sensor of the bridge, then a tile for each Wi-Fi network, then one for each access point, each `s`, then a card for the gateway and for each switch, each `w`, then the Devices card, `w`, where the house has one, then the map, a `row`, when the house has a gateway. */
export function networkLayout(inputs: NetworkInputs): Item[] {
  const {unifi, health} = inputs;
  return [
    ...HEALTH_SCOPES.filter(scope => health?.scopes[scope]).map(scope => item(healthKey(scope), 's')),
    ...(hasThread(inputs) ? [item(THREAD_TILE_KEY, 's')] : []),
    ...(hasInternet(inputs) ? [item(INTERNET_KEY, 'l')] : []),
    ...(hasDns(inputs) ? [item(DNS_KEY, 'w')] : []),
    ...(hasThread(inputs) ? [item(THREAD_KEY, 'w')] : []),
    ...(unifi?.wlans.map(({id}) => item(wifiKey(id), 's')) ?? []),
    ...(unifi?.devices.filter(device => device.kind === 'ap').map(({id}) => item(apKey(id), 's')) ?? []),
    ...(unifi?.devices.filter(device => device.kind !== 'ap').map(({id}) => item(deviceKey(id), 'w')) ?? []),
    ...(hasDevices(inputs) ? [item(DEVICES_KEY, 'w')] : []),
    ...(unifi && hasGateway(unifi) ? [item(MAP_KEY, 'row')] : []),
  ];
}
