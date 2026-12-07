// <hp-network-tile-history>: a Wi-Fi network's history, a sheet: the range tabs (a day, a week, a month, a year), a chart of how many devices were on the network and the fewest, the average and the most of the range.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the pure wifi-history.ts: `tileHistory`, `wifiChartOptions` and `historyText` make what it places; the statistics come through the shell's one statistics cache (ADR 0028, a
// `statisticsCacheContext` consumer, read-through, as Car's items are) and the chart through <hp-chart> (ADR 0022). After Weather's `<hp-weather-history>` and Air's `<hp-air-history>`.
// It exists only while the sheet is open (the descriptor draws it while the sheet host has it open), so it loads while connected and lets go on disconnect: a reply on its way is dropped, the chart goes. Each opening starts at the day.
// Must not: read an entity but through `inputs.ts` (`networkOf`: the network's name and its count now), call the API client but through the cache, mutate a cached reply, send a command (the tab is read-only), or open a sheet (the tile asks).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {StaleReply} from '../../core/api.ts';
import type {StatisticRow} from '../../core/ha.ts';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import {emptyChartText} from '../../ui/chart-notice.ts';
import type {ChartOptions} from '../../ui/chart-options.ts';
import '../../ui/chart.ts'; // defines <hp-chart>
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {statisticsCacheContext} from '../../ui/contexts.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import '../../ui/range-tabs.ts'; // defines <hp-range-tabs>
import type {RangeChangeDetail} from '../../ui/range-tabs.ts';
import {RANGES, type Range} from '../../ui/ranges.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {forShadow} from '../../ui/styles/host.ts';
import {chart, common, inner, tiles} from '../../ui/styles/index.ts';
import {tileIds} from './ids.ts';
import {networkOf} from './inputs.ts';
import {TILE_SHEET} from './sheets.ts';
import historyOwn from './tile-history.element.css?inline';
import {
  DEFAULT_RANGE,
  historyText,
  rangeTabs,
  statisticsStart,
  tileHistory,
  wifiChartOptions,
  type WifiHistory,
} from './wifi-history.ts';

/** What a reply brought back, with what it was asked for and the instant it was asked at (the axis ends there). */
interface Loaded {
  /** `generation/range/network`: what the rows are for. */
  key: string;
  range: Range;
  history: WifiHistory;
  at: number;
}

/** The chart's options, made for one reply in one theme and language, so an update for anything else draws nothing again. */
interface Built {
  loaded: Loaded;
  base: string;
  options: ChartOptions;
}

export class NetworkTileHistoryElement extends LitElement {
  static override properties = {
    sel: {},
    range: {state: true},
  };
  /** Bound by the descriptor to the Wi-Fi network's entity id (its device count) the sheet host has open. */
  declare sel: string | undefined;
  /** The range chosen; each opening starts at the day. */
  declare private range: Range;

  // The element's own rules, its `:host` with no box and the figures under the chart, are in tile-history.element.css.
  static override styles = [common, inner, chart, tiles, unsafeCSS(forShadow(historyOwn))];

  private readonly storeController = new StoreController(this, {ids: () => tileIds(this.sel)});
  private readonly appearance = new AppearanceConsumer(this);
  // the shell's one cache (ADR 0028), which empties it when the config's generation changes
  private cache: StatisticsCache | undefined;

  private loaded: Loaded | undefined;
  private built: Built | undefined;
  private failed = false;
  /** What the last request was for, answered, failed or in flight. */
  private asked: string | undefined;

  constructor() {
    super();
    this.sel = undefined;
    this.range = DEFAULT_RANGE;
    // the consumer is made before the first update asks for the rows
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // a reply on its way finds the sheet gone and is dropped; the chart goes with its element
    this.asked = undefined;
  }

  // The options are made again only when a reply, the theme or the language changed: an update for anything else (a device joining the network)
  // leaves the chart the object it was, so <hp-chart> is not asked to draw the same lines again.
  protected override willUpdate(changed: PropertyValues<this>): void {
    // another network is a new opening
    if (changed.has('sel') && changed.get('sel') !== undefined) {
      this.loaded = undefined;
      this.built = undefined;
      this.failed = false;
      this.asked = undefined;
    }
    const {loaded} = this;
    if (!loaded) return;
    const {store} = this.storeController;
    const base = `${this.appearance.value?.theme ?? 'light'}/${store.language}`;
    if (this.built?.loaded === loaded && this.built.base === base) return;
    const style = getComputedStyle(this);
    const token = (name: string) => style.getPropertyValue(name).trim();
    this.built = {
      loaded,
      base,
      options: wifiChartOptions(loaded.history, loaded.range, {
        fmt: store.fmt,
        t: store.t,
        tokens: {line: token('--m-teal'), muted: token('--fg3')},
        now: loaded.at,
      }),
    };
  }

