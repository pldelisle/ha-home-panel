// The Network item kinds (spec 44, spec 40, "The item registry"): an area's health tile, the Internet card, the DNS card, a Wi-Fi network's tile, an access point's tile, a gateway's or a switch's card, the map of how the equipment connects, the Devices card and the Thread card (with the Thread health tile among the health tiles, spec 56), each as a kind a page of the page grid can hold.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) for each, contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); `<hp-network-item>` draws the three tiles, told which by
// `which` and `sel`, `<hp-internet-card>` the Internet card, `<hp-dns-card>` the DNS card, `<hp-equipment-card>` the card, which opens the device's sheet of ports, `<hp-network-map>` the map and `<hp-devices-card>` the Devices card. A kind is known while the house has what it shows: an area whose scope sensor
// exists and is not absent from the rules (#287's note 3), a Wi-Fi network the integration lists, an access point or a gateway or a switch it has a device for (an item of a device that is gone is hidden), the map while it has a gateway,
// the Devices card while there are trackers to count, devices to watch, or a count of the bridge's to say (the weak signals, the VPN users, a pool that is filling up), the Internet card while the house has any sign of the internet (a sensor of the bridge's, or the integration's line latency), the DNS card while the bridge has either of its DNS sensors.
// The library lists the health tiles and the Wi-Fi networks under Sensors, the access points and the equipment under Devices and the Internet card, the DNS card, the map and the Devices card under Cards.
// Must not: read an entity but through `inputs.ts` (`networkOf`), draw (the element does), send a command, or import the shell or another feature.
import {html} from 'lit';
import type {Size} from '../../core/layout.ts';
import type {FeatureEnv, ItemContext, ItemKind} from '../../ui/feature.ts';
import {
  AP_PREFIX,
  DEVICES_KEY,
  DNS_KEY,
  DEVICE_PREFIX,
  HEALTH_PREFIX,
  INTERNET_KEY,
  MAP_KEY,
  THREAD_AREA,
  THREAD_KEY,
  THREAD_TILE_KEY,
  WIFI_PREFIX,
  apKey,
  apOfKey,
  deviceKey,
  deviceOfKey,
  hasGateway,
  healthKey,
  healthOfKey,
  wifiKey,
  wifiOfKey,
} from './dashboard.ts';
import './devices-card.ts'; // defines <hp-devices-card>
import './dns-card.ts'; // defines <hp-dns-card>
import './equipment-card.ts'; // defines <hp-equipment-card>
import {networkOf} from './inputs.ts';
import './internet-card.ts'; // defines <hp-internet-card>
import {hasDevices, hasDns, hasInternet, hasThread} from './model.ts';
import './network-item.ts'; // defines <hp-network-item>
import './network-map.ts'; // defines <hp-network-map>
import './thread/thread-card.ts'; // defines <hp-thread-card>
import type {ItemPart} from './network-item.ts';
import {HEALTH_AREAS, HEALTH_SCOPES} from './rules.ts';

/** The item as the grid's child: the one element, told which part of Network it is and which network or access point. */
const draw = (which: ItemPart, sel: string) =>
  function template(key: string, size: Size, _env: FeatureEnv, ctx: ItemContext) {
    return html`<hp-network-item
      data-key=${key}
      data-size=${size}
      .which=${which}
      .sel=${sel}
      .active=${ctx.active}
    ></hp-network-item>`;
  };

const healthScopesOf = (env: FeatureEnv) => HEALTH_SCOPES.filter(scope => networkOf(env.store)?.health?.scopes[scope]);
const wlansOf = (env: FeatureEnv) => networkOf(env.store)?.unifi?.wlans ?? [];
const accessPointsOf = (env: FeatureEnv) =>
  (networkOf(env.store)?.unifi?.devices ?? []).filter(device => device.kind === 'ap');

const equipmentOf = (env: FeatureEnv) =>
  (networkOf(env.store)?.unifi?.devices ?? []).filter(device => device.kind !== 'ap');

const hasMap = (env: FeatureEnv): boolean => {
  const unifi = networkOf(env.store)?.unifi;
  return !!unifi && hasGateway(unifi);
};

const hasThreadArea = (env: FeatureEnv): boolean => {
  const inputs = networkOf(env.store);
  return !!inputs && hasThread(inputs);
};

