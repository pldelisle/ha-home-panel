// MediaHistory: the controller that loads a player's recorded states for the Media sheet, one entry for each player and range, through the panel's statistics cache while a sheet is open.
// Pattern: lazy load (Fowler, PoEAA) as a Lit reactive controller, after Climate's `ClimateHistory` (ADR 0028): nothing is asked while no sheet is open, an entry younger than ten minutes is drawn from memory, and a reply for a player, a range or a config
// that has gone since it was asked is dropped; a failure is asked again no sooner than a minute later.
// Must not: call the API client (only the cache), draw or word anything, derive what the sheet shows (history.ts does), or keep what it read past a change of config.
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import {StaleReply} from '../../core/api.ts';
import type {HistoryPoint} from '../../core/ha.ts';
import {HISTORY_RETRY_MS, type StatisticsCache} from '../../core/statistics-cache.ts';
import type {PanelStore} from '../../core/store.ts';
import type {Range} from '../../ui/ranges.ts';
import {HISTORY_TTL_MS, windowStart} from './history.ts';

/** What it asks of the panel and of the sheet, read at each use: null while no sheet is open. */
export interface MediaHistoryDeps {
  cache: Pick<StatisticsCache, 'history'> | undefined;
  store: Pick<PanelStore, 'generation'>;
  /** The player whose history is shown, and the range. */
  id: string;
  range: Range;
}

/** What a read brought back: the recorded states, the window it began at and the instant it was read. */
export interface MediaHistoryData {
  points: readonly HistoryPoint[];
  start: number;
  at: number;
}

interface Entry {
  data: MediaHistoryData;
  generation: number;
}

interface Request {
  key: string;
  generation: number;
}

interface Failure extends Request {
  at: number;
}

const keyOf = (id: string, range: Range): string => `${id}/${range}`;

export class MediaHistory implements ReactiveController {
  private readonly entries = new Map<string, Entry>();
  private request: Request | null = null;
  private failure: Failure | null = null;

  constructor(
    private readonly host: ReactiveControllerHost,
    private readonly deps: () => MediaHistoryDeps | null,
  ) {
    host.addController(this);
  }

  /** The player's states in the range, as loaded under the config of this generation; null before the load. */
  data(id: string, range: Range, generation: number): MediaHistoryData | null {
    const entry = this.entries.get(keyOf(id, range));
    return entry && entry.generation === generation ? entry.data : null;
  }

  /** The last read of this player and range failed, and nothing has been read since: the sheet says the history is not available. */
  failed(id: string, range: Range, generation: number): boolean {
    return this.failure?.key === keyOf(id, range) && this.failure.generation === generation;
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
    if (!deps?.cache) return;
    const {cache, store, id, range} = deps;
    const {generation} = store;
    const now = Date.now();
    for (const [kept, entry] of this.entries) if (entry.generation !== generation) this.entries.delete(kept);
    const key = keyOf(id, range);
    const entry = this.entries.get(key);
    if (entry && now - entry.data.at < HISTORY_TTL_MS) return;
    const {request, failure} = this;
    if (request?.key === key && request.generation === generation) return;
    if (failure?.key === key && failure.generation === generation && now - failure.at < HISTORY_RETRY_MS) return;
    // asking for another player or range lets go of the one in flight: its reply would be for what is not shown
    const asked: Request = (this.request = {key, generation});
    try {
      const start = windowStart(range, now);
      const replies = await cache.history([id], new Date(start), {minimal: true, attributes: false});
      if (this.request !== asked) return;
      this.entries.set(key, {data: {points: replies[id] ?? [], start, at: now}, generation});
      if (this.failure?.key === key) this.failure = null;
    } catch (error) {
      if (this.request !== asked) return;
      // a reply of a config that is gone is no failure: the next update asks again under the new one
      if (!(error instanceof StaleReply)) {
        console.error('home-panel media history', error);
        this.failure = {...asked, at: now};
      }
    }
    this.request = null;
    this.host.requestUpdate();
  }
}
