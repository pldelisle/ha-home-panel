// AgendaController: holds what the calendar sheet knows of each calendar's week, asked through the API client.
// Pattern: Lit reactive controller (Lit docs, Reactive Controllers) owning a read: it asks each calendar once when its host connects (the sheet exists only
// while it is open), and a calendar again when its entity changes (`changed`, which the host's store controller calls). An answer that comes after a newer
// question, or after the host left, is dropped; an earlier answer stays on screen while a calendar is asked again, so a change does not blank the list.
// Every question carries an abort signal: a newer question of the same calendar, and the host's leaving (the sheet closing), abort what is in flight.
// A week that has moved on (the first day is no longer today) asks every calendar again.
// Must not: format or place an event (`calendarSheet` does), read the clock but to fix the week a question covers, or keep anything after the host disconnects.
import {ContextConsumer} from '@lit/context';
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import {Cancelled, StaleReply, type PanelApi} from '../core/api.ts';
import type {HassChange, PanelStore} from '../core/store.ts';
import {agendaWindow, type Answer, type CalendarInputs} from './calendars.ts';
import {apiContext, storeContext} from '../ui/contexts.ts';

export class AgendaController implements ReactiveController {
  /** What each calendar answered; a calendar not asked yet has no entry. */
  readonly answers = new Map<string, Answer>();

  private store: PanelStore | undefined;
  private api: PanelApi | undefined;
  private running = false;
  /** The number of the latest question of each calendar: a reply of an older one is dropped. */
  private readonly latest = new Map<string, number>();
  /** The question in flight of each calendar, to abort it when a newer one is asked or the host leaves. */
  private readonly inFlight = new Map<string, AbortController>();
  /** The questions asked so far, over every calendar and every connection: a number is never used twice. */
  private asked = 0;
  /** The first day of the week the questions cover, as a day key. */
  private day = '';

  constructor(
    private readonly host: ReactiveControllerHost & HTMLElement,
    /** The calendars that count, in the sheet's order. */
    private readonly calendars: (store: PanelStore) => readonly CalendarInputs[],
  ) {
    host.addController(this);
    // a store and a client never change for a given tree: one answer each, at connection
    new ContextConsumer(host, {
      context: storeContext,
      subscribe: false,
      callback: store => {
        this.store = store;
        this.start();
      },
    });
    new ContextConsumer(host, {
      context: apiContext,
      subscribe: false,
      callback: api => {
        this.api = api;
        this.start();
      },
    });
  }

  hostConnected(): void {
    this.start();
  }

  hostDisconnected(): void {
    this.running = false;
    for (const controller of this.inFlight.values()) controller.abort();
    this.inFlight.clear();
    this.latest.clear();
    this.answers.clear();
  }

  /** Asks every calendar once, when the host is on the page and has both its store and its client. */
  private start(): void {
    const {store} = this;
    if (this.running || !store || !this.api || !this.host.isConnected) return;
    this.running = true;
    for (const calendar of this.calendars(store)) this.ask(calendar);
  }

  /** Asks every calendar again when `now` is a day past the week the questions cover (the sheet was left open past midnight). */
  rolled(now: number): void {
    const {store} = this;
    if (!this.running || !store || store.fmt.isoDay(now) === this.day) return;
    for (const calendar of this.calendars(store)) this.ask(calendar);
  }

  /** Asks again for the calendars whose entity changed. The host calls it from its store controller, which also hears the registries' changes: only an entity of the list counts. */
  changed(change: HassChange): void {
    const {store} = this;
    if (!this.running || !store) return;
    for (const calendar of this.calendars(store)) if (change.ids.has(calendar.id)) this.ask(calendar);
  }

  private ask(calendar: CalendarInputs, retry = true): void {
    const {store, api} = this;
    if (!store || !api || !calendar.available) return;
    const number = ++this.asked;
    this.latest.set(calendar.id, number);
    this.inFlight.get(calendar.id)?.abort();
    const controller = new AbortController();
    this.inFlight.set(calendar.id, controller);
    if (!this.answers.has(calendar.id)) this.answers.set(calendar.id, {state: 'loading'});
    const now = Date.now();
    this.day = store.fmt.isoDay(now);
    const {start, end} = agendaWindow(now, store.fmt);
    const settle = (answer: Answer): void => {
      if (!this.running || this.latest.get(calendar.id) !== number) return;
      this.inFlight.delete(calendar.id);
      this.answers.set(calendar.id, answer);
      this.host.requestUpdate();
    };
    api.calendarEvents(calendar.id, new Date(start), new Date(end), {signal: controller.signal}).then(
      events => settle({state: 'ready', events}),
      (error: unknown) => {
        // aborted by a newer question or by the host's leaving: nothing to say
        if (error instanceof Cancelled) return;
        // the config was replaced while the question was on its way: ask under the new one, once
        if (error instanceof StaleReply && retry && this.running && this.latest.get(calendar.id) === number) {
          this.ask(calendar, false);
          return;
        }
        console.warn('home-panel calendar', calendar.id, error);
        settle({state: 'failed'});
      },
    );
  }
}
