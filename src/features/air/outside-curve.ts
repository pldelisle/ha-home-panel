// OutsideCurve: the controller that loads the outside card's curve, the station's US AQI (the AQHI when the house has no station) over the last day, through the panel's statistics cache while the card is on screen.
// Pattern: lazy load (Fowler, PoEAA) as a Lit reactive controller, after Climate's `ClimateHistory` and the kit's `WindowedHistory`: nothing is asked while the page is hidden (ADR 0028), a reading younger than ten minutes is drawn from memory,
// and a reply for a config or a visit that has gone since it was asked is dropped. It asks for what `<hp-air-outdoor>` asks for (the same cache entry, from the top of the hour), so the card and the sheet it opens are one read.
// Must not: call the API client (only the cache), draw or word anything, or retry a failure sooner than a minute.
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import {StaleReply} from '../../core/api.ts';
import {MINUTE_MS} from '../../core/figures.ts';
import {HISTORY_RETRY_MS, type StatisticsCache} from '../../core/statistics-cache.ts';
import type {CurvePoint} from '../../ui/curve-layout.ts';
import {RANGES} from '../../ui/ranges.ts';
import {outdoorSeries, statisticsStart} from './history.ts';

/** How long a reading is drawn from memory before the next update asks again: the ten minutes the legacy sheet kept its statistics. */
const TTL_MS = 10 * MINUTE_MS;

/** What it asks of the card, read at each use: the cache is there once the page connects, and the sensors follow the house. */
export interface OutsideCurveDeps {
  cache: Pick<StatisticsCache, 'statistics'> | undefined;
  /** The config's generation, which a reading belongs to. */
  generation: number;
  /** The station's index sensor and the AQHI's: the curve is the first there is. */
  ids: {aqi: string | null; aqhi: string | null};
}

/** The reading and what it was asked for. */
interface Entry {
  points: CurvePoint[];
  generation: number;
  key: string;
  at: number;
}

export class OutsideCurve implements ReactiveController {
  private entry: Entry | undefined;
  private asked: string | undefined;
  private failure: {key: string; at: number} | undefined;

  constructor(
    private readonly host: ReactiveControllerHost,
    /** Null while the page is not on screen: nothing is asked of a hidden page. */
    private readonly deps: () => OutsideCurveDeps | null,
  ) {
    host.addController(this);
  }

  /** The day's readings as the card draws them; empty before the load, for a house with no sensor and for a config that is no longer the one asked under. */
  get points(): readonly CurvePoint[] {
    const deps = this.deps();
    return this.entry && deps && this.entry.generation === deps.generation ? this.entry.points : [];
  }

  hostConnected(): void {
    void this.refresh();
  }

  hostUpdate(): void {
    void this.refresh();
  }

  /** A reply still on its way is let go: the page is not on screen any more. Coming back asks again if the reading is old. */
  hostDisconnected(): void {
    this.asked = undefined;
  }

  private async refresh(): Promise<void> {
    const deps = this.deps();
    const id = deps?.ids.aqi ?? deps?.ids.aqhi;
    if (!deps?.cache || !id) return;
    // both sensors, in the sheet's order: one request, so the card and the sheet it opens share the cache's entry
    const ids = [deps.ids.aqi, deps.ids.aqhi].filter((one): one is string => !!one);
    const {cache, generation} = deps;
    const now = Date.now();
    const key = `${generation}/${ids.join(',')}`;
    const {entry, failure} = this;
    if (entry && entry.key === key && now - entry.at < TTL_MS) return;
    if (this.asked === key) return;
    if (failure?.key === key && now - failure.at < HISTORY_RETRY_MS) return;
    this.asked = key;
    try {
      const rows = await cache.statistics(ids, RANGES.day.period, statisticsStart(now, 'day'), ['mean']);
      if (this.asked !== key) return;
      // the same reader the sheet's charts use: a point is the mean of its bucket, at the bucket's middle
      const series = outdoorSeries(rows, {aqi: deps.ids.aqi, aqhi: deps.ids.aqhi}, 'day');
      this.entry = {
        points: (deps.ids.aqi ? series.aqi : series.aqhi).map(([t, v]) => ({t, v})),
        generation,
        key,
        at: now,
      };
      this.failure = undefined;
    } catch (error) {
      if (this.asked !== key) return;
      // a reply of a config that is gone is no failure: the next update asks again under the new one
      if (!(error instanceof StaleReply)) {
        console.error('home-panel outdoor air curve', error);
        this.failure = {key, at: now};
      }
    }
    this.asked = undefined;
    this.host.requestUpdate();
  }
}
