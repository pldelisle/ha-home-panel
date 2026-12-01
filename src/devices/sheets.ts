// The ids of the sheets the device tiles ask the shell for (ADR 0021), shared by every feature that places those tiles.
// Pattern: named constants for the `<owner>.<name>` ids, so a sheet is asked for by a name the compiler checks; the owner is the feature
// whose pane draws the sheet (Security draws the lock's), and that feature re-exports the id from its own `sheets.ts`.
// Must not: hold anything but the ids, or be imported by the shell.

/** A lock's sheet (its actions, its latch, its battery), drawn by the Security pane over the screen on every tab: its request says which lock (`{id}`). */
export const LOCK_SHEET = 'security.lock';

/** A cover's sheet (Open, Stop, Close, its position and its tilt), drawn by the Devices pane over the screen on every tab: its request says which cover (`{id}`). */
export const COVER_SHEET = 'devices.cover';

/** The id of the device a sheet is asked to show, or undefined for any other detail: the descriptor binds it to the pane. */
export const entityIdOf = (detail: unknown): string | undefined => {
  const id = (detail as {id?: unknown} | null | undefined)?.id;
  return typeof id === 'string' ? id : undefined;
};

/** A fan's sheet (its speed, presets, oscillation and direction), drawn by the Devices pane over the screen on every tab: its request says which fan (`{id}`). */
export const FAN_SHEET = 'devices.fan';
/** A vacuum's sheet (its buttons and its fan speed), drawn by the Devices pane over the screen: its request says which vacuum (`{id}`). */
export const VACUUM_SHEET = 'devices.vacuum';
/** The house's agenda sheet (today and the next six days, by calendar), drawn by the Devices pane over the screen: it names no device, so its request has no detail. */
export const CALENDAR_SHEET = 'devices.calendar';
/** A to-do list's sheet (its items, their due dates and the field that adds one), drawn by the Devices pane over the screen: its request says which list (`{id}`). */
export const TODO_SHEET = 'devices.todo';
/** A humidifier's sheet (its switch, its target and its modes), drawn by the Devices pane over the screen: its request says which humidifier (`{id}`). */
export const HUMIDIFIER_SHEET = 'devices.humidifier';
/** A water heater's sheet (its target, its mode and Away), drawn by the Devices pane over the screen: its request says which water heater (`{id}`). */
export const WATER_HEATER_SHEET = 'devices.waterHeater';
/** A valve's sheet (Open, Close and its position), drawn by the Devices pane over the screen: its request says which valve (`{id}`). */
export const VALVE_SHEET = 'devices.valve';
/** A timer's sheet (Start, Pause, Cancel and Finish, with the time left), drawn by the Devices pane over the screen: its request says which timer (`{id}`). */
export const TIMER_SHEET = 'devices.timer';
/** An alarm's sheet (its modes, Disarm and its keypad), drawn by the Security pane over the screen: its request says which alarm (`{id}`). */
export const ALARM_SHEET = 'security.alarm';
/** The list of every battery, lowest first, drawn by the Devices pane over the screen: the house's one battery tile asks for it, and its request has no device (`{}`). */
export const BATTERY_SHEET = 'devices.battery';
