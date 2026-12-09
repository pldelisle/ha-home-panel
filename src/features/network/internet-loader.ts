// InternetHistory: the Internet detail's windows (and the card's sparkline) through the panel's statistics cache, one ask for each range and set of sensors, kept as long as the cache would.
// Pattern: lazy load (Fowler, PoEAA) over the shell's cache (ADR 0028), after the kit's `WindowedHistory` but keyed by range, which that kit's fixed windows are not: the sheet says `ask` at each update and the first ask for a key reads the
// recorder (the means of the response time and the speed in one statistics call, the speed tests' state history in one history call, both with a start the cache keeps stable for the hour, so a reopening within the cache's fifteen minutes
// is its hit); the same key again is nothing, an answer older than the cache keeps is read again while the old one stays drawn, and a failure is asked again no sooner than a minute later. A reply that arrives after `release` or after
// another ask is let go, and a `StaleReply` (a config that has gone) is no failure. The speed tests' history failing is no failure of the charts: the tests read as none.
// Must not: call the API client (only the cache), touch the DOM or Lit, draw or word anything, or keep the replies it derived from.
import {StaleReply} from '../../core/api.ts';
import type {HistoryPoint, StatisticRow} from '../../core/ha.ts';
import {HISTORY_RETRY_MS, STATISTICS_TTL_MS, type StatisticsCache} from '../../core/statistics-cache.ts';
import {RANGES, type Range} from '../../ui/ranges.ts';
import {internetSeries, statisticsStart, type InternetSeries, type InternetSources} from './internet-history.ts';

/** What the loader asks of the cache. */
export type InternetCache = Pick<StatisticsCache, 'statistics' | 'history'>;

/** What an owner asks for: the range, the sensors, and the config's generation (a new one is another config's replies). */
export interface InternetAsk {
  range: Range;
  sources: InternetSources;
  generation: number;
}

/** What a read brought back, with what it was asked for and the instant it was asked at (the axis ends there). */
export interface InternetLoad {
  range: Range;
  sources: InternetSources;
  series: InternetSeries;
  at: number;
}

export type InternetState =
  {status: 'idle'} | {status: 'loading'} | {status: 'failed'} | {status: 'ready'; load: InternetLoad};

type Rows = Readonly<Record<string, readonly StatisticRow[]>>;
type States = Readonly<Record<string, readonly HistoryPoint[]>>;

const keyOf = ({range, sources, generation}: InternetAsk): string =>
  [generation, range, ...Object.values({...sources, plan: ''})].join('/');

export class InternetHistory {
  private key: string | undefined;
  private current: InternetState = {status: 'idle'};
  private failedAt = Number.NEGATIVE_INFINITY;

  /** `changed` is told when a read has landed (an owner asks its element to draw again); `now` is the clock, a test's to drive. */
  constructor(
    private readonly cache: InternetCache,
    private readonly changed: () => void,
    private readonly now: () => number = Date.now,
  ) {}

  /** Where the last ask stands: the load it has, if any, stays while a newer one is read. */
  get state(): InternetState {
    return this.current;
  }

  /** Reads the recorder unless this ask is already answered, fresh or on its way; a failure is not tried again for a minute. */
  ask(request: InternetAsk): void {
    const key = keyOf(request);
    const now = this.now();
    const {current} = this;
    if (this.key === key) {
      if (current.status === 'loading') return;
      if (current.status === 'ready' && now - current.load.at < STATISTICS_TTL_MS) return;
      if (current.status === 'failed' && now - this.failedAt < HISTORY_RETRY_MS) return;
    }
    // other sensors or another range have nothing of the last read to show; the same ask read again keeps what it drew
    if (this.key !== key || current.status !== 'ready') this.current = {status: 'loading'};
    this.key = key;
    void this.read(request, key, now);
  }

  /** A read on its way is let go and the next ask is a new one: the owner left the screen. */
  release(): void {
    this.key = undefined;
    this.current = {status: 'idle'};
  }

  private async read({range, sources}: InternetAsk, key: string, at: number): Promise<void> {
    const start = statisticsStart(at, range);
    const means = [...sources.response, sources.down, sources.up].filter((id): id is string => !!id);
    const tests = [sources.testDown, sources.testUp].filter((id): id is string => !!id);
    try {
      // no sensor, no request: a house without a kind of them has nothing to chart of it
      const [stats, states] = await Promise.all([
        means.length ? this.cache.statistics(means, RANGES[range].period, start, ['mean']) : Promise.resolve<Rows>({}),
        tests.length
          ? this.cache.history(tests, start, {minimal: true, attributes: false}).catch((): States => ({}))
          : Promise.resolve<States>({}),
      ]);
      if (this.key !== key) return;
      this.current = {
        status: 'ready',
        load: {range, sources, series: internetSeries(stats, states, sources, range, start.getTime()), at},
      };
    } catch (error) {
      if (this.key !== key || error instanceof StaleReply) return;
      console.error('home-panel network internet history', error);
      this.failedAt = at;
      this.current = {status: 'failed'};
    }
    this.changed();
  }
}
