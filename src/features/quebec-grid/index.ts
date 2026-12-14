// quebecFeature: the descriptor of the Québec grid subject, which the registry lists and the shell draws the rail, the page and the More word from.
// Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data, and its elements are linked by importing this module. The Québec grid is a dashboard (spec 44, ADR 0047, spec 55): `dashboard` is the bar (`quebecBar`, with the range tabs the pane holds),
// the default layout (`quebecLayout`) and the sheets (`<hp-quebec-pane>`: one chart sheet, ADR 0021, and the page's source line), and its `items` are the kinds the page is made of (kinds.ts); the shell draws the bar and the page grid, so `pane` is only the sheets again.
// The sheet is over the screen on every shape (`overSheets`). The subject is available while the house has the package's demand sensor (a house with none has no dock entry and no More row; before Home Assistant has answered it is shown, as the Network's is), and is not in the phone's bar (`phoneBar: false`): it is under More.
// The More word is the demand now ("21,271 MW").
// Must not: draw or hold state, import another feature, or read an entity itself (`gridOf` reads what the page needs).
import {html} from 'lit';
import {whole} from '../../core/i18n/format.ts';
import type {FeatureDescriptor, FeatureEnv} from '../../ui/feature.ts';
import './quebec-pane.ts'; // defines <hp-quebec-pane>
import {quebecBar, quebecLayout} from './dashboard.ts';
import {quebecIds} from './ids.ts';
import {gridOf} from './inputs.ts';
import {quebecKinds} from './kinds.ts';
import {CHART_SHEET} from './sheets.ts';

// the dashboard's sheet: the chart a card asked for, drawn only while the sheet host has it open, and the page's source line
const sheets = (env: FeatureEnv) =>
  html`<hp-quebec-pane .open=${env.sheetOpen(CHART_SHEET)} .detail=${env.sheetDetail(CHART_SHEET)}></hp-quebec-pane>`;

export const quebecFeature: FeatureDescriptor = {
  key: 'quebec',
  title: 'quebec.title',
  icon: 'tower',
  color: 'var(--c-home)',
  phoneBar: false,
  // the subject is the package's: shown while the house has its demand sensor; until the first states arrive it is shown, as Network's is
  available: ({store}) => !store.hass || gridOf(store) !== null,
  // the More word: the demand now, as the model's hero says it
  summary: ({store}) => {
    const demand = gridOf(store)?.reading.demand ?? null;
    return demand === null ? null : store.t('quebec.mw', {mw: whole(store.fmt, demand)});
  },
  overSheets: [CHART_SHEET],
  items: quebecKinds,
  dashboard: {
    header: ({store}) => quebecBar(gridOf(store), {t: store.t, fmt: store.fmt, now: Date.now()}),
    defaultLayout: () => quebecLayout(),
    ids: quebecIds,
    sheets,
  },
  pane: sheets,
};
export {quebecIds} from './ids.ts';
