// KeyMemory: the recorder read behind the Lights key's Back on, which lights were on when the house last went dark (spec 51, ADR 0072).
// Pattern: lazy load (Fowler, PoEAA) as a Lit reactive controller over the panel's statistics cache (ADR 0028), after `LightsHistory`; the rule is `lastLit` (a provider).
// Nothing is asked while a light is on or the config names a fixed set; the first read waits two seconds after the house is seen dark (the recorder writes with a delay),
// an answer younger than ten minutes is kept, a reply for a config that has gone is dropped, and a failure is "no memory", not asked again within a minute.
// Must not: call the API client (only the cache), word or draw anything, or ask while a light is on.
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import {StaleReply} from '../../core/api.ts';
import type {HistoryPoint} from '../../core/ha.ts';
import type {HassEntities} from '../../core/hass.ts';
import {HISTORY_RETRY_MS, type StatisticsCache} from '../../core/statistics-cache.ts';
import type {PanelStore} from '../../core/store.ts';
import {lastLit, type LastLit} from '../../providers/last-lit.ts';
import {LIGHTS_HISTORY_TTL_MS} from './loader.ts';

/** How long after the house is first seen dark the memory is read: the recorder writes a state a moment after it changes. */
export const KEY_MEMORY_DELAY_MS = 2000;

/** What it asks of the panel, read at each use. */
export interface KeyMemoryDeps {
  cache: Pick<StatisticsCache, 'history'> | undefined;
  store: Pick<PanelStore, 'generation' | 'config'>;
  /** The lights of the house's tiles. */
  ids: readonly string[];
  /** Every light is off. */
  dark: boolean;
}

/** One dark stretch: since when the house has been seen dark, and what the recorder said of it (null rows: it could not be read). */
interface Stretch {
  rows: Record<string, readonly HistoryPoint[]> | null;
  answered: boolean;
  readAt: number;
  generation: number;
}

export class KeyMemory implements ReactiveController {
  private stretch: Stretch | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private request: Stretch | null = null;
  private failedAt: number | null = null;

  constructor(
    private readonly host: ReactiveControllerHost,
    private readonly deps: () => KeyMemoryDeps | null,
  ) {
    host.addController(this);
  }

  /**
   * The lights that went dark together, null when there is no memory (the recorder has none, could not be read, or the config uses a fixed set),
   * and `undefined` while the first read of this dark stretch is still on its way.
   */
  value(live: HassEntities, now: number): LastLit | null | undefined {
    const deps = this.deps();
    if (!deps?.dark || deps.store.config.lightsKey.bringBack !== 'last') return null;
    const {stretch} = this;
    if (!stretch?.answered || stretch.generation !== deps.store.generation) return undefined;
    return stretch.rows ? lastLit(stretch.rows, live, deps.ids, now, deps.store.config.lightsKey.rememberMs) : null;
  }

  hostUpdate(): void {
    const deps = this.deps();
    const active =
      !!deps?.cache && deps.dark && deps.ids.length > 0 && deps.store.config.lightsKey.bringBack === 'last';
    if (!deps || !active) {
      // a light is on (or there is nothing to ask): the next dark stretch asks again
      this.stretch = null;
      this.clearTimer();
      return;
    }
    const now = Date.now();
    if (!this.stretch || this.stretch.generation !== deps.store.generation) {
      this.stretch = {rows: null, answered: false, readAt: now, generation: deps.store.generation};
      this.clearTimer();
      this.timer = setTimeout(() => void this.read(), KEY_MEMORY_DELAY_MS);
      return;
    }
    // an answer older than ten minutes is asked for again, the old one drawn meanwhile
    if (this.stretch.answered && now - this.stretch.readAt >= LIGHTS_HISTORY_TTL_MS && !this.timer) void this.read();
  }

  hostDisconnected(): void {
    this.clearTimer();
    this.request = null;
  }

  private clearTimer(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  private async read(): Promise<void> {
    this.timer = undefined;
    const deps = this.deps();
    const stretch = this.stretch;
    if (!deps?.cache || !stretch || !deps.dark || this.request === stretch) return;
    const now = Date.now();
    if (this.failedAt !== null && now - this.failedAt < HISTORY_RETRY_MS) {
      stretch.answered = true;
      this.host.requestUpdate();
      return;
    }
    const {generation} = deps.store;
    this.request = stretch;
    try {
      const start = new Date(now - deps.store.config.lightsKey.rememberMs);
      const rows = await deps.cache.history(deps.ids, start, {minimal: true, attributes: false});
      if (this.request !== stretch || this.stretch !== stretch) return;
      Object.assign(stretch, {rows, answered: true, readAt: now, generation});
      this.failedAt = null;
    } catch (error) {
      if (this.request !== stretch || this.stretch !== stretch) return;
      // a reply of a config that is gone is no failure: the next update asks again under the new one
      if (error instanceof StaleReply) {
        this.stretch = null;
      } else {
        console.error('home-panel lights key memory', error);
        this.failedAt = now;
        Object.assign(stretch, {rows: null, answered: true, readAt: now});
      }
    }
    this.request = null;
    this.host.requestUpdate();
  }
}
