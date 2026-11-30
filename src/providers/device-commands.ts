// The commands of every kind of device (spec 31): each service call as `Command` data, with the value it holds while it runs, the transient state shown meanwhile, and how long it waits.
// Pattern: Command (Gamma et al.), the data half, built by pure functions; the kit's `CommandRunner` sends them and holds `target` under `holds` for `ttlMs` (ADR 0023).
// Below the features (ADR 0025), as `wallboxCommands` is, because Devices, Security and Home run the same lock, alarm, cover, calendar and to-do commands.
// Must not: send anything, read the store, the states or the clock, word a string, or keep a code: a lock's or an alarm's code goes into the call's data and nowhere else.
import type {Command} from '../core/commands.ts';
import {overlayKey} from '../core/overlay-key.ts';

/** How long a device's asked-for value is held when Home Assistant has not reported it: ten seconds. */
export const DEVICE_TTL_MS = 10_000;
/** A cover takes longer to travel than any other device: thirty seconds. */
export const COVER_TTL_MS = 30_000;

/** The overlay keys a device command holds, one kind of value per suffix, so a model reads a held value under the name its command held it by. */
export const deviceKeys = {
  /** The entity's state (`locked`, `open`, `on`, `cleaning`, `armed_home`, `active`). */
  state: overlayKey('device-state'),
  /** A cover's or a valve's position (0 to 100). */
  position: overlayKey('device-position'),
  /** A cover's tilt position (0 to 100). */
  tilt: overlayKey('device-tilt'),
  /** A fan's speed (0 to 100). */
  percentage: overlayKey('device-percentage'),
  /** A fan's preset mode. */
  preset: overlayKey('device-preset'),
  /** A fan's oscillation. */
  oscillating: overlayKey('device-oscillating'),
  /** A fan's direction (`forward`, `reverse`). */
  direction: overlayKey('device-direction'),
  /** A vacuum's fan speed. */
  fanSpeed: overlayKey('device-fan-speed'),
  /** A humidifier's target humidity. */
  humidity: overlayKey('device-humidity'),
  /** A humidifier's mode or a water heater's operation mode. */
  mode: overlayKey('device-mode'),
  /** A water heater's target temperature. */
  temperature: overlayKey('device-temperature'),
  /** A water heater's away mode. */
  away: overlayKey('device-away'),
  /** One to-do item's status, by the list's id and the item's uid. */
  item: (id: string, uid: string): string => overlayKey('device-item')(`${id}/${uid}`),
} as const;

/**
 * A device's command: the call, the value it holds under each `holds` key until Home Assistant reports it (`target`, the state or
 * figure the entity has when the command is done), the transient state the tile shows meanwhile (`pending`, Home Assistant's own
 * word: `locking`, `opening`), and how long the value is held (`ttlMs`). A command with nothing to show (stop, locate) holds nothing.
 */
export interface DeviceCommand extends Command {
  target?: unknown;
  pending?: string;
  ttlMs: number;
}

/** A command on one entity: its call, and, when it shows a value at once, the key that holds it. */
function command(
  domain: string,
  service: string,
  id: string,
  options: {data?: Record<string, unknown>; hold?: string; target?: unknown; pending?: string; ttlMs?: number} = {},
): DeviceCommand {
  const {data = {}, hold, target, pending, ttlMs = DEVICE_TTL_MS} = options;
  return {
    domain,
    service,
    data: {entity_id: id, ...data},
    ...(hold === undefined ? {} : {holds: [hold], target}),
    ...(pending === undefined ? {} : {pending}),
    ttlMs,
  };
}

/** The code a lock or an alarm asks for, in the call's data only when one was typed. */
const withCode = (code?: string): Record<string, unknown> => (code ? {code} : {});

