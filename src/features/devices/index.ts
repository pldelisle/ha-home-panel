// devicesFeature: the descriptor of the Devices subject (spec 31): today a room part (a room's blinds and the other covers no subject places,
// its plugs and helpers, its fans, its vacuums), the device sheets it draws over the screen (the agenda's is asked for by Home's calendar tile) and the Home part (`<hp-devices-home>`); its tab, its pane and the hide and show options are ticket B16.
// Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data. `available` is false, so the shell draws no tab, no
// bar button and no More row; `room.shown` keeps its rooms anyway (the room part's own answer, src/ui/feature.ts).
// Must not: draw or hold state, import another feature, or read an entity other than through the device layer.
import {html} from 'lit';
import {CALENDAR_SHEET, COVER_SHEET, FAN_SHEET, VACUUM_SHEET} from './sheets.ts';
import {devicesAreas} from './inputs.ts';
import './devices-pane.ts'; // defines <hp-devices-pane>
import './devices-home.ts'; // defines <hp-devices-home>, which Home's pane places
import './devices-room.ts'; // defines <hp-devices-room>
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
  overSheets: [COVER_SHEET, FAN_SHEET, VACUUM_SHEET, CALENDAR_SHEET],
  pane: env =>
    html`<hp-devices-pane
      .coverId=${env.sheetOpen(COVER_SHEET) ? entityIdOf(env.sheetDetail(COVER_SHEET)) : undefined}
      .fanId=${env.sheetOpen(FAN_SHEET) ? entityIdOf(env.sheetDetail(FAN_SHEET)) : undefined}
      .vacuumId=${env.sheetOpen(VACUUM_SHEET) ? entityIdOf(env.sheetDetail(VACUUM_SHEET)) : undefined}
      .calendarOpen=${env.sheetOpen(CALENDAR_SHEET)}
    ></hp-devices-pane>`,
  room: {
    shown: () => true,
    areas: ({store}) => devicesAreas(store),
    part: (_env, areaId) => html`<hp-devices-room .areaId=${areaId}></hp-devices-room>`,
  },
};
