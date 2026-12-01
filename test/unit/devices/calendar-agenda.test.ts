// AgendaController at the controller seam (ADR 0005): the real store over the test house, a fake API client and a fake host that answers the context requests.
// That each calendar is asked once, with its own question number; that a reply of a replaced question or after the host left is dropped; that a stale reply
// is asked again once; that a changed calendar alone is asked again; that a week gone past midnight is asked again; and that what is in flight is aborted.
import type {ContextEvent} from '@lit/context';
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {Cancelled, StaleReply} from '../../../src/core/api.ts';
import type {AgendaEvent} from '../../../src/core/ha.ts';
import {AgendaController} from '../../../src/devices/calendar-agenda.ts';
import {AGENDA_DAYS, type CalendarInputs} from '../../../src/devices/calendars.ts';
import {apiContext, storeContext} from '../../../src/ui/contexts.ts';
import {FULL_CFG} from '../../e2e/houses.ts';
import {fullHouse, NOW, storeOf} from '../features/media/support.ts';

const FAMILY: CalendarInputs = {id: 'calendar.family', name: 'Family', available: true};
const WORK: CalendarInputs = {id: 'calendar.work', name: 'Work', available: true};
const DOWN: CalendarInputs = {id: 'calendar.down', name: 'Down', available: false};
const EVENT: AgendaEvent = {
  uid: 'a',
  summary: 'Dentist',
  location: null,
  allDay: false,
  start: NOW + 3_600_000,
  end: NOW + 7_200_000,
};

/** A question the test answers when it chooses. */
interface Question {
  id: string;
  start: Date;
  end: Date;
  signal: AbortSignal;
  resolve(events: AgendaEvent[]): void;
  reject(error: unknown): void;
}

function setup(calendars: CalendarInputs[] = [FAMILY, WORK], connected = true) {
  const store = storeOf(fullHouse, FULL_CFG);
  const questions: Question[] = [];
  const calendarEvents = vi.fn(
    (id: string, start: Date, end: Date, options?: {signal?: AbortSignal}) =>
      new Promise<AgendaEvent[]>((resolve, reject) => {
        questions.push({id, start, end, signal: options!.signal!, resolve, reject});
      }),
  );
  const controllers: Array<{hostConnected?(): void}> = [];
  const host = {
    isConnected: connected,
    addController: (controller: {hostConnected?(): void}) => controllers.push(controller),
    requestUpdate: vi.fn(),
    // a context request is answered at once, as a provider above the host would
    dispatchEvent: (event: Event) => {
      const {context, callback} = event as ContextEvent<typeof storeContext | typeof apiContext>;
      callback((context === storeContext ? store : {calendarEvents}) as never, () => undefined);
      return true;
    },
  };
  const agenda = new AgendaController(host as never, () => calendars);
  /** The host joins the page: every controller hears it, the consumers first. */
  const connect = () => {
    host.isConnected = true;
    for (const controller of controllers) controller.hostConnected?.();
    // the consumers redraw the host as they answer; what the test counts is the controller's own
    host.requestUpdate.mockClear();
  };
  return {
    agenda,
    host,
    store,
    questions,
    calendarEvents,
    connect,
    controller: controllers[0] as {hostDisconnected(): void},
  };
}

const settle = () => new Promise<void>(resolve => setImmediate(resolve));

