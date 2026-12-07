// NetworkHistory: the 24-hour strips under the health tiles, read once for the four scope sensors through the panel's statistics cache while the page is on screen, kept ten minutes, and read again when a scope's state changes.
// Pattern: lazy load (Fowler, PoEAA) over the panel's cache (ADR 0028), shared by the four tiles (one for each panel store, `historyFor`, as the Automations page's hub is, ADR 0018): a tile that is on screen says `ensure`, and the first one that finds the strips missing, older than
// ten minutes or read under other states asks the recorder once, for every area together (`history`, minimal, no attributes: the number of each state); the others find the request in flight. A reply for a config that has gone or states that have changed since it was asked
// is let go, a `StaleReply` is no failure, and a failure is asked again no sooner than a minute later. The window starts at the instant of the ask, so a read after a change is a new request to the cache and not its memo of the old one.
// Must not: call the API client (only the cache), draw or word anything, decide what a number of the rules is (`healthStrip` and the provider do), or keep a reply it derived from.
import {StaleReply} from '../../core/api.ts';
import {MINUTE_MS} from '../../core/figures.ts';
import {HISTORY_RETRY_MS, type StatisticsCache} from '../../core/statistics-cache.ts';
import type {PanelStore} from '../../core/store.ts';
import type {ResolvedConfig} from '../../core/config.ts';
import {scopeIds, type HealthInputs, type HealthState, type ScopeKey} from '../../providers/home-health.ts';
import {healthStrip, stripWindow, type StripView} from './history.ts';

/** How long the strips are drawn from memory before the next update asks again: ten minutes, shorter than the cache's own fifteen. */
export const STRIP_TTL_MS = 10 * MINUTE_MS;

/** What a tile that is on screen tells the loader: the scope sensors of the areas the house has, what each reads now (a change asks again), the config's generation and the cache. */
export interface StripAsk {
  ids: Partial<Record<ScopeKey, string>>;
  states: Partial<Record<ScopeKey, HealthState>>;
  generation: number;
  cache: Pick<StatisticsCache, 'history'>;
}

/** A tile, as the loader knows it: it can be told to draw again. */
type Host = {requestUpdate(): void};

type Strips = Partial<Record<ScopeKey, StripView>>;

interface Request {
  generation: number;
  signature: string;
}

interface Entry extends Request {
  at: number;
  strips: Strips;
}

/** The states the strips were read under, one word for each area: a change of any of them is a reason to read again. */
const signatureOf = (ask: StripAsk): string =>
  (Object.keys(ask.ids) as ScopeKey[])
    .sort()
    .map(scope => `${scope}=${ask.states[scope] ?? ''}`)
    .join(',');

export class NetworkHistory {
  private entry: Entry | null = null;
  private request: Request | null = null;
  private failedAt = Number.NEGATIVE_INFINITY;

  private readonly hosts = new Set<Host>();

  /** `now` is the clock, a test's to drive. */
  constructor(private readonly now: () => number = Date.now) {}

  /** A tile is connected: it is told to draw again when the strips arrive, which is how a strip another tile asked for reaches it. */
  join(host: Host): void {
    this.hosts.add(host);
  }

  leave(host: Host): void {
    this.hosts.delete(host);
  }

  /** The strips as read under the config of this generation; none before the first read, or once it is another config's. */
  strips(generation: number): Strips {
    return this.entry?.generation === generation ? this.entry.strips : {};
  }

  /** Reads the strips unless they are fresh for these states, or this read is already on its way; a failure is not tried again for a minute. */
  ensure(ask: StripAsk): void {
    const scopes = Object.keys(ask.ids) as ScopeKey[];
    if (!scopes.length) return;
    const {generation} = ask;
    const signature = signatureOf(ask);
    const now = this.now();
    const {entry, request} = this;
    if (entry?.generation === generation && entry.signature === signature && now - entry.at < STRIP_TTL_MS) return;
    if (request?.generation === generation && request.signature === signature) return;
    if (now - this.failedAt < HISTORY_RETRY_MS) return;
    const asked: Request = (this.request = {generation, signature});
    const ids = scopes.map(scope => ask.ids[scope] as string);
    ask.cache.history(ids, stripWindow(now), {minimal: true, attributes: false}).then(
      reply => {
        // another read began meanwhile (a state changed, or the config): this reply is let go
        if (this.request !== asked) return;
        const strips: Strips = {};
        for (const scope of scopes) strips[scope] = healthStrip(reply[ask.ids[scope] as string] ?? [], now);
        this.entry = {...asked, at: now, strips};
        this.request = null;
        this.hosts.forEach(host => host.requestUpdate());
      },
      error => {
        if (this.request !== asked) return;
        this.request = null;
        // a reply of a config that is gone is no failure: the next update asks again under the new one
        if (error instanceof StaleReply) return;
        console.error('home-panel network history', error);
        this.failedAt = now;
      },
    );
  }
}

/** What a tile asks of the loader at this moment: the scope sensors and the states of the areas the house's rules have, where the config puts the sensors; null for a house with no bridge. */
export function stripAsk(
  health: Pick<HealthInputs, 'scopes'> | null,
  config: Pick<ResolvedConfig, 'entities'>,
  generation: number,
  cache: StripAsk['cache'],
): StripAsk | null {
  if (!health) return null;
  const sensors = scopeIds(config);
  const ids: StripAsk['ids'] = {};
  const states: StripAsk['states'] = {};
  for (const scope of Object.keys(health.scopes) as ScopeKey[]) {
    ids[scope] = sensors[scope];
    states[scope] = health.scopes[scope]?.state;
  }
  return {ids, states, generation, cache};
}

const histories = new WeakMap<PanelStore, NetworkHistory>();

/** The strips of this panel's store: the same loader for every tile. */
export function historyFor(store: PanelStore): NetworkHistory {
  let history = histories.get(store);
  if (!history) histories.set(store, (history = new NetworkHistory()));
  return history;
}
