// climateFeature: the descriptor of the Climate subject, which the registry lists and the shell draws the rail, the pane and the More word from.
// Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data, and its elements are linked by importing this module. Climate is a dashboard (spec 44, ADR 0047): `dashboard` is the bar (`climateBar`), the default
// layout (`climateLayout`) and the sheets (`<hp-climate-pane>`: the detail and the history, ADR 0021), and its `items` are the kinds the page is made of (kinds.ts); the shell draws the bar and the page grid, so `pane` is only the sheets again.
// A person may see the thermostats as one list of rooms (`dashboard.list`, `<hp-climate-rooms>`) instead of their tiles. Both sheets are over the screen on every shape (`overSheets`, no `detailSheet`: a tablet no longer shows the detail in its page). Its `room` part is the room's thermostat tile and its Temperature chart card (`room.items`, spec 44's Dashboards 13), its temperature as a reading of the room's bar (`room.reading`) and its heating capsule on the room's card.
// The tab is on the phone's bar, so it has no More word. It re-exports `glance`, the Home pane's tile reader (glance.ts, #267), and the ids that tile subscribes to (#268).
// Must not: draw or hold state, import another feature, or read an entity beyond what `hasClimate` and the welcome's line (`climateOf`) read.
import {html} from 'lit';
import './climate-pane.ts'; // defines <hp-climate-pane>
import './climate-room.ts'; // defines <hp-climate-room>
import './opening-pill.ts'; // defines <hp-climate-opening>
import {ROOMS_KEY, THERMOSTAT_PREFIX, climateBar, climateLayout} from './dashboard.ts';
import {hasClimate, climateOf, readClimate, type ClimateInputs} from './inputs.ts';
import {climateKinds} from './kinds.ts';
import {climateCapsule, climateChip, climateRoomAreas, climateRoomItems} from './room-items.ts';
import {DETAIL_SHEET, HISTORY_SHEET} from './sheets.ts';
import {comfortRanges} from '../../core/comfort.ts';
import {registriesOf} from '../../core/registry.ts';
import type {FeatureDescriptor, FeatureEnv} from '../../ui/feature.ts';

// what the page reads before Home Assistant has answered: no room, no unit, no outside reading
const NOTHING: ClimateInputs = {
  rooms: [],
  heatPumps: [],
  outside: null,
  heat: 0,
  readings: new Map(),
  unit: '°C',
  comfort: comfortRanges(
    {temperatureLow: null, temperatureHigh: null, humidityLow: null, humidityHigh: null, openMinutes: null, ignore: []},
    '°C',
  ),
};

// the dashboard's sheets: the detail of a room, the heat pump or the house, and the history that leads with a chart
const sheets = (env: FeatureEnv) =>
  html`<hp-climate-pane
    .detailOpen=${env.sheetOpen(DETAIL_SHEET)}
    .detail=${env.sheetDetail(DETAIL_SHEET)}
    .historyOpen=${env.sheetOpen(HISTORY_SHEET)}
    .historyDetail=${env.sheetDetail(HISTORY_SHEET)}
  ></hp-climate-pane>`;

export const climateFeature: FeatureDescriptor = {
  key: 'climate',
  title: 'climate.title',
  icon: 'therm',
  color: 'var(--c-heat)',
  phoneBar: true,
  // what the welcome sheet lists (spec 42, Install 14): the thermostats, else the heat pump
  found: ({store}) => {
    const inputs = climateOf(store);
    if (!inputs) return null;
    if (inputs.rooms.length) return store.t('welcome.found.climate', {n: inputs.rooms.length});
    return inputs.heatPumps.length ? store.t('welcome.found.heatPump', {n: inputs.heatPumps.length}) : null;
  },
  // a house with no thermostat and no heat pump has nothing to show; until the first states arrive the tab is shown
  available: ({store}) => !store.hass || hasClimate(store.hass.states, store.config),
  // the sheets are over the screen whichever page asked for them: the dashboard's tile, a room view's, Home's
  overSheets: [DETAIL_SHEET, HISTORY_SHEET],
  items: climateKinds,
  dashboard: {
    // the opening pill counts minutes, so it is its own element: the bar stays a function of the house (ADR 0073)
    header: ({store}) => ({
      ...climateBar(climateOf(store) ?? NOTHING, store),
      pills: html`<hp-climate-opening slot="chips"></hp-climate-opening>`,
    }),
    defaultLayout: (_cls, {store}) => {
      const inputs = climateOf(store);
      return inputs ? climateLayout(inputs) : [];
    },
    sheets,
    // a person may see the thermostats as one list of rooms instead of their tiles (their own choice, in the bar)
    list: {prefix: THERMOSTAT_PREFIX, key: ROOMS_KEY},
  },
  pane: sheets,
  room: {
    // the areas the thermostats sit in; the heat pump is on the tab only
    areas: ({store}) => (store.hass ? climateRoomAreas(store.config, registriesOf(store.hass)) : []),
    part: (_env, areaId) => html`<hp-climate-room .areaId=${areaId}></hp-climate-room>`,
    // a thermostat tile for each thermostat of the room and its temperature chart: items of the room's page (spec 44)
    items: ({store}, areaId) => {
      const {hass} = store;
      const inputs = climateOf(store);
      return hass && inputs ? climateRoomItems(inputs, areaId, registriesOf(hass)) : [];
    },
    reading: ({store}, areaId) => {
      const {hass} = store;
      if (!hass) return null;
      const registries = registriesOf(hass);
      const text = climateChip(readClimate(hass.states, registries, store.config), areaId, registries, store.fmt);
      return text === null ? null : {icon: 'therm', text, label: store.t('room.reading.temperature', {n: text})};
    },
    chip: ({store}, areaId) => {
      const {hass} = store;
      if (!hass) return null;
      const registries = registriesOf(hass);
      return climateChip(readClimate(hass.states, registries, store.config), areaId, registries, store.fmt);
    },
    // the room cards' capsules: heating to a setpoint, or holding one, the thermostats read once for all the cards
    capsules: (env, areaIds) => {
      const {hass} = env.store;
      if (!hass) return new Map();
      const registries = registriesOf(hass);
      const climate = readClimate(hass.states, registries, env.store.config);
      return new Map(
        areaIds.flatMap(areaId => {
          const fact = climateCapsule(climate, areaId, registries, env.store);
          return fact ? [[areaId, fact] as const] : [];
        }),
      );
    },
  },
};
export {glance} from './glance.ts';
export {climateIds} from './ids.ts';
