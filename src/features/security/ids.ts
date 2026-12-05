// securityIds: the entity ids the Security pane and the Home security card read, so the store tells them only when one changes.
// Pattern: the union of what the rules read (the cameras, their motion sensors, the door and motion sensors, their battery and
// light siblings, the alarms, the leak sensors, the locks and their batteries, the garage doors and gates), with no id twice, after the store's per-element subscription (ADR 0012); it takes the store's public members.
// Must not: read a state's value or the clock, import a feature or the shell, or name an entity id (the house does).
import {registriesOf} from '../../core/registry.ts';
import type {PanelStore} from '../../core/store.ts';
import {readSecurity, securityOptions} from './inputs.ts';
import {alarmIds, readAlarms} from '../../devices/alarms.ts';
import {coverIds, gatedCovers, readCovers} from '../../devices/covers.ts';
import {leakIds, readLeaks} from '../../devices/leaks.ts';
import {lockIds, readLocks} from '../../devices/locks.ts';

/** The ids of every camera, motion sensor, door or motion sensor, battery and illuminance sibling, and lock the house has. */
export function securityIds({hass, names, config}: Pick<PanelStore, 'hass' | 'names' | 'config'>): string[] {
  if (!hass) return [];
  const {cameras, sensors} = readSecurity(hass.states, registriesOf(hass), names, securityOptions(config));
  const ids = [
    ...cameras.flatMap(camera => [camera.id, camera.motionId]),
    ...sensors.flatMap(sensor => [sensor.id, sensor.batteryId, sensor.illuminanceId]),
    ...alarmIds(readAlarms(hass, config, names)),
    ...leakIds(readLeaks(hass, config, names)),
    ...lockIds(readLocks(hass, config, names)),
    ...coverIds(gatedCovers(readCovers(hass, config, names))),
  ];
  return [...new Set(ids.filter((id): id is string => !!id))];
}
