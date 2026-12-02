// securityFeature: the descriptor of the Security subject, which the registry lists and the shell draws the rail, the pane and the More word from.
// Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data and one `pane` template, and its element is
// linked by importing this module. The pane binds the camera and the sensor whose sheet is open to the sheet host's answers (ADR 0021).
// Its `room` part is the room's alarm, leak sensors, locks, garage doors, cameras and sensors (ADR 0039): each opens its sheet over the room view.
// The More word is `securityMoreWord` over the provider's doors and motion, the legacy panel's rule (#277); the tab is always shown.
// Its `items` are the cameras, one snapshot tile each (spec 40).
// Must not: draw or hold state, import another feature, or read an entity other than through `readSecurity` (the camera sources and the shared door and motion provider).
import {html} from 'lit';
import {cameraKind} from './camera-kind.ts';
import {ALARM_SHEET, CAMERA_SHEET, HISTORY_SHEET, LOCK_SHEET, entityIdOf} from './sheets.ts';
import './security-pane.ts'; // defines <hp-security-pane>
import './security-card.ts'; // defines <hp-security-card>, which the Home pane places
import './security-room.ts'; // defines <hp-security-room>
import type {FeatureDescriptor} from '../../ui/feature.ts';
import {registriesOf} from '../../core/registry.ts';
import {doorMotionSensors} from '../../providers/door-motion.ts';
import {securityMoreWord} from './model.ts';
import {readSecurity, securityAreas} from './inputs.ts';
import {anyTriggered, readAlarms} from '../../devices/alarms.ts';
import {readLeaks, wetLeaks} from '../../devices/leaks.ts';
import {gatedCovers, readCovers} from '../../devices/covers.ts';
import {readLocks} from '../../devices/locks.ts';

export const securityFeature: FeatureDescriptor = {
  key: 'cams',
  title: 'security.title',
  icon: 'shield',
  color: 'var(--m-purple)',
  phoneBar: false,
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
  // the sheets are over the screen on any tab: the pane stays in the page behind them, so the tab does not change
  overSheets: [CAMERA_SHEET, HISTORY_SHEET, LOCK_SHEET, ALARM_SHEET],
  pane: env =>
    html`<hp-security-pane
      .cameraId=${env.sheetOpen(CAMERA_SHEET) ? entityIdOf(env.sheetDetail(CAMERA_SHEET)) : undefined}
      .historyId=${env.sheetOpen(HISTORY_SHEET) ? entityIdOf(env.sheetDetail(HISTORY_SHEET)) : undefined}
      .lockId=${env.sheetOpen(LOCK_SHEET) ? entityIdOf(env.sheetDetail(LOCK_SHEET)) : undefined}
      .alarmId=${env.sheetOpen(ALARM_SHEET) ? entityIdOf(env.sheetDetail(ALARM_SHEET)) : undefined}
    ></hp-security-pane>`,
  // a camera is an item of the arrangeable pages: its snapshot tile, wide or large (spec 40)
  items: [cameraKind],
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
        ...new Set([...securityAreas(readSecurity(hass.states, registries, store.names), registries), ...lockAreas]),
      ];
    },
    part: (_env, areaId) => html`<hp-security-room .areaId=${areaId}></hp-security-room>`,
  },
};
