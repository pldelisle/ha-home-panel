// The time wheel's arithmetic: a time of day (`HH:MM`) as the indexes of the wheel's columns (the hour, the minute in steps, and the half of the day on a 12-hour clock), and back.
// Pattern: pure functions, the humble object's other half (Meszaros, xUnit Test Patterns), so `<hp-time-wheel>` only scrolls, draws and tells; the 12-hour column runs 12, 1, ..., 11, as iOS's does.
// Must not: import the DOM or Lit, word a string, or read the clock.

/** What the wheel's columns hold: the hour column's labels and values (0 to 23, or 0 to 11 with `twelve`), the minutes in `step`, and whether a half-of-day column is drawn. */
export interface WheelColumns {
  hours: {label: string; value: number}[];
  minutes: {label: string; value: number}[];
  twelve: boolean;
}

/** Where a time sits on the wheel: the row of each column (the half of the day is 0 for am, 1 for pm). */
export interface WheelIndexes {
  hour: number;
  minute: number;
  period: number;
}

const twoDigits = (n: number) => String(n).padStart(2, '0');

/** The columns of a wheel for a 24-hour (`00` to `23`) or a 12-hour (`12`, `1` to `11`) clock, the minutes every `step`. */
export function wheelColumns(twelve: boolean, step: number): WheelColumns {
  const hours = twelve
    ? Array.from({length: 12}, (_, i) => ({label: String(i === 0 ? 12 : i), value: i}))
    : Array.from({length: 24}, (_, i) => ({label: twoDigits(i), value: i}));
  const minutes = Array.from({length: Math.ceil(60 / step)}, (_, i) => ({label: twoDigits(i * step), value: i * step}));
  return {hours, minutes, twelve};
}

/** `HH:MM` read into its hour and minute; 08:00 for a field that holds no time. */
function parse(time: string): {hours: number; minutes: number} {
  const [hours, minutes] = time.split(':').map(Number);
  return Number.isFinite(hours) && Number.isFinite(minutes)
    ? {hours: hours % 24, minutes: minutes % 60}
    : {hours: 8, minutes: 0};
}

/** The rows a time sits at; a minute between two steps sits at the nearer one, and 58 at the hour's last step (the wheel moves no hour by itself). */
export function indexesOf(time: string, columns: WheelColumns, step: number): WheelIndexes {
  const {hours, minutes} = parse(time);
  const minute = Math.min(Math.round(minutes / step), columns.minutes.length - 1);
  return columns.twelve ? {hour: hours % 12, minute, period: hours >= 12 ? 1 : 0} : {hour: hours, minute, period: 0};
}

/** The time at the wheel's rows, `HH:MM`. */
export function timeAt(indexes: WheelIndexes, columns: WheelColumns): string {
  const hour = columns.hours[indexes.hour]?.value ?? 0;
  const minute = columns.minutes[indexes.minute]?.value ?? 0;
  const hours = columns.twelve ? hour + (indexes.period === 1 ? 12 : 0) : hour;
  return `${twoDigits(hours)}:${twoDigits(minute)}`;
}

/** A row kept inside a column of `length` rows. */
export const clampRow = (row: number, length: number): number => Math.max(0, Math.min(length - 1, row));