/**
 * `network:health:<scope>`: an area's health tile (Internet, DNS, Network or Ad blocking), its state in a word and the line of its top issue; and `network:health:thread` (spec 56), the Thread network's: its word, "Thread" with the worst problem and a meter of how the links are, which
 * opens the Thread sheet. The Thread tile is known while the house has the Thread RSSI integration, and comes after the bridge's tiles.
 */
export const healthKind: ItemKind = {
  prefix: HEALTH_PREFIX,
  group: 'sensors',
  sizes: ['s', 'w'],
  default: 's',
  keys: env => [...healthScopesOf(env).map(healthKey), ...(hasThreadArea(env) ? [THREAD_TILE_KEY] : [])],
  known: (key, env) =>
    key === THREAD_TILE_KEY ? hasThreadArea(env) : healthScopesOf(env).some(scope => scope === healthOfKey(key)),
  name: (key, env) => {
    if (key === THREAD_TILE_KEY) return env.store.t('network.healthItem', {area: env.store.t('network.thread.title')});
    const scope = HEALTH_SCOPES.find(candidate => candidate === healthOfKey(key));
    return scope ? env.store.t('network.healthItem', {area: env.store.t(HEALTH_AREAS[scope])}) : key;
  },
  template: (key, size, env, ctx) =>
    draw('health', key === THREAD_TILE_KEY ? THREAD_AREA : healthOfKey(key))(key, size, env, ctx),
};

/** `network:wifi:<entity id>`: a Wi-Fi network's tile, its name and how many devices are on it. */
export const wifiKind: ItemKind = {
  prefix: WIFI_PREFIX,
  group: 'sensors',
  sizes: ['s', 'w'],
  default: 's',
  keys: env => wlansOf(env).map(({id}) => wifiKey(id)),
  known: (key, env) => wlansOf(env).some(({id}) => id === wifiOfKey(key)),
  name: (key, env) => {
    const wlan = wlansOf(env).find(({id}) => id === wifiOfKey(key));
    return wlan ? env.store.t('network.wifiItem', {name: wlan.name}) : key;
  },
  template: (key, size, env, ctx) => draw('wifi', wifiOfKey(key))(key, size, env, ctx),
};

/** `network:ap:<device id>`: an access point's tile, its name, whether it is online and how many devices are on it. */
export const apKind: ItemKind = {
  prefix: AP_PREFIX,
  group: 'devices',
  sizes: ['s', 'w'],
  default: 's',
  keys: env => accessPointsOf(env).map(({id}) => apKey(id)),
  known: (key, env) => accessPointsOf(env).some(({id}) => id === apOfKey(key)),
  name: (key, env) => accessPointsOf(env).find(({id}) => id === apOfKey(key))?.name ?? key,
  template: (key, size, env, ctx) => draw('ap', apOfKey(key))(key, size, env, ctx),
};

/** `network:device:<device id>`: the card of the gateway or of a switch, its state, how long it has been up, its CPU and memory and its temperature. Wide, and only wide: the card has its rings beside its words. */
export const deviceKind: ItemKind = {
  prefix: DEVICE_PREFIX,
  group: 'devices',
  sizes: ['w'],
  default: 'w',
  keys: env => equipmentOf(env).map(({id}) => deviceKey(id)),
  known: (key, env) => equipmentOf(env).some(({id}) => id === deviceOfKey(key)),
  name: (key, env) => equipmentOf(env).find(({id}) => id === deviceOfKey(key))?.name ?? key,
  template: (key, size, _env, ctx) =>
    html`<hp-equipment-card
      data-key=${key}
      data-size=${size}
      .sel=${deviceOfKey(key)}
      .active=${ctx.active}
    ></hp-equipment-card>`,
};

/** `network:map`: how the equipment connects, the full width; known while the house has a gateway. */
export const mapKind: ItemKind = {
  prefix: MAP_KEY,
  group: 'cards',
  sizes: ['row'],
  default: 'row',
  keys: env => (hasMap(env) ? [MAP_KEY] : []),
  known: (_key, env) => hasMap(env),
  name: (_key, env) => env.store.t('network.map.title'),
  template: (key, size, _env, ctx) =>
    html`<hp-network-map data-key=${key} data-size=${size} .active=${ctx.active}></hp-network-map>`,
};

