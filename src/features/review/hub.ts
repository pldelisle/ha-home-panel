// ReviewHub: what the Review page's bar, cards and sheets share (spec 45, Reviews 7 to 18): the period on screen, the energy dashboard's settings read once for each config, and the months' documents and weather read and kept.
// Pattern: a mediator (Gamma et al., Design Patterns) with a registry of its subscribers, one for each panel store (`reviewHubFor`: a store never changes for a given tree, ADR 0018), as the Automations page's hub
// and Energy's range hub are. It asks the recorder through the panel's statistics cache (scoped `review`, ADR 0028) only while a card is on screen, keeps the last six months' documents of a config in memory,
// reads a month's weather (Review 6's chain: ECCC over the panel's fetcher, Open-Meteo where `review.open_meteo` allows, the outdoor sensor's days through the cache) only for a card that draws it, and likewise the rooms, the heat pump and the car, and the household's own figures (Review 16),
// drops a reply that arrives for a config or a period no longer asked, and tells its cards to draw again and the bar to be asked again (`BarChangeEvent`) when a document arrives or the period moves.
// It asks the AI Task for the summary of a period's observations when a person asks (Review 17), thirty seconds at most, shows a text only when its numbers pass the check, and keeps an admin's in the house's system data; it also says whether the dock's "new" dot shows (Review 18).
// Must not: draw, word anything (the observations come worded from the card), call Home Assistant but through the API client and the cache, fetch but through the weather providers, read an entity but through `reviewSources` and the other sources' resolvers, or import another feature or the shell (ADR 0017).
import type {ReactiveControllerHost} from 'lit';
import {Cancelled, rejectionReason, StaleReply, type PanelApi} from '../../core/api.ts';
import type {EnergySources, ReviewSummaryData} from '../../core/ha.ts';
import {parseReviewSummaries, REVIEW_SUMMARY_KEY, withReviewSummary} from '../../core/system-data.ts';
import {HISTORY_RETRY_MS, type StatisticsCache} from '../../core/statistics-cache.ts';
import type {PanelStore} from '../../core/store.ts';
import {BarChangeEvent} from '../../ui/events.ts';
import {
  addMonths,
  lastCompleteMonth,
  monthKey,
  monthsOf,
  periodKey,
  periodWindow,
  reviewSources,
  sameLastYear,
  step,
  yearOf,
  type ReviewPeriod,
  type ReviewSources,
} from './core.ts';
import {reviewYear, yearLastYearWindow, yearReads, yearWindow} from './year.ts';
import {applianceReads, applianceSources, reviewAppliances, type ReviewAppliances} from './appliances.ts';
import {figureReads, figureSources, reviewFigures, type ReviewFigure} from './figures.ts';
import {jsonFetcher} from '../../providers/climate-archive.ts';
import {createClimateNormals, deviceStore, type ObservedDay} from '../../providers/climate-normals.ts';
import {createOpenMeteo} from '../../providers/open-meteo.ts';
import {startOfDay} from '../../core/i18n/format.ts';
import {
  lastYearWindow,
  monthReads,
  reviewMonth,
  type MonthPeriod,
  type MonthReplies,
  type ReviewMonth,
  type StatisticsRead,
} from './model.ts';
import {indoorRead, indoorSources, reviewIndoor, type ReviewIndoor} from './indoor.ts';
import {isNewReview, seenStore} from './seen.ts';
import {loadMonthWeather, type MonthWeather, type WeatherSources} from './weather.ts';
import {milaRooms} from '../../providers/mila.ts';
import {registriesOf} from '../../core/registry.ts';
import {
  checkSummary,
  parseSummary,
  SUMMARY_TIMEOUT_MS,
  summaryInstructions,
  summaryStructure,
  uncheckedNumbers,
} from './summary.ts';

/** A card or a sheet: an element the hub tells to draw again. */
export type Subscriber = ReactiveControllerHost & HTMLElement;

