// QuebecHistory and OutsideTrace: the controllers that load the Québec grid's history (the recorder's hours and days of the value sensors) and the weather's temperature through the panel's cache while their host is shown.
// Pattern: lazy load (Fowler, PoEAA) as Lit reactive controllers. `QuebecHistory` is composition over the kit's `WindowedHistory` (ADR 0028, as Energy's and the Car's are): this says which windows and what derives them (history.ts), the kit says when to ask (nothing
// while the host is hidden, a late reply dropped, a failure retried at most once a minute). `OutsideTrace` is the same lazy load for the one read the kit cannot make: the weather entity's state history with its attributes (the kit reads minimal histories, with
// none), asked once for two days. Every item and the sheet ask the shell's one cache, which answers the same window once for all of them.
// Must not: call the API client (only the cache), draw or word anything, or keep the replies it derived from.
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import {rejectionReason, StaleReply} from '../../core/api.ts';
import {HISTORY_RETRY_MS, STATISTICS_TTL_MS, type StatisticsCache} from '../../core/statistics-cache.ts';
import type {PanelStore} from '../../core/store.ts';
import type {Point} from '../../providers/power-history.ts';
import {
  WindowedHistory,
  type WindowedHistoryDeps,
  type WindowedHistoryHost,
  type WindowedHistoryView,
} from '../../ui/controllers/windowed-history.ts';
import {
  deriveGridHistory,
  gridWindows,
  outsideStart,
  outsideTrace,
  type GridHistoryData,
  type GridWindows,
} from './history.ts';
import type {HistoryState} from './model.ts';

/** What the controller needs of its host: Lit's, and whether it is shown. */
export type QuebecHistoryHost = WindowedHistoryHost;

/** What it asks of the panel, read at each use. */
export type QuebecHistoryDeps = WindowedHistoryDeps<unknown>;

/** The recorder's hours and days, loaded while the host is shown. */
export class QuebecHistory implements ReactiveController {
  private readonly history: WindowedHistory<GridWindows, GridHistoryData, unknown>;

  constructor(host: QuebecHistoryHost, deps: () => QuebecHistoryDeps) {
    this.history = new WindowedHistory<GridWindows, GridHistoryData, unknown>(host, deps, {
      windows: now => gridWindows(now),
      derive: (replies, _config, now) => deriveGridHistory(replies, now),
      tag: 'home-panel quebec grid history',
    });
    // last: Lit connects a controller added to a connected host at once
    host.addController(this);
  }

  hostConnected(): void {
    this.history.hostConnected();
  }

  hostUpdate(): void {
    this.history.hostUpdate();
  }

  hostDisconnected(): void {
    this.history.hostDisconnected();
  }

  /** What the last load derived; null before it. */
  get data(): GridHistoryData | null {
    return this.history.data;
  }

  /** What the model is told: the data, and whether the load failed (the card says why it has nothing). */
  get state(): HistoryState {
    return {data: this.history.data, failed: this.history.error !== null};
  }
}

/** What the weather's trace asks of the panel: the cache's state history, the config's generation, and the entity to read (null: the house has none). */
export interface OutsideDeps {
  cache: Pick<StatisticsCache, 'history'>;
  store: Pick<PanelStore, 'generation'>;
  weather: string | null;
}

/** The weather entity's temperature over the last two days, loaded while the host is shown and kept as long as the cache would. */
export class OutsideTrace implements ReactiveController {
  /** The temperature as points, or null before it is read, or when the house has no weather entity or the read failed. */
  trace: Point[] | null = null;
  error: string | null = null;
  private generation = -1;
  private at = Number.NEGATIVE_INFINITY;
  private weather: string | null = null;
  private request: {generation: number} | null = null;
  private failedAt = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly host: WindowedHistoryView & Pick<WindowedHistoryHost, 'addController'>,
    private readonly deps: () => OutsideDeps,
    /** The clock, a test's to drive. */
    private readonly now: () => number = Date.now,
  ) {
    host.addController(this);
  }

  hostConnected(): void {
    if (this.host.active) void this.refresh();
  }

  hostUpdate(): void {
    if (this.host.active) void this.refresh();
  }

  /** A reply still on its way is let go: the host is not shown any more. */
  hostDisconnected(): void {
    this.request = null;
  }

  private async refresh(): Promise<void> {
    const {cache, store, weather} = this.deps();
    const {generation} = store;
    if (!weather) {
      if (this.trace) {
        this.trace = null;
        this.host.requestUpdate();
      }
      return;
    }
    const now = this.now();
    if (this.trace && generation === this.generation && weather === this.weather && now - this.at < STATISTICS_TTL_MS)
      return;
    if (this.request?.generation === generation) return;
    if (now - this.failedAt < HISTORY_RETRY_MS) return;
    const request = (this.request = {generation});
    try {
      const reply = await cache.history([weather], outsideStart(now), {minimal: false, attributes: true});
      if (this.request !== request) return;
      this.trace = outsideTrace(reply[weather] ?? []);
      this.generation = generation;
      this.weather = weather;
      this.at = now;
      this.error = null;
    } catch (error) {
      if (this.request !== request) return;
      // a reply of a config that is gone is no failure: the next update asks again under the new one
      if (!(error instanceof StaleReply)) {
        console.error('home-panel quebec grid weather', error);
        this.error = rejectionReason(error);
        this.failedAt = now;
      }
    }
    this.request = null;
    this.host.requestUpdate();
  }
}

/** An element as the history controllers' host: Lit's three members, and `active` from a function (the element's part of the page is wanted, or a sheet is open). */
export function hostFor(
  element: ReactiveControllerHost & {readonly updateComplete: Promise<boolean>},
  active: () => boolean,
): WindowedHistoryHost {
  return {
    addController: controller => element.addController(controller),
    removeController: controller => element.removeController(controller),
    requestUpdate: () => element.requestUpdate(),
    get updateComplete() {
      return element.updateComplete;
    },
    get active() {
      return active();
    },
  };
}
