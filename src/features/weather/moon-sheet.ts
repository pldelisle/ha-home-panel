// The Moon's sheet: a large moon for the phase, its name and the moment, the ruler of days to scrub it by, the list (the illumination, the moonrise, the moonset, the days to the next full moon, the distance), the month's calendar with each day's phase and the next new and full moon.
// Pattern: a pure function of an instant, a month and a place (Bernhardt, functional core) over moon.ts: the phase from the moon's place against the sun's, the rise and the set where the moon crosses the horizon of the house, the distance from the series. The ruler is data (instants and
// whether each is a day's mark), so a drag and the arrow keys of the element move the same instant.
// Must not: read the clock (the caller hands the instant and `now`), hold a colour, or import Lit or the DOM.
import {DASH, DAY_MS, HOUR_MS} from '../../core/figures.ts';
import {startOfDay, type Formatters} from '../../core/i18n/format.ts';
import type {Messages} from '../../core/i18n/messages.ts';
import {monthShape, moonDistance, moonMonth, moonNow, moonTimes, nextMoons, shiftMonth, type Phase} from './moon.ts';
import {dayInstant} from './sheet-days.ts';

type Translate = Messages['t'];

export interface MoonDeps {
  now: number;
  fmt: Formatters;
  t: Translate;
  latitude: number;
  longitude: number;
}

/** The days the ruler spans: from the day before today to two days after. */
export const RULER_BEFORE_DAYS = 1;
export const RULER_AFTER_DAYS = 3;

export interface RulerTick {
  at: number;
  /** A tick at midnight, drawn longer. */
  major: boolean;
}

export interface MoonCell {
  day: number;
  key: string;
  phase: Phase;
  age: number;
  /** The phase's name and the day, for the cell's accessible name. */
  label: string;
  today: boolean;
  /** The day the moon is shown for. */
  selected: boolean;
}

export interface MoonSheetView {
  phase: Phase;
  age: number;
  name: string;
  /** "Wednesday, December 2 at 9 pm". */
  moment: string;
  rows: {key: 'illumination' | 'rise' | 'set' | 'full' | 'distance'; label: string; value: string}[];
  ruler: {start: number; end: number; ticks: RulerTick[]; labels: {at: number; text: string; today: boolean}[]};
  month: {key: string; title: string; weekdays: string[]; cells: (MoonCell | null)[]};
  next: {label: string; date: string}[];
}

/** The local midnight that began the day of an instant (on a day the clocks change too: the zone's own start of the day, not the hour of the clock back). */
export const dayStart = (at: number, fmt: Pick<Formatters, 'isoDay'>): number => startOfDay(fmt.isoDay(at), fmt);

/** The ruler's bounds: from the midnight before yesterday's noon to three days on. */
export function rulerBounds(now: number, fmt: Pick<Formatters, 'isoDay'>): {start: number; end: number} {
  const midnight = dayStart(now, fmt);
  return {start: midnight - RULER_BEFORE_DAYS * DAY_MS, end: midnight + RULER_AFTER_DAYS * DAY_MS};
}

/** The instant the ruler holds for a share (0 to 1) of its width, to the quarter hour. */
export function rulerAt(now: number, fraction: number, fmt: Pick<Formatters, 'isoDay'>): number {
  const {start, end} = rulerBounds(now, fmt);
  const at = start + Math.min(1, Math.max(0, fraction)) * (end - start);
  return Math.round(at / (15 * 60e3)) * 15 * 60e3;
}

/** The Moon's sheet at the instant `at` (the ruler's), in the month `month` the calendar shows. */
export function moonSheet(at: number, month: string, deps: MoonDeps): MoonSheetView {
  const {now, fmt, t, latitude, longitude} = deps;
  const moon = moonNow(at);
  const {start, end} = rulerBounds(now, fmt);
  const midnight = dayStart(at, fmt);
  const times = moonTimes(midnight, latitude, longitude);
  const whenIn = (days: number) =>
    days <= 0 ? t('weather.moon.today') : days === 1 ? t('weather.moon.tomorrow') : t('weather.moon.inDays', {n: days});
  const ticks: RulerTick[] = [];
  for (let tick = start; tick < end; tick += 3 * HOUR_MS)
    ticks.push({at: tick, major: Math.abs(tick - dayStart(tick + HOUR_MS, fmt)) < HOUR_MS / 2});
  const todayKey = fmt.isoDay(now);
  const chosenKey = fmt.isoDay(at);
  const labels = Array.from({length: RULER_BEFORE_DAYS + RULER_AFTER_DAYS}, (_, i) => {
    const noon = dayStart(now, fmt) + (i - RULER_BEFORE_DAYS) * DAY_MS + 12 * HOUR_MS;
    const today = fmt.isoDay(noon) === todayKey;
    return {at: noon, today, text: today ? t('weather.today') : fmt.weekday(noon, 'short').replace(/\.$/, '')};
  });
  const {firstWeekday} = monthShape(month);
  const named = moonMonth(month).map((d): MoonCell => {
    const noon = dayInstant(d.key, ms => fmt.isoDay(ms));
    return {
      day: d.day,
      key: d.key,
      phase: d.phase,
      age: d.age,
      label: `${fmt.dateLong(noon)}, ${t(`weather.moon.${d.phase}`)}`,
      today: d.key === todayKey,
      selected: d.key === chosenKey,
    };
  });
  const [year, number] = month.split('-').map(Number);
  const upcoming = nextMoons(at);
  return {
    phase: moon.phase,
    age: moon.age,
    name: t(`weather.moon.${moon.phase}`),
    moment: t('weather.sheet.moon.moment', {date: fmt.dateLong(at), time: fmt.time(at)}),
    rows: [
      {
        key: 'illumination',
        label: t('weather.moon.illumination'),
        value: t('weather.percent', {value: fmt.integer(Math.round(moon.illumination * 100))}),
      },
      {key: 'rise', label: t('weather.sheet.moon.rise'), value: times.rise === null ? DASH : fmt.time(times.rise)},
      {key: 'set', label: t('weather.sheet.moon.set'), value: times.set === null ? DASH : fmt.time(times.set)},
      {key: 'full', label: t('weather.moon.nextFull'), value: whenIn(moon.daysToFull)},
      {
        key: 'distance',
        label: t('weather.sheet.moon.distance'),
        value: t('weather.sheet.moon.km', {n: fmt.integer(Math.round(moonDistance(at)))}),
      },
    ],
    ruler: {start, end, ticks, labels},
    month: {
      key: month,
      title: `${fmt.month(Date.UTC(year, number - 1, 15, 12), 'long')} ${year}`.replace(/^./, c => c.toUpperCase()),
      weekdays: Array.from({length: 7}, (_, i) =>
        fmt
          .weekday(Date.UTC(2026, 0, 4 + i, 12), 'long')
          .charAt(0)
          .toUpperCase(),
      ),
      cells: [...Array.from({length: firstWeekday}, () => null), ...named],
    },
    next: [
      {label: t('weather.sheet.moon.newMoon'), date: fmt.dateWeekday(upcoming.new)},
      {label: t('weather.sheet.moon.fullMoon'), date: fmt.dateWeekday(upcoming.full)},
    ],
  };
}

/** The month the calendar opens on and the ones its arrows go to. */
export const monthOf = (at: number, fmt: Pick<Formatters, 'isoDay'>): string => fmt.isoDay(at).slice(0, 7);
export {shiftMonth};