/** How many months' documents are kept, the newest asked first. */
export const KEPT_MONTHS = 6;

/** The scope the Review's reads are noted under in the statistics cache (the header's clock line). */
export const CACHE_SCOPE = 'review';

/** What a month on screen is: being read, read (`month` null when the house has nothing to review), or failed. */
export type MonthState =
  {status: 'loading'} | {status: 'ready'; month: ReviewMonth | null} | {status: 'failed'; reason: string; at: number};

/** What a month's weather is: being read, or read (`weather` null when the month has no day yet). A source that fails counts as one that has nothing. */
export type WeatherState = {status: 'loading'} | {status: 'ready'; weather: MonthWeather};

/** What a month's rooms are: being read, or read (`indoor` null when the house has no room with a temperature, or the read failed). */
export type IndoorState = {status: 'loading'} | {status: 'ready'; indoor: ReviewIndoor | null};

/** What a period's heat pump and car are: being read, or read (`appliances` null when the house has neither, or the read failed). */
export type ApplianceState = {status: 'loading'} | {status: 'ready'; appliances: ReviewAppliances | null};

/** What a period's own figures are: being read, or read (`figures` empty when the house has none; null when the read failed). */
export type FigureState = {status: 'loading'} | {status: 'ready'; figures: ReviewFigure[] | null};

/**
 * What the summary written by AI is, for the observations it is asked from: not asked, being written, shown (`kept` when it came from the house's system data or was just kept there),
 * refused by the number check, or failed (the AI Task took too long or could not answer).
 */
export type SummaryState =
  | {status: 'idle'}
  | {status: 'writing'}
  | {status: 'shown'; text: string; kept: boolean}
  | {status: 'rejected'}
  | {status: 'failed'; reason: 'timeout' | 'unavailable'};

/** What a summary is asked from: the period's key, the English observations and their hash, and the language it is written in. */
export interface SummaryAsk {
  key: string;
  observations: readonly string[];
  hash: string;
  lang: string;
}

/** What the hub asks with: the API client (the energy dashboard's settings, the AI Task and the house's system data) and the statistics cache. */
export interface ReviewReaders {
  api: Pick<PanelApi, 'energyPrefs' | 'generateData' | 'getSystemData' | 'setSystemData'>;
  cache: Pick<StatisticsCache, 'statistics' | 'scoped'>;
}

export class ReviewHub {
  private chosen: ReviewPeriod | null = null;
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
  // the months' weather of one generation, newest asked last
  private readonly weathers = new Map<string, WeatherState>();
  // the months' rooms of one generation, newest asked last
  private readonly indoors = new Map<string, IndoorState>();
  // the periods' heat pump and car of one generation, newest asked last
  private readonly appliances = new Map<string, ApplianceState>();
  // the periods' own figures of one generation, newest asked last
  private readonly figures = new Map<string, FigureState>();
  // the summaries written this session, by period, with the hash and language they were asked for; the house's kept ones once read
  private readonly summaries = new Map<
    string,
    {hash: string; lang: string; state: SummaryState; abort?: AbortController}
  >();
  private kept: ReviewSummaryData | null = null;
  private keptAsked = false;
  // ECCC's normals and days, and Open-Meteo: made once, over the panel's fetcher and the device's store; the house is read at each call
  private weatherProviders: {
    normals: ReturnType<typeof createClimateNormals>;
    openMeteo: ReturnType<typeof createOpenMeteo>;
  } | null = null;

  // the device's memory of the month the tab was last opened in, for the "new" dot
  private readonly seen = seenStore();
  private seenMonth: string | null = null;

  constructor(private readonly store: PanelStore) {}

  /** Whether the tab's entry says "New review": the 1st to the 3rd of a month, until the tab is opened once on this device. */
  isNew(now: number): boolean {
    return isNewReview(this.store.fmt.isoDay(now), this.seen.get());
  }

