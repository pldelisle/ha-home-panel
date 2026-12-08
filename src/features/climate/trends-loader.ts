// ClimateTrends: the controller that loads the five-minute means the Climate list's trends compare with (the rooms' temperature and humidity an hour ago), through the panel's statistics cache while the list is on screen.
// Pattern: composition over the kit's `WindowedHistory` (lazy load, Fowler, PoEAA), as `ClimateNotes` is: this says the one window (`trendWindow`, trends.ts) and keeps the replies with the instant they were asked at; the kit says when to ask
// (only while the host is shown, again once the cache would have let the reply go). The sources come from the host, which reads them from the house's inputs: a room's humidity sensor is the registry's, not the config's.
// Must not: call the API client (only the cache, through the kit), draw or word anything, or compute a trend (the element does, with the reading now, through `roomTrends`).
import type {ReactiveController} from 'lit';
import type {StatisticRow} from '../../core/ha.ts';
import {
  WindowedHistory,
  type Replies,
  type WindowedHistoryDeps,
  type WindowedHistoryHost,
} from '../../ui/controllers/windowed-history.ts';
import {trendWindow, type TrendSources} from './trends.ts';

/** The one window: the rooms' five-minute means over the last hour and a quarter. */
export interface ClimateTrendWindows {
  trend: ReturnType<typeof trendWindow>;
}

/** What a load gives: the means by sensor, and the instant it was asked at, which the hour before is counted from. */
export interface ClimateTrendsData {
  at: number;
  rows: Readonly<Record<string, readonly StatisticRow[]>>;
}

export class ClimateTrends implements ReactiveController {
  private readonly history: WindowedHistory<ClimateTrendWindows, ClimateTrendsData, unknown>;

  constructor(
    host: WindowedHistoryHost,
    deps: () => WindowedHistoryDeps<unknown>,
    sources: () => readonly TrendSources[],
  ) {
    this.history = new WindowedHistory<ClimateTrendWindows, ClimateTrendsData, unknown>(host, deps, {
      windows: (now, _config, _fmt, present) => {
        const window = trendWindow(now, sources());
        return {trend: {...window, ids: window.ids.map(id => (present(id) ? id : null))}};
      },
      derive: (replies: Replies<ClimateTrendWindows>, _config, now) => ({at: now, rows: replies.trend}),
      tag: 'home-panel climate trends',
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

  /** The last load's means and its instant; null before it. */
  get data(): ClimateTrendsData | null {
    return this.history.data;
  }
}
