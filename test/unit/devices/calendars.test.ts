// The calendars' rules (spec 31, B12): which calendars are read, what Home's tile says of today and what the week's sheet says by calendar, at a fixed
// instant (Saturday, 2026-11-07, 2:00 pm in Toronto, where the daylight-saving change comes on the first Sunday of November), in English and French.
import {describe, expect, test} from 'vitest';
import {createApi} from '../../../src/core/api.ts';
import type {AgendaEvent} from '../../../src/core/ha.ts';
import {
  AGENDA_DAYS,
  addDays,
  agendaWindow,
  calendarIds,
  calendarSheet,
  calendarTile,
  readCalendars,
  readToday,
  type Answer,
  type CalendarInputs,
} from '../../../src/devices/calendars.ts';
import type {CalendarEvent} from '../../../src/providers/calendar.ts';
import {FULL_CFG} from '../../e2e/houses.ts';
import {entity} from '../fake-hass.ts';
import {depsOf, fullHouse, houseOf, NOW, storeOf} from '../features/media/support.ts';

const en = depsOf(fullHouse, 'en');
const fr = depsOf(fullHouse, 'fr');
const at = (text: string) => Date.parse(text);

const calendar = (id: string, more: Partial<CalendarInputs> = {}): CalendarInputs => ({
  id: `calendar.${id}`,
  name: id[0].toUpperCase() + id.slice(1),
  available: true,
  ...more,
});
const FAMILY = calendar('family');
const WORK = calendar('work');

const today = (id: string, message: string | null, start: string, end: string, allDay = false): CalendarEvent => ({
  id: `calendar.${id}`,
  message,
  start: at(start),
  end: at(end),
  allDay,
});

describe('the test house', () => {
  test('its two calendars, named, and the ids Home listens to; none has an event today, and the stack’s reading is the tile’s', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const calendars = readCalendars(fullHouse, store.config, store.names);
    expect(calendars).toEqual([
      {id: 'calendar.family', name: 'Family', available: true},
      {id: 'calendar.recycling', name: 'Recycling', available: true},
    ]);
    expect(calendarIds(calendars)).toEqual(['calendar.family', 'calendar.recycling']);
    expect(readToday(fullHouse, calendars, NOW, en.fmt)).toEqual([]);
  });

  test('a hidden calendar is not read, and its event is not today’s', () => {
    const hass = houseOf(
      [],
      [
        entity('calendar.shown', 'on', {
          message: 'Dentist',
          start_time: '2026-11-07 12:00:00',
          end_time: '2026-11-07 23:59:00',
          friendly_name: 'Shown',
        }),
        entity('calendar.hidden', 'on', {
          message: 'Secret',
          start_time: '2026-11-07 12:00:00',
          end_time: '2026-11-07 23:59:00',
        }),
      ],
    );
    const store = storeOf(hass, {devices: {hide: ['calendar.hidden']}});
    const calendars = readCalendars(hass, store.config, store.names);
    expect(calendars.map(c => c.id)).toEqual(['calendar.shown']);
    expect(readToday(hass, calendars, NOW, en.fmt).map(e => e.message)).toEqual(['Dentist']);
  });

  test('a calendar that stopped answering is read, unavailable', () => {
    const hass = houseOf([], [entity('calendar.gone', 'unavailable', {friendly_name: 'Gone'})]);
    const store = storeOf(hass);
    expect(readCalendars(hass, store.config, store.names)).toEqual([
      {id: 'calendar.gone', name: 'Gone', available: false},
    ]);
  });
});

