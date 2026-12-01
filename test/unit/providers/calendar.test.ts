// todaysEvents: the calendars' events that start today and have not ended, by start. Literal calendars at a known instant. Home
// Assistant writes a calendar's times without a zone and they are read in the formatters' zone (the house's), never the process's own:
// the test passes in any process zone (run it with TZ=Asia/Tokyo too).
import {expect, test} from 'vitest';
import {createFormatters} from '../../../src/core/i18n/format.ts';
import {todaysEvents} from '../../../src/providers/calendar.ts';
import {registriesOf} from '../../../src/core/registry.ts';
import {entity} from '../fake-hass.ts';
import {houseOf} from '../features/media/support.ts';

const zoned = (timeZone: string) =>
  createFormatters({language: 'en', tag: 'en-CA', timeZone, numberLocale: 'en-CA', useGrouping: true});
const fmt = zoned('America/Toronto');
/** Toronto in November is UTC-5. */
const toronto = (text: string) => Date.parse(`${text.replace(' ', 'T')}-05:00`);
const NOW = toronto('2026-11-16 10:00:00');
const calendar = (id: string, start: string | null, end: string | null, extra: Record<string, unknown> = {}) =>
  entity(`calendar.${id}`, 'off', {start_time: start, end_time: end, ...extra});

test('keeps today’s events that have not ended, all-day ones included, by start; drops ended, tomorrow’s, hidden and unavailable ones', () => {
  const hass = houseOf(
    [['calendar.hidden', 'off', {start_time: '2026-11-16 11:00:00', end_time: '2026-11-16 12:00:00'}, {hidden: true}]],
    [
      calendar('dentist', '2026-11-16 14:30:00', '2026-11-16 15:00:00', {message: 'Dentist'}),
      calendar('holiday', '2026-11-16 00:00:00', '2026-11-17 00:00:00', {message: 'Holiday', all_day: true}),
      calendar('done', '2026-11-16 08:00:00', '2026-11-16 09:00:00', {message: 'Done'}),
      calendar('tomorrow', '2026-11-17 09:00:00', '2026-11-17 10:00:00', {message: 'Tomorrow'}),
      calendar('untitled', '2026-11-16 10:30:00', null),
      calendar('nothing', null, null),
      entity('calendar.down', 'unavailable', {start_time: '2026-11-16 11:00:00'}),
    ],
  );
  expect(todaysEvents(hass.states, registriesOf(hass), NOW, fmt)).toEqual([
    {
      id: 'calendar.holiday',
      message: 'Holiday',
      start: toronto('2026-11-16 00:00:00'),
      end: toronto('2026-11-17 00:00:00'),
      allDay: true,
    },
    // no end: its start is its end, still to come
    {
      id: 'calendar.untitled',
      message: null,
      start: toronto('2026-11-16 10:30:00'),
      end: toronto('2026-11-16 10:30:00'),
      allDay: false,
    },
    {
      id: 'calendar.dentist',
      message: 'Dentist',
      start: toronto('2026-11-16 14:30:00'),
      end: toronto('2026-11-16 15:00:00'),
      allDay: false,
    },
  ]);
});

test('reads a calendar’s times in the formatters’ zone: the same wall time is another instant in another zone, and today follows it', () => {
  const hass = houseOf([], [calendar('dentist', '2026-11-16 14:30:00', '2026-11-16 15:00:00', {message: 'Dentist'})]);
  const [event] = todaysEvents(hass.states, registriesOf(hass), NOW, fmt);
  expect(event.start).toBe(Date.parse('2026-11-16T19:30:00Z'));
  const tokyo = zoned('Asia/Tokyo');
  const [there] = todaysEvents(hass.states, registriesOf(hass), Date.parse('2026-11-16T00:00:00Z'), tokyo);
  expect(there.start).toBe(Date.parse('2026-11-16T05:30:00Z'));
  // 10:00 in Toronto is already the evening in Tokyo, and 14:30 Tokyo time has ended
  expect(todaysEvents(hass.states, registriesOf(hass), Date.parse('2026-11-16T15:00:00Z'), tokyo)).toEqual([]);
});
