// The Network item kinds (spec 44, spec 40, "The item registry"): a Wi-Fi network's tile and an access point's tile, each as a kind a page of the page grid can hold.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) for each, contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); one element, `<hp-network-item>`, draws both, told which by
// `which` and `sel`. A kind is known while the house has what it shows: a Wi-Fi network the integration lists, an access point it has a device for. The library lists the Wi-Fi networks under Sensors and the access points under Devices.
// Must not: read an entity but through `inputs.ts` (`networkOf`), draw (the element does), send a command, or import the shell or another feature.
import {html} from 'lit';
import type {Size} from '../../core/layout.ts';
import type {FeatureEnv, ItemContext, ItemKind} from '../../ui/feature.ts';
import {AP_PREFIX, WIFI_PREFIX, apKey, apOfKey, wifiKey, wifiOfKey} from './dashboard.ts';
import {networkOf} from './inputs.ts';
import './network-item.ts'; // defines <hp-network-item>
import type {ItemPart} from './network-item.ts';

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

const wlansOf = (env: FeatureEnv) => networkOf(env.store)?.unifi?.wlans ?? [];
const accessPointsOf = (env: FeatureEnv) =>
  (networkOf(env.store)?.unifi?.devices ?? []).filter(device => device.kind === 'ap');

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

/** Every kind Network contributes, in the order the library and a layout meet them. */
export const networkKinds: readonly ItemKind[] = [wifiKind, apKind];