describe('the tile', () => {
  const tile = (calendars: CalendarInputs[], events: CalendarEvent[], language: typeof en, now = NOW) =>
    calendarTile(calendars, events, now, language.fmt, language.t)?.model;

  test('a house with no calendar has no tile', () => {
    expect(calendarTile([], [], NOW, en.fmt, en.t)).toBeNull();
  });

  // events at 2:00 pm: what the tile says for each, its kind line and its state
  const DENTIST = today('family', 'Dentist', '2026-11-07T15:30:00-05:00', '2026-11-07T16:30:00-05:00');
  const SWIM = today('work', 'Swim', '2026-11-07T19:00:00-05:00', '2026-11-07T20:00:00-05:00');
  const HOLIDAY = today('family', 'Holiday', '2026-11-07T00:00:00-05:00', '2026-11-08T00:00:00-05:00', true);
  const ENDED = today('family', 'Done', '2026-11-07T08:00:00-05:00', '2026-11-07T09:00:00-05:00');
  const ON_NOW = today('family', 'Standup', '2026-11-07T13:30:00-05:00', '2026-11-07T14:30:00-05:00');
  const OVERNIGHT = today('family', 'Camp', '2026-11-07T10:00:00-05:00', '2026-11-08T09:00:00-05:00');
  const UNTITLED = today('family', null, '2026-11-07T15:00:00-05:00', '2026-11-07T15:15:00-05:00');
  const OTHER = today('hidden', 'Not ours', '2026-11-07T14:30:00-05:00', '2026-11-07T15:00:00-05:00');

  // events, English kind, English name, English state, French kind, French name, French state
  const TABLE: [string, CalendarEvent[], string, string, string, string, string, string][] = [
    ['nothing today', [], 'Calendar', 'Today', 'No events', 'Calendrier', "Aujourd'hui", 'Aucun événement'],
    ['one event to come', [DENTIST], 'Calendar', 'Dentist', '3:30 pm', 'Calendrier', 'Dentist', '15 h 30'],
    [
      'one that began, still on',
      [ON_NOW],
      'Calendar',
      'Standup',
      'Until 2:30 pm',
      'Calendrier',
      'Standup',
      "Jusqu'à 14 h 30",
    ],
    [
      'two after it, in order of start whatever the order given (the untitled one is the calendar’s)',
      [SWIM, DENTIST, UNTITLED],
      'Calendar · 2 more',
      'Family',
      '3:00 pm',
      'Calendrier · 2 autres',
      'Family',
      '15 h',
    ],
    [
      'exactly one after it',
      [SWIM, DENTIST],
      'Calendar · 1 more',
      'Dentist',
      '3:30 pm',
      'Calendrier · 1 autre',
      'Dentist',
      '15 h 30',
    ],
    [
      'an event that ended is not today’s',
      [ENDED, DENTIST],
      'Calendar',
      'Dentist',
      '3:30 pm',
      'Calendrier',
      'Dentist',
      '15 h 30',
    ],
    [
      'an all-day event does not take the place of a timed one',
      [HOLIDAY, DENTIST],
      'Calendar · 1 more',
      'Dentist',
      '3:30 pm',
      'Calendrier · 1 autre',
      'Dentist',
      '15 h 30',
    ],
    ['only an all-day event', [HOLIDAY], 'Calendar', 'Holiday', 'All day', 'Calendrier', 'Holiday', 'Toute la journée'],
    [
      'an event with no title is the calendar’s',
      [UNTITLED],
      'Calendar',
      'Family',
      '3:00 pm',
      'Calendrier',
      'Family',
      '15 h',
    ],
    [
      'one that ends tomorrow says the day',
      [OVERNIGHT],
      'Calendar',
      'Camp',
      'Until Sun, Nov 8 · 9:00 am',
      'Calendrier',
      'Camp',
      "Jusqu'à dim. 8 nov. · 9 h",
    ],
    [
      'an event of a calendar the household hid is not counted',
      [OTHER, DENTIST],
      'Calendar',
      'Dentist',
      '3:30 pm',
      'Calendrier',
      'Dentist',
      '15 h 30',
    ],
  ];
  test.each(TABLE)('%s', (_name, events, kindEn, nameEn, stateEn, kindFr, nameFr, stateFr) => {
    expect(tile([FAMILY, WORK], events, en)).toMatchObject({
      kind: kindEn,
      name: nameEn,
      state: stateEn,
      acts: true,
      icon: 'cal',
    });
    expect(tile([FAMILY, WORK], events, fr)).toMatchObject({kind: kindFr, name: nameFr, state: stateFr, acts: true});
  });

  test('it opens the agenda, in both languages, and is no kind of drawn object', () => {
    expect(tile([FAMILY], [], en)).toMatchObject({hint: 'Opens the agenda', tone: 'neutral'});
    expect(tile([FAMILY], [], fr)).toMatchObject({hint: "Ouvre l'agenda"});
    expect(tile([FAMILY], [], en)?.object).toBeUndefined();
  });

  test('every calendar down: Unavailable, and the tap is refused', () => {
    const down = [calendar('family', {available: false}), calendar('work', {available: false})];
    expect(tile(down, [DENTIST], en)).toMatchObject({unavailable: true, acts: false, name: 'Today'});
    // one that answers is enough
    const reachable = tile([down[0], WORK], [SWIM], en);
    expect(reachable).toMatchObject({acts: true, name: 'Swim'});
    expect(reachable?.unavailable).toBeFalsy();
  });

  test('time passes: at 4:45 pm the dentist is over and the tile is Today’s next, with a minute’s clock', () => {
    const events = [DENTIST, SWIM];
    expect(tile([FAMILY, WORK], events, en, at('2026-11-07T15:45:00-05:00'))).toMatchObject({
      state: 'Until 4:30 pm',
      name: 'Dentist',
    });
    expect(tile([FAMILY, WORK], events, en, at('2026-11-07T16:45:00-05:00'))).toMatchObject({
      name: 'Swim',
      state: '7:00 pm',
      kind: 'Calendar',
    });
    expect(tile([FAMILY, WORK], events, en, at('2026-11-07T20:00:00-05:00'))).toMatchObject({
      name: 'Today',
      state: 'No events',
    });
  });
});

