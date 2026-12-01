// The house's calendars (spec 31, ticket B12): what the Home tile says of today, and the sheet's week by calendar.
// Pattern: inputs read by a provider (ADR 0025: entity-kinds counts the calendars, `todaysEvents` reads today's, the smart stack's own reading) and pure
// view functions over them (ADR 0044), table-tested in Node with a fixed `now`. The tile says today's next event and how many follow it; the sheet is
// today and the next six days, each calendar's events under the day they fall on. A multi-day event is under each of its days, saying which day of how many;
// an all-day event is a day key, not an instant, so it belongs to no zone until it is shown. Every time and day is in the formatters' zone (Home Assistant's), the tile's included.
// The tile's reading is the provider's: a calendar entity holds only its next event, so "· N more" counts the other calendars' next events that are today's, not
// every event of today, and an ongoing multi-day event that began before today is not the tile's (its start is not today). The sheet has the full list.
// Must not: ask Home Assistant for the events (the sheet's controller does), read the clock (`now` is passed in) or the DOM, or offer an action: a calendar is read only.
import type {ResolvedConfig} from '../core/config.ts';
import type {AgendaEvent} from '../core/ha.ts';
import type {PanelHass} from '../core/hass.ts';
import {DAY_MS, joined} from '../core/figures.ts';
import {noonOf, startOfDay, utcNoonOf, type Formatters} from '../core/i18n/format.ts';
import type {Translate} from '../core/i18n/messages.ts';
import type {Names} from '../core/i18n/names.ts';
import {registriesOf} from '../core/registry.ts';
import {isAvailable} from '../core/states.ts';
import {todaysEvents, type CalendarEvent} from '../providers/calendar.ts';
import {entityKinds} from '../providers/entity-kinds.ts';
import type {TileModel} from '../ui/device-tile-view.ts';

/** How many days the agenda covers, today first. */
export const AGENDA_DAYS = 7;

/** One calendar as the tile and the sheet read it. */
export interface CalendarInputs {
  id: string;
  name: string;
  available: boolean;
}

type Reads = Pick<PanelHass, 'states' | 'entities' | 'devices' | 'areas'>;

/** The calendars that count (entity-kinds), with their names. */
export function readCalendars(hass: Reads, config: ResolvedConfig, names: Names): CalendarInputs[] {
  return entityKinds(hass.states, registriesOf(hass), config).calendar.map(({id, nameOwner}) => ({
    id,
    name: names.name(nameOwner),
    available: isAvailable(hass.states[id]),
  }));
}

/** The ids the calendars read: each calendar's state, which holds its next event. */
export const calendarIds = (calendars: readonly CalendarInputs[]): string[] => calendars.map(calendar => calendar.id);

/** Today's events of the calendars that count, by start: the provider's reading, which the smart stack shares, kept to the calendars the household did not hide. */
export function readToday(
  hass: Reads,
  calendars: readonly CalendarInputs[],
  now: number,
  fmt: Pick<Formatters, 'isoDay' | 'time24'>,
): CalendarEvent[] {
  const counted = new Set(calendarIds(calendars));
  return todaysEvents(hass.states, registriesOf(hass), now, fmt).filter(event => counted.has(event.id));
}

export interface CalendarTile {
  model: TileModel;
}

/** When an event that began today is on, as the tile says it: all day, until its end, or its start. */
function whenToday(event: CalendarEvent, now: number, fmt: Formatters, t: Translate): string {
  if (event.allDay) return t('devices.calendar.allDay');
  if (event.start > now) return fmt.time(event.start);
  const sameDay = fmt.isoDay(event.end) === fmt.isoDay(now);
  return t('devices.calendar.until', {
    time: sameDay ? fmt.time(event.end) : joined(fmt.dateWeekday(event.end), fmt.time(event.end)),
  });
}

/**
 * The house's one calendar tile: today's next event, with the count that follow it on the kind line. The next event is the first of those still on or to come
 * that has a time (an all-day event is the day's, not its next); a day with only all-day events says the first. No event says so; no calendar reachable is
 * Unavailable and refuses the tap. Null when the house has no calendar that counts.
 */
export function calendarTile(
  calendars: readonly CalendarInputs[],
  events: readonly CalendarEvent[],
  now: number,
  fmt: Formatters,
  t: Translate,
): CalendarTile | null {
  if (!calendars.length) return null;
  const kind = t('devices.calendar.kind');
  const reachable = calendars.some(calendar => calendar.available);
  // today's events still on or to come, each with the name of its calendar (an event of a calendar not counted is not today's), by start
  const today = calendars
    .flatMap(({id, name}) => events.filter(event => event.id === id && event.end > now).map(event => ({event, name})))
    .sort((a, b) => a.event.start - b.event.start);
  const next = today.find(({event}) => !event.allDay) ?? today[0];
  const hint = t('devices.calendar.hint');
  if (!reachable || !next) {
    return {
      model: {
        kind,
        name: t('devices.calendar.today'),
        state: t('devices.calendar.none'),
        tone: 'neutral',
        icon: 'cal',
        unavailable: !reachable,
        acts: reachable,
        hint,
      },
    };
  }
  const after = today.length - 1;
  const {event, name: calendarName} = next;
  return {
    model: {
      kind: after ? joined(kind, t('devices.calendar.more', {n: after})) : kind,
      name: event.message ?? calendarName,
      state: whenToday(event, now, fmt, t),
      tone: 'neutral',
      icon: 'cal',
      acts: true,
      hint,
    },
  };
}

// ---- the agenda

/** A day key moved by whole days: on the calendar, so no change of offset moves it. */
export const addDays = (day: string, n: number): string =>
  new Date(utcNoonOf(day) + n * DAY_MS).toISOString().slice(0, 10);

