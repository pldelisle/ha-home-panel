// networkFeature: the descriptor of the Network subject, which the registry lists and the shell draws the dock button, the page and the More word from.
// Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data, and its elements are linked by importing this module. Network is a dashboard (spec 44, ADR 0047): `dashboard` is the bar (`networkBar`) and
// the default layout (`networkLayout`), and its `items` are the kinds the page is made of (kinds.ts); the shell draws the bar and the page grid; the bar carries the firmware chip. It has no sheet yet (they come with their tickets), so `pane` returns nothing.
// The subject is shown while the house has an enabled entity of the UniFi integration, and not otherwise; it is under More on a phone. The More word is `networkBrief`, the bar's line.
// Must not: draw or hold state, import another feature, or read an entity itself (the brief and the found line read the store they are given).
import {html} from 'lit';
import type {FeatureDescriptor} from '../../ui/feature.ts';
import {networkBar, networkLayout} from './dashboard.ts';
import {networkIds} from './ids.ts';
import {networkOf, type NetworkInputs} from './inputs.ts';
import {networkKinds} from './kinds.ts';
import {networkBrief} from './model.ts';

// what the page reads before Home Assistant has answered: nothing
const NOTHING: NetworkInputs = {unifi: null, health: null};

export const networkFeature: FeatureDescriptor = {
  key: 'network',
  title: 'network.title',
  icon: 'wifi',
  color: 'var(--m-teal)',
  phoneBar: false,
  // the tab is for a house that has the UniFi Network integration (the same read that fills the page); until the first states arrive it is shown, as the Car's is
  available: ({store}) => !store.hass || !!networkOf(store)?.unifi,
  // what the welcome sheet lists (spec 42, Install 14): the network and its access points
  found: ({store}) => {
    const unifi = networkOf(store)?.unifi;
    if (!unifi) return null;
    return store.t('welcome.found.network', {n: unifi.devices.filter(device => device.kind === 'ap').length});
  },
  summary: ({store}) => {
    const inputs = networkOf(store);
    return inputs ? networkBrief(inputs, store.t) : null;
  },
  items: networkKinds,
  dashboard: {
    header: ({store}) => networkBar(networkOf(store) ?? NOTHING, store),
    defaultLayout: (_cls, {store}) => {
      const inputs = networkOf(store);
      return inputs ? networkLayout(inputs) : [];
    },
    // the bar and the order of the items read the integration's entities and nothing else
    ids: store => networkIds(store),
  },
  // no sheet yet
  pane: () => html``,
};
export {mapIds, networkIds, wifiIds} from './ids.ts';