describe('the week', () => {
  test('is seven days from today, asked between the first instant of today and of the day after the last', () => {
    expect(AGENDA_DAYS).toBe(7);
    const window = agendaWindow(NOW, en.fmt);
    expect(window.days).toEqual([
      '2026-11-07',
      '2026-11-08',
      '2026-11-09',
      '2026-11-10',
      '2026-11-11',
      '2026-11-12',
      '2026-11-13',
    ]);
    expect(new Date(window.start).toISOString()).toBe('2026-11-07T05:00:00.000Z');
    expect(new Date(window.end).toISOString()).toBe('2026-11-14T05:00:00.000Z');
  });

  test('across the change to standard time the week is 169 hours, and no day is lost or counted twice', () => {
    const window = agendaWindow(at('2026-11-01T00:30:00-04:00'), en.fmt);
    expect(window.days[0]).toBe('2026-11-01');
    expect(window.days[6]).toBe('2026-11-07');
    expect(new Date(window.start).toISOString()).toBe('2026-11-01T04:00:00.000Z');
    expect(new Date(window.end).toISOString()).toBe('2026-11-08T05:00:00.000Z');
    expect((window.end - window.start) / 36e5).toBe(169);
  });

  test('days are keys moved on the calendar: over a month and a year', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 7)).toBe('2027-01-07');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('the sheet', () => {
  const timed = (summary: string, start: string, end: string, more: Partial<AgendaEvent> = {}): AgendaEvent =>
    ({uid: summary, summary, location: null, allDay: false, start: at(start), end: at(end), ...more}) as AgendaEvent;
  const allDay = (summary: string, startDay: string, endDay: string, more: Partial<AgendaEvent> = {}): AgendaEvent =>
    ({uid: summary, summary, location: null, allDay: true, startDay, endDay, ...more}) as AgendaEvent;
  const ready = (...events: AgendaEvent[]): Answer => ({state: 'ready', events});
  const sheet = (calendars: CalendarInputs[], answers: Record<string, Answer>, language: typeof en, now = NOW) =>
    calendarSheet(calendars, new Map(Object.entries(answers)), now, language.fmt, language.t);
  /** What a calendar shows, as `day: [title | when]`. */
  const shown = (view: ReturnType<typeof sheet>, id: string) =>
    Object.fromEntries(
      view.calendars
        .find(c => c.id === id)!
        .days.map(day => [`${day.label}`, day.rows.map(r => `${r.title} | ${r.when}`)]),
    );

  test('its heading, the range of the week and one section per calendar, in English and French', () => {
    const view = sheet([FAMILY, WORK], {}, en);
    expect(view.heading).toBe('Calendar');
    expect(view.range).toBe('Sat, Nov 7 – Fri, Nov 13');
    expect(view.calendars.map(c => c.name)).toEqual(['Family', 'Work']);
    const french = sheet([FAMILY, WORK], {}, fr);
    expect(french.heading).toBe('Calendrier');
    expect(french.range).toBe('sam. 7 nov. – ven. 13 nov.');
  });

  test('a day says Today or Tomorrow with its date, and the others by their date; a day with no event is left out', () => {
    const view = sheet(
      [FAMILY],
      {
        'calendar.family': ready(
          timed('Lunch', '2026-11-07T18:00:00-05:00', '2026-11-07T19:00:00-05:00'),
          timed('Dentist', '2026-11-08T15:30:00-05:00', '2026-11-08T16:30:00-05:00'),
          timed('Soccer', '2026-11-11T17:00:00-05:00', '2026-11-11T18:30:00-05:00'),
        ),
      },
      en,
    );
    const days = view.calendars[0].days;
    expect(days.map(d => [d.label, d.date])).toEqual([
      ['Today', 'Sat, Nov 7'],
      ['Tomorrow', 'Sun, Nov 8'],
      ['Wed, Nov 11', null],
    ]);
    const french = sheet(
      [FAMILY],
      {
        'calendar.family': ready(
          timed('Lunch', '2026-11-07T18:00:00-05:00', '2026-11-07T19:00:00-05:00'),
          timed('Soccer', '2026-11-11T17:00:00-05:00', '2026-11-11T18:30:00-05:00'),
        ),
      },
      fr,
    );
    expect(french.calendars[0].days.map(d => [d.label, d.date])).toEqual([
      ["Aujourd'hui", 'sam. 7 nov.'],
      ['mer. 11 nov.', null],
    ]);
  });

  test('a timed event says its hours; one with no length, its start; an all-day one, All day; all-day first, then by start', () => {
    const answers = {
      'calendar.family': ready(
        timed('Dinner', '2026-11-08T19:00:00-05:00', '2026-11-08T21:30:00-05:00'),
        timed('Reminder', '2026-11-08T08:15:00-05:00', '2026-11-08T08:15:00-05:00'),
        allDay('Garbage pickup', '2026-11-08', '2026-11-09'),
        timed('Late', '2026-11-08T22:00:00-05:00', '2026-11-09T00:00:00-05:00'),
      ),
    };
    expect(shown(sheet([FAMILY], answers, en), 'calendar.family')).toEqual({
      Tomorrow: [
        'Garbage pickup | All day',
        'Reminder | 8:15 am',
        'Dinner | 7:00 pm – 9:30 pm',
        'Late | 10:00 pm – 12:00 am',
      ],
    });
    expect(shown(sheet([FAMILY], answers, fr), 'calendar.family')).toEqual({
      Demain: [
        'Garbage pickup | Toute la journée',
        'Reminder | 8 h 15',
        'Dinner | De 19 h à 21 h 30',
        'Late | De 22 h à 0 h',
      ],
    });
  });

  test('an all-day event of several days is under each day, saying which day of how many; its end is the day after its last', () => {
    const answers = {'calendar.family': ready(allDay('Trip', '2026-11-09', '2026-11-12'))};
    expect(shown(sheet([FAMILY], answers, en), 'calendar.family')).toEqual({
      'Mon, Nov 9': ['Trip | All day · Day 1 of 3'],
      'Tue, Nov 10': ['Trip | All day · Day 2 of 3'],
      'Wed, Nov 11': ['Trip | All day · Day 3 of 3'],
    });
    expect(shown(sheet([FAMILY], answers, fr), 'calendar.family')['mar. 10 nov.']).toEqual([
      'Trip | Toute la journée · Jour 2 sur 3',
    ]);
  });

  test('an event with no uid is told from another by its title and place in the day; an all-day event with no end is one day', () => {
    const answers = {
      'calendar.family': ready(
        {...allDay('Open end', '2026-11-08', '2026-11-08'), uid: null},
        {...timed('A', '2026-11-08T09:00:00-05:00', '2026-11-08T10:00:00-05:00'), uid: null},
      ),
    };
    const [day] = sheet([FAMILY], answers, en).calendars[0].days;
    expect(day.rows.map(r => [r.key, r.when])).toEqual([
      ['Open end:0', 'All day'],
      ['A:1', '9:00 am – 10:00 am'],
    ]);
  });

  test('an event that began before the week is under today, on its day of its run', () => {
    const answers = {'calendar.family': ready(allDay('Fair', '2026-11-05', '2026-11-09'))};
    expect(shown(sheet([FAMILY], answers, en), 'calendar.family')).toEqual({
      Today: ['Fair | All day · Day 3 of 4'],
      Tomorrow: ['Fair | All day · Day 4 of 4'],
    });
  });

  test('a timed event across midnights starts, goes on all day and ends; one that ends at midnight ends the day before', () => {
    const answers = {
      'calendar.family': ready(
        timed('Camp', '2026-11-08T20:00:00-05:00', '2026-11-10T08:00:00-05:00'),
        timed('Vigil', '2026-11-12T22:00:00-05:00', '2026-11-13T00:00:00-05:00'),
      ),
    };
    expect(shown(sheet([FAMILY], answers, en), 'calendar.family')).toEqual({
      Tomorrow: ['Camp | From 8:00 pm'],
      'Mon, Nov 9': ['Camp | All day'],
      'Tue, Nov 10': ['Camp | Until 8:00 am'],
      'Thu, Nov 12': ['Vigil | 10:00 pm – 12:00 am'],
    });
    expect(shown(sheet([FAMILY], answers, fr), 'calendar.family').Demain).toEqual(['Camp | À partir de 20 h']);
  });

  test('the change to standard time (Sunday, Nov 1, 2:00 am) does not move an event: 9:00 am is 9:00 am the day before and the day after', () => {
    // Saturday Oct 31, 2:00 pm in Toronto (UTC-4); the next morning is UTC-5
    const saturday = at('2026-10-31T14:00:00-04:00');
    const eventsAtNine = ready(
      timed('Before', '2026-10-31T09:00:00-04:00', '2026-10-31T10:00:00-04:00'),
      timed('After', '2026-11-01T09:00:00-05:00', '2026-11-01T10:00:00-05:00'),
    );
    expect(shown(sheet([FAMILY], {'calendar.family': eventsAtNine}, en, saturday), 'calendar.family')).toEqual({
      Today: ['Before | 9:00 am – 10:00 am'],
      Tomorrow: ['After | 9:00 am – 10:00 am'],
    });
  });

  test('an event with no title says so; its place is kept; an event outside the week is not shown', () => {
    const answers = {
      'calendar.family': ready(
        timed('', '2026-11-08T09:00:00-05:00', '2026-11-08T10:00:00-05:00', {location: 'Pool'}),
        timed('Next week', '2026-11-14T09:00:00-05:00', '2026-11-14T10:00:00-05:00'),
        timed('Last week', '2026-11-06T09:00:00-05:00', '2026-11-06T10:00:00-05:00'),
      ),
    };
    const view = sheet([FAMILY], answers, en);
    const [row] = view.calendars[0].days[0].rows;
    expect(row).toMatchObject({title: 'No title', place: 'Pool'});
    expect(view.calendars[0].days).toHaveLength(1);
    expect(sheet([FAMILY], answers, fr).calendars[0].days[0].rows[0].title).toBe('Sans titre');
  });

  // a calendar that has nothing to show says why: still asking, could not be read, unavailable, or nothing planned
  test.each([
    ['not asked yet', undefined, true, 'Loading…', 'Chargement…'],
    ['asking', {state: 'loading'}, true, 'Loading…', 'Chargement…'],
    ['unreadable', {state: 'failed'}, true, 'This calendar could not be read', 'Impossible de lire ce calendrier'],
    ['nothing in the week', ready(), true, 'Nothing planned this week', 'Rien de prévu cette semaine'],
    [
      'unavailable',
      ready(timed('Hidden', '2026-11-08T09:00:00-05:00', '2026-11-08T10:00:00-05:00')),
      false,
      'Unavailable',
      'Indisponible',
    ],
  ])('%s', (_name, answer, available, lineEn, lineFr) => {
    const answers = answer ? {'calendar.family': answer} : {};
    const family = calendar('family', {available});
    for (const [language, line] of [
      [en, lineEn],
      [fr, lineFr],
    ] as const) {
      const [view] = sheet([family], answers, language).calendars;
      expect(view.line).toBe(line);
      expect(view.days).toEqual([]);
    }
  });

  test('a calendar with days has no line', () => {
    const answers = {'calendar.family': ready(timed('A', '2026-11-08T09:00:00-05:00', '2026-11-08T10:00:00-05:00'))};
    expect(sheet([FAMILY], answers, en).calendars[0].line).toBeNull();
  });

  test('the test house’s two calendars, asked through the API client as the sheet asks them', async () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const api = createApi(store);
    const window = agendaWindow(NOW, store.fmt);
    const calendars = readCalendars(fullHouse, store.config, store.names);
    const answers = new Map<string, Answer>();
    for (const {id} of calendars)
      answers.set(id, {
        state: 'ready',
        events: await api.calendarEvents(id, new Date(window.start), new Date(window.end)),
      });
    const view = calendarSheet(calendars, answers, NOW, store.fmt, store.t);
    expect(shown(view, 'calendar.family')).toEqual({
      Tomorrow: ['Swimming lesson | 9:00 am – 10:00 am'],
      'Mon, Nov 9': ['Dentist | 3:30 pm – 4:30 pm'],
      'Tue, Nov 10': ['Parent-teacher meeting | 6:00 pm – 7:30 pm'],
      'Wed, Nov 11': ['Soccer practice | 5:00 pm – 6:30 pm'],
      'Fri, Nov 13': ['Dinner with friends | 7:00 pm – 10:00 pm'],
    });
    expect(shown(view, 'calendar.recycling')).toEqual({
      'Mon, Nov 9': ['Recycling pickup | All day'],
      'Thu, Nov 12': ['Garbage pickup | All day'],
    });
  });
});