/** Whole days from the first key to the second. */
const daysBetween = (from: string, to: string): number => Math.round((utcNoonOf(to) - utcNoonOf(from)) / DAY_MS);

export interface AgendaWindow {
  /** The seven day keys, today first. */
  days: string[];
  /** The first instant of today, and of the day after the last: what the calendars are asked between. */
  start: number;
  end: number;
}

/** The days the agenda covers at `now`, and the instants to ask between. */
export function agendaWindow(now: number, fmt: Pick<Formatters, 'isoDay'>): AgendaWindow {
  const today = fmt.isoDay(now);
  const days = Array.from({length: AGENDA_DAYS}, (_, i) => addDays(today, i));
  return {days, start: startOfDay(today, fmt), end: startOfDay(addDays(today, AGENDA_DAYS), fmt)};
}

/** What the sheet knows of one calendar: still asking, could not be read, or its events. */
export type Answer = {state: 'loading'} | {state: 'failed'} | {state: 'ready'; events: readonly AgendaEvent[]};

/** An event's first and last day, as keys. An all-day event's end is the day after its last day; a timed event that ends at midnight ends the day before. */
function spanOf(event: AgendaEvent, fmt: Pick<Formatters, 'isoDay'>): {first: string; last: string} {
  if (event.allDay)
    return {first: event.startDay, last: event.endDay > event.startDay ? addDays(event.endDay, -1) : event.startDay};
  return {first: fmt.isoDay(event.start), last: fmt.isoDay(Math.max(event.start, event.end - 1))};
}

export interface AgendaRow {
  /** Unique within its day. */
  key: string;
  title: string;
  /** All day, a range of hours, From, Until, or the day of a run of days. */
  when: string;
  place: string | null;
}

/** What an event says on one of its days. */
function whenOn(
  event: AgendaEvent,
  day: string,
  span: {first: string; last: string},
  fmt: Formatters,
  t: Translate,
): string {
  if (event.allDay) {
    const count = daysBetween(span.first, span.last) + 1;
    const allDay = t('devices.calendar.allDay');
    return count > 1
      ? joined(allDay, t('devices.calendar.dayOf', {i: daysBetween(span.first, day) + 1, n: count}))
      : allDay;
  }
  if (span.first === span.last) {
    return event.end > event.start
      ? t('devices.calendar.range', {start: fmt.time(event.start), end: fmt.time(event.end)})
      : fmt.time(event.start);
  }
  if (day === span.first) return t('devices.calendar.from', {time: fmt.time(event.start)});
  if (day === span.last) return t('devices.calendar.until', {time: fmt.time(event.end)});
  return t('devices.calendar.allDay');
}

export interface AgendaDay {
  key: string;
  /** Today, Tomorrow, or the weekday and date. */
  label: string;
  /** The weekday and date under Today and Tomorrow; null for the others, whose label is it. */
  date: string | null;
  rows: AgendaRow[];
}

export interface AgendaCalendar {
  id: string;
  name: string;
  /** What stands in place of the days: still asking, not readable, unavailable, or nothing planned; null when there are days to show. */
  line: string | null;
  /** The calendar is being asked and has nothing to show yet. */
  loading: boolean;
  days: AgendaDay[];
}

export interface AgendaSheet {
  heading: string;
  /** The week as a range of dates ("Sat, Nov 7 – Fri, Nov 13"). */
  range: string;
  calendars: AgendaCalendar[];
}

/** One calendar's events placed under the days they fall on: all-day first, then by start. */
function daysOf(events: readonly AgendaEvent[], days: readonly string[], fmt: Formatters, t: Translate): AgendaDay[] {
  const placed = events.map(event => ({event, span: spanOf(event, fmt)}));
  const start = (event: AgendaEvent): number => (event.allDay ? 0 : event.start);
  return days.flatMap((key, index) => {
    const rows = placed
      .filter(({span}) => span.first <= key && key <= span.last)
      .sort((a, b) => start(a.event) - start(b.event))
      .map(({event, span}, i): AgendaRow => ({
        key: `${event.uid ?? event.summary}:${i}`,
        title: event.summary || t('devices.calendar.untitled'),
        when: whenOn(event, key, span, fmt, t),
        place: event.location,
      }));
    if (!rows.length) return [];
    const date = fmt.dateWeekday(noonOf(key, fmt));
    const label = index === 0 ? t('devices.calendar.today') : index === 1 ? t('devices.calendar.tomorrow') : date;
    return [{key, label, date: index < 2 ? date : null, rows}];
  });
}

/** The sheet: today and the next six days, each calendar's events under its name. */
export function calendarSheet(
  calendars: readonly CalendarInputs[],
  answers: ReadonlyMap<string, Answer>,
  now: number,
  fmt: Formatters,
  t: Translate,
): AgendaSheet {
  const {days} = agendaWindow(now, fmt);
  return {
    heading: t('devices.calendar.kind'),
    range: t('devices.calendar.week', {
      from: fmt.dateWeekday(noonOf(days[0], fmt)),
      to: fmt.dateWeekday(noonOf(days[days.length - 1], fmt)),
    }),
    calendars: calendars.map(({id, name, available}): AgendaCalendar => {
      const answer = answers.get(id) ?? {state: 'loading'};
      const shown = available && answer.state === 'ready' ? daysOf(answer.events, days, fmt, t) : [];
      const line = !available
        ? t('ui.tile.unavailable')
        : answer.state === 'loading'
          ? t('devices.calendar.loading')
          : answer.state === 'failed'
            ? t('devices.calendar.failed')
            : shown.length
              ? null
              : t('devices.calendar.empty');
      return {id, name, line, loading: available && answer.state === 'loading', days: shown};
    }),
  };
}
