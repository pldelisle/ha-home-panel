// What the device layer reads of the house, kind by kind, and the ids one device's tile listens to: the Devices pane reads every kind to list them by room, and a `device:` item of a page reads the one kind its entity is.
// Pattern: a table over the kinds' own readers (ADR 0025's shared reads), one field for each of spec 31's fourteen kinds; asking for a subset leaves the other fields empty, so an element that draws one device
// does not read the whole house fourteen times (each reader walks the states through `entityKinds`).
// Must not: word anything, read the clock or the DOM, send a command, or know how a kind is drawn (the elements do).
import type {ResolvedConfig} from '../core/config.ts';
import type {PanelHass} from '../core/hass.ts';
import type {Names} from '../core/i18n/names.ts';
import {DEVICE_KINDS, type DeviceKind} from '../providers/entity-kinds.ts';
import {alarmIds, readAlarms, type AlarmInputs} from './alarms.ts';
import {batteryIds, readBatteries, type BatteryInputs} from './batteries.ts';
import {calendarIds, readCalendars, type CalendarInputs} from './calendars.ts';
import {coverIds, readCovers, type CoverInputs} from './covers.ts';
import {fanIds, readFans, type FanInputs} from './fans.ts';
import {humidifierIds, readHumidifiers, type HumidifierInputs} from './humidifiers.ts';
import {leakIds, readLeaks, type LeakInputs} from './leaks.ts';
import {lockIds, readLocks, type LockInputs} from './locks.ts';
import {only} from './overview.ts';
import {readSwitches, switchIds, type SwitchInputs} from './switches.ts';
import {readTimers, timerIds, type TimerInputs} from './timers.ts';
import {readTodos, todoIds, type TodoInputs} from './todos.ts';
import {readVacuums, vacuumIds, type VacuumInputs} from './vacuums.ts';
import {readValves, valveIds, type ValveInputs} from './valves.ts';
import {readWaterHeaters, waterHeaterIds, type WaterHeaterInputs} from './water-heaters.ts';

/** Everything the device layer lists, by kind. */
export interface DeviceReads {
  locks: LockInputs[];
  covers: CoverInputs[];
  switches: SwitchInputs[];
  fans: FanInputs[];
  vacuums: VacuumInputs[];
  alarms: AlarmInputs[];
  humidifiers: HumidifierInputs[];
  waterHeaters: WaterHeaterInputs[];
  valves: ValveInputs[];
  timers: TimerInputs[];
  batteries: BatteryInputs[];
  leaks: LeakInputs[];
  calendars: CalendarInputs[];
  todos: TodoInputs[];
}

type Hass = Pick<PanelHass, 'states' | 'entities' | 'devices' | 'areas'>;

/** The devices of the kinds asked for (every kind by default), each kind through its own reader; a kind not asked for is an empty list. */
export function readDevices(
  hass: Hass,
  config: ResolvedConfig,
  names: Names,
  kinds: readonly DeviceKind[] = DEVICE_KINDS,
): DeviceReads {
  const asked = (kind: DeviceKind) => kinds.includes(kind);
  return {
    locks: asked('lock') ? readLocks(hass, config, names) : [],
    covers: asked('cover') ? readCovers(hass, config, names) : [],
    switches: asked('switch') ? readSwitches(hass, config, names) : [],
    fans: asked('fan') ? readFans(hass, config, names) : [],
    vacuums: asked('vacuum') ? readVacuums(hass, config, names) : [],
    alarms: asked('alarm') ? readAlarms(hass, config, names) : [],
    humidifiers: asked('humidifier') ? readHumidifiers(hass, config, names) : [],
    waterHeaters: asked('waterHeater') ? readWaterHeaters(hass, config, names) : [],
    valves: asked('valve') ? readValves(hass, config, names) : [],
    timers: asked('timer') ? readTimers(hass, config, names) : [],
    batteries: asked('battery') ? readBatteries(hass, config, names) : [],
    leaks: asked('leak') ? readLeaks(hass, config, names) : [],
    calendars: asked('calendar') ? readCalendars(hass, config, names) : [],
    todos: asked('todo') ? readTodos(hass, config, names) : [],
  };
}

/** The ids the tile of one device listens to: the device itself and what its tile reads beside it (a lock's battery, a plug's power). None for a device `reads` does not hold. */
export function deviceIds(kind: DeviceKind, reads: DeviceReads, id: string): string[] {
  const one = [id];
  switch (kind) {
    case 'lock':
      return lockIds(only(reads.locks, one));
    case 'cover':
      return coverIds(only(reads.covers, one));
    case 'switch':
      return switchIds(only(reads.switches, one));
    case 'fan':
      return fanIds(only(reads.fans, one));
    case 'vacuum':
      return vacuumIds(only(reads.vacuums, one));
    case 'alarm':
      return alarmIds(only(reads.alarms, one));
    case 'humidifier':
      return humidifierIds(only(reads.humidifiers, one));
    case 'waterHeater':
      return waterHeaterIds(only(reads.waterHeaters, one));
    case 'valve':
      return valveIds(only(reads.valves, one));
    case 'timer':
      return timerIds(only(reads.timers, one));
    case 'battery':
      return batteryIds(only(reads.batteries, one));
    case 'leak':
      return leakIds(only(reads.leaks, one));
    case 'calendar':
      return calendarIds(only(reads.calendars, one));
    case 'todo':
      return todoIds(only(reads.todos, one));
  }
}
