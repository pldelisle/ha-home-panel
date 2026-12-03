// ForecastController: holds the weather entity's daily and hourly forecast for its host, subscribed through the API client.
// Pattern: Lit reactive controller (Lit docs, Reactive Controllers) owning a subscription: it subscribes when the host connects and
// the house is known, unsubscribes when the host leaves, and subscribes again when the entity or the config generation changed.
// Weather talks to the API client for live data nowhere else. It watches the store for the entity only, so a hidden pane keeps it.
// A subscription that Home Assistant refused (the entity is not ready yet, the socket was between two connections) is asked for again, after
// 3, 10 and 30 seconds and then every minute, and on the entity's next change: the controller never keeps a key whose subscription failed, which
// left the hero and the days with no forecast for as long as the entity held still (a weather entity changes every few minutes, a refused one is silent).
// Must not: format or fold a forecast (the model does), read the clock, or keep a subscription against an entity the config dropped.
import {ContextConsumer} from '@lit/context';
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import type {ForecastType, PanelApi} from '../../core/api.ts';
import type {PanelStore} from '../../core/store.ts';
import {apiContext, storeContext} from '../../ui/contexts.ts';
import type {ForecastEntry} from '../../providers/weather-source.ts';

const TYPES = ['daily', 'hourly'] as const satisfies readonly ForecastType[];
type Kept = (typeof TYPES)[number];
/** How long to wait before asking again for a subscription that failed, the last one repeating. */
const RETRY_MS = [3_000, 10_000, 30_000, 60_000] as const;

export interface ForecastDetail {
  type: Kept;
  forecast: ForecastEntry[];
}

/**
 * A forecast message arrived. The shell hears it and hands the daily forecast on, by a context, to the elements outside Weather that
 * read tomorrow: the smart stack (ADR 0030).
 */
export class ForecastEvent extends CustomEvent<ForecastDetail> {
  constructor(detail: ForecastDetail) {
    super('weather-forecast', {bubbles: true, composed: true, detail});
  }
}

declare global {
  interface HTMLElementEventMap {
    'weather-forecast': ForecastEvent;
  }
}

export class ForecastController implements ReactiveController {
  daily: ForecastEntry[] = [];
  hourly: ForecastEntry[] = [];

  private store: PanelStore | undefined;
  private api: PanelApi | undefined;
  /** The entity and config generation the live subscriptions were made for; empty when there are none. */
  private key = '';
  private ends: Promise<(() => void) | null>[] = [];
  /** The subscription of each type that failed in this key, and when to ask for it again. */
  private failed = new Set<Kept>();
  private attempts = 0;
  /** Counts the stops: a failure or a timer of subscriptions a stop let go of answers nothing, even when the same key comes back. */
  private run = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private unwatch: (() => void) | undefined;
  private watched = '';

  constructor(private readonly host: ReactiveControllerHost & HTMLElement) {
    host.addController(this);
    // a store and a client never change for a given tree: one answer each, at connection
    new ContextConsumer(host, {
      context: storeContext,
      subscribe: false,
      callback: store => {
        this.store = store;
        this.sync();
      },
    });
    new ContextConsumer(host, {
      context: apiContext,
      subscribe: false,
      callback: api => {
        this.api = api;
        this.sync();
      },
    });
  }

  hostConnected(): void {
    this.sync();
  }

  hostUpdate(): void {
    this.sync();
  }

  hostDisconnected(): void {
    this.stop();
    this.unwatch?.();
    this.unwatch = undefined;
    this.watched = '';
  }

  // what the subscriptions should be: the weather entity when the house is connected and has it, in this config generation
  private wanted(): {id: string; key: string} | null {
    const {store} = this;
    const id = store?.hass?.connection ? store.config.entities.weather : null;
    return store && id && store.state(id) ? {id, key: `${id}@${store.generation}`} : null;
  }

  private sync(): void {
    const {store, api} = this;
    if (!store || !api || !this.host.isConnected) return;
    this.watch(store);
    const want = this.wanted();
    if ((want?.key ?? '') === this.key) {
      // the entity changed and a subscription of this key had failed: it is asked for again at once
      if (this.failed.size > 0) this.subscribe(api, want!.id, want!.key, [...this.failed]);
      return;
    }
    this.stop();
    if (!want) return;
    this.key = want.key;
    this.attempts = 0;
    this.subscribe(api, want.id, want.key, TYPES);
  }

  private subscribe(api: PanelApi, id: string, key: string, types: readonly Kept[]): void {
    clearTimeout(this.retry);
    this.retry = undefined;
    for (const type of types) this.failed.delete(type);
    const {run} = this;
    const ends = types.map(type =>
      api
        .subscribeForecast(id, type, forecast => {
          // a message of a subscription that was let go of, on its way
          if (this.key !== key) return;
          this[type] = forecast;
          this.host.requestUpdate();
          this.host.dispatchEvent(new ForecastEvent({type, forecast}));
        })
        .catch((error: unknown) => {
          console.warn('home-panel forecast', type, error);
          // a key that was let go of is not asked for again
          if (this.run === run && this.key === key) {
            this.failed.add(type);
            this.later(api, id, key);
          }
          return null;
        }),
    );
    this.ends.push(...ends);
  }

  // asks again for what failed: 3 s, 10 s, 30 s, then a minute apart
  private later(api: PanelApi, id: string, key: string): void {
    if (this.retry !== undefined) return;
    const wait = RETRY_MS[Math.min(this.attempts, RETRY_MS.length - 1)];
    this.attempts++;
    this.retry = setTimeout(() => {
      this.retry = undefined;
      if (this.key === key && this.failed.size > 0 && this.host.isConnected)
        this.subscribe(api, id, key, [...this.failed]);
    }, wait);
  }

  // Told when the house's entity for the forecast changes or appears (the first hass finds it), and when a registry or the user
  // does, which the first hass also changes. Not told of any other entity: a hidden pane's controller costs nothing.
  private watch(store: PanelStore): void {
    const id = store.config.entities.weather ?? '';
    if (this.unwatch && id === this.watched) return;
    this.unwatch?.();
    this.watched = id;
    this.unwatch = store.subscribe(id ? [id] : [], () => this.sync());
  }

  private stop(): void {
    for (const end of this.ends) void end.then(unsubscribe => unsubscribe?.());
    this.ends = [];
    this.key = '';
    this.run++;
    this.failed.clear();
    clearTimeout(this.retry);
    this.retry = undefined;
    // the forecast of an entity the host no longer follows is not another entity's
    this.daily = [];
    this.hourly = [];
  }
}
