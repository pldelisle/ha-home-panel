// lightsFeature: the descriptor of the Lights subject, which the registry lists and the shell draws the rail, the phone's bar and the pane from.
// Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data, and its elements are linked by importing this module. Lights is a dashboard (spec 44, ADR 0047): `dashboard` is the bar (`lightsBar`, with the All off pill
// as its own element), the default layout (`lightsLayout`) and the sheets (`<hp-lights-pane>`: a room's, which fills the screen with its history below, and the history of a lamp, ADR 0021), and its `items` are the kinds
// the page is made of (`light:<key>`, `lights:other` and `lamp:<id>`; the Scenes row is the shell's); the shell draws the bar and the page grid, so `pane` is only the sheets again. Edit mode is the shell's (a feature never imports it) and
// saves the layout under `lights`; the old `light_order` is read as the default order, and Reset this page shadows it (`lightsResetPlan`). Lights sits on the phone's bar, so the More page never lists it and it has no summary.
// Its `room` part is the Lights tiles of a room view (ADR 0039) and the lights capsule of the room's card (spec 30, A6). It re-exports `glance`, the Home pane's tile reader (glance.ts, #267), and the ids that tile subscribes to (#268).
// Its `dockActions` are the hold's menu on the dock button (spec 50).
// Must not: draw or hold state, import another feature, or read an entity itself.
import {html} from 'lit';
import './all-off.ts'; // defines <hp-lights-all-off>
import {lightsBar, lightsLayout, litCount} from './dashboard.ts';
import {lightsDockActions} from './dock-actions.ts';
import {lightIds} from './ids.ts';
import {adaptiveReading, houseLightTiles, lightRoomItems, lightRoomUnits, readLights} from './inputs.ts';
import {lightsKinds} from './kinds.ts';
import {lightsResetPlan} from './layout.ts';
import {lightRoomAreas} from './model.ts';
import {lightsCapsule, lightsSummary} from './room-capsule.ts';
import {HISTORY_SHEET, ROOM_SHEET, historyOf, roomKeyOf} from './sheets.ts';
import './lights-pane.ts'; // defines <hp-lights-pane>
import './lights-room.ts'; // defines <hp-lights-room>
import {registriesOf} from '../../core/registry.ts';
import {lightAreas} from '../../providers/light-areas.ts';
import type {FeatureDescriptor, FeatureEnv} from '../../ui/feature.ts';

// the dashboard's sheets: a room's, which the room's tile asks for, and the history of a lamp or of the day's colour temperature
const sheets = (env: FeatureEnv) =>
  html`<hp-lights-pane
    .roomKey=${env.sheetOpen(ROOM_SHEET) ? roomKeyOf(env.sheetDetail(ROOM_SHEET)) : undefined}
    .history=${env.sheetOpen(HISTORY_SHEET) ? historyOf(env.sheetDetail(HISTORY_SHEET)) : undefined}
  ></hp-lights-pane>`;

export const lightsFeature: FeatureDescriptor = {
  key: 'lights',
  title: 'lights.title',
  icon: 'bulb',
  color: 'var(--warn)',
  phoneBar: true,
  // what the welcome sheet lists (spec 42, Install 14): the house's lights and the rooms they are in
  found: ({store}) => {
    const {hass} = store;
    if (!hass) return null;
    const areas = lightAreas(hass.states, registriesOf(hass), store.names, store.config);
    const lights = areas.reduce((n, area) => n + area.ids.length, 0);
    const rooms = new Set(areas.flatMap(area => (area.areaId ? [area.areaId] : []))).size;
    return lights ? store.t('welcome.found.lights', {lights, rooms}) : null;
  },
  // a hold on the dock button: All off and the house's first scenes (spec 50, ADR 0071)
  dockActions: ({store}) => lightsDockActions(store),
  // the sheets are over the screen whichever page asked for them: the dashboard's tile, a room view's, Home's
  overSheets: [ROOM_SHEET, HISTORY_SHEET],
  // the tiles and cards of the page, and the Lights tiles of Home and the room views, are items of the arrangeable pages (spec 40)
  items: lightsKinds,
  dashboard: {
    header: ({store}) => {
      const states = store.hass?.states;
      const tiles = houseLightTiles(store);
      const bar = lightsBar(
        {lit: litCount(tiles), adaptive: states ? adaptiveReading(tiles, states) : null},
        {t: store.t},
      );
      return {...bar, pills: html`<hp-lights-all-off slot="chips"></hp-lights-all-off>`};
    },
    defaultLayout: (cls, {store, systemData}) => {
      const {hass} = store;
      if (!hass) return [];
      const inputs = readLights(hass.states, registriesOf(hass), store.names, store.config, systemData ?? null, cls);
      return lightsLayout(inputs.tiles);
    },
    ids: store => lightIds(store),
    // the old `light_order` is the default order until a layout is saved: a reset saves an empty layout of the class, so that the default order comes back and `light_order` stays for an older panel
    resetPlan: lightsResetPlan,
    sheets,
  },
  pane: sheets,
  room: {
    // the areas the lights sit in; the Other tile (no area) is never a room
    areas: ({store}) => {
      const {hass} = store;
      return hass ? lightRoomAreas(lightAreas(hass.states, registriesOf(hass), store.names, store.config)) : [];
    },
    // a tile of the room is a `light:` item of the room's page, so that the lamp used most can come first (spec 40, C12)
    items: ({store, systemData}, areaId, cls) => lightRoomItems(store, areaId, systemData, cls),
    units: ({store, systemData}, areaId, cls) => lightRoomUnits(store, areaId, systemData, cls),
    part: (_env, areaId) => html`<hp-lights-room .areaId=${areaId}></hp-lights-room>`,
    // the end of the room's Lights heading: how many of its lights are on, of how many (ADR 0074)
    summary: ({store}, areaId) => {
      const {hass} = store;
      return hass
        ? lightsSummary(
            lightAreas(hass.states, registriesOf(hass), store.names, store.config),
            hass.states,
            areaId,
            store.t,
          )
        : null;
    },
    // the room cards' capsules: how many of each area's lights are on, the Lights tab's tiles read once for all the cards
    capsules: ({store}, areaIds) => {
      const {hass} = store;
      if (!hass) return new Map();
      const tiles = lightAreas(hass.states, registriesOf(hass), store.names, store.config);
      return new Map(
        areaIds.flatMap(areaId => {
          const fact = lightsCapsule(tiles, hass.states, areaId, store.t);
          return fact ? [[areaId, fact] as const] : [];
        }),
      );
    },
  },
};
export {glance} from './glance.ts';
export {lightIds} from './ids.ts';
