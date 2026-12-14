// <hp-thread-device>: a Thread device's sheet (spec 56): the two directions of its link as two cards ("Garage door sensor hears Bureau lamp -89 dBm Weak", "Bureau lamp hears Garage door sensor -86 dBm Weak"; a router's weakest peer first, with a picker for the others), the last 24 hours of both
// as two lines (solid and dashed, a legend in words, the rating bands shaded faintly) and the lines that explain it: the parent router, the link quality, the frame errors, the other neighbours, the likely route, when it was read, and, for an admin, the device in Home Assistant.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `threadDevice` and the pure history.ts, on the kit's `<hp-sheet>` (ADR 0021): drawn only while the sheet host has it open, so a closed one holds no chart and asks the recorder for nothing. The statistics come through the shell's one cache
// (`statisticsCacheContext`, ADR 0028, as the Wi-Fi history's do), `<hp-chart>` (ADR 0022) is fetched by the first chart and never by the page, and the sheet lets go of its reply and its chart when it leaves. Back returns to the Thread sheet when the sheet was opened from it (the request's `back`).
// Must not: read an entity but through `inputs.ts` (`networkOf`), call the API client but through the cache, mutate a cached reply, send a command (the tab is read-only), open another sheet but by asking, or rate a link.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {StaleReply} from '../../../core/api.ts';
import type {StatisticRow} from '../../../core/ha.ts';
import type {StatisticsCache} from '../../../core/statistics-cache.ts';
import type {ChartOptions} from '../../../ui/chart-options.ts';
import '../../../ui/chart.ts'; // defines <hp-chart>
import {AppearanceConsumer} from '../../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../../ui/controllers/store-controller.ts';
import {statisticsCacheContext} from '../../../ui/contexts.ts';
import {SheetDismissEvent, SheetRequestEvent} from '../../../ui/events.ts';
import {ico} from '../../../ui/icons.ts';
import {RANGES} from '../../../ui/ranges.ts';
import '../../../ui/sheet.ts'; // defines <hp-sheet>
import {forShadow} from '../../../ui/styles/host.ts';
import {chart, common, inner} from '../../../ui/styles/index.ts';
import linesCss from '../connection-lines.element.css?inline';
import {threadIds} from '../ids.ts';
import {networkOf} from '../inputs.ts';
import {THREAD_DEVICE_SHEET, THREAD_SHEET, threadDeviceOf} from '../sheets.ts';
import {statisticsStart} from '../wifi-history.ts';
import {THREAD_RANGE, hasHistory, threadChartOptions, threadHistory, type ThreadHistory} from './history.ts';
import {threadDevice, type ThreadDeviceView} from './model.ts';
import './signal-bars.ts'; // defines <hp-signal-bars>
import deviceOwn from './thread-device.element.css?inline';

/** What a reply brought back, with what it was asked for and the instant it was asked at (the axis ends there). */
interface Loaded {
  key: string;
  history: ThreadHistory;
  at: number;
}

/** The chart's options, made for one reply in one theme and language. */
interface Built {
  loaded: Loaded;
  base: string;
  options: ChartOptions;
}

export class ThreadDeviceElement extends LitElement {
  static override properties = {
    detail: {attribute: false},
    peer: {state: true},
  };
  /** What the sheet host was asked to show: `{key, back?}`. */
  declare detail: unknown;
  /** The peer a router's sheet shows, chosen in the picker; null is the router's weakest. */
  declare private peer: string | null;

  // The kit's common rules, the inner card and the chart's legend; the connection map's link palette (the chart's two lines); the sheet's own rules in thread-device.element.css.
  static override styles = [common, inner, chart, unsafeCSS(forShadow(linesCss)), unsafeCSS(forShadow(deviceOwn))];

  private readonly storeController = new StoreController(this, {ids: store => threadIds(store)});
  private readonly appearance = new AppearanceConsumer(this);
  // the shell's one cache (ADR 0028), which empties it when the config's generation changes
  private cache: StatisticsCache | undefined;
  private view: ThreadDeviceView | null = null;
  private loaded: Loaded | undefined;
  private built: Built | undefined;
  private failed = false;
  /** What the last request was for, answered, failed or in flight. */
  private asked: string | undefined;

