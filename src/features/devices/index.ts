// devicesFeature: the descriptor of the Devices subject (spec 31): today a room part (a room's blinds and the other covers no subject places,
// its plugs and helpers, its fans, its vacuums, its humidifiers, its water heaters, its valves, its timers, the sensors pinned to it), the device sheets it draws over the screen (the agenda's is asked for by Home's calendar tile) and the Home part (`<hp-devices-home>`: the calendar tile, the to-do lists' tiles and the batteries'); its tab and its pane (every counted entity by room, then by kind, with a group for the devices with no room), which `devices.hide` and `devices.show` shape through the one rule of what counts (spec 31, B16).
// Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data. `available` is true only while some device has no other home (no area, so no
// room view shows it): otherwise the shell draws no tab, no dock button and no More row, and the bare house never has one; `room.shown` keeps its rooms anyway (src/ui/feature.ts).
// Its `items` are the `device:` and `sensor:` kinds of the arrangeable pages (spec 40): any counted device as its kind's tile, any sensor as a figure, and the config's pins as Home's default items.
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
import {devicesAreas, devicesHomeless, devicesPageItems, devicesPaneIds, devicesRoomItems} from './inputs.ts';
import {sensorKind} from './sensor-kind.ts';
import './devices-pane.ts'; // defines <hp-devices-pane>
import './devices-home.ts'; // defines <hp-devices-home>, which Home's pane places
import './devices-room.ts'; // defines <hp-devices-room>
import '../../devices/todo-tiles.ts'; // defines <hp-todo-tiles>, the to-do lists' tiles Home places (spec 31, B13)
import '../../devices/pin-tiles.ts'; // defines <hp-pin-tiles>, the pinned sensors, which a room's Devices part and the sensor items of a page draw
import {entityIdOf} from '../../devices/sheets.ts';
import type {FeatureDescriptor} from '../../ui/feature.ts';

export const devicesFeature: FeatureDescriptor = {
  key: 'devices',
  title: 'devices.title',
  icon: 'gear',
  color: 'var(--m-blue)',
  phoneBar: false,
  // a tab only for a house with a device no room shows; the pane is in the page anyway, to draw its sheets over another tab or a room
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
  // the pane is arranged under its header (spec 40, C12): every counted device by room and kind until an admin saves a layout under `layouts.devices`
  arranged: {defaults: ({store}) => devicesPageItems(store), ids: devicesPaneIds},
  pane: (env, page) =>
    html`<hp-devices-pane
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
      >${page}</hp-devices-pane
    >`,
  // the items of the arrangeable pages (spec 40): any counted device as its kind's tile, and any sensor as a figure
  items: [deviceKind, sensorKind],
  room: {
    shown: () => true,
    areas: ({store}) => devicesAreas(store),
    // a device of the room, or a sensor pinned to it, is an item of the room's page (spec 40, C12)
    items: ({store}, areaId) => devicesRoomItems(store, areaId),
    part: (_env, areaId) => html`<hp-devices-room .areaId=${areaId}></hp-devices-room>`,
  },
};
