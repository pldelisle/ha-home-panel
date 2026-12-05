// energyFeature: the descriptor of the Energy subject, which the registry lists and the shell draws the rail, the pane and the More word from.
// Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data, and its elements are linked by importing this module. Energy is a dashboard (spec 44, ADR 0047): `dashboard` is the bar (`energyBar`), the default layout
// (`energyLayout`) and the sheets (`<hp-energy-pane>`: the history, the water heater's card, Hilo's, a load's and the energy rings', ADR 0021), and its `items` are the kinds the page is made of (kinds.ts); the shell draws the bar and the page grid, so `pane` is only the sheets again.
// All five sheets are over the screen on every shape (`overSheets`, no `detailSheet`: a tablet no longer shows the detail in its page); Home's Energy and Water heater tiles ask for the history's and the water heater's, over Home or over the page.
// The More word is `moreWord` (glance.ts), the legacy panel's rule (#277); the tab is always shown. It re-exports `glance` and `waterGlance`, the Home pane's two tile readers (glance.ts, #267), and the ids they subscribe to (#268).
// Must not: draw or hold state, import another feature, or read an entity beyond what `energyOf` reads.
import {html} from 'lit';
import './energy-pane.ts'; // defines <hp-energy-pane>
import {energyBar, energyLayout} from './dashboard.ts';
import {energyIds} from './ids.ts';
import {energyOf} from './inputs.ts';
import {energyKinds} from './kinds.ts';
import {DETAIL_SHEET, HILO_SHEET, LOAD_SHEET, RINGS_SHEET, WATER_SHEET} from './sheets.ts';
import type {FeatureDescriptor, FeatureEnv} from '../../ui/feature.ts';
import {moreWord} from './glance.ts';

// the dashboard's sheets: the history, the water heater's card, Hilo's, a load's history and the energy rings
const sheets = (env: FeatureEnv) =>
  html`<hp-energy-pane
    .detailOpen=${env.sheetOpen(DETAIL_SHEET)}
    .detail=${env.sheetDetail(DETAIL_SHEET)}
    .waterOpen=${env.sheetOpen(WATER_SHEET)}
    .hiloOpen=${env.sheetOpen(HILO_SHEET)}
    .loadOpen=${env.sheetOpen(LOAD_SHEET)}
    .loadDetail=${env.sheetDetail(LOAD_SHEET)}
    .ringsOpen=${env.sheetOpen(RINGS_SHEET)}
  ></hp-energy-pane>`;

export const energyFeature: FeatureDescriptor = {
  key: 'energy',
  title: 'energy.title',
  icon: 'bolt',
  color: 'var(--c-grid)',
  phoneBar: false,
  // what the welcome sheet lists (spec 42, Install 14): a grid power sensor the house has, the page showing with or without one
  found: ({store}) => (energyOf(store)?.metered ? store.t('welcome.found.energy') : null),
  // the legacy word ("3.24 kW now"), not the page's sub-line
  summary: ({store}) => moreWord(store),
  // the sheets are over the screen whichever page asked for them: the dashboard's tile, Home's Energy tile, Home's Water heater tile
  overSheets: [DETAIL_SHEET, WATER_SHEET, HILO_SHEET, LOAD_SHEET, RINGS_SHEET],
  items: energyKinds,
  dashboard: {
    header: ({store}) => {
      const inputs = energyOf(store);
      // before Home Assistant has answered the bar is the page's name alone
      return inputs
        ? energyBar(inputs, store)
        : {icon: 'bolt', color: 'var(--c-grid)', heading: store.t('energy.title'), chips: []};
    },
    defaultLayout: (_cls, {store}) => {
      const inputs = energyOf(store);
      return inputs ? energyLayout(inputs) : [];
    },
    ids: energyIds,
    sheets,
  },
  pane: sheets,
};
export {glance, waterGlance, type GlanceDeps} from './glance.ts';
export {energyIds} from './ids.ts';