  /** The tab is on screen: this month's review has been seen on this device (written once a month); true when that is new, so the dock's dot is asked again. */
  markSeen(now: number): boolean {
    const month = this.store.fmt.isoDay(now).slice(0, 7);
    if (this.seenMonth === month) return false;
    this.seenMonth = month;
    this.seen.set(month);
    return true;
  }

  /** The period on screen: the one chosen, else the last complete month; a year starts in `review.year_start`, even one chosen before it changed. */
  period(now: number): ReviewPeriod {
    const chosen = this.chosen ?? lastCompleteMonth(now, this.store.fmt);
    const start = this.store.config.review.yearStart;
    return chosen.kind === 'year' && chosen.startMonth !== start
      ? yearOf(chosen.startYear, chosen.startMonth, start)
      : chosen;
  }

  /** The period before (`-1`) or after (`1`) the one on screen, or null at an end: one that starts after the current month, or ends before the first the meter has. */
  neighbour(now: number, by: -1 | 1): ReviewPeriod | null {
    const next = step(this.period(now), by);
    const months = monthsOf(next);
    const [first, last] = [months[0], months[months.length - 1]];
    const current = this.store.fmt.isoDay(now).slice(0, 7);
    if (by > 0 && monthKey(first.year, first.month) > current) return null;
    if (by < 0 && this.first && monthKey(last.year, last.month) < monthKey(this.first.year, this.first.month))
      return null;
    return next;
  }

  /** Shows another period: the cards draw it and the bar is asked again. */
  choose(period: ReviewPeriod): void {
    this.chosen = period;
    this.redraw();
  }

  /**
   * Shows the period on screen as a month or a year, keeping its year: a month's year is the one (from `review.year_start`) it falls in; a year's month its last
   * one the house has had whole, else the month that runs.
   */
  chooseKind(kind: ReviewPeriod['kind'], now: number): void {
    const period = this.period(now);
    if (period.kind === kind) return;
    const {fmt, config} = this.store;
    if (period.kind === 'month') return this.choose(yearOf(period.year, period.month, config.review.yearStart));
    const last = addMonths(period.startYear, period.startMonth, 11);
    const complete = lastCompleteMonth(now, fmt) as MonthPeriod;
    const [year, month] = fmt.isoDay(now).split('-').map(Number);
    const key = (at: {year: number; month: number}) => monthKey(at.year, at.month);
    const pick =
      key(last) <= key(complete)
        ? last
        : key(complete) >= monthKey(period.startYear, period.startMonth)
          ? complete
          : {year, month};
    this.choose({kind: 'month', year: pick.year, month: pick.month});
  }

  /** The house's sources: the energy dashboard's once they were read, else the panel's config. */
  sources(): ReviewSources {
    const {hass, config, generation} = this.store;
    const prefs = this.prefs?.generation === generation ? this.prefs.value : null;
    return reviewSources(prefs, config, hass?.states ?? {});
  }