/** Locks: lock at once; unlock and open the latch after the element has asked (spec 31). */
export const lockCommands = {
  lock: (id: string, code?: string) =>
    command('lock', 'lock', id, {
      data: withCode(code),
      hold: deviceKeys.state(id),
      target: 'locked',
      pending: 'locking',
    }),
  unlock: (id: string, code?: string) =>
    command('lock', 'unlock', id, {
      data: withCode(code),
      hold: deviceKeys.state(id),
      target: 'unlocked',
      pending: 'unlocking',
    }),
  /** Opens the latch (`LockEntityFeature.OPEN`); the lock reports `open`, then `unlocked` or `locked`. */
  open: (id: string, code?: string) =>
    command('lock', 'open', id, {data: withCode(code), hold: deviceKeys.state(id), target: 'open', pending: 'opening'}),
};

/** Covers: open, close, stop and the two positions, held thirty seconds. */
export const coverCommands = {
  open: (id: string) =>
    command('cover', 'open_cover', id, {
      hold: deviceKeys.state(id),
      target: 'open',
      pending: 'opening',
      ttlMs: COVER_TTL_MS,
    }),
  close: (id: string) =>
    command('cover', 'close_cover', id, {
      hold: deviceKeys.state(id),
      target: 'closed',
      pending: 'closing',
      ttlMs: COVER_TTL_MS,
    }),
  stop: (id: string) => command('cover', 'stop_cover', id, {ttlMs: COVER_TTL_MS}),
  setPosition: (id: string, position: number) =>
    command('cover', 'set_cover_position', id, {
      data: {position},
      hold: deviceKeys.position(id),
      target: position,
      ttlMs: COVER_TTL_MS,
    }),
  setTilt: (id: string, tilt: number) =>
    command('cover', 'set_cover_tilt_position', id, {
      data: {tilt_position: tilt},
      hold: deviceKeys.tilt(id),
      target: tilt,
      ttlMs: COVER_TTL_MS,
    }),
};

/** Switches, outlets and `input_boolean` helpers: `homeassistant.turn_on` and `turn_off`, which serve every on-off domain. */
export const switchCommands = {
  turn: (id: string, on: boolean) =>
    command('homeassistant', on ? 'turn_on' : 'turn_off', id, {hold: deviceKeys.state(id), target: on ? 'on' : 'off'}),
};

/** Fans: on and off, the speed, the preset, oscillation and direction. */
export const fanCommands = {
  turn: (id: string, on: boolean) =>
    command('fan', on ? 'turn_on' : 'turn_off', id, {hold: deviceKeys.state(id), target: on ? 'on' : 'off'}),
  /** Sets the speed; Home Assistant turns a fan off at 0 %. */
  setPercentage: (id: string, percentage: number) =>
    command('fan', 'set_percentage', id, {data: {percentage}, hold: deviceKeys.percentage(id), target: percentage}),
  setPreset: (id: string, preset: string) =>
    command('fan', 'set_preset_mode', id, {data: {preset_mode: preset}, hold: deviceKeys.preset(id), target: preset}),
  oscillate: (id: string, on: boolean) =>
    command('fan', 'oscillate', id, {data: {oscillating: on}, hold: deviceKeys.oscillating(id), target: on}),
  setDirection: (id: string, direction: 'forward' | 'reverse') =>
    command('fan', 'set_direction', id, {data: {direction}, hold: deviceKeys.direction(id), target: direction}),
};

/** Vacuums: start, pause, return to the dock, locate and the fan speed. */
export const vacuumCommands = {
  start: (id: string) => command('vacuum', 'start', id, {hold: deviceKeys.state(id), target: 'cleaning'}),
  pause: (id: string) => command('vacuum', 'pause', id, {hold: deviceKeys.state(id), target: 'paused'}),
  returnToBase: (id: string) =>
    command('vacuum', 'return_to_base', id, {hold: deviceKeys.state(id), target: 'returning'}),
  /** Plays the vacuum's sound; nothing to show. */
  locate: (id: string) => command('vacuum', 'locate', id),
  setFanSpeed: (id: string, speed: string) =>
    command('vacuum', 'set_fan_speed', id, {data: {fan_speed: speed}, hold: deviceKeys.fanSpeed(id), target: speed}),
};