beforeEach(() => {
  vi.useFakeTimers({toFake: ['Date']});
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('asking', () => {
  test('asks each calendar that is there once, when the host joins the page, for today and the six days after', () => {
    const {agenda, questions, connect, store} = setup([FAMILY, DOWN, WORK]);
    expect(questions).toEqual([]);
    connect();
    connect(); // a second connection while it runs asks nothing more
    expect(questions.map(q => q.id)).toEqual(['calendar.family', 'calendar.work']);
    const [{start, end}] = questions;
    expect(end.getTime() - start.getTime()).toBeGreaterThanOrEqual(AGENDA_DAYS * 23 * 3_600_000);
    expect(store.fmt.isoDay(start)).toBe(store.fmt.isoDay(NOW));
    expect([...agenda.answers]).toEqual([
      ['calendar.family', {state: 'loading'}],
      ['calendar.work', {state: 'loading'}],
    ]);
  });

  test('a host that is not on the page, or has no client yet, asks nothing', () => {
    const away = setup([FAMILY], false);
    expect(away.questions).toEqual([]);
    // the consumers answered while the host was away: connecting now starts it
    away.connect();
    expect(away.questions).toHaveLength(1);
  });

  test('keeps what each answered and asks the host to redraw', async () => {
    const {agenda, questions, connect, host} = setup();
    connect();
    questions[0].resolve([EVENT]);
    await settle();
    questions[1].reject(new Error('Entity not found'));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await settle();
    expect(agenda.answers.get('calendar.family')).toEqual({state: 'ready', events: [EVENT]});
    expect(agenda.answers.get('calendar.work')).toEqual({state: 'failed'});
    expect(host.requestUpdate).toHaveBeenCalledTimes(2);
    expect(console.warn).toHaveBeenCalledTimes(1);
  });
});

describe('a stale reply', () => {
  test('is asked again once, under a new question number, and the second answer stands', async () => {
    const {agenda, questions, connect} = setup([FAMILY]);
    connect();
    questions[0].reject(new StaleReply());
    await settle();
    expect(questions).toHaveLength(2);
    expect(agenda.answers.get('calendar.family')).toEqual({state: 'loading'});
    questions[1].resolve([EVENT]);
    await settle();
    expect(agenda.answers.get('calendar.family')).toEqual({state: 'ready', events: [EVENT]});
  });

  test('is not asked a third time: a second stale reply is a failure', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const {agenda, questions, connect} = setup([FAMILY]);
    connect();
    questions[0].reject(new StaleReply());
    await settle();
    questions[1].reject(new StaleReply());
    await settle();
    expect(questions).toHaveLength(2);
    expect(agenda.answers.get('calendar.family')).toEqual({state: 'failed'});
  });
});

describe('a reply that comes too late', () => {
  test('of an older question is dropped, whether it answers or fails, and the newer one stands', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const {agenda, questions, connect} = setup([FAMILY]);
    connect();
    agenda.changed({ids: new Set(['calendar.family'])} as never);
    expect(questions).toHaveLength(2);
    questions[0].resolve([EVENT]);
    await settle();
    expect(agenda.answers.get('calendar.family')).toEqual({state: 'loading'});
    questions[0].reject(new Error('late'));
    questions[1].resolve([]);
    await settle();
    expect(agenda.answers.get('calendar.family')).toEqual({state: 'ready', events: []});
  });

  test('after the host disconnected is dropped, and nothing is kept: no answer, no number, no warning', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const {agenda, questions, connect, host, controller} = setup([FAMILY]);
    connect();
    controller.hostDisconnected();
    expect(agenda.answers.size).toBe(0);
    questions[0].resolve([EVENT]);
    await settle();
    expect(agenda.answers.size).toBe(0);
    expect(host.requestUpdate).not.toHaveBeenCalled();
    // a change after leaving asks nothing
    agenda.changed({ids: new Set(['calendar.family'])} as never);
    agenda.rolled(NOW + 2 * 86_400_000);
    expect(questions).toHaveLength(1);
  });

  test('a number is never used twice: a question of a first stay does not answer for a second', async () => {
    const {agenda, questions, connect, controller} = setup([FAMILY]);
    connect();
    controller.hostDisconnected();
    connect();
    expect(questions).toHaveLength(2);
    questions[0].resolve([EVENT]);
    await settle();
    expect(agenda.answers.get('calendar.family')).toEqual({state: 'loading'});
    questions[1].resolve([]);
    await settle();
    expect(agenda.answers.get('calendar.family')).toEqual({state: 'ready', events: []});
  });
});

describe('a calendar that changed', () => {
  test('is the only one asked again, and its earlier answer stays on screen meanwhile', async () => {
    const {agenda, questions, connect} = setup();
    connect();
    questions[0].resolve([EVENT]);
    questions[1].resolve([]);
    await settle();
    agenda.changed({ids: new Set(['calendar.work', 'light.kitchen'])} as never);
    expect(questions.map(q => q.id)).toEqual(['calendar.family', 'calendar.work', 'calendar.work']);
    expect(agenda.answers.get('calendar.work')).toEqual({state: 'ready', events: []});
    agenda.changed({ids: new Set(['light.kitchen'])} as never);
    expect(questions).toHaveLength(3);
  });

  test('before the host has started asks nothing', () => {
    const {agenda, questions} = setup([FAMILY], false);
    agenda.changed({ids: new Set(['calendar.family'])} as never);
    expect(questions).toEqual([]);
  });
});

describe('the week moving on', () => {
  test('asks every calendar again once the first day is no longer today, not before', () => {
    const {agenda, questions, connect, store} = setup();
    connect();
    agenda.rolled(NOW + 60_000);
    expect(questions).toHaveLength(2);
    const tomorrow = NOW + 24 * 3_600_000;
    vi.setSystemTime(tomorrow);
    agenda.rolled(tomorrow);
    expect(questions).toHaveLength(4);
    expect(store.fmt.isoDay(questions[2].start)).toBe(store.fmt.isoDay(tomorrow));
    agenda.rolled(tomorrow + 60_000);
    expect(questions).toHaveLength(4);
  });

  test('asks nothing before the host has started', () => {
    const {agenda, questions} = setup([FAMILY], false);
    agenda.rolled(NOW + 3 * 86_400_000);
    expect(questions).toEqual([]);
  });
});

describe('aborting', () => {
  test('a newer question of a calendar aborts the one in flight; the other calendar’s is left', () => {
    const {agenda, questions, connect} = setup();
    connect();
    agenda.changed({ids: new Set(['calendar.family'])} as never);
    expect(questions.map(q => q.signal.aborted)).toEqual([true, false, false]);
  });

  test('the host leaving aborts every question in flight, and the Cancelled that comes of it says nothing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const {agenda, questions, connect, controller, host} = setup();
    connect();
    questions[0].resolve([]);
    await settle();
    controller.hostDisconnected();
    // the answered calendar has nothing in flight; the other is aborted
    expect(questions.map(q => q.signal.aborted)).toEqual([false, true]);
    questions[1].reject(new Cancelled());
    await settle();
    expect(warn).not.toHaveBeenCalled();
    expect(agenda.answers.size).toBe(0);
    expect(host.requestUpdate).toHaveBeenCalledTimes(1);
  });
});
