// ReviewHub: what the Review page's bar, cards and sheets share (spec 45, Review 7): the period on screen, the energy dashboard's settings read once for each config, and the months' documents read and kept.
// Pattern: a mediator (Gamma et al., Design Patterns) with a registry of its subscribers, one for each panel store (`reviewHubFor`: a store never changes for a given tree, ADR 0018), as the Automations page's hub
// and Energy's range hub are. It asks the recorder through the panel's statistics cache (scoped `review`, ADR 0028) only while a card is on screen, keeps the last six months' documents of a config in memory,
// drops a reply that arrives for a config or a period no longer asked, and tells its cards to draw again and the bar to be asked again (`BarChangeEvent`) when a document arrives or the period moves.
// Must not: draw, word anything, call Home Assistant but through the API client and the cache, read an entity but through `reviewSources`, or import another feature or the shell (ADR 0017).
import type {ReactiveControllerHost} from 'lit';
import {rejectionReason, StaleReply, type PanelApi} from '../../core/api.ts';
import type {EnergySources} from '../../core/ha.ts';
import {HISTORY_RETRY_MS, type StatisticsCache} from '../../core/statistics-cache.ts';
import type {PanelStore} from '../../core/store.ts';
import {BarChangeEvent} from '../../ui/events.ts';
import {lastCompleteMonth, monthKey, reviewSources, step, type ReviewSources} from './core.ts';
import {
  monthReads,
  reviewMonth,
  type MonthPeriod,
  type MonthReplies,
  type ReviewMonth,
  type StatisticsRead,
} from './model.ts';

/** A card or a sheet: an element the hub tells to draw again. */
export type Subscriber = ReactiveControllerHost & HTMLElement;

/** How many months' documents are kept, the newest asked first. */
export const KEPT_MONTHS = 6;

/** The scope the Review's reads are noted under in the statistics cache (the header's clock line). */
export const CACHE_SCOPE = 'review';

/** What a month on screen is: being read, read (`month` null when the house has nothing to review), or failed. */
export type MonthState =
  {status: 'loading'} | {status: 'ready'; month: ReviewMonth | null} | {status: 'failed'; reason: string; at: number};

/** What the hub asks with: the API client (the energy dashboard's settings) and the statistics cache. */
export interface ReviewReaders {
  api: Pick<PanelApi, 'energyPrefs'>;
  cache: Pick<StatisticsCache, 'statistics' | 'scoped'>;
}

export class ReviewHub {
  private chosen: MonthPeriod | null = null;
  private readonly subscribers = new Set<Subscriber>();
  private readers: ReviewReaders | null = null;
  // the energy dashboard's settings, for the config generation they were read under
  private prefs: {generation: number; value: EnergySources | null} | null = null;
  private prefsAsked = -1;
  // the months' documents of one generation, newest asked last
  private readonly months = new Map<string, MonthState>();
  private generation = -1;
  // the first month the meter has, once a month was read
  private first: {year: number; month: number} | null = null;

  constructor(private readonly store: PanelStore) {}

  /** The month on screen: the one chosen, else the last complete month. */
  period(now: number): MonthPeriod {
    return (this.chosen ?? lastCompleteMonth(now, this.store.fmt)) as MonthPeriod;
  }

  /** The month before (`-1`) or after (`1`) the one on screen, or null at an end: the current month, or the first the meter has. */
  neighbour(now: number, by: -1 | 1): MonthPeriod | null {
    const next = step(this.period(now), by) as MonthPeriod;
    const current = this.store.fmt.isoDay(now).slice(0, 7);
    const key = monthKey(next.year, next.month);
    if (by > 0 && key > current) return null;
    if (by < 0 && this.first && key < monthKey(this.first.year, this.first.month)) return null;
    return next;
  }

  /** Shows another month: the cards draw it and the bar is asked again. */
  choose(period: MonthPeriod): void {
    this.chosen = period;
    this.redraw();
  }

  /** The house's sources: the energy dashboard's once they were read, else the panel's config. */
  sources(): ReviewSources {
    const {hass, config, generation} = this.store;
    const prefs = this.prefs?.generation === generation ? this.prefs.value : null;
    return reviewSources(prefs, config, hass?.states ?? {});
  }

