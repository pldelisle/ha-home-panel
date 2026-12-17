// carFeature: the descriptor of the Car subject, which the registry lists and the shell draws the rail, the phone's bar and the pane from.
// Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data, and its elements are linked by importing this module. Car is a dashboard (spec 44, ADR 0047): `dashboard` is the bar (`carBar`), the default layout
// (`carLayout`) and the sheets (`<hp-car-pane>`: the detail with the part's trend first, and the charging history, ADR 0021), and its `items` are the kinds the page is made of (kinds.ts); the shell draws the bar and the page grid, so `pane` is
// only the sheets again. Both sheets are over the screen on every shape (`overSheets`, no `detailSheet`: a tablet no longer shows the detail in its page), whichever page asked for them: a tile of the dashboard, Home's tile, the live pill.
// It re-exports `glance`, the Home pane's tile reader (glance.ts, #267), and the ids that tile subscribes to (#268).
// Must not: draw or hold state, import another feature, or read an entity beyond what `findCar` reads.
import {html} from 'lit';
import './car-pane.ts'; // defines <hp-car-pane>
import {carBar, carLayout} from './dashboard.ts';
import {carOf, type CarFeatureInputs} from './inputs.ts';
import {carKinds} from './kinds.ts';
import {DETAIL_SHEET, HISTORY_SHEET} from './sheets.ts';
import {findCar} from '../../providers/fordpass.ts';
import type {FeatureDescriptor, FeatureEnv} from '../../ui/feature.ts';

// what the page reads before Home Assistant has answered: no car, no charger
const NOTHING: CarFeatureInputs = {
  ref: null,
  car: null,
  charger: {
    power: null,
    status: null,
    statusPresent: false,
    present: false,
    amps: {id: null, value: null, min: 6, max: 48, available: false},
    pause: {id: null, on: false, available: false},
    lock: {id: null, on: false, available: false},
    chargeNow: {id: null, on: false, available: false},
    night: {id: null, on: false, available: false},
    price: null,
    statusSince: null,
  },
  challengeRunning: false,
  challengeHolds: false,
  charging: null,
};

// the dashboard's sheets: the detail of a tile (the trend first, then its controls) and the charging history
const sheets = (env: FeatureEnv) =>
  html`<hp-car-pane
    .detailOpen=${env.sheetOpen(DETAIL_SHEET)}
    .detail=${env.sheetDetail(DETAIL_SHEET)}
    .historyOpen=${env.sheetOpen(HISTORY_SHEET)}
  ></hp-car-pane>`;

export const carFeature: FeatureDescriptor = {
  key: 'car',
  title: 'car.title',
  icon: 'car',
  color: 'var(--c-ev)',
  phoneBar: true,
  // what the welcome sheet lists (spec 42, Install 14)
  found: ({store}) => (store.hass && findCar(store.hass.states) ? store.t('welcome.found.car') : null),
  // a house with no FordPass car has nothing to show; until the first states arrive the tab is shown
  available: ({store}) => !store.hass || findCar(store.hass.states) !== null,
  // the sheets are over the screen whichever page asked for them: the dashboard's tile, Home's, the live pill's
  overSheets: [DETAIL_SHEET, HISTORY_SHEET],
  items: carKinds,
  dashboard: {
    header: ({store}) => carBar(carOf(store) ?? NOTHING, store),
    defaultLayout: (_cls, {store}) => {
      const inputs = carOf(store);
      return inputs ? carLayout(inputs) : [];
    },
    sheets,
  },
  pane: sheets,
};
export {glance} from './glance.ts';
export {carIds} from './ids.ts';