  /** What the period on screen is now, or another (the month before it, which the Rhythm sheet draws beside it). */
  state(now: number, period: ReviewPeriod = this.period(now)): MonthState {
    this.sync();
    return this.months.get(periodKey(period)) ?? {status: 'loading'};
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

  /** Reads the period on screen, or another, if it is not read or being read under this config. */
  load(now: number, period: ReviewPeriod = this.period(now)): void {
    this.sync();
    const key = periodKey(period);
    const had = this.months.get(key);
    if (!this.readers || (had && (had.status !== 'failed' || now - had.at < HISTORY_RETRY_MS))) return;
    this.keep(key, {status: 'loading'});
    void this.read(period, key, now, this.readers);
  }

  /** What the period on screen's weather is now. */
  weatherState(now: number): WeatherState {
    this.sync();
    return this.weathers.get(periodKey(this.period(now))) ?? {status: 'loading'};
  }

  /** Reads the period on screen's weather (and the same days last year's) if it is not read or being read under this config. */
  loadWeather(now: number): void {
    this.sync();
    const period = this.period(now);
    const key = periodKey(period);
    if (!this.readers || this.weathers.has(key)) return;
    this.weathers.set(key, {status: 'loading'});
    while (this.weathers.size > KEPT_MONTHS) this.weathers.delete(this.weathers.keys().next().value as string);
    void this.readWeather(period, key, now, this.readers);
  }

  /** What the month on screen's rooms are now; a year's are not read (its hours are too many), so it has none. */
  indoorState(now: number): IndoorState {
    this.sync();
    const period = this.period(now);
    if (period.kind === 'year') return {status: 'ready', indoor: null};
    return this.indoors.get(periodKey(period)) ?? {status: 'loading'};
  }

  /** The rooms the Review reads: the config's, each with the purifier of its area. */
  indoorSources() {
    const {config, hass, names} = this.store;
    if (!hass) return [];
    const registries = registriesOf(hass);
    return indoorSources(config.rooms, milaRooms(hass.states, registries, names), registries);
  }

  /** Reads the month on screen's rooms if they are not read or being read under this config. */
  loadIndoor(now: number): void {
    this.sync();
    const period = this.period(now);
    const key = periodKey(period);
    if (!this.readers || period.kind === 'year' || this.indoors.has(key)) return;
    this.indoors.set(key, {status: 'loading'});
    while (this.indoors.size > KEPT_MONTHS) this.indoors.delete(this.indoors.keys().next().value as string);
    void this.readIndoor(period, key, now, this.readers);
  }

  /** What the period on screen's heat pump and car are now. */
  applianceState(now: number): ApplianceState {
    this.sync();
    return this.appliances.get(periodKey(this.period(now))) ?? {status: 'loading'};
  }

  /** The heat pump's and the car's statistics in this house. */
  applianceSources() {
    const {config, hass} = this.store;
    return applianceSources(config, hass?.states ?? {});
  }

  /** Reads the period on screen's heat pump and car if they are not read or being read under this config. */
  loadAppliances(now: number): void {
    this.sync();
    const period = this.period(now);
    const key = periodKey(period);
    if (!this.readers || this.appliances.has(key)) return;
    this.appliances.set(key, {status: 'loading'});
    while (this.appliances.size > KEPT_MONTHS) this.appliances.delete(this.appliances.keys().next().value as string);
    void this.readAppliances(period, key, now, this.readers);
  }

  /** The AI Task that writes the summary (`review.summary.entity`, else the Ask sheet's), or null with neither. */
  summaryEntity(): string | null {
    return this.store.config.review.summary.entity;
  }

  /** What the summary of these observations is: written this session, else the house's kept one when it was written from the same observations in the same language, else not asked. */
  summaryState({key, hash, lang}: SummaryAsk): SummaryState {
    this.loadKept();
    const mine = this.summaries.get(key);
    if (mine && mine.hash === hash && mine.lang === lang) return mine.state;
    const kept = this.kept?.[key];
    if (kept && kept.hash === hash && kept.lang === lang) return {status: 'shown', text: kept.text, kept: true};
    return {status: 'idle'};
  }

  /** Asks the AI Task for the summary of these observations, waits thirty seconds at most, and shows its text only when the number check passes; an admin's is kept for every screen. */
  writeSummary(ask: SummaryAsk, now: number): void {
    const entity = this.summaryEntity();
    if (!this.readers || entity === null) return;
    this.summaries.get(ask.key)?.abort?.abort();
    const set = (state: SummaryState, abort?: AbortController) => {
      this.summaries.set(ask.key, {hash: ask.hash, lang: ask.lang, state, abort});
      this.redraw();
    };
    // the entity's own state says so before any call is made: nothing to wait thirty seconds for
    if (this.store.hass?.states[entity]?.state === 'unavailable') return set({status: 'failed', reason: 'unavailable'});
    const abort = new AbortController();
    set({status: 'writing'}, abort);
    void this.write(ask, entity, abort, now, this.readers, set);
  }

  /** Stops waiting for the summary being written; it is not asked any more. */
  cancelSummary(key: string): void {
    const mine = this.summaries.get(key);
    if (mine?.state.status !== 'writing') return;
    this.summaries.delete(key);
    mine.abort?.abort();
    this.redraw();
  }

  private async write(
    ask: SummaryAsk,
    entity: string,
    abort: AbortController,
    now: number,
    readers: ReviewReaders,
    set: (state: SummaryState) => void,
  ): Promise<void> {
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      abort.abort();
    }, SUMMARY_TIMEOUT_MS);
    const current = () => this.summaries.get(ask.key)?.abort === abort;
    try {
      const instructions = summaryInstructions(
        ask.observations,
        ask.lang,
        this.store.config.review.summary.instructions,
      );
      const reply = await readers.api.generateData(entity, instructions, summaryStructure(), {
        signal: abort.signal,
        taskName: 'Home panel review summary',
      });
      clearTimeout(timer);
      if (!current()) return;
      const text = parseSummary(reply);
      if (text === null || !checkSummary(text, ask.lang, ask.observations)) {
        // the numbers go to the console, never to the screen
        if (text !== null)
          console.warn(
            'home-panel review summary: numbers not in the figures:',
            uncheckedNumbers(text, ask.lang, ask.observations),
          );
        return set({status: 'rejected'});
      }
      const kept = this.store.isAdmin && (await this.keepSummary(ask, text, now, readers));
      if (current()) set({status: 'shown', text, kept});
    } catch (error) {
      if (!current()) return;
      if (error instanceof Cancelled && timedOut) return set({status: 'failed', reason: 'timeout'});
      if (error instanceof StaleReply) {
        this.summaries.delete(ask.key);
        return this.redraw();
      }
      console.error('home-panel review summary', error);
      set({status: 'failed', reason: 'unavailable'});
    } finally {
      clearTimeout(timer);
    }
  }

  // keeps an admin's summary in the house's system data, beside the others read just before; false when it could not be written
  private async keepSummary(ask: SummaryAsk, text: string, at: number, readers: ReviewReaders): Promise<boolean> {
    try {
      const raw = await readers.api.getSystemData(REVIEW_SUMMARY_KEY, {stale: false});
      const value = withReviewSummary(raw, ask.key, {hash: ask.hash, lang: ask.lang, text, at});
      await readers.api.setSystemData(REVIEW_SUMMARY_KEY, value);
      this.kept = parseReviewSummaries(value);
      return true;
    } catch (error) {
      console.error('home-panel review summary: not kept', error);
      return false;
    }
  }

  // reads the house's kept summaries once; a house whose system data cannot be read has none
  private loadKept(): void {
    if (this.keptAsked || !this.readers) return;
    this.keptAsked = true;
    const {api} = this.readers;
    void api.getSystemData(REVIEW_SUMMARY_KEY, {stale: false}).then(
      raw => {
        this.kept = parseReviewSummaries(raw);
        this.redraw();
      },
      (error: unknown) => console.error('home-panel review summaries', error),
    );
  }

  private async readAppliances(period: ReviewPeriod, key: string, now: number, readers: ReviewReaders): Promise<void> {
    const {generation, fmt} = this.store;
    const window = period.kind === 'year' ? yearWindow(period, fmt, now) : periodWindow(period, fmt, now);
    const before =
      period.kind === 'year' ? yearLastYearWindow(period, window, fmt, now) : lastYearWindow(period, window, fmt, now);
    const sources = this.applianceSources();
    const reads = applianceReads(sources, window, before, period.kind === 'month', fmt);
    let appliances: ReviewAppliances | null = null;
    if (reads) {
      try {
        const cache = readers.cache.scoped(CACHE_SCOPE);
        const ask = ({ids, period: p, start, end, types}: StatisticsRead) =>
          cache.statistics(ids, p, new Date(start), types, end === null ? undefined : new Date(end));
        const [days, lastYear, hours] = await Promise.all([
          ask(reads.days),
          ask(reads.lastYear),
          reads.hours ? ask(reads.hours) : Promise.resolve(null),
        ]);
        appliances = reviewAppliances(sources, {days, lastYear, hours}, window, before, fmt);
      } catch (error) {
        // not read this time: the cards say so, and the next config asks again
        if (!(error instanceof StaleReply)) console.error('home-panel review appliances', error);
      }
    }
    if (generation !== this.store.generation) return;
    this.appliances.set(key, {status: 'ready', appliances});
    this.redraw();
  }

  /** What the period on screen's own figures are now. */
  figureState(now: number): FigureState {
    this.sync();
    return this.figures.get(periodKey(this.period(now))) ?? {status: 'loading'};
  }

  /** The household's own figures in this house (`review.figures`). */
  figureSources() {
    const {config, hass} = this.store;
    return figureSources(config, hass?.states ?? {});
  }

  /** Reads the period on screen's own figures if they are not read or being read under this config. */
  loadFigures(now: number): void {
    this.sync();
    const period = this.period(now);
    const key = periodKey(period);
    if (!this.readers || this.figures.has(key)) return;
    this.figures.set(key, {status: 'loading'});
    while (this.figures.size > KEPT_MONTHS) this.figures.delete(this.figures.keys().next().value as string);
    void this.readFigures(period, key, now, this.readers);
  }

  private async readFigures(period: ReviewPeriod, key: string, now: number, readers: ReviewReaders): Promise<void> {
    const {generation, fmt} = this.store;
    const window = period.kind === 'year' ? yearWindow(period, fmt, now) : periodWindow(period, fmt, now);
    const before =
      period.kind === 'year' ? yearLastYearWindow(period, window, fmt, now) : lastYearWindow(period, window, fmt, now);
    const sources = this.figureSources();
    const reads = figureReads(sources, window, before);
    let figures: ReviewFigure[] | null = [];
    try {
      const cache = readers.cache.scoped(CACHE_SCOPE);
      const ask = ({ids, period: p, start, end, types}: StatisticsRead) =>
        cache.statistics(ids, p, new Date(start), types, end === null ? undefined : new Date(end));
      const [own, lastYear] = reads ? await Promise.all([ask(reads.now), ask(reads.lastYear)]) : [{}, {}];
      figures = reviewFigures(sources, {now: own, lastYear}, window, before, fmt);
    } catch (error) {
      // not read this time: the cards say so, and the next config asks again
      if (!(error instanceof StaleReply)) console.error('home-panel review figures', error);
      figures = null;
    }
    if (generation !== this.store.generation) return;
    this.figures.set(key, {status: 'ready', figures});
    this.redraw();
  }

  private async readIndoor(period: ReviewPeriod, key: string, now: number, readers: ReviewReaders): Promise<void> {
    const {generation, fmt} = this.store;
    const window = periodWindow(period, fmt, now);
    const sources = this.indoorSources();
    const read = indoorRead(sources, window);
    let indoor: ReviewIndoor | null = null;
    if (read) {
      try {
        const reply = await readers.cache
          .scoped(CACHE_SCOPE)
          .statistics(read.ids, read.period, new Date(read.start), read.types, new Date(read.end ?? now));
        indoor = reviewIndoor(sources, reply, window, fmt);
      } catch (error) {
        // the rooms are not read this time: the card says so, and the next config asks again
        if (!(error instanceof StaleReply)) console.error('home-panel review rooms', error);
      }
    }
    if (generation !== this.store.generation) return;
    this.indoors.set(key, {status: 'ready', indoor});
    this.redraw();
  }

  private async readWeather(period: ReviewPeriod, key: string, now: number, readers: ReviewReaders): Promise<void> {
    const {generation, fmt} = this.store;
    // a year's days are its whole days, as its electricity's
    const days = (period.kind === 'year' ? yearWindow(period, fmt, now) : periodWindow(period, fmt, now)).days;
    const before = periodWindow(sameLastYear(period), fmt, now).days;
    const weather = await loadMonthWeather(
      this.weatherSources(readers),
      period.kind === 'month' ? period.month : null,
      days,
      before,
    );
    if (generation !== this.store.generation) return;
    this.weathers.set(key, {status: 'ready', weather});
    this.redraw();
  }

  /** The weather's sources for this house: ECCC's station, Open-Meteo where `review.open_meteo` allows and the house has a place, and the outdoor sensor's days. */
  private weatherSources(readers: ReviewReaders): WeatherSources {
    const {config, hass, fmt} = this.store;
    const place = () => ({latitude: hass?.config.latitude ?? null, longitude: hass?.config.longitude ?? null});
    this.weatherProviders ??= {
      normals: createClimateNormals({
        fetch: jsonFetcher(),
        now: Date.now,
        house: () => ({...place(), station: this.store.config.climateStation}),
        store: deviceStore(),
      }),
      openMeteo: createOpenMeteo({fetch: jsonFetcher(), now: Date.now, store: deviceStore()}),
    };
    const {normals, openMeteo} = this.weatherProviders;
    const {latitude, longitude} = place();
    const zone = hass?.config.time_zone ?? 'UTC';
    const outside = config.entities.outT;
    return {
      ecccDays: (first, last) => normals.days(first, last),
      ecccNormals: () => normals.normals(),
      openMeteo:
        config.review.openMeteo && latitude !== null && longitude !== null
          ? {
              days: (first, last) => openMeteo.days(latitude, longitude, first, last, zone),
              normals: () => openMeteo.normals(latitude, longitude),
            }
          : null,
      sensorDays: async (first, last) => {
        if (!outside) return null;
        const start = new Date(startOfDay(first, fmt));
        const end = new Date(startOfDay(last, fmt) + 36 * 3_600_000);
        const reply = await readers.cache
          .scoped(CACHE_SCOPE)
          .statistics([outside], 'day', start, ['mean', 'min', 'max'], end);
        return (reply[outside] ?? []).flatMap((row): ObservedDay[] => {
          const day = fmt.isoDay(row.start + 12 * 3_600_000);
          return day < first || day > last
            ? []
            : [{day, mean: row.mean ?? null, min: row.min ?? null, max: row.max ?? null, precip: null}];
        });
      },
    };
  }

  // a new config: what was read belongs to the old one
  private sync(): void {
    if (this.generation === this.store.generation) return;
    this.generation = this.store.generation;
    this.months.clear();
    this.weathers.clear();
    this.indoors.clear();
    this.appliances.clear();
    this.figures.clear();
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

  private async read(period: ReviewPeriod, key: string, now: number, readers: ReviewReaders): Promise<void> {
    const {generation} = this.store;
    try {
      await this.energyPrefs(readers);
      const sources = this.sources();
      let month: ReviewMonth | null = null;
      if (sources.origin !== null) {
        const reads =
          period.kind === 'year'
            ? yearReads(sources, period, this.store.fmt, now)
            : monthReads(sources, period, this.store.fmt, now);
        const cache = readers.cache.scoped(CACHE_SCOPE);
        const ask = ({ids, period: p, start, end, types}: StatisticsRead) =>
          cache.statistics(ids, p, new Date(start), types, end === null ? undefined : new Date(end));
        const [hourly, lastYear, monthly] = await Promise.all([
          ask(reads.hourly),
          ask(reads.lastYear),
          ask(reads.monthly),
        ]);
        const replies: MonthReplies = {hourly, lastYear, monthly};
        const deps = {config: this.store.config, zone: this.store.fmt, now};
        month =
          period.kind === 'year'
            ? reviewYear(sources, period, replies, deps)
            : reviewMonth(sources, period, replies, deps);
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
