// LightsHistory: the controller that loads the on-time of some lights, one entry for each range and set of lights, through the panel's statistics cache while a sheet is shown.
// Pattern: lazy load (Fowler, PoEAA) as a Lit reactive controller, after Climate's `ClimateHistory` (ADR 0028) cut to what Lights asks of the recorder: one `history` read of the lights' states, thinned to the range's buckets (`litSeries`).
// Nothing is asked while the sheet is not shown, an entry younger than ten minutes is drawn from memory, a reply for a range, a set of lights, a config or a visit that has gone since it was asked is dropped, and a failure is not asked again within a minute.
// Must not: call the API client (only the cache), draw or word anything, or keep what it derived from past a change of config.
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import {StaleReply} from '../../core/api.ts';
import {MINUTE_MS} from '../../core/figures.ts';
import {HISTORY_RETRY_MS, type StatisticsCache} from '../../core/statistics-cache.ts';
import type {PanelStore} from '../../core/store.ts';
import type {Range} from '../../ui/ranges.ts';
import {litSeries, litStart} from './history.ts';

/** How long an entry is drawn from memory before the next update asks again. */
export const LIGHTS_HISTORY_TTL_MS = 10 * MINUTE_MS;

/** What it asks of the panel and of the sheet, read at each use: the cache is there once the sheet connects, and the lights and the range follow what is shown. */
export interface LightsHistoryDeps {
  cache: Pick<StatisticsCache, 'history'> | undefined;
  store: Pick<PanelStore, 'generation'>;
  range: Range;
  /** The lights whose on-time is read. */
  ids: readonly string[];
}

/** What a read of one set of lights over one range gave: the on-time by bucket, and the config it was derived under. */
interface Entry {
  points: readonly (readonly [number, number])[];
  at: number;
  generation: number;
}

const keyOf = (range: Range, ids: readonly string[]): string => `${range}|${[...ids].sort().join(',')}`;

export class LightsHistory implements ReactiveController {
  private readonly entries = new Map<string, Entry>();
  private request: {key: string; generation: number} | null = null;
  private failure: {key: string; generation: number; at: number} | null = null;

  constructor(
    private readonly host: ReactiveControllerHost,
    /** Null while no sheet is on screen: nothing is asked then, nor is the store looked for. */
    private readonly deps: () => LightsHistoryDeps | null,
  ) {
    host.addController(this);
  }

  /** The on-time of these lights over the range, as loaded under the config of this generation; null before the load, or once it is another config's. */
  data(range: Range, ids: readonly string[], generation: number): readonly (readonly [number, number])[] | null {
    const entry = this.entries.get(keyOf(range, ids));
    return entry && entry.generation === generation ? entry.points : null;
  }

  /** The last read of this range and these lights failed, and nothing has been read since. */
  failed(range: Range, ids: readonly string[], generation: number): boolean {
    return this.failure?.key === keyOf(range, ids) && this.failure.generation === generation;
  }

  hostConnected(): void {
    void this.refresh();
  }

  hostUpdate(): void {
    void this.refresh();
  }

  /** A reply still on its way is let go: the sheet is not on screen any more. */
  hostDisconnected(): void {
    this.request = null;
  }

  private async refresh(): Promise<void> {
    const deps = this.deps();
    if (!deps?.cache || !deps.ids.length) return;
    const {cache, store, range, ids} = deps;
    const {generation} = store;
    const now = Date.now();
    const key = keyOf(range, ids);
    for (const [kept, entry] of this.entries) if (entry.generation !== generation) this.entries.delete(kept);
    const entry = this.entries.get(key);
    if (entry && now - entry.at < LIGHTS_HISTORY_TTL_MS) return;
    if (this.request?.key === key && this.request.generation === generation) return;
    if (this.failure?.key === key && this.failure.generation === generation && now - this.failure.at < HISTORY_RETRY_MS)
      return;
    const asked = (this.request = {key, generation});
    try {
      const history = await cache.history(ids, litStart(range, now), {minimal: true, attributes: false});
      // the sheet left, or another range, set of lights or config was asked for meanwhile: this reply is let go
      if (this.request !== asked) return;
      this.entries.set(key, {points: litSeries(history, ids, range, now), at: now, generation});
      if (this.failure?.key === key) this.failure = null;
    } catch (error) {
      if (this.request !== asked) return;
      // a reply of a config that is gone is no failure: the next update asks again under the new one
      if (!(error instanceof StaleReply)) {
        console.error('home-panel lights history', error);
        this.failure = {key, generation, at: now};
      }
    }
    this.request = null;
    this.host.requestUpdate();
  }
}
