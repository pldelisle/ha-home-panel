// ReviewLoader: the controller a Review card or sheet adds to read the month on screen: it joins the page's hub (`reviewHubFor`), hands it the API client and the statistics cache it found by context, and asks it
// for the month while its host is shown (and the month before, for a host that draws it beside: the Rhythm sheet), so the hub reads the recorder only while some card is on screen (ADR 0012, 0028). The host draws again
// when a month arrives or the period moves (the hub tells it).
// Pattern: a Lit reactive controller (Lit docs, Reactive controllers) over a mediator (hub.ts); the contexts are consumed once (`subscribe: false`), as Energy's cards consume the cache.
// It also gathers what the summary's observations are made of, and asks the hub for the summary written by AI (Review 17). Once a month on screen it says `alert-change`, so the dock's "new" dot goes.
// Must not: call the API client or the cache itself (the hub does), draw or word anything, or keep a month (the hub keeps six).
import {ContextConsumer} from '@lit/context';
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import type {PanelApi} from '../../core/api.ts';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import type {PanelStore} from '../../core/store.ts';
import {apiContext, statisticsCacheContext} from '../../ui/contexts.ts';
import {AlertChangeEvent} from '../../ui/events.ts';
import {chargingCost} from './appliance-words.ts';
import {periodKey, step, type ReviewPeriod} from './core.ts';
import type {ObservationInputs} from './observations.ts';
import {
  reviewHubFor,
  type ApplianceState,
  type FigureState,
  type MonthState,
  type IndoorState,
  type ReviewHub,
  type SummaryAsk,
  type SummaryState,
  type WeatherState,
} from './hub.ts';

/** What the controller needs of its host: Lit's, an element to consume contexts from, and whether it is shown. */
export type ReviewLoaderHost = ReactiveControllerHost &
  HTMLElement & {
    readonly shown: boolean;
    /** The host draws the month before beside the month on screen (the Rhythm sheet), so it is read too. */
    readonly withPrevious?: boolean;
    /** The host draws the month's weather (the Weather card and sheet, the cover), so it is read too. */
    readonly withWeather?: boolean;
    /** The host draws the month's rooms (the Indoor card and sheet, the cover), so they are read too. */
    readonly withIndoor?: boolean;
    /** The host draws the heat pump or the car (their cards and sheets), so they are read too. */
    readonly withAppliances?: boolean;
    /** The host draws one of the household's own figures, so they are read too. */
    readonly withFigures?: boolean;
  };

export class ReviewLoader implements ReactiveController {
  private api: PanelApi | undefined;
  private cache: StatisticsCache | undefined;

  constructor(
    private readonly host: ReviewLoaderHost,
    private readonly store: () => PanelStore,
  ) {
    new ContextConsumer(host, {context: apiContext, subscribe: false, callback: api => (this.api = api)});
    new ContextConsumer(host, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => (this.cache = cache),
    });
    host.addController(this);
  }

  private get hub(): ReviewHub {
    return reviewHubFor(this.store());
  }

  hostConnected(): void {
    this.hub.join(this.host);
  }

  hostUpdate(): void {
    if (!this.host.shown) return;
    if (this.api && this.cache) this.hub.setReaders({api: this.api, cache: this.cache});
    const now = Date.now();
    if (this.hub.markSeen(now)) this.host.dispatchEvent(new AlertChangeEvent());
    this.hub.load(now);
    if (this.host.withPrevious) this.hub.load(now, this.previousPeriod);
    if (this.host.withWeather) this.hub.loadWeather(now);
    if (this.host.withIndoor) this.hub.loadIndoor(now);
    if (this.host.withAppliances) this.hub.loadAppliances(now);
    if (this.host.withFigures) this.hub.loadFigures(now);
  }

  hostDisconnected(): void {
    this.hub.leave(this.host);
  }

  /** The period on screen: a month, or a year. */
  get period(): ReviewPeriod {
    return this.hub.period(Date.now());
  }

  /** What the month on screen is now: being read, read or failed. */
  get state(): MonthState {
    return this.hub.state(Date.now());
  }

  /** The period before the one on screen. */
  get previousPeriod(): ReviewPeriod {
    return step(this.period, -1);
  }

  /** The month on screen's weather: read only for a host that asks for it (`withWeather`). */
  get weather(): WeatherState {
    return this.hub.weatherState(Date.now());
  }

  /** The period on screen's heat pump and car: read only for a host that asks for them (`withAppliances`). */
  get appliances(): ApplianceState {
    return this.hub.applianceState(Date.now());
  }

  /** The period on screen's own figures: read only for a host that asks for them (`withFigures`). */
  get figures(): FigureState {
    return this.hub.figureState(Date.now());
  }

  /** The heat pump's and the car's statistics in this house. */
  get applianceSources() {
    return this.hub.applianceSources();
  }

  /** The house's sources: where its electricity is read from, and what its setup lacks. */
  get sources() {
    return this.hub.sources();
  }

  /** The summary's AI Task, or null with none. */
  get summaryEntity(): string | null {
    return this.hub.summaryEntity();
  }

  /** The house's uses (what each is read from), which say which one is the car's charger. */
  get uses() {
    return this.hub.sources().uses;
  }

  /** The month on screen's rooms: read only for a host that asks for them (`withIndoor`). */
  get indoor(): IndoorState {
    return this.hub.indoorState(Date.now());
  }

  /**
   * What the observations of the period on screen are made of, once its document and every read beside it are in (a host that draws them asks for the weather, the rooms and the
   * appliances); null while one is being read, or when the house has nothing to review.
   */
  get observationInputs(): ObservationInputs | null {
    const state = this.state;
    const [weather, indoor, appliances] = [this.weather, this.indoor, this.appliances];
    if (state.status !== 'ready' || !state.month) return null;
    if (weather.status !== 'ready' || indoor.status !== 'ready' || appliances.status !== 'ready') return null;
    const month = state.month;
    const car = appliances.appliances?.car ?? null;
    return {
      month,
      weather: weather.weather,
      indoor: indoor.indoor,
      appliances: appliances.appliances,
      carCost: car ? chargingCost(month, car, this.applianceSources.car?.charger?.stat ?? null, this.uses) : null,
      gasHotWaterOnly: this.store().config.review.gasHotWaterOnly,
    };
  }

  /** The period on screen's key, which a kept summary is filed under. */
  get periodKey(): string {
    return periodKey(this.period);
  }

  /** What the summary of these observations is. */
  summary(ask: SummaryAsk): SummaryState {
    return this.hub.summaryState(ask);
  }

  /** Asks for the summary of these observations. */
  writeSummary(ask: SummaryAsk): void {
    this.hub.writeSummary(ask, Date.now());
  }

  /** Stops waiting for the summary being written. */
  cancelSummary(key: string): void {
    this.hub.cancelSummary(key);
  }

  /** What the month before the one on screen is: read only for a host that asks for it (`withPrevious`). */
  get previous(): MonthState {
    return this.hub.state(Date.now(), this.previousPeriod);
  }
}
