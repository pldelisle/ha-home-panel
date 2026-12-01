// devicesFeature: the descriptor of the Devices subject (spec 31): today a room part (a room's blinds and the other covers no subject places,
// its plugs and helpers, its fans, its vacuums, its humidifiers, its water heaters, its valves, its timers, the sensors pinned to it), the device sheets it draws over the screen (the agenda's is asked for by Home's calendar tile) and the Home part (`<hp-devices-home>`: the calendar tile, the to-do lists' tiles and the pinned sensors); its tab, its pane and the hide and show options are ticket B16.
// Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data. `available` is false, so the shell draws no tab, no
// bar button and no More row; `room.shown` keeps its rooms anyway (the room part's own answer, src/ui/feature.ts).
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
import {devicesAreas} from './inputs.ts';
import './devices-pane.ts'; // defines <hp-devices-pane>
import './devices-home.ts'; // defines <hp-devices-home>, which Home's pane places
import './devices-room.ts'; // defines <hp-devices-room>
import '../../devices/todo-tiles.ts'; // defines <hp-todo-tiles>, the to-do lists' tiles Home places (spec 31, B13)
import '../../devices/pin-tiles.ts'; // defines <hp-pin-tiles>, the pinned sensors, which <hp-devices-home> and a room's Devices part draw
import {entityIdOf} from '../../devices/sheets.ts';
import type {FeatureDescriptor} from '../../ui/feature.ts';

export const devicesFeature: FeatureDescriptor = {
  key: 'devices',
  title: 'devices.title',
  icon: 'gear',
  color: 'var(--m-blue)',
  phoneBar: false,
  // no tab until B16: the pane is in the page only to draw its sheets over another tab or a room
  available: () => false,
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
  pane: env =>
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
    ></hp-devices-pane>`,
  room: {
    shown: () => true,
    areas: ({store}) => devicesAreas(store),
    part: (_env, areaId) => html`<hp-devices-room .areaId=${areaId}></hp-devices-room>`,
  },
};
