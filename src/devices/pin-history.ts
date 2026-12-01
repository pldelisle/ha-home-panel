// PinHistory: the last day's hourly rows of each numeric pin, asked once for each pin and kept as long as the statistics cache would.
// Pattern: lazy load (Fowler, PoEAA), a helper its element owns, over the panel's statistics cache (ADR 0028): `ask` is called on every update of its
// host and sends nothing unless a pin has no fresh answer and none on its way, so a sensor that changes every second costs one request a quarter
// of an hour, not one a second. A failure is not asked again for a minute, a reply of a config that is gone is dropped, and a reply that arrives after the host left is let go.
// Must not: call the API client (only the cache), draw or word anything, derive the sparkline (`pinSpark` does), or retry a failure at once.
import type {ReactiveControllerHost} from 'lit';
import {rejectionReason, StaleReply} from '../core/api.ts';
import {HOUR_MS} from '../core/figures.ts';
import type {StatisticRow} from '../core/ha.ts';
import {HISTORY_RETRY_MS, STATISTICS_TTL_MS, type StatisticsCache} from '../core/statistics-cache.ts';
import type {PanelStore} from '../core/store.ts';
import {SPARK_WINDOW_MS} from './pins.ts';

/** What the controller reads of the panel, at each use: the cache arrives by context, the store when the host connects. */
export interface PinHistoryDeps {
  cache: Pick<StatisticsCache, 'statistics'> | undefined;
  store: Pick<PanelStore, 'generation'> | undefined;
}

interface Answer {
  /** When the rows came, in milliseconds. */
  at: number;
  rows: readonly StatisticRow[];
}

export class PinHistory {
  private answers = new Map<string, Answer>();
  private readonly asking = new Set<string>();
  private readonly failedAt = new Map<string, number>();
  private generation = -1;
  /** Bumped when the host leaves or the config changes, so a reply that was asked before is let go. */
  private epoch = 0;

  constructor(
    private readonly host: ReactiveControllerHost,
    private readonly deps: () => PinHistoryDeps,
  ) {}

  /** The rows of this sensor's last day, or undefined while there are none (not asked yet, on their way, or failed). */
  rowsOf(id: string): readonly StatisticRow[] | undefined {
    return this.answers.get(id)?.rows;
  }

  /** The host left: what is on its way is let go, and what was kept is asked again if the host returns after it went stale. */
  release(): void {
    this.epoch++;
    this.asking.clear();
  }

  /** Asks for each of these sensors that has no fresh rows and none coming; sends nothing for the others. */
  ask(ids: readonly string[], now: number = Date.now()): void {
    const {cache, store} = this.deps();
    if (!cache || !store) return;
    if (store.generation !== this.generation) {
      // a new config: the rows of the old one are not ours to show
      this.generation = store.generation;
      this.answers = new Map();
      this.failedAt.clear();
      this.asking.clear();
      this.epoch++;
    }
    // the start is the hour a day ago: it holds still for the hour, so the cache's memo is one entry, and a reload within the hour is a hit
    const start = new Date(Math.floor((now - SPARK_WINDOW_MS) / HOUR_MS) * HOUR_MS);
    for (const id of new Set(ids)) {
      const answer = this.answers.get(id);
      if (answer && now - answer.at < STATISTICS_TTL_MS) continue;
      if (this.asking.has(id)) continue;
      if (now - (this.failedAt.get(id) ?? Number.NEGATIVE_INFINITY) < HISTORY_RETRY_MS) continue;
      this.asking.add(id);
      const epoch = this.epoch;
      cache.statistics([id], 'hour', start, ['mean', 'state']).then(
        reply => {
          if (epoch !== this.epoch) return;
          this.asking.delete(id);
          this.answers.set(id, {at: now, rows: reply[id] ?? []});
          this.host.requestUpdate();
        },
        (error: unknown) => {
          if (epoch !== this.epoch) return;
          this.asking.delete(id);
          // a reply of a config that is gone is no failure: the next update asks again under the new one
          if (error instanceof StaleReply) return;
          console.error('home-panel pin history', id, rejectionReason(error));
          this.failedAt.set(id, now);
        },
      );
    }
  }
}
