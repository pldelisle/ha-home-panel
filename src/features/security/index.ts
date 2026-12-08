// securityFeature: the descriptor of the Security subject, which the registry lists and the shell draws the rail, the pane and the More word from.
// Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data, and its elements are linked by importing this module. Security is a dashboard (spec 44, ADR 0047): `dashboard` is the bar (`securityBar`), the default layout
// (`securityLayout`) and the sheets (`<hp-security-pane>`: a camera's live view, and the history-first sheets of a sensor, a lock, an alarm and a garage door, ADR 0021), and its `items` are the kinds the page is made of (kinds.ts) beside the camera card
// (`camera-kind.ts`); the shell draws the bar and the page grid, so `pane` is only the sheets again. Edit mode is the shell's (a feature never imports it) and saves the layout under `cams`, the descriptor's key.
// The sheets are over the screen on every shape (`overSheets`, no `detailSheet`), so a room view's or Home's tile opens them over the page it is on. Its `room` part is the room's alarm, leak sensors, locks, garage doors, cameras and sensors (ADR 0039).
// The More word is `securityMoreWord` over the provider's doors and motion, the legacy panel's rule (#277); the tab is always shown. It re-exports the Home card, which the Home pane places.
// Must not: draw or hold state, import another feature, or read an entity other than through `securityHouse` and `readSecurity` (the camera sources and the shared door and motion provider).
import {html} from 'lit';
import {cameraKind} from './camera-kind.ts';
import {securityBar, securityLayout} from './dashboard.ts';
import {securityIds} from './ids.ts';
import {securityKinds} from './kinds.ts';
import {ALARM_SHEET, CAMERA_SHEET, GARAGE_SHEET, HISTORY_SHEET, LOCK_SHEET, entityIdOf} from './sheets.ts';
import './security-pane.ts'; // defines <hp-security-pane>
import './security-card.ts'; // defines <hp-security-card>, which the Home pane places
import './security-room.ts'; // defines <hp-security-room>
import type {FeatureDescriptor, FeatureEnv} from '../../ui/feature.ts';
import {registriesOf} from '../../core/registry.ts';
import {doorMotionSensors} from '../../providers/door-motion.ts';
import {securityMoreWord} from './model.ts';
import {readSecurity, securityOptions, securityAreas, securityHouse} from './inputs.ts';
import {anyTriggered, readAlarms} from '../../devices/alarms.ts';
import {readLeaks, wetLeaks} from '../../devices/leaks.ts';
import {gatedCovers, readCovers} from '../../devices/covers.ts';
import {readLocks} from '../../devices/locks.ts';

// the dashboard's sheets: a camera's live view, and the history-first sheets of a sensor, a lock, an alarm and a garage door
const sheets = (env: FeatureEnv) =>
  html`<hp-security-pane
    .cameraId=${env.sheetOpen(CAMERA_SHEET) ? entityIdOf(env.sheetDetail(CAMERA_SHEET)) : undefined}
    .historyId=${env.sheetOpen(HISTORY_SHEET) ? entityIdOf(env.sheetDetail(HISTORY_SHEET)) : undefined}
    .lockId=${env.sheetOpen(LOCK_SHEET) ? entityIdOf(env.sheetDetail(LOCK_SHEET)) : undefined}
    .alarmId=${env.sheetOpen(ALARM_SHEET) ? entityIdOf(env.sheetDetail(ALARM_SHEET)) : undefined}
    .garageId=${env.sheetOpen(GARAGE_SHEET) ? entityIdOf(env.sheetDetail(GARAGE_SHEET)) : undefined}
  ></hp-security-pane>`;

// the door view (spec 32): the controller the shell makes, once per panel, and its state's type
export {DoorViewController} from './door-view-controller.ts';
export {CAMERA_SHEET};
export type {DoorView} from './door-view.ts';

export const securityFeature: FeatureDescriptor = {
  key: 'cams',
  title: 'security.title',
  icon: 'shield',
  color: 'var(--m-purple)',
  phoneBar: false,
  // what the welcome sheet lists (spec 42, Install 14): the alarms, locks, garage doors, leak, door and motion sensors and cameras, in one count of security devices
  found: ({store}) => {
    const house = securityHouse(store);
    if (!house) return null;
    const n = [house.alarms, house.locks, house.garages, house.leaks, house.doors, house.motions, house.cameras].reduce(
      (sum, list) => sum + list.length,
      0,
    );
    return n ? store.t('welcome.found.security', {n}) : null;
  },
  // the legacy word ("Doors closed · motion now"), not the pane's line
  summary: ({store}) => {
    const {hass} = store;
    return hass ? securityMoreWord(doorMotionSensors(hass.states, registriesOf(hass), store.names), store.t) : null;
  },
  // an alarm going off, else a leak sensor that is wet: the dock's Security entry takes the attention glow and says it (spec 31)
  alert: ({store}) => {
    const {hass} = store;
    if (!hass) return null;
    if (anyTriggered(readAlarms(hass, store.config, store.names))) return store.t('devices.alarm.navAlert');
    return wetLeaks(readLeaks(hass, store.config, store.names)).length ? store.t('devices.leak.navAlert') : null;
  },
  // the sheets are over the screen on any tab: the page stays behind them, so the tab does not change
  overSheets: [CAMERA_SHEET, HISTORY_SHEET, LOCK_SHEET, ALARM_SHEET, GARAGE_SHEET],
  // the tiles and cards of the page, and a camera's snapshot tile on Home and the room views, are items of the arrangeable pages (spec 40)
  items: [cameraKind, ...securityKinds],
  dashboard: {
    header: ({store}) => {
      const house = securityHouse(store);
      // before Home Assistant has answered the bar is the page's name alone
      return house
        ? securityBar(house, store)
        : {icon: 'shield', color: 'var(--m-purple)', heading: store.t('security.title'), chips: []};
    },
    defaultLayout: (_cls, {store}) => {
      const house = securityHouse(store);
      return house ? securityLayout(house) : [];
    },
    // the page changes with the cameras, the sensors, the locks, the alarm, the leak sensors and the garage doors alone: a thermostat changing draws neither the bar nor the grid
    ids: store => securityIds(store),
    sheets,
  },
  pane: sheets,
  room: {
    // the areas of the alarms, the locks, the cameras and the door and motion sensors; one with no area is in no room
    areas: ({store}) => {
      const {hass} = store;
      if (!hass) return [];
      const registries = registriesOf(hass);
      const lockAreas = [
        ...readAlarms(hass, store.config, store.names),
        ...readLeaks(hass, store.config, store.names),
        ...readLocks(hass, store.config, store.names),
        ...gatedCovers(readCovers(hass, store.config, store.names)),
      ].flatMap(device => (device.areaId ? [device.areaId] : []));
      return [
        ...new Set([
          ...securityAreas(
            readSecurity(hass.states, registries, store.names, securityOptions(store.config)),
            registries,
          ),
          ...lockAreas,
        ]),
      ];
    },
    part: (_env, areaId) => html`<hp-security-room .areaId=${areaId}></hp-security-room>`,
    // its rows and cards (Alarm, Locks, Cameras, Doors & motion) are categories of the room with their own heading rows: the room's page draws no Security heading over them (ADR 0074)
    headed: true,
  },
};
