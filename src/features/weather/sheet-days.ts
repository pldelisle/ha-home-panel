// The day strip of the Weather sheets: the week of days a sheet reads over, one of them chosen, with its arrows and its title.
// Pattern: a pure function over day keys (`YYYY-MM-DD`, the house's local days) and the store's formatters (Bernhardt, functional core): the list of days a sheet can show (the days of the recorder behind it, today and the forecast's), the seven of them
// the strip draws around the chosen one, the previous and the next day the arrows go to. The element only places the cells and says `select`.
// Must not: read the clock (the caller says which day is today), hold a colour, or import Lit or the DOM.
import {DAY_MS} from '../../core/figures.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import type {Messages} from '../../core/i18n/messages.ts';

type Translate = Messages['t'];

/** The days the strip shows at once. */
export const STRIP_DAYS = 7;
/** How many days before today a sheet reads of the recorder. */
export const PAST_DAYS = 3;

/** The day `by` days from `key`, as a key: calendar arithmetic, no zone. */
export const shiftDay = (key: string, by: number): string =>
  new Date(Date.parse(`${key}T12:00:00Z`) + by * DAY_MS).toISOString().slice(0, 10);

/** An instant on the local day `key`: noon UTC, moved a day when the house's zone is so far east or west that it falls on the next or the last. */
export function dayInstant(key: string, isoDay: (ms: number) => string): number {
  const noon = Date.parse(`${key}T12:00:00Z`);
  const found = isoDay(noon);
  return found === key ? noon : found < key ? noon + DAY_MS : noon - DAY_MS;
}

/** The days a sheet can show, in order: the `past` days before today, today, and every later day the forecast has (hourly or daily). */
export function dayList(today: string, forecastDays: readonly string[], past = PAST_DAYS): string[] {
  const before = Array.from({length: past}, (_, i) => shiftDay(today, i - past));
  const ahead = forecastDays.filter(day => day > today);
  return [...new Set([...before, today, ...ahead])].sort();
}

export interface DayCell {
  key: string;
  /** The weekday's first letter (`T`, `M`), and the day of the month. */
  letter: string;
  number: string;
  /** "Wednesday, December 2", and "today" when it is: the cell's accessible name. */
  label: string;
  today: boolean;
  past: boolean;
  selected: boolean;
}

export interface DayStrip {
  cells: DayCell[];
  /** The chosen day in full, over the arrows: "Friday, December 4". */
  title: string;
  /** The days the arrows go to, or null at the ends of the list. */
  previous: string | null;
  next: string | null;
}

/** The strip around `selected`: seven days, the chosen one inside them, the window kept in the list. */
export function dayStrip(
  days: readonly string[],
  selected: string,
  today: string,
  {fmt, t}: {fmt: Formatters; t: Translate},
): DayStrip {
  const index = Math.max(0, days.indexOf(selected));
  const start = Math.min(Math.max(0, index - Math.floor(STRIP_DAYS / 2)), Math.max(0, days.length - STRIP_DAYS));
  const cells = days.slice(start, start + STRIP_DAYS).map((key): DayCell => {
    const at = dayInstant(key, ms => fmt.isoDay(ms));
    const long = fmt.dateLong(at);
    return {
      key,
      letter: fmt.weekday(at, 'long').charAt(0).toUpperCase(),
      number: fmt.integer(Number(key.slice(8))),
      label: key === today ? t('weather.sheet.dayToday', {date: long}) : long,
      today: key === today,
      past: key < today,
      selected: key === selected,
    };
  });
  return {
    cells,
    title: fmt.dateLong(dayInstant(days[index], ms => fmt.isoDay(ms))),
    previous: index > 0 ? days[index - 1] : null,
    next: index < days.length - 1 ? days[index + 1] : null,
  };
}
