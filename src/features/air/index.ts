// airFeature: the descriptor of the Air subject, which the registry lists and the shell draws the rail, the pane and the More word from.
// Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data, and its elements are linked by importing this module. Air is a dashboard (spec 44, ADR 0047): `dashboard` is the bar (`airBar`), the default layout
// (`airLayout`) and the sheets (`<hp-air-pane>`: the detail, a reading's history and the outside air, ADR 0021), and its `items` are the kinds the page is made of (kinds.ts); the shell draws the bar and the page grid, so `pane` is only the sheets again.
// All three sheets are over the screen on every shape (`overSheets`, no `detailSheet`: a tablet no longer shows the detail in its page; Home's tile opens it over Home on a phone and shows the Air tab on a tablet, as Climate's, Energy's and Car's do). Its `room` part is the purifier cards of a room view and the room's
// humidity in its header (ADR 0039); the pane draws the sheets over it. The More word is `airBrief`, the legacy word and not the bar's sub-line; the tab is always shown.
// It re-exports `glance`, the Home pane's tile reader (glance.ts, #267), and the ids that tile subscribes to (#268).
// Must not: draw or hold state, import another feature, or read an entity itself (the brief line reads the store it is given).
import {html} from 'lit';
import './air-room-part.ts'; // defines <hp-air-room-part>
import './air-pane.ts'; // defines <hp-air-pane>
import {airBar, airLayout} from './dashboard.ts';
import {isHistoryRequest} from './history.ts';
import {airOf} from './inputs.ts';
import {airKinds} from './kinds.ts';
import {airBrief, airRoomAreas, roomHumidity} from './model.ts';
import {DETAIL_SHEET, HISTORY_SHEET, OUTSIDE_SHEET} from './sheets.ts';
import {registriesOf} from '../../core/registry.ts';
import type {PanelStore} from '../../core/store.ts';
import {milaRooms, type AirRoomInputs} from '../../providers/mila.ts';
import type {FeatureDescriptor, FeatureEnv} from '../../ui/feature.ts';
import {airIds} from './ids.ts';
import type {AirInputs} from './inputs.ts';

/** The purifiers of the house as the store knows it now; none before the house has been heard. */
const roomsOf = ({hass, names}: Pick<PanelStore, 'hass' | 'names'>): AirRoomInputs[] =>
  hass ? milaRooms(hass.states, registriesOf(hass), names) : [];

// what the page reads before Home Assistant has answered: no purifier, no station
const NOTHING: AirInputs = {rooms: [], outside: null, aqhi: null, aqhiId: null};

// the dashboard's sheets: the detail of every room and the outside air, a reading's history (and a room card's controls) and the outside air's
const sheets = (env: FeatureEnv) => {
  // the request is the object the tile sent, kept by the sheet host: the same one at every draw, so the pane is not asked to draw again
  const request = env.sheetOpen(HISTORY_SHEET) ? env.sheetDetail(HISTORY_SHEET) : undefined;
  return html`<hp-air-pane
    .detailOpen=${env.sheetOpen(DETAIL_SHEET)}
    .outsideOpen=${env.sheetOpen(OUTSIDE_SHEET)}
    .historyRequest=${isHistoryRequest(request) ? request : undefined}
  ></hp-air-pane>`;
};

export const airFeature: FeatureDescriptor = {
  key: 'air',
  title: 'air.title',
  icon: 'aq',
  color: 'var(--ok)',
  phoneBar: false,
  // what the welcome sheet lists (spec 42, Install 14): the purifiers
  found: ({store}) => {
    const {hass} = store;
    const n = hass ? milaRooms(hass.states, registriesOf(hass), store.names).length : 0;
    return n ? store.t('welcome.found.air', {n}) : null;
  },
  // the legacy word ("Good", "No purifiers") is not the bar's line ("2 purifiers · Good"), and More shows it unchanged
  summary: ({store}) => {
    const {hass} = store;
    if (!hass) return null;
    return airBrief(milaRooms(hass.states, registriesOf(hass), store.names), store.t);
  },
  // the sheets are over the screen whichever page asked for them: the dashboard's tile, a room view's, Home's
  overSheets: [DETAIL_SHEET, HISTORY_SHEET, OUTSIDE_SHEET],
  items: airKinds,
  dashboard: {
    header: ({store}) => airBar(airOf(store) ?? NOTHING, store),
    defaultLayout: (_cls, {store}) => {
      const inputs = airOf(store);
      return inputs ? airLayout(inputs) : [];
    },
    // the bar and the order of the items read the house's purifiers, the station and the AQHI, and nothing else
    ids: store => airIds(store),
    sheets,
  },
  pane: sheets,
  room: {
    // the areas the purifiers sit in; a purifier with no area is in no room view
    areas: ({store}) => airRoomAreas(roomsOf(store)),
    part: (_env, areaId) => html`<hp-air-room-part .areaId=${areaId}></hp-air-room-part>`,
    // the room's humidity, the mean of its purifiers' readings, rounded
    chip: ({store}, areaId) => roomHumidity(roomsOf(store), areaId, store),
    reading: ({store}, areaId) => {
      const text = roomHumidity(roomsOf(store), areaId, store);
      return text === null ? null : {icon: 'drop', text, label: store.t('room.reading.humidity', {n: text})};
    },
  },
};
export {glance} from './glance.ts';
export {airIds} from './ids.ts';
