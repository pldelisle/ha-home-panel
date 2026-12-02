// CarTrend: the controller that loads the trend a Car sheet leads with, one entry for each part and range, through the panel's statistics cache while the sheet is open.
// Pattern: lazy load (Fowler, PoEAA) as a Lit reactive controller, after Climate's `ClimateHistory` (an entry and a failure for each thing asked): nothing is asked while no sheet is open (ADR 0028), an entry younger than ten minutes is drawn
// from memory, a reply for a part, a range or a config that has gone since it was asked is dropped, and a failure is asked again no sooner than a minute later. The recorder's statistics are read for the charge, the charger's power and the odometer,
// the state history (with its attributes, for the tires) for the rest; the plan says which (`trend.ts`).
// Must not: call the API client (only the cache), draw or word anything, retry a failure more than once a minute, or keep what it derived from past a change of config.
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import {StaleReply} from '../../core/api.ts';
import {MINUTE_MS} from '../../core/figures.ts';
import {HISTORY_RETRY_MS, type StatisticsCache} from '../../core/statistics-cache.ts';
import type {PanelStore} from '../../core/store.ts';
import type {Range} from '../../ui/ranges.ts';
import {
  deriveTrend,
  trendPlan,
  trendWindow,
  type TrendData,
  type TrendHouse,
  type TrendPart,
  type TrendReplies,
} from './trend.ts';

/** How long an entry is drawn from memory before the next update asks again: ten minutes, shorter than the cache's own fifteen, which only bounds how long a read answers a repeated request. */
export const TREND_TTL_MS = 10 * MINUTE_MS;

/** What it asks of the panel and of the sheet, read at each use. */
export interface CarTrendDeps {
  cache: Pick<StatisticsCache, 'statistics' | 'history'> | undefined;
  store: Pick<PanelStore, 'generation' | 'config'>;
  house: TrendHouse;
  part: TrendPart;
  range: Range;
}

/** The request in flight, and the failure last seen: the part, the range and the generation. */
interface Request {
  id: string;
  generation: number;
}

interface Entry {
  data: TrendData;
  generation: number;
}

interface Failure extends Request {
  at: number;
}

const idOf = (part: TrendPart, range: Range): string => `${part}/${range}`;

export class CarTrend implements ReactiveController {
  private readonly entries = new Map<string, Entry>();
  private request: Request | null = null;
  private failure: Failure | null = null;

  constructor(
    private readonly host: ReactiveControllerHost,
    /** Null while no sheet is open: nothing is asked of a hidden pane. */
    private readonly deps: () => CarTrendDeps | null,
  ) {
    host.addController(this);
  }

  /** The part's trend over the range, as loaded under the config of this generation; null before the load, or once it is another config's. */
  data(part: TrendPart, range: Range, generation: number): TrendData | null {
    const entry = this.entries.get(idOf(part, range));
    return entry && entry.generation === generation ? entry.data : null;
  }

  /** The last read of the part and range failed, and nothing has been read since: the sheet says the history is not available. */
  failed(part: TrendPart, range: Range, generation: number): boolean {
    return this.failure?.id === idOf(part, range) && this.failure.generation === generation;
  }

  hostConnected(): void {
    void this.refresh();
  }

  hostUpdate(): void {
    void this.refresh();
  }

  /** A reply still on its way is let go: the sheet is not on screen any more. Opening it again asks again if the entry is old. */
  hostDisconnected(): void {
    this.request = null;
  }

  private async refresh(): Promise<void> {
    const deps = this.deps();
    if (!deps?.cache) return;
    const {cache, store, house, part, range} = deps;
    const {generation} = store;
    const now = Date.now();
    for (const [kept, {generation: derivedUnder}] of this.entries)
      if (derivedUnder !== generation) this.entries.delete(kept);
    const id = idOf(part, range);
    const entry = this.entries.get(id);
    if (entry && entry.generation === generation && now - entry.data.at < TREND_TTL_MS) return;
    const {request, failure} = this;
    if (request?.id === id && request.generation === generation) return;
    if (failure?.id === id && failure.generation === generation && now - failure.at < HISTORY_RETRY_MS) return;
    const plan = trendPlan(part, house);
    // a house with nothing to read has no trend: an entry with no line, so the sheet says there is no history
    if (!plan) {
      this.entries.set(id, {data: {at: now, range, kind: 'percent', lines: []}, generation});
      this.host.requestUpdate();
      return;
    }
    const asked: Request = (this.request = {id, generation});
    try {
      const {start, period, types} = trendWindow(range, now);
      const replies: TrendReplies =
        plan.read === 'statistics'
          ? {statistics: await cache.statistics(plan.ids, period, start, types)}
          : {
              history: await cache.history(plan.ids, start, {
                minimal: plan.kind !== 'psi',
                attributes: plan.kind === 'psi',
              }),
            };
      // the sheet left, or another part, range or config was asked for meanwhile: this reply is let go
      if (this.request !== asked) return;
      this.entries.set(id, {data: deriveTrend(plan, replies, range, now), generation});
      if (this.failure?.id === id) this.failure = null;
    } catch (error) {
      if (this.request !== asked) return;
      // a reply of a config that is gone is no failure: the next update asks again under the new one
      if (!(error instanceof StaleReply)) {
        console.error('home-panel car trend', error);
        this.failure = {...asked, at: now};
      }
    }
    this.request = null;
    this.host.requestUpdate();
  }
}
