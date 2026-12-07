// OutageHistory: what the smart stack's "Internet back" card reads of the past, the spans the Internet scope sensor sat at Problem in the last 24 hours,
// asked of the panel's statistics cache when that sensor's state changes.
// Pattern: lazy load (Fowler, PoEAA) as a Lit reactive controller, keyed by the sensor's last change, not by a time to live as the kit's `WindowedHistory` is:
// the card must appear in the minutes after an outage, so the history is asked again at the change that ended it, and once per change (the start of the window
// moves with the change, so the cache's key does too and a reply never answers a later change). It asks only while the change is recent enough for the card to show
// (the outage ended at or before the scope's last change, and the card lasts half an hour), so a quiet house reads no history at all. The rule over the spans is pure (`internetBack`); the spans are the provider's (`internetOutages`).
// Must not: call the API client (only the cache), draw or word anything, ask on a tick or an attribute change, retry a failure more than once a minute, or keep the points it derived the spans from.
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import {rejectionReason, StaleReply} from '../../core/api.ts';
import {DAY_MS} from '../../core/figures.ts';
import type {HistoryPoint} from '../../core/ha.ts';
import {HISTORY_RETRY_MS, type StatisticsCache} from '../../core/statistics-cache.ts';
import type {PanelStore} from '../../core/store.ts';
import {BACK_SHOWN_MS} from './cards.ts';
import {healthIds, internetOutages, type Outage} from '../../providers/home-health.ts';

/** What it asks of the panel, read at each use: the store is there once the host connects. */
export interface OutageHistoryDeps {
  cache: Pick<StatisticsCache, 'history'>;
  store: Pick<PanelStore, 'generation' | 'config' | 'hass'>;
}

export class OutageHistory implements ReactiveController {
  /** The spans at Problem, in order, as the last load derived them; `[]` before the first reply, and the same array until the next one. */
  outages: readonly Outage[] = [];
  /** What was last asked: the config generation, the sensor and its last change; null before the first ask and after a failure. */
  private asked: string | null = null;
  private failedAt = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly host: ReactiveControllerHost,
    private readonly deps: () => OutageHistoryDeps,
  ) {
    // last: Lit connects a controller added to a connected host at once
    host.addController(this);
  }

  hostConnected(): void {
    this.refresh();
  }

  hostUpdate(): void {
    this.refresh();
  }

  /** A reply still on its way is let go. */
  hostDisconnected(): void {
    this.asked = null;
  }

  private refresh(): void {
    const {cache, store} = this.deps();
    const id = healthIds(store.config).home_health_internet;
    const current = store.hass?.states[id];
    const changed = current?.last_changed;
    if (current === undefined || changed === undefined) return;
    const key = `${store.generation} ${id} ${changed}`;
    const now = Date.now();
    const at = Date.parse(changed);
    if (key === this.asked || Number.isNaN(at) || now - at >= BACK_SHOWN_MS || now - this.failedAt < HISTORY_RETRY_MS)
      return;
    this.asked = key;
    const start = at - DAY_MS;
    cache.history([id], new Date(start), {minimal: true, attributes: false}).then(
      points => {
        // another change (or the host leaving) came meanwhile: its reply is the one that counts
        if (this.asked !== key) return;
        // the recorder may not have written the change that made this ask yet: the state the panel holds is its last point
        const last: HistoryPoint = {state: current.state, lastChanged: at, lastUpdated: at};
        this.outages = internetOutages([...(points[id] ?? []), last], {start, end: Math.max(Date.now(), at + 1)});
        this.host.requestUpdate();
      },
      (error: unknown) => {
        if (this.asked !== key) return;
        this.asked = null;
        // a reply of a config that is gone is no failure: the next update asks again under the new one
        if (error instanceof StaleReply) return;
        console.error('home-panel stack outage history', rejectionReason(error));
        this.failedAt = now;
      },
    );
  }
}
