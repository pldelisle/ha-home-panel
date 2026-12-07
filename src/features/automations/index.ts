// automationsFeature: the descriptor of the Automations subject, which the registry lists and the shell draws the rail, the page and
// the More word from. Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data, and its elements are linked by importing this module. The tab is always shown.
// The page is a dashboard (spec 44, Dashboards 12): a header bar ("3 runs today", "Next 6:00 pm") over three cards on the page grid, Today, Last completed and Every automation, each a full row (`kinds.ts`);
// it stays mostly a page of three cards. The flow's sheet, which a phone's list row opens, is bound to the sheet host's answer (ADR 0021) in `sheets`, drawn over whichever tab is shown, so there is no `overSheets`: the page is the tab then.
// Must not: draw or hold state, import another feature, or read an entity itself (the brief reads the store it is given).
import {html} from 'lit';
import './automations-sheet.ts'; // defines <hp-automations-sheet>
import {automationsHeader} from './bar.ts';
import {automationIds} from './ids.ts';
import {AUTOMATIONS_COLOR, AUTOMATIONS_ICON} from './identity.ts';
import {automationsKind} from './kinds.ts';
import {automationsBrief} from './model.ts';
import {FLOW_SHEET} from './sheets.ts';
import {automationsOf} from '../../providers/automations.ts';
import type {FeatureDescriptor, FeatureEnv} from '../../ui/feature.ts';

// the flow's sheet: drawn while the sheet host has it open, a phone's list row asks for it
const sheets = (env: FeatureEnv) =>
  html`<hp-automations-sheet .flowOpen=${env.sheetOpen(FLOW_SHEET)}></hp-automations-sheet>`;

export const automationsFeature: FeatureDescriptor = {
  key: 'auto',
  title: 'auto.title',
  shortTitle: 'auto.short',
  icon: AUTOMATIONS_ICON,
  color: AUTOMATIONS_COLOR,
  phoneBar: false,
  // what the welcome sheet lists (spec 42, Install 14)
  found: ({store}) => {
    const n = store.hass ? automationsOf(store.hass.states, store.names).length : 0;
    return n ? store.t('automations.count', {n}) : null;
  },
  summary: ({store}) => (store.hass ? automationsBrief(automationsOf(store.hass.states, store.names), store.t) : null),
  items: [automationsKind],
  dashboard: {
    header: automationsHeader,
    // Today, the flow cards, then the list: one card to a row on every screen (a phone has no flow card, `kinds.ts`)
    defaultLayout: () => [
      {key: 'auto:today', size: 'row'},
      {key: 'auto:flow', size: 'row'},
      {key: 'auto:list', size: 'row'},
    ],
    ids: automationIds,
    sheets,
  },
  // the dashboard replaces the pane; what it draws is the sheet, which `dashboard.sheets` places
  pane: sheets,
};
