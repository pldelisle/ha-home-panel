// ReviewLoader: the controller a Review card or sheet adds to read the month on screen: it joins the page's hub (`reviewHubFor`), hands it the API client and the statistics cache it found by context, and asks it
// for the month while its host is shown, so the hub reads the recorder only while some card is on screen (ADR 0012, 0028). The host draws again when a month arrives or the period moves (the hub tells it).
// Pattern: a Lit reactive controller (Lit docs, Reactive controllers) over a mediator (hub.ts); the contexts are consumed once (`subscribe: false`), as Energy's cards consume the cache.
// Must not: call the API client or the cache itself (the hub does), draw or word anything, or keep a month (the hub keeps six).
import {ContextConsumer} from '@lit/context';
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import type {PanelApi} from '../../core/api.ts';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import type {PanelStore} from '../../core/store.ts';
import {apiContext, statisticsCacheContext} from '../../ui/contexts.ts';
import {reviewHubFor, type MonthState, type ReviewHub} from './hub.ts';
import type {MonthPeriod} from './model.ts';

/** What the controller needs of its host: Lit's, an element to consume contexts from, and whether it is shown. */
export type ReviewLoaderHost = ReactiveControllerHost & HTMLElement & {readonly shown: boolean};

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
    this.hub.load(Date.now());
  }

  hostDisconnected(): void {
    this.hub.leave(this.host);
  }

  /** The month on screen. */
  get period(): MonthPeriod {
    return this.hub.period(Date.now());
  }

  /** What the month on screen is now: being read, read or failed. */
  get state(): MonthState {
    return this.hub.state(Date.now());
  }
}