  constructor() {
    super();
    this.detail = undefined;
    this.peer = null;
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

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('detail')) {
      this.peer = null;
      this.loaded = undefined;
      this.built = undefined;
      this.failed = false;
      this.asked = undefined;
    }
    const {key} = threadDeviceOf(this.detail);
    const {store} = this.storeController;
    const inputs = networkOf(store);
    this.view =
      key && inputs
        ? threadDevice(inputs.thread, key, this.peer, {
            t: store.t,
            fmt: store.fmt,
            now: Date.now(),
            isAdmin: store.isAdmin,
          })
        : null;
    this.buildOptions();
  }

  // The options are made again only when a reply, the theme, the language or the lines' names changed: an update for anything else (a reading arriving) leaves the chart the object it was.
  private buildOptions(): void {
    const {loaded, view} = this;
    if (!loaded || !view || !hasHistory(loaded.history)) return;
    const {store} = this.storeController;
    const base = `${this.appearance.value?.theme ?? 'light'}/${store.language}/${view.legend.heard}/${view.legend.heardBy}`;
    if (this.built?.loaded === loaded && this.built.base === base) return;
    const style = getComputedStyle(this);
    const token = (name: string) => style.getPropertyValue(name).trim();
    this.built = {
      loaded,
      base,
      options: threadChartOptions(loaded.history, {
        fmt: store.fmt,
        tokens: {
          heard: token('--l-thread'),
          heardBy: token('--l-wifi'),
          warn: token('--warn'),
          crit: token('--crit'),
          muted: token('--fg3'),
        },
        names: view.legend,
        unit: store.t('network.thread.dbm'),
        now: loaded.at,
      }),
    };
  }

  // The chart once the rows of both sensors are in and have a point each; before, a line that says why not: the history is on its way, it failed, or the link has none to draw yet.
  private chart(view: ThreadDeviceView) {
    // a reply is drawn only for the link it was asked for: another peer picked waits for its own
    const asked = view.signals ? `/${view.signals.heard}/${view.signals.heardBy}` : null;
    const loaded = asked !== null && this.loaded?.key.endsWith(asked) ? this.loaded : undefined;
    const built = loaded && this.built?.loaded === loaded ? this.built : undefined;
    if (built && view.signals) {
      return html`<div class="legend">
          <span><b style="background: var(--l-thread)"></b>${view.legend.heard}</span>
          <span><b class="dash" style="color: var(--l-wifi)"></b>${view.legend.heardBy}</span>
        </div>
        <hp-chart .height=${220} .label=${view.chartTitle} .options=${built.options}></hp-chart>`;
    }
    const {t} = this.storeController.store;
    const note = this.failed
      ? t('network.history.failed')
      : view.signals && !loaded
        ? t('network.history.loading')
        : view.chartEmpty;
    return html`<p class="loading">${note}</p>`;
  }

  protected override render() {
    const {view} = this;
    if (!view) return nothing;
    const {t} = this.storeController.store;
    const {back} = threadDeviceOf(this.detail);
    return html`<hp-sheet
      .open=${true}
      .icon=${'thread'}
      .color=${'var(--m-amber)'}
      .heading=${view.title}
      .closeLabel=${t('network.close')}
      @sheet-close=${this.dismiss}
    >
      ${
        back
          ? html`<button
              slot="icon"
              type="button"
              class="th-back"
              aria-label=${t('network.thread.back')}
              @click=${this.onBack}
            >
              ${ico('back', 20)}
            </button>`
          : nothing
      }
      <div slot="sub">${view.sub}</div>
      ${view.silent ? html`<p class="th-silent" role="status">${view.silent}</p>` : nothing}
      ${
        view.cards.length
          ? html`<div class="th-cards">
              ${view.cards.map(
                card =>
                  html`<section
                    class="th-card"
                    data-dir=${card.id}
                    aria-label=${`${card.label}: ${card.value} ${card.unit}, ${card.word}`}
                  >
                    <h3>${card.label}</h3>
                    <p class="th-value num">${card.value}<small>${card.unit}</small></p>
                    <p class="th-word"><hp-signal-bars .rating=${card.rating}></hp-signal-bars>${card.word}</p>
                  </section>`,
              )}
            </div>`
          : nothing
      }
      ${
        view.peers.length
          ? html`<label class="th-picker"
              ><span>${t('network.thread.peer')}</span>
              <select @change=${this.onPeer}>
                ${view.peers.map(
                  peer => html`<option value=${peer.id} ?selected=${peer.id === view.peer}>${peer.label}</option>`,
                )}
              </select></label
            >`
          : nothing
      }
      <div class="inner th-chart" data-chart>
        <h3>${view.chartTitle}</h3>
        ${this.chart(view)}
      </div>
      <dl class="th-facts">
        ${view.facts.map(
          fact =>
            html`<div data-fact=${fact.id}>
              <dt>${fact.label}</dt>
              <dd class=${fact.high ? 'hi' : ''}>${fact.values.map(value => html`<span>${value}</span>`)}</dd>
            </div>`,
        )}
      </dl>
      ${
        view.haPath
          ? html`<a class="th-ha" href=${view.haPath} target="_top">${view.haLabel}${ico('ext', 16)}</a>`
          : nothing
      }
    </hp-sheet>`;
  }

  // arrow fields, so the template hands the same functions at every render

  private readonly onPeer = (event: Event): void => {
    this.peer = (event.currentTarget as HTMLSelectElement).value;
  };

  // Back: the Thread sheet again, on the arrangement it was left on
  private readonly onBack = (): void => {
    const {back} = threadDeviceOf(this.detail);
    this.dispatchEvent(new SheetRequestEvent(THREAD_SHEET, back));
  };

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the element only says so
  private readonly dismiss = (event: Event): void => {
    event.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(THREAD_DEVICE_SHEET));
  };

  protected override updated(): void {
    const {key} = threadDeviceOf(this.detail);
    // a device the integration no longer reports has nothing to show: the host is asked to close the sheet
    if (key && !this.view && networkOf(this.storeController.store)) {
      this.dispatchEvent(new SheetDismissEvent(THREAD_DEVICE_SHEET));
      return;
    }
    this.loadIfDue();
  }

  // The two sensors' statistics are asked for when the link first shows and when it changes (another peer, another config); a second ask within the cache's time is its hit.
  private loadIfDue(): void {
    const {cache, view} = this;
    if (!cache || !view?.signals) return;
    const {heard, heardBy} = view.signals;
    const key = `${this.storeController.store.generation}/${heard}/${heardBy}`;
    if (this.asked === key) return;
    this.asked = key;
    this.failed = false;
    void this.load(cache, key, heard, heardBy);
  }

  // a reply is stale when the sheet left, or another link or config was asked for meanwhile
  private async load(cache: StatisticsCache, key: string, heard: string, heardBy: string): Promise<void> {
    const at = Date.now();
    try {
      const rows: Readonly<Record<string, readonly StatisticRow[]>> = await cache.statistics(
        [heard, heardBy],
        RANGES[THREAD_RANGE].period,
        statisticsStart(at, THREAD_RANGE),
        ['mean'],
      );
      if (!this.isConnected || this.asked !== key) return;
      this.loaded = {key, history: threadHistory(rows[heard] ?? [], rows[heardBy] ?? []), at};
    } catch (error) {
      if (!this.isConnected || this.asked !== key || error instanceof StaleReply) return;
      console.error('home-panel thread history', error);
      this.failed = true;
    }
    this.requestUpdate();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-thread-device': ThreadDeviceElement;
  }
}

if (!customElements.get('hp-thread-device')) customElements.define('hp-thread-device', ThreadDeviceElement);
