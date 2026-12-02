// devicesFeature: the descriptor of the Devices subject (spec 31): today a room part (a room's blinds and the other covers no subject places,
// its plugs and helpers, its fans, its vacuums, its humidifiers, its water heaters, its valves, its timers, the sensors pinned to it), the device sheets it draws over the screen (the agenda's is asked for by Home's calendar tile) and the Home part (`<hp-devices-home>`: the calendar tile, the to-do lists' tiles and the batteries'); its tab and its page, a dashboard (spec 44, Dashboards 12: a header bar over the page grid, every counted entity by room, then by kind, a room's name as a row in front of its devices, with a group for the devices with no room), which `devices.hide` and `devices.show` shape through the one rule of what counts (spec 31, B16).
// Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data. `available` is true only while some device has no other home (no area, so no
// room view shows it): otherwise the shell draws no tab, no dock button and no More row, and the bare house never has one; `room.shown` keeps its rooms anyway (src/ui/feature.ts).
// Its `items` are the `device:` and `sensor:` kinds of the arrangeable pages (spec 40): any counted device as its kind's tile, any sensor as a figure, and the config's pins as Home's default items; and the `devices.room:` kind, a room's name as a row of its own page.
// Must not: draw or hold state, import another feature, or read an entity other than through the device layer.
import {html} from 'lit';
import {
  BATTERY_SHEET,
  CALENDAR_SHEET,
  COVER_SHEET,
  FAN_SHEET,
  HUMIDIFIER_SHEET,
  TIMER_SHEET,
  TODO_SHEET,
  VACUUM_SHEET,
  VALVE_SHEET,
  WATER_HEATER_SHEET,
} from './sheets.ts';
import {deviceKind} from './device-kind.ts';
import {
  devicesAreas,
  devicesCounted,
  devicesDashboardItems,
  devicesHomeless,
  devicesPaneIds,
  devicesRoomItems,
} from './inputs.ts';
import {roomHeadingKind} from './room-heading-kind.ts';
import {sensorKind} from './sensor-kind.ts';
import './devices-sheets.ts'; // defines <hp-devices-sheets>
import './devices-home.ts'; // defines <hp-devices-home>, which Home's pane places
import './devices-room.ts'; // defines <hp-devices-room>
import '../../devices/todo-tiles.ts'; // defines <hp-todo-tiles>, the to-do lists' tiles Home places (spec 31, B13)
import '../../devices/pin-tiles.ts'; // defines <hp-pin-tiles>, the pinned sensors, which a room's Devices part and the sensor items of a page draw
import {entityIdOf} from '../../devices/sheets.ts';
import type {FeatureDescriptor, FeatureEnv} from '../../ui/feature.ts';

// the device sheets over the screen: each is asked for by a tile (in a room, in Security, on Home) and drawn while the sheet host has it open, whichever tab is shown
const sheets = (env: FeatureEnv) =>
  html`<hp-devices-sheets
    .coverId=${env.sheetOpen(COVER_SHEET) ? entityIdOf(env.sheetDetail(COVER_SHEET)) : undefined}
    .fanId=${env.sheetOpen(FAN_SHEET) ? entityIdOf(env.sheetDetail(FAN_SHEET)) : undefined}
    .vacuumId=${env.sheetOpen(VACUUM_SHEET) ? entityIdOf(env.sheetDetail(VACUUM_SHEET)) : undefined}
    .calendarOpen=${env.sheetOpen(CALENDAR_SHEET)}
    .humidifierId=${env.sheetOpen(HUMIDIFIER_SHEET) ? entityIdOf(env.sheetDetail(HUMIDIFIER_SHEET)) : undefined}
    .heaterId=${env.sheetOpen(WATER_HEATER_SHEET) ? entityIdOf(env.sheetDetail(WATER_HEATER_SHEET)) : undefined}
    .valveId=${env.sheetOpen(VALVE_SHEET) ? entityIdOf(env.sheetDetail(VALVE_SHEET)) : undefined}
    .timerId=${env.sheetOpen(TIMER_SHEET) ? entityIdOf(env.sheetDetail(TIMER_SHEET)) : undefined}
    .todoId=${env.sheetOpen(TODO_SHEET) ? entityIdOf(env.sheetDetail(TODO_SHEET)) : undefined}
    .batteries=${env.sheetOpen(BATTERY_SHEET)}
  ></hp-devices-sheets>`;

export const devicesFeature: FeatureDescriptor = {
  key: 'devices',
  title: 'devices.title',
  icon: 'gear',
  color: 'var(--m-blue)',
  phoneBar: false,
  // a tab only for a house with a device no room shows; the page is in the shell anyway, to draw its sheets over another tab or a room
  available: ({store}) => devicesHomeless(store),
  overSheets: [
    COVER_SHEET,
    FAN_SHEET,
    VACUUM_SHEET,
    HUMIDIFIER_SHEET,
    WATER_HEATER_SHEET,
    VALVE_SHEET,
    TIMER_SHEET,
    TODO_SHEET,
    CALENDAR_SHEET,
    BATTERY_SHEET,
  ],
  // the page is a dashboard (spec 44): a bar over every counted device by room and kind, until an admin saves a layout under `layouts.devices`
  dashboard: {
    header: ({store}) => ({
      icon: 'gear',
      color: 'var(--m-blue)',
      heading: store.t('devices.title'),
      sub: store.t('devices.count', {n: devicesCounted(store).length}),
      chips: [],
    }),
    defaultLayout: (_cls, {store}) => [...devicesDashboardItems(store)],
    ids: devicesPaneIds,
    sheets,
    shownOnly: true,
  },
  // the dashboard replaces the pane; what it draws is the sheets, which `dashboard.sheets` places
  pane: sheets,
  // the items of the arrangeable pages (spec 40): any counted device as its kind's tile, and any sensor as a figure
  items: [deviceKind, sensorKind, roomHeadingKind],
  room: {
    shown: () => true,
    areas: ({store}) => devicesAreas(store),
    // a device of the room, or a sensor pinned to it, is an item of the room's page (spec 40, C12)
    items: ({store}, areaId) => devicesRoomItems(store, areaId),
    part: (_env, areaId) => html`<hp-devices-room .areaId=${areaId}></hp-devices-room>`,
  },
};
