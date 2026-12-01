// The ids of the sheets the Devices pane draws, for the a11y coverage and the descriptor: the device layer names them, since the device
// tiles ask for them wherever they are placed (a garage door's in Security too).
// Pattern: a re-export of the device layer's constants (ADR 0021's `<owner>.<name>` ids), so the owner's own `sheets.ts` lists them.
// Must not: hold anything but the ids, or be imported by the shell.
export {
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
} from '../../devices/sheets.ts';