/** The modes an alarm panel arms in, as its services name them. */
export type ArmMode = 'home' | 'away' | 'night';

/** Alarm panels: arm in a mode and disarm, each with the code when the panel asks for one (the element asks first before disarming). */
export const alarmCommands = {
  arm: (id: string, mode: ArmMode, code?: string) =>
    command('alarm_control_panel', `alarm_arm_${mode}`, id, {
      data: withCode(code),
      hold: deviceKeys.state(id),
      target: `armed_${mode}`,
      pending: 'arming',
    }),
  disarm: (id: string, code?: string) =>
    command('alarm_control_panel', 'alarm_disarm', id, {
      data: withCode(code),
      hold: deviceKeys.state(id),
      target: 'disarmed',
      pending: 'disarming',
    }),
};

/** Humidifiers: on and off, the target humidity and the mode. */
export const humidifierCommands = {
  turn: (id: string, on: boolean) =>
    command('humidifier', on ? 'turn_on' : 'turn_off', id, {hold: deviceKeys.state(id), target: on ? 'on' : 'off'}),
  setHumidity: (id: string, humidity: number) =>
    command('humidifier', 'set_humidity', id, {data: {humidity}, hold: deviceKeys.humidity(id), target: humidity}),
  setMode: (id: string, mode: string) =>
    command('humidifier', 'set_mode', id, {data: {mode}, hold: deviceKeys.mode(id), target: mode}),
};

/** Water heaters: the target temperature, the operation mode (which is also the entity's state) and away. */
export const waterHeaterCommands = {
  setTemperature: (id: string, temperature: number) =>
    command('water_heater', 'set_temperature', id, {
      data: {temperature},
      hold: deviceKeys.temperature(id),
      target: temperature,
    }),
  setMode: (id: string, mode: string) =>
    command('water_heater', 'set_operation_mode', id, {
      data: {operation_mode: mode},
      hold: deviceKeys.mode(id),
      target: mode,
    }),
  setAway: (id: string, on: boolean) =>
    command('water_heater', 'set_away_mode', id, {data: {away_mode: on}, hold: deviceKeys.away(id), target: on}),
};

/** Valves: open (after the element has asked), close and the position. */
export const valveCommands = {
  open: (id: string) =>
    command('valve', 'open_valve', id, {hold: deviceKeys.state(id), target: 'open', pending: 'opening'}),
  close: (id: string) =>
    command('valve', 'close_valve', id, {hold: deviceKeys.state(id), target: 'closed', pending: 'closing'}),
  setPosition: (id: string, position: number) =>
    command('valve', 'set_valve_position', id, {data: {position}, hold: deviceKeys.position(id), target: position}),
};

/** Timers: start (or resume), pause, cancel and finish. */
export const timerCommands = {
  start: (id: string) => command('timer', 'start', id, {hold: deviceKeys.state(id), target: 'active'}),
  pause: (id: string) => command('timer', 'pause', id, {hold: deviceKeys.state(id), target: 'paused'}),
  cancel: (id: string) => command('timer', 'cancel', id, {hold: deviceKeys.state(id), target: 'idle'}),
  finish: (id: string) => command('timer', 'finish', id, {hold: deviceKeys.state(id), target: 'idle'}),
};

/** To-do lists: check or uncheck an item (by its uid) and add one. Adding holds nothing: the list's subscription brings the new item. */
export const todoCommands = {
  setDone: (id: string, uid: string, done: boolean) => {
    const status = done ? 'completed' : 'needs_action';
    return command('todo', 'update_item', id, {
      data: {item: uid, status},
      hold: deviceKeys.item(id, uid),
      target: status,
    });
  },
  add: (id: string, summary: string) => command('todo', 'add_item', id, {data: {item: summary}}),
};