  // the network as the model's inputs have it: its name and the devices on it now; undefined for one Home Assistant no longer lists
  private network() {
    const inputs = networkOf(this.storeController.store);
    return this.sel ? inputs?.unifi?.wlans.find(wlan => wlan.id === this.sel) : undefined;
  }

  protected override render() {
    const network = this.network();
    if (!this.sel || !network) return nothing;
    const {t, fmt} = this.storeController.store;
    const title = historyText(network.name, this.range, t);
    const stats = this.failed ? null : (this.loaded?.history.stats ?? null);
    return html`<hp-sheet
      .open=${true}
      .icon=${'wifi'}
      .color=${'var(--m-teal)'}
      .heading=${network.name}
      .closeLabel=${t('network.close')}
      @sheet-close=${this.dismiss}
    >
      <div slot="sub">
        ${network.clients === null ? t('network.wifi.sub') : t('network.history.now', {n: network.clients})}
      </div>
      <hp-range-tabs
        slot="tabs"
        .ranges=${rangeTabs(t)}
        .value=${this.range}
        @range-change=${this.onRange}
      ></hp-range-tabs>
      <div class="inner">
        <h3>${title}</h3>
        ${this.renderBody(title)}
      </div>
      ${
        stats
          ? html`<div class="inner over">
              <h3>${t('network.history.period')}</h3>
              <div class="tiles">
                ${(['low', 'mean', 'high'] as const).map(
                  key =>
                    html`<div class="tile" data-stat=${key}>
                      <div class="k">${t(`network.history.${key}`)}</div>
                      <div class="v num">${fmt.number(stats[key], key === 'mean' ? 1 : 0)}</div>
                    </div>`,
                )}
              </div>
            </div>`
          : nothing
      }
    </hp-sheet>`;
  }

  // the chart, or the line that says why there is none: the failure, the wait, no points at all
  private renderBody(label: string) {
    const {t} = this.storeController.store;
    if (this.failed) return html`<p>${t('network.history.failed')}</p>`;
    const {built} = this;
    if (!built) return html`<p class="loading">${t('network.history.loading')}</p>`;
    if (!built.loaded.history.points.length) return html`<p class="loading">${emptyChartText(t)}</p>`;
    return html`<hp-chart .height=${280} .label=${label} .options=${built.options}></hp-chart>`;
  }

  // arrow fields, so the template hands the same functions at every render

  private readonly onRange = (event: CustomEvent<RangeChangeDetail>): void => {
    this.range = event.detail.range;
    // a range that failed is asked again when it is chosen again
    this.failed = false;
  };

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the element only says so
  private readonly dismiss = (event: Event): void => {
    event.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(TILE_SHEET));
  };

  protected override updated(): void {
    // a network Home Assistant no longer lists has no history to show: the host is asked to close the sheet
    if (this.sel && !this.network() && networkOf(this.storeController.store)) {
      this.dispatchEvent(new SheetDismissEvent(TILE_SHEET));
      return;
    }
    this.loadIfDue();
  }

  // The statistics are asked for when the sheet first shows and for each range chosen; a second ask of a range seen before, within the cache's time, is the cache's hit (the hour's top is the start, so the call is the same).
  private loadIfDue(): void {
    const {cache, sel, range} = this;
    if (!cache || !sel || !this.network()) return;
    const key = `${this.storeController.store.generation}/${range}/${sel}`;
    if (this.asked === key) return;
    this.asked = key;
    this.failed = false;
    void this.load(cache, key, sel, range);
  }

  // a reply is stale when the sheet left, or another range, network or config was asked for meanwhile
  private async load(cache: StatisticsCache, key: string, id: string, range: Range): Promise<void> {
    const at = Date.now();
    try {
      const rows: Readonly<Record<string, readonly StatisticRow[]>> = await cache.statistics(
        [id],
        RANGES[range].period,
        statisticsStart(at, range),
        ['mean', 'min', 'max'],
      );
      if (!this.isConnected || this.asked !== key) return;
      this.loaded = {key, range, history: tileHistory(rows[id] ?? [], range), at};
    } catch (error) {
      if (!this.isConnected || this.asked !== key || error instanceof StaleReply) return;
      console.error('home-panel network history', error);
      this.failed = true;
    }
    this.requestUpdate();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-network-tile-history': NetworkTileHistoryElement;
  }
}

if (!customElements.get('hp-network-tile-history'))
  customElements.define('hp-network-tile-history', NetworkTileHistoryElement);
