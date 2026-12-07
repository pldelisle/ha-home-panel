// mediaFeature: the descriptor of the Media subject, which the registry lists and the shell draws the rail, the pane and the More word from.
// Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data, and its elements are linked by importing this module. Media is a dashboard (spec 44, ADR 0047): `dashboard` is the bar (`mediaBar`), the default layout
// (`mediaLayout`) and the sheet (`<hp-media-pane>`: a speaker's or the television's history and controls, ADR 0021), and its `items` are the kinds the page is made of (kinds.ts) beside the scene tile Home's row and a custom page draw (scene-item.ts);
// the shell draws the bar and the page grid, so `pane` is only the sheet again. The sheet is over the screen on every shape (`overSheets`, no `detailSheet`), so a room view's tile opens it over the room, as it did.
// Its `room` part is the tiles of the players in a room view (ADR 0039), as the cards of a room's dashboard, with the row of the scenes that sit in the room (spec 44). Always shown: a house with no player says so in the bar and has the shell's Scenes row (`card:scenes`) if it has scenes, as it said "Nothing playing" before.
// Its `dockActions` are the hold's menu on the dock button (spec 50).
// Its `room.playing` says which rooms have music or the television on, for the room cards' playing mark (spec 52).
// Must not: draw or hold state, import another feature, or read an entity beyond what `mediaOf`, the brief line and the welcome's line (`readMedia`) read.
import {html} from 'lit';
import {registriesOf} from '../../core/registry.ts';
import type {FeatureDescriptor, FeatureEnv} from '../../ui/feature.ts';
import {mediaBar, mediaLayout, mediaRoomItems} from './dashboard.ts';
import {mediaDockActions} from './dock-actions.ts';
import {mediaIds} from './ids.ts';
import {mediaOf, readMedia} from './inputs.ts';
import {mediaKinds} from './kinds.ts';
import {mediaBrief, mediaRoomAreas} from './model.ts';
import {roomPlaying} from './room-playing.ts';
import {hasScenes, roomSceneIds, sceneAreas} from './scenes.ts';
import {sceneKind} from './scene-item.ts';
import {CONTROLS_SHEET, controlsKeyOf} from './sheets.ts';
import './media-pane.ts'; // defines <hp-media-pane>
import './media-room.ts'; // defines <hp-media-room>
import './scene-tiles.ts'; // defines <hp-scene-tiles>, which the Home pane places

// what the page reads before Home Assistant has answered: no television, no speaker
const NOTHING = {tv: null, speakers: []};

// the dashboard's sheet: a speaker's or the television's history, then its controls
const sheets = (env: FeatureEnv) =>
  html`<hp-media-pane
    .controlsKey=${env.sheetOpen(CONTROLS_SHEET) ? controlsKeyOf(env.sheetDetail(CONTROLS_SHEET)) : undefined}
  ></hp-media-pane>`;

export const mediaFeature: FeatureDescriptor = {
  key: 'media',
  title: 'media.title',
  icon: 'tv',
  color: 'var(--c-home)',
  phoneBar: false,
  // what the welcome sheet lists (spec 42, Install 14): the speakers and the television
  found: ({store}) => {
    const {hass} = store;
    if (!hass) return null;
    const media = readMedia(hass.states, registriesOf(hass), store.names);
    const n = media.speakers.length + (media.tv ? 1 : 0);
    return n ? store.t('welcome.found.media', {n}) : null;
  },
  // a hold on the dock button: Pause for what plays, Play for what is paused (spec 50, ADR 0071)
  dockActions: ({store}) => {
    const inputs = mediaOf(store);
    return inputs ? mediaDockActions(inputs, store.names, store.t) : [];
  },
  // a tile's controls are over the screen: the page stays in the page behind them, so a room view's tile opens them and the view stays
  overSheets: [CONTROLS_SHEET],
  // always shown: a house with no player says "Nothing playing", as it did
  summary: ({store}) => {
    const {hass} = store;
    if (!hass) return null;
    return mediaBrief(readMedia(hass.states, registriesOf(hass), store.names), store.t);
  },
  room: {
    // the areas the speakers sit in, and the television's when it has one
    // (and the rooms scenes sit in: a scene in an area is a Scenes row of that room)
    areas: ({store}) => {
      const {hass} = store;
      if (!hass) return [];
      const registries = registriesOf(hass);
      return [
        ...new Set([
          ...mediaRoomAreas(readMedia(hass.states, registries, store.names)),
          ...sceneAreas(hass.states, registries),
        ]),
      ];
    },
    // a card for each speaker and the television of the room, and its Scenes row: items of the room's page (spec 44)
    items: ({store}, areaId) => {
      const {hass} = store;
      const inputs = mediaOf(store);
      return hass && inputs
        ? mediaRoomItems(inputs, areaId, roomSceneIds(hass.states, registriesOf(hass), areaId).length > 0)
        : [];
    },
    part: (_env, areaId) => html`<hp-media-room .areaId=${areaId}></hp-media-room>`,
    // where a speaker plays and the television is on, for the room cards' playing mark (spec 52)
    playing: ({store}, areaIds) => {
      const inputs = mediaOf(store);
      return inputs ? roomPlaying(inputs, areaIds) : new Map();
    },
  },
  // a scene is an item of the arrangeable pages: one small tile of the scenes row (spec 40); the page's own are a card for each speaker and the television's card; its Scenes row is the shell's `card:scenes`
  items: [sceneKind, ...mediaKinds],
  dashboard: {
    header: ({store}) => mediaBar(mediaOf(store) ?? NOTHING, store),
    defaultLayout: (_cls, {store}) => {
      const inputs = mediaOf(store);
      const {hass, config} = store;
      return inputs ? mediaLayout(inputs, !!hass && hasScenes(hass.states, registriesOf(hass), config)) : [];
    },
    // the page changes with the television, the speakers and the scenes alone: a light changing draws neither the bar nor the grid
    ids: store => mediaIds(store),
    sheets,
  },
  pane: sheets,
};
