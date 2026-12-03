// The Sun's sheet: the next event as the big figure, the day's sun as a curve over the horizon with where it is now, the first light, the sunrise, the sunset, the last light and the length of the daylight, and the year's longest and shortest day.
// Pattern: a pure function of a place and the clock (Bernhardt, functional core) over `sunTimes` and `sunAltitude`: the first and last light are the civil twilight (the sun 6 degrees below the horizon), computed here, so a house needs no sensor for them. The curve is the sun's
// height every twenty minutes of the local day laid on a box, smoothed by the charts' monotone cubic. A place where the sun does not rise or set that day gives dashes for the events and a curve that stays on one side of the horizon.
// Must not: read the clock (the caller hands `now`), hold a colour, or import Lit or the DOM.
import {DASH, DAY_MS} from '../../core/figures.ts';
import {startOfDay, type Formatters} from '../../core/i18n/format.ts';
import type {Messages} from '../../core/i18n/messages.ts';
import {sunAltitude, sunTimes} from '../../core/sun.ts';
import {smoothPath} from './sheet-chart.ts';
import {dayInstant, shiftDay} from './sheet-days.ts';

type Translate = Messages['t'];

export interface SunDeps {
  now: number;
  fmt: Formatters;
  t: Translate;
  latitude: number;
  longitude: number;
}

/** The curve's box in svg units. */
export const SUN_BOX = {width: 600, height: 230} as const;

export interface SunMark {
  kind: 'dawn' | 'rise' | 'set' | 'dusk';
  x: number;
  y: number;
}

export interface SunSheetView {
  /** The next event's time and what it is ("Sunrise tomorrow"). */
  next: {time: string; label: string};
  curve: string;
  /** The sky above the horizon is drawn from the top to this y; the horizon's own y. */
  horizon: number;
  /** The sun now on the curve. */
  now: {x: number; y: number};
  marks: SunMark[];
  /** The x of the hours the axis names (12 am, 6 am, 12 pm, 6 pm) and their words. */
  hours: {x: number; text: string}[];
  rows: {key: 'dawn' | 'rise' | 'set' | 'dusk' | 'daylight'; label: string; value: string}[];
  averages: {longest: string; shortest: string} | null;
  /** The curve in words, for a screen reader. */
  label: string;
}

const STEP_MS = 20 * 60e3;

/** "8 h 54 min" for a length of daylight in milliseconds. */
export function duration(ms: number, t: Translate): string {
  const minutes = Math.round(ms / 60e3);
  return t('weather.sheet.duration', {h: Math.floor(minutes / 60), m: minutes % 60});
}

/** A day's daylight in milliseconds, 24 hours where the sun stays up, 0 where it stays down (judged at solar noon). */
function daylight(day: string, latitude: number, longitude: number): number {
  const {rise, set, noon} = sunTimes(latitude, longitude, day);
  if (rise !== null && set !== null) return set - rise;
  return sunAltitude(noon, latitude, longitude) > 0 ? DAY_MS : 0;
}

/** The year's longest and shortest daylight: the day and the length, or null where the sun neither rises nor sets all year (it cannot: only a pole). */
function extremes({fmt, t, latitude, longitude, now}: SunDeps): SunSheetView['averages'] {
  const year = fmt.isoDay(now).slice(0, 4);
  const days = Array.from({length: 366}, (_, i) => shiftDay(`${year}-01-01`, i)).filter(day => day.startsWith(year));
  const lengths = days.map(day => ({day, ms: daylight(day, latitude, longitude)}));
  const longest = lengths.reduce((best, d) => (d.ms > best.ms ? d : best));
  const shortest = lengths.reduce((best, d) => (d.ms < best.ms ? d : best));
  const when = (day: string) => fmt.date(dayInstant(day, ms => fmt.isoDay(ms)));
  return longest.ms === shortest.ms
    ? null
    : {
        longest: t('weather.sheet.sun.longest', {length: duration(longest.ms, t), date: when(longest.day)}),
        shortest: t('weather.sheet.sun.shortest', {length: duration(shortest.ms, t), date: when(shortest.day)}),
      };
}

/** The Sun's sheet for today. */
export function sunSheet(deps: SunDeps): SunSheetView {
  const {now, fmt, t, latitude, longitude} = deps;
  const today = fmt.isoDay(now);
  const times = sunTimes(latitude, longitude, today);
  const tomorrow = sunTimes(latitude, longitude, shiftDay(today, 1));
  // the local day from its own midnight, so a day the clocks change starts where the zone's does
  const start = startOfDay(today, fmt);
  const {width, height} = SUN_BOX;
  const samples = Array.from({length: DAY_MS / STEP_MS + 1}, (_, i) => ({
    at: start + i * STEP_MS,
    alt: sunAltitude(start + i * STEP_MS, latitude, longitude),
  }));
  const top = Math.max(...samples.map(s => s.alt), 10);
  const bottom = Math.min(...samples.map(s => s.alt), -10);
  const pad = 16;
  const y = (alt: number): number =>
    Math.round((pad + (1 - (alt - bottom) / (top - bottom)) * (height - 2 * pad - 26)) * 100) / 100;
  const x = (at: number): number => Math.round(((at - start) / DAY_MS) * width * 100) / 100;
  const place = (at: number) => ({x: x(at), y: y(sunAltitude(at, latitude, longitude))});
  const marks = (
    [
      ['dawn', times.dawn],
      ['rise', times.rise],
      ['set', times.set],
      ['dusk', times.dusk],
    ] as const
  ).flatMap(([kind, at]) => (at === null ? [] : [{kind, ...place(at)}]));
  // the next event: before the sunrise it is today's, before the sunset today's sunset, then tomorrow's sunrise
  const next =
    times.rise !== null && now < times.rise
      ? {at: times.rise, key: 'weather.sheet.sun.riseToday' as const}
      : times.set !== null && now < times.set
        ? {at: times.set, key: 'weather.sheet.sun.setToday' as const}
        : {at: tomorrow.rise, key: 'weather.sheet.sun.riseTomorrow' as const};
  const row = (key: 'dawn' | 'rise' | 'set' | 'dusk', label: Parameters<Translate>[0], at: number | null) => ({
    key,
    label: t(label),
    value: at === null ? DASH : fmt.time(at),
  });
  const length =
    times.rise !== null && times.set !== null
      ? duration(times.set - times.rise, t)
      : duration(daylight(today, latitude, longitude), t);
  return {
    next: {time: next.at === null ? DASH : fmt.time(next.at), label: t(next.key)},
    curve: smoothPath(samples.map(s => ({x: x(s.at), y: y(s.alt)}))),
    horizon: y(0),
    now: place(now),
    marks,
    hours: [0, 6, 12, 18].map(hour => ({x: (hour / 24) * width, text: fmt.hourOfDay(hour)})),
    rows: [
      row('dawn', 'weather.sheet.sun.dawn', times.dawn),
      row('rise', 'weather.sheet.sun.rise', times.rise),
      row('set', 'weather.sheet.sun.set', times.set),
      row('dusk', 'weather.sheet.sun.dusk', times.dusk),
      {key: 'daylight', label: t('weather.sheet.sun.daylight'), value: length},
    ],
    averages: extremes(deps),
    label: t('weather.sheet.sun.curve', {
      next: `${next.at === null ? DASH : fmt.time(next.at)}, ${t(next.key)}`,
      length,
    }),
  };
}
