// Today's calendar events: the visible calendars' next event when it starts today and has not ended.
// Pattern: an adapter below the features, placed by spec 24 beside the other readings the smart stack reads; the rule copies the legacy
// stack's agenda reading, which #265 and #266 move and delete. A calendar entity holds only its next event, so one per calendar.
// Must not: word anything a person reads, read the DOM or `hass` itself, or read the times in another zone than the formatters' (Home Assistant's, as every time shown is).
import type {HassEntities, Registries} from '../core/hass.ts';
import {zonedInstant, type Formatters} from '../core/i18n/format.ts';
import {isHidden} from '../core/registry.ts';
import {attributeOf, isAvailable, textAttributeOf} from '../core/states.ts';

export interface CalendarEvent {
  /** `calendar.*`. */
  id: string;
  /** The event's title (`message`); null when the calendar gives none, and the reader names the calendar instead. */
  message: string | null;
  /** Its start, in epoch milliseconds. */
  start: number;
  /** Its end, in epoch milliseconds (its start when the calendar gives no end). */
  end: number;
  allDay: boolean;
}

type Zone = Pick<Formatters, 'isoDay' | 'time24'>;

/** Home Assistant writes a calendar's times as `2026-11-16 09:00:00`, in the house's zone, which is the formatters'. */
const instant = (text: string, fmt: Zone): number => zonedInstant(text, fmt) ?? NaN;

/** The events that start on `now`'s day (as `fmt` tells days) and end after `now`, by start; an empty end or title is none, as the legacy `||` read them. */
export function todaysEvents(states: HassEntities, registries: Registries, now: number, fmt: Zone): CalendarEvent[] {
  const today = fmt.isoDay(now);
  return Object.keys(states)
    .filter(id => id.startsWith('calendar.') && !isHidden(id, registries) && isAvailable(states[id]))
    .flatMap(id => {
      const start = textAttributeOf(states, id, 'start_time');
      if (!start) return [];
      return [
        {
          id,
          message: textAttributeOf(states, id, 'message') || null,
          start: instant(start, fmt),
          end: instant(textAttributeOf(states, id, 'end_time') || start, fmt),
          allDay: attributeOf(states, id, 'all_day') === true,
        },
      ];
    })
    .filter(event => fmt.isoDay(event.start) === today && event.end > now)
    .sort((a, b) => a.start - b.start);
}