  /** What the month on screen is now, or another month (the month before it, which the Rhythm sheet draws beside it). */
  state(now: number, period: MonthPeriod = this.period(now)): MonthState {
    this.sync();
    return this.months.get(monthKey(period.year, period.month)) ?? {status: 'loading'};
  }

  setReaders(readers: ReviewReaders): void {
    this.readers = readers;
  }

  join(subscriber: Subscriber): void {
    this.subscribers.add(subscriber);
  }

  leave(subscriber: Subscriber): void {
    this.subscribers.delete(subscriber);
  }

  /** Reads the month on screen, or another month, if it is not read or being read under this config. */
  load(now: number, period: MonthPeriod = this.period(now)): void {
    this.sync();
    const key = monthKey(period.year, period.month);
    const had = this.months.get(key);
    if (!this.readers || (had && (had.status !== 'failed' || now - had.at < HISTORY_RETRY_MS))) return;
    this.keep(key, {status: 'loading'});
    void this.read(period, key, now, this.readers);
  }

  // a new config: what was read belongs to the old one
  private sync(): void {
    if (this.generation === this.store.generation) return;
    this.generation = this.store.generation;
    this.months.clear();
  }

  private keep(key: string, state: MonthState): void {
    this.months.delete(key);
    this.months.set(key, state);
    while (this.months.size > KEPT_MONTHS) this.months.delete(this.months.keys().next().value as string);
  }

  private async energyPrefs(readers: ReviewReaders): Promise<void> {
    const {generation} = this.store;
    if (this.prefs?.generation === generation || this.prefsAsked === generation) return;
    this.prefsAsked = generation;
    let value: EnergySources | null = null;
    try {
      value = await readers.api.energyPrefs();
    } catch (error) {
      // a house whose energy dashboard cannot be read is reviewed from the panel's config
      if (!(error instanceof StaleReply)) console.error('home-panel review energy prefs', error);
    }
    if (this.store.generation === generation) this.prefs = {generation, value};
  }

  private async read(period: MonthPeriod, key: string, now: number, readers: ReviewReaders): Promise<void> {
    const {generation} = this.store;
    try {
      await this.energyPrefs(readers);
      const sources = this.sources();
      let month: ReviewMonth | null = null;
      if (sources.origin !== null) {
        const reads = monthReads(sources, period, this.store.fmt, now);
        const cache = readers.cache.scoped(CACHE_SCOPE);
        const ask = ({ids, period: p, start, end, types}: StatisticsRead) =>
          cache.statistics(ids, p, new Date(start), types, end === null ? undefined : new Date(end));
        const [hourly, lastYear, monthly] = await Promise.all([
          ask(reads.hourly),
          ask(reads.lastYear),
          ask(reads.monthly),
        ]);
        const replies: MonthReplies = {hourly, lastYear, monthly};
        month = reviewMonth(sources, period, replies, {config: this.store.config, zone: this.store.fmt, now});
      }
      // another config meanwhile: the reply is let go
      if (generation !== this.store.generation) return;
      if (month?.firstMonth) this.first = month.firstMonth;
      this.keep(key, {status: 'ready', month});
    } catch (error) {
      if (generation !== this.store.generation) return;
      if (error instanceof StaleReply) {
        this.months.delete(key);
        return;
      }
      console.error('home-panel review', error);
      this.keep(key, {status: 'failed', reason: rejectionReason(error), at: now});
    }
    this.redraw();
  }

  private redraw(): void {
    for (const subscriber of this.subscribers) subscriber.requestUpdate();
    const [first] = this.subscribers;
    first?.dispatchEvent(new BarChangeEvent());
  }
}

const hubs = new WeakMap<PanelStore, ReviewHub>();

/** The page's hub for this panel's store: the same one for the bar, every card and every sheet. */
export function reviewHubFor(store: PanelStore): ReviewHub {
  let hub = hubs.get(store);
  if (!hub) hubs.set(store, (hub = new ReviewHub(store)));
  return hub;
}
