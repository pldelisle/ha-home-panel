// networkFeature: the descriptor of the Network subject, which the registry lists and the shell draws the dock button, the page and the More word from.
// Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data, and its elements are linked by importing this module. Network is a dashboard (spec 44, ADR 0047): `dashboard` is the bar (`networkBar`) and
// the default layout (`networkLayout`) and the sheets (`<hp-switch-sheet>`: a gateway's or a switch's ports as on its front panel; `<hp-ap-sheet>`: an access point's devices, airtime, retries and health; `<hp-network-tile-history>`: a Wi-Fi network's device count over a day, a week, a month and a year; `<hp-internet-detail>`: the Internet's history over a day, a week, a month and a year; `<hp-connection-map>`: the connection map, every device of the house and its path to Home Assistant, opened by the Whole house button of the map card; ADR 0021), and its `items` are the kinds the page is made of (kinds.ts); the shell draws the bar and the page grid;
// the bar says whether the internet works (`networkBar`'s sub-line) and carries the firmware chip. The sheets are over the screen on every shape (`overSheets`, no `detailSheet`), and exist only while the sheet host has them open, so `pane` is only the sheets again.
// The Thread signal (spec 56) is the Thread RSSI integration's: the Thread health tile and card on the page, `<hp-thread-sheet>` (every device by router, weakest first or by room) and `<hp-thread-device>` (both directions of a device's link and its last 24 hours) over the screen.
// The subject is shown while the house has an enabled entity of the UniFi integration, the health bridge's sensors or the Thread RSSI integration's, and not otherwise; it is under More on a phone. The More word is `networkBrief`, the bar's line without the devices ("Online · 12 ms").
// Must not: draw or hold state, import another feature, or read an entity itself (the brief and the found line read the store they are given).
import {html, nothing} from 'lit';
import type {FeatureDescriptor, FeatureEnv} from '../../ui/feature.ts';
import {networkBar, networkLayout} from './dashboard.ts';
import {networkIds} from './ids.ts';
import {networkOf, type NetworkInputs} from './inputs.ts';
import {networkKinds} from './kinds.ts';
import {networkBrief} from './model.ts';
import {
  AP_SHEET,
  CONNECTIONS_SHEET,
  INTERNET_SHEET,
  SWITCH_SHEET,
  THREAD_DEVICE_SHEET,
  THREAD_SHEET,
  TILE_SHEET,
  apKeyOf,
  switchKeyOf,
  threadDeviceOf,
  tileKeyOf,
} from './sheets.ts';
import './ap-sheet.ts'; // defines <hp-ap-sheet>
import './connection-map.ts'; // defines <hp-connection-map>
import './internet-detail.ts'; // defines <hp-internet-detail>
import './switch-sheet.ts'; // defines <hp-switch-sheet>
import './thread/thread-device.ts'; // defines <hp-thread-device>
import './thread/thread-sheet.ts'; // defines <hp-thread-sheet>
import './tile-history.ts'; // defines <hp-network-tile-history>

// what the page reads before Home Assistant has answered: nothing
const NOTHING: NetworkInputs = {unifi: null, health: null, watch: [], thread: null};

// the dashboard's sheets: the ports of the device the sheet host has open, drawn only while it is; the access point's sheet and the Wi-Fi network's history, which exist only while they are open (a closed one holds no chart and asks for nothing); and the Internet detail, open only when asked for
const sheets = (env: FeatureEnv) => {
  const ap = env.sheetOpen(AP_SHEET) ? apKeyOf(env.sheetDetail(AP_SHEET)) : undefined;
  const tile = env.sheetOpen(TILE_SHEET) ? tileKeyOf(env.sheetDetail(TILE_SHEET)) : undefined;
  return html`<hp-switch-sheet
      .sel=${env.sheetOpen(SWITCH_SHEET) ? switchKeyOf(env.sheetDetail(SWITCH_SHEET)) : undefined}
    ></hp-switch-sheet
    >${ap ? html`<hp-ap-sheet .sel=${ap}></hp-ap-sheet>` : nothing}${
      tile ? html`<hp-network-tile-history .sel=${tile}></hp-network-tile-history>` : nothing
    }<hp-internet-detail .open=${env.sheetOpen(INTERNET_SHEET)}></hp-internet-detail>${
      env.sheetOpen(CONNECTIONS_SHEET)
        ? html`<hp-connection-map .detail=${env.sheetDetail(CONNECTIONS_SHEET)}></hp-connection-map>`
        : nothing
    }${
      env.sheetOpen(THREAD_SHEET)
        ? html`<hp-thread-sheet .detail=${env.sheetDetail(THREAD_SHEET)}></hp-thread-sheet>`
        : nothing
    }${
      env.sheetOpen(THREAD_DEVICE_SHEET) && threadDeviceOf(env.sheetDetail(THREAD_DEVICE_SHEET)).key
        ? html`<hp-thread-device .detail=${env.sheetDetail(THREAD_DEVICE_SHEET)}></hp-thread-device>`
        : nothing
    }`;
};

export const networkFeature: FeatureDescriptor = {
  key: 'network',
  title: 'network.title',
  icon: 'wifi',
  color: 'var(--m-teal)',
  phoneBar: false,
  // the tab is for a house that has the UniFi Network integration or the health bridge (the same read that fills the page); until the first states arrive it is shown, as the Car's is
  available: ({store}) => {
    const inputs = networkOf(store);
    return !store.hass || !!(inputs?.unifi || inputs?.health || inputs?.thread);
  },
  // what the welcome sheet lists (spec 42, Install 14): the network and its access points
  found: ({store}) => {
    const unifi = networkOf(store)?.unifi;
    if (!unifi) return null;
    return store.t('welcome.found.network', {n: unifi.devices.filter(device => device.kind === 'ap').length});
  },
  summary: ({store}) => {
    const inputs = networkOf(store);
    return inputs ? networkBrief(inputs, {t: store.t, fmt: store.fmt, now: Date.now()}) : null;
  },
  // the sheet is over the screen whichever page asked for it
  overSheets: [
    SWITCH_SHEET,
    AP_SHEET,
    TILE_SHEET,
    INTERNET_SHEET,
    CONNECTIONS_SHEET,
    THREAD_SHEET,
    THREAD_DEVICE_SHEET,
  ],
  items: networkKinds,
  dashboard: {
    header: ({store}) => networkBar(networkOf(store) ?? NOTHING, {t: store.t, fmt: store.fmt, now: Date.now()}),
    defaultLayout: (_cls, {store}) => {
      const inputs = networkOf(store);
      return inputs ? networkLayout(inputs) : [];
    },
    // the bar and the order of the items read the integration's entities and the bridge's sensors, and nothing else
    ids: store => networkIds(store),
    sheets,
  },
  pane: sheets,
};
export {mapIds, networkIds, wifiIds} from './ids.ts';