const hasDevicesCard = (env: FeatureEnv): boolean => {
  const inputs = networkOf(env.store);
  return !!inputs && hasDevices(inputs);
};

const hasInternetCard = (env: FeatureEnv): boolean => {
  const inputs = networkOf(env.store);
  return !!inputs && hasInternet(inputs);
};

/**
 * `network:internet`: whether the internet works, the line in use, how fast it answers, the speed now, the last speed test against the plan and the drops this month. As tall as its lines (`data-fit`), with the response time's 24-hour sparkline; it opens the Internet detail
 * (`INTERNET_SHEET`) while the house has a sensor to chart, and is no button otherwise.
 */
export const internetKind: ItemKind = {
  prefix: INTERNET_KEY,
  group: 'cards',
  sizes: ['w', 'l', 'row'],
  default: 'l',
  keys: env => (hasInternetCard(env) ? [INTERNET_KEY] : []),
  known: (key, env) => key === INTERNET_KEY && hasInternetCard(env),
  name: (_key, env) => env.store.t('network.item.internet'),
  template: (key, size, _env, ctx) =>
    html`<hp-internet-card data-key=${key} data-size=${size} data-fit .active=${ctx.active}></hp-internet-card>`,
};

const hasDnsCard = (env: FeatureEnv): boolean => {
  const inputs = networkOf(env.store);
  return !!inputs && hasDns(inputs);
};

/**
 * `network:dns`: the share of lookups the ad blocker stopped in the last 24 hours and how fast DNS answers, a line each, absent when its sensor is. As tall as its lines (`data-fit`); it opens nothing, so it is no button.
 * Known while the bridge has either DNS sensor, so a house without the package has no DNS card.
 */
export const dnsKind: ItemKind = {
  prefix: DNS_KEY,
  group: 'cards',
  sizes: ['w', 'row'],
  default: 'w',
  keys: env => (hasDnsCard(env) ? [DNS_KEY] : []),
  known: (key, env) => key === DNS_KEY && hasDnsCard(env),
  name: (_key, env) => env.store.t('network.item.dns'),
  template: (key, size, _env, ctx) =>
    html`<hp-dns-card data-key=${key} data-size=${size} data-fit .active=${ctx.active}></hp-dns-card>`,
};

/**
 * `network:devices`: how many devices are connected, the bridge's weak-signal and VPN counts and any DHCP pool at 80 percent or more, and the devices the config watches with whether each is online and its wired link speed. The card is as tall as its rows (`data-fit`), so a long list is not clipped.
 * It opens nothing yet.
 */
export const devicesKind: ItemKind = {
  prefix: DEVICES_KEY,
  group: 'cards',
  sizes: ['w', 'row'],
  default: 'w',
  keys: env => (hasDevicesCard(env) ? [DEVICES_KEY] : []),
  known: (key, env) => key === DEVICES_KEY && hasDevicesCard(env),
  name: (_key, env) => env.store.t('network.item.devices'),
  template: (key, size, _env, ctx) =>
    html`<hp-devices-card data-key=${key} data-size=${size} data-fit .active=${ctx.active}></hp-devices-card>`,
};

/**
 * `network:thread`: how well the Thread devices and their routers hear each other (spec 56): the four figures, what needs attention, worst first, and the way into the Thread sheet and the map. As tall as its list (`data-fit`). Known while the house has the Thread RSSI integration.
 */
export const threadKind: ItemKind = {
  prefix: THREAD_KEY,
  group: 'cards',
  sizes: ['w', 'row'],
  default: 'w',
  keys: env => (hasThreadArea(env) ? [THREAD_KEY] : []),
  known: (key, env) => key === THREAD_KEY && hasThreadArea(env),
  name: (_key, env) => env.store.t('network.item.thread'),
  template: (key, size, _env, ctx) =>
    html`<hp-thread-card data-key=${key} data-size=${size} data-fit .active=${ctx.active}></hp-thread-card>`,
};

/** Every kind Network contributes, in the order the library and a layout meet them. */
export const networkKinds: readonly ItemKind[] = [
  healthKind,
  internetKind,
  dnsKind,
  threadKind,
  wifiKind,
  apKind,
  deviceKind,
  devicesKind,
  mapKind,
];
