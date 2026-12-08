// SceneLooks: the controller that reads each scene's look from the recorder: its lights' states in the seconds after the scene last ran (spec 51).
// Pattern: lazy load (Fowler, PoEAA) as a Lit reactive controller over the panel's statistics cache (ADR 0028), after `LightsHistory`: one `history` read for each scene that names lights and
// has a time, kept ten minutes and asked again when the scene's time changes; a scene older than the recorder keeps (ten days) is not asked; a failure is no look, not asked again within a minute.
// Must not: call the API client (only the cache), draw or word anything, or keep what it read past a change of config.
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import {StaleReply} from '../../core/api.ts';
import {HISTORY_RETRY_MS, type StatisticsCache} from '../../core/statistics-cache.ts';
import type {PanelStore} from '../../core/store.ts';
import {sceneLook, type Swatch} from './scene-look.ts';

/** How long a read is drawn from memory before the next update asks again. */
export const SCENE_LOOK_TTL_MS = 10 * 60_000;
/** How long after a scene ran its lights' states are read: what they settled to. */
export const SCENE_LOOK_SPAN_MS = 15_000;
/** The recorder's default keep: a scene that ran longer ago has no look to read. */
export const RECORDER_KEEP_MS = 10 * 24 * 3_600_000;

/** A scene the row shows that may have a look: its id, the instant it last ran, and its lights. */
export interface LookAsk {
  id: string;
  at: number;
  lights: readonly string[];
}

export interface SceneLooksDeps {
  cache: Pick<StatisticsCache, 'history'> | undefined;
  store: Pick<PanelStore, 'generation'>;
  scenes: readonly LookAsk[];
}

interface Entry {
  swatches: Swatch[];
  at: number;
  generation: number;
}

const keyOf = (ask: LookAsk): string => `${ask.id}|${ask.at}|${ask.lights.join(',')}`;

export class SceneLooks implements ReactiveController {
  private readonly entries = new Map<string, Entry>();
  private readonly requests = new Map<string, number>();
  private readonly failures = new Map<string, number>();
  private current: Record<string, Swatch[]> = {};

  constructor(
    private readonly host: ReactiveControllerHost,
    private readonly deps: () => SceneLooksDeps | null,
  ) {
    host.addController(this);
  }

  /** The look of each scene that has one, by scene id. */
  looks(): Readonly<Record<string, Swatch[]>> {
    return this.current;
  }

  hostConnected(): void {
    void this.refresh();
  }

  hostUpdate(): void {
    void this.refresh();
  }

  hostDisconnected(): void {
    this.requests.clear();
  }

  private async refresh(): Promise<void> {
    const deps = this.deps();
    if (!deps?.cache) return;
    const {cache, store, scenes} = deps;
    const {generation} = store;
    const now = Date.now();
    const asks = scenes.filter(s => s.lights.length && now - s.at < RECORDER_KEEP_MS && s.at <= now + 60_000);
    for (const [kept, entry] of this.entries) if (entry.generation !== generation) this.entries.delete(kept);
    this.setLooks(asks, generation);
    await Promise.all(
      asks.map(async ask => {
        const key = keyOf(ask);
        const entry = this.entries.get(key);
        if (entry && now - entry.at < SCENE_LOOK_TTL_MS) return;
        if (this.requests.get(key) === generation) return;
        const failed = this.failures.get(key);
        if (failed !== undefined && now - failed < HISTORY_RETRY_MS) return;
        this.requests.set(key, generation);
        try {
          const history = await cache.history([...ask.lights], new Date(ask.at), {
            minimal: false,
            attributes: true,
            end: new Date(ask.at + SCENE_LOOK_SPAN_MS),
          });
          if (this.requests.get(key) !== generation) return;
          this.entries.set(key, {
            swatches: sceneLook(history, ask.lights, ask.at + SCENE_LOOK_SPAN_MS),
            at: now,
            generation,
          });
          this.failures.delete(key);
        } catch (error) {
          if (this.requests.get(key) !== generation) return;
          // a reply of a config that is gone is no failure: the next update asks again under the new one
          if (!(error instanceof StaleReply)) {
            console.error('home-panel scene look', error);
            this.failures.set(key, now);
          }
        }
        this.requests.delete(key);
        this.setLooks(asks, generation);
        this.host.requestUpdate();
      }),
    );
  }

  /** What the tiles draw: the entries of the scenes asked about now, under this config. */
  private setLooks(asks: readonly LookAsk[], generation: number): void {
    const looks: Record<string, Swatch[]> = {};
    for (const ask of asks) {
      const entry = this.entries.get(keyOf(ask));
      if (entry && entry.generation === generation && entry.swatches.length) looks[ask.id] = entry.swatches;
    }
    this.current = looks;
  }
}
