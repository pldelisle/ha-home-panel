// <hp-car-pane>: the sheets of the Car dashboard (spec 44), the only thing of the old pane that stays: the detail a tile or card of the page opens (the car's quick actions first where the part has them, so a phone reaches them without scrolling, then the part's trend, its other controls and what the old detail showed inline) and the charging
// history (the 30 days' chart, the sessions and the last plug-in). The page itself is the shell's: a header bar and the page grid of `<hp-car-item>`s; a tile asks for a sheet and this element, which the descriptor's `dashboard.sheets` draws after
// the grid, answers (ADR 0021). It keeps the part the sheet was asked for (`{sel}`: the car when it was asked with nothing, as Home's tile and the live pill ask), the range of its trend and of its history, the sessions table's length and Ford's photo failing.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over a view model: `carModel` runs in `willUpdate` and the template places what it returns; a store controller on `carIds` (ADR 0012), paused while no sheet is open, `CarHistory`, which loads
// the Car's two windows then (ADR 0028), and `CarTrend`, which loads the part's trend for the range chosen. The controls are the old blocks, each over the pane's inputs (`<hp-car-actions>`, `<hp-charger-controls>`, `<hp-car-departure>`).
// Must not: draw the page or a tile (the shell and `<hp-car-item>` do), read an entity itself (`readCarFeature` does), hold a string the household reads, call the API (the controllers ask the cache), send a command (the controls do), or open a sheet (a tile asks).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues, type TemplateResult} from 'lit';
import './car-actions.ts'; // defines <hp-car-actions>
import './car-departure.ts'; // defines <hp-car-departure>
import './car-ford.ts'; // defines <hp-car-ford>
import './car-history-sheet.ts'; // defines <hp-car-history-sheet>
import './car-map.ts'; // defines <hp-car-map>
import './car-status.ts'; // defines <hp-car-status>
import './car-summary.ts'; // defines <hp-car-summary>
import './car-trend.ts'; // defines <hp-car-trend>
import paneOwn from './car-pane.element.css?inline';
import './charger-controls.ts'; // defines <hp-charger-controls>
import {partOf, type CarPart} from './dashboard.ts';
import {carIds} from './ids.ts';
import {readCarFeature, type CarFeatureInputs} from './inputs.ts';
import {CarHistory, type CarHistoryHost} from './loader.ts';
import {carModel, isHistoryWindow, whereOf, type CarDetail, type CarViewModel, type HistoryWindow} from './model.ts';
import {DETAIL_SHEET, HISTORY_SHEET} from './sheets.ts';
import type {TrendPart} from './trend.ts';
import {CarTrend} from './trend-loader.ts';
import type {CarRef} from '../../providers/fordpass.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {statisticsCacheContext} from '../../ui/contexts.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import '../../ui/range-tabs.ts'; // defines <hp-range-tabs>
import type {RangeChangeDetail, RangeTab} from '../../ui/range-tabs.ts';
import {RANGES, type Range} from '../../ui/ranges.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import '../../ui/ask-about.ts'; // defines <hp-ask-about>
import {common, inner} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

/** The range a sheet's trend opens on. */
const DEFAULT_RANGE: Range = 'day';
/** The parts whose sheet leads with the car's quick actions: the car itself and the tiles of the lock, the charging switch and this charge. */
const ACTION_PARTS: ReadonlySet<TrendPart> = new Set<TrendPart>(['hero', 'lock', 'charging', 'session']);
// the parts whose sheet has no history: the departure sheet is the list of times to set, as Ford's app has it, not a chart of the switch (owner, 2026-12-08)
const NO_TREND: ReadonlySet<TrendPart> = new Set<TrendPart>(['departure']);

/** The sheets' range tabs, worded by `t`. */
const rangeTabs = (t: Translate): RangeTab[] =>
  (Object.keys(RANGES) as Range[]).map(range => ({range, label: t(RANGES[range].tabKey)}));

/** The part a sheet was asked to show: the tile's (`{sel}`), or the car when it was asked with nothing (Home's tile, the live pill). The charging history is its own sheet, so it is not a part of this one; the map is the car's. */
function partOfDetail(detail: unknown): TrendPart {
  const sel = typeof detail === 'object' && detail !== null && 'sel' in detail ? detail.sel : undefined;
  const part = typeof sel === 'string' ? partOf(`car:${sel}`) : undefined;
  return part === undefined || part === 'history' || part === 'map' ? 'hero' : part;
}

export class CarPane extends LitElement {
  static override properties = {
    detailOpen: {type: Boolean},
    detail: {attribute: false},
    historyOpen: {type: Boolean},
  };
  /** Bound by the registry's template to the sheet host's `isOpen('car.detail')`: the detail's sheet is on screen, over this tab or another. */
  declare detailOpen: boolean;
  /** What the open detail sheet was asked to show (`{sel}`: the tile's part), or undefined when it was asked with nothing. */
  declare detail: unknown;
  /** Bound by the registry's template to the sheet host's `isOpen('car.history')`: the charging history's sheet is on screen. */
  declare historyOpen: boolean;

  // The element's own rules, its `:host` and the blocks' room in the sheet, are in car-pane.element.css.
  static override styles = [common, inner, unsafeCSS(forShadow(paneOwn))];

  /** The sheet open reads the car and the history: the element is not a pane, so it is shown whenever a sheet is. */
  get active(): boolean {
    return this.shown;
  }

  // the car's entities, found at the first reading and kept: the subscription names them, and a house with no car reads only the charger's
  private ref: CarRef | null = null;
  private readonly storeController = new StoreController(this, {ids: store => carIds(store, this.ref)});
  private readonly appearance = new AppearanceConsumer(this);
  private cache: StatisticsCache | undefined;
  private readonly history: CarHistory;
  private readonly trends: CarTrend;
  private view: CarViewModel | undefined;
  // what the controls are drawn from: the same reading the view was made of
  private inputs: CarFeatureInputs | undefined;
  /** What the detail sheet shows, kept while it is open: the car until a tile says another. */
  private shownPart: TrendPart = 'hero';
  // the range of the detail's trend, which its tabs set; kept when the sheet closes
  private range: Range = DEFAULT_RANGE;
  // the sessions' table shows every session and not the latest ten: the toggle's state, which the model's rows follow
  private allSessions = false;
  // what the history sheet's sessions cover, which its tabs set: the last 30 days until the household chooses the year, and kept when the sheet closes
  private historyWindow: HistoryWindow = 'month';
  // Ford's photo did not load: the drawn car stands in for it until the page goes (the legacy panel's `imgFail`, per session), so a broken photo is asked for once
  private imageFailed = false;

  constructor() {
    super();
    this.detailOpen = false;
    this.detail = undefined;
    this.historyOpen = false;
    // the panel's one cache is the shell's (ADR 0028): a window another element asked for is read once; the consumer is made before the controllers, so the cache is there when a controller's first update asks
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
    // The charging history is wanted while its sheet is open: the sessions and the 30 days' bars are drawn from it.
    const drawing = (): boolean => this.historyOpen;
    const settled = (): Promise<boolean> => this.updateComplete;
    const host: CarHistoryHost = {
      addController: controller => this.addController(controller),
      removeController: controller => this.removeController(controller),
      requestUpdate: () => this.requestUpdate(),
      get updateComplete() {
        return settled();
      },
      get active() {
        return drawing();
      },
    };
    this.history = new CarHistory(host, () => {
      const {store} = this.storeController;
      if (!this.cache) throw new Error('CarPane: the cache arrives when the pane connects.');
      return {cache: this.cache, store, fmt: store.fmt};
    });
    this.trends = new CarTrend(this, () => {
      if (!this.detailOpen) return null;
      const {store} = this.storeController;
      return {
        cache: this.cache,
        store,
        house: {ref: this.ref, entities: store.config.entities},
        part: this.shownPart,
        range: this.range,
      };
    });
  }

  // some sheet of the element is on screen: the detail's or the history's
  private get shown(): boolean {
    return this.detailOpen || this.historyOpen;
  }

  // The pause and the resume sit in willUpdate: a resume asks for an update, and one asked for here is this one.
  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('detailOpen') || changed.has('historyOpen')) {
      if (this.shown) this.storeController.resume();
      else this.storeController.pause();
    }
    // a sheet opens on what it was asked for: a tile's part, or the car from Home's tile and the live pill
    if (changed.has('detailOpen') && this.detailOpen) this.shownPart = partOfDetail(this.detail);
    if (!this.shown) return;
    const {store} = this.storeController;
    const {hass} = store;
    if (!hass) return;
    const inputs = readCarFeature(hass.states, store.config, store.names);
    this.inputs = inputs;
    this.ref = inputs.ref;
    this.view = carModel(inputs, this.history.data, {
      t: store.t,
      fmt: store.fmt,
      allSessions: this.allSessions,
      historyWindow: this.historyWindow,
      historyError: this.history.error,
    });
  }

  protected override render() {
    const view = this.view;
    if (!view) return nothing;
    return html`${this.renderDetail(view)}${this.renderHistory(view)}`;
  }

  // the name the sheet takes: the car's for the car, the tile's for the others
  private headingOf(part: CarPart, detail: CarDetail): string {
    const {t} = this.storeController.store;
    switch (part) {
      case 'charger':
        return t('car.item.charger');
      case 'lock':
        return t('car.item.lock');
      case 'charging':
        return t('car.item.charging');
      case 'tires':
        return t('car.item.tires');
      case 'departure':
        return t('car.departure.title');
      case 'odometer':
        return t('car.odometer');
      default:
        return detail.title;
    }
  }

  // The detail in a sheet: the part's trend first, as a chart, then what the part controls or says; it exists only while open, so a closed sheet holds no chart.
  private renderDetail(view: CarViewModel) {
    const {detail} = view;
    const {t} = this.storeController.store;
    const part = this.shownPart;
    return html`<hp-sheet
      class="detail"
      .open=${this.detailOpen}
      .icon=${'car'}
      .color=${'var(--c-ev)'}
      .heading=${detail ? this.headingOf(part, detail) : t('car.title')}
      .closeLabel=${t('car.close')}
      @sheet-close=${this.dismissDetail}
    >
      ${
        this.detailOpen && detail
          ? html`<div slot="sub">${detail.sub}</div>
              ${
                NO_TREND.has(part)
                  ? nothing
                  : html`<hp-range-tabs
                      slot="tabs"
                      .ranges=${rangeTabs(t)}
                      .value=${this.range}
                      @range-change=${this.onRange}
                    ></hp-range-tabs>`
              }
              <div class="blocks">
                ${this.renderActions(part)}${NO_TREND.has(part) ? nothing : this.renderTrend(part)}${this.renderBlocks(
                  part,
                  view,
                  detail,
                )}
              </div>`
          : nothing
      }
    </hp-sheet>`;
  }

  // the car's quick actions (Unlock, Start, Pause charging, Honk & flash) lead the sheets of the parts they belong to, above the history, so a phone reaches them without scrolling (owner, 2026-12-03)
  private renderActions(part: TrendPart) {
    return ACTION_PARTS.has(part) ? html`<hp-car-actions .inputs=${this.inputs}></hp-car-actions>` : nothing;
  }

  // the part's history over the range the tabs chose: the first region of the sheet, after the actions where the part has them
  private renderTrend(part: TrendPart) {
    const {store} = this.storeController;
    const {t} = store;
    return html`<hp-car-trend
      .data=${this.trends.data(part, this.range, store.generation)}
      .failed=${this.trends.failed(part, this.range, store.generation)}
      .heading=${this.trendHeading(part)}
      .caption=${t(RANGES[this.range].labelKey)}
    ></hp-car-trend>`;
  }

  // the trend's heading: what the part's history is of
  private trendHeading(part: TrendPart): string {
    const {t} = this.storeController.store;
    switch (part) {
      case 'hero':
        return t('car.battery.title');
      case 'charger':
        return t('car.charger.currentLabel');
      case 'lock':
        return t('car.item.lock');
      case 'charging':
      case 'session':
        return t('car.trend.power');
      case 'numbers':
        return t('car.odometer');
      case 'tires':
        return t('car.item.tires');
      case 'departure':
        return t('car.comfort.departure');
      case 'odometer':
        return t('car.odometer');
    }
  }

  // what follows the trend: the controls and the read-only blocks the old detail drew inline, each under the tile it belongs to
  private renderBlocks(part: TrendPart, {error}: CarViewModel, detail: CarDetail): TemplateResult | typeof nothing {
    switch (part) {
      case 'hero':
        return html`<hp-car-summary
            .view=${detail.summary}
            .imageFailed=${this.imageFailed}
            @car-image-failed=${this.onImageFailed}
          ></hp-car-summary
          >${this.renderLocation()}${detail.ford ? html`<hp-car-ford .view=${detail.ford}></hp-car-ford>` : nothing}`;
      case 'charger':
        return html`<hp-charger-controls .inputs=${this.inputs}></hp-charger-controls>`;
      case 'lock':
      case 'charging':
      case 'session':
        return nothing;
      case 'tires':
        return html`<hp-car-status .view=${detail.status} .only=${'tires'}></hp-car-status>`;
      case 'departure':
        return html`<div class="inner rows"><hp-car-departure .inputs=${this.inputs}></hp-car-departure></div>`;
      case 'odometer':
      case 'numbers':
        return html`<hp-car-status .view=${detail.status} .only=${'rows'}></hp-car-status
          >${error ? html`<p class="hline">${error}</p>` : nothing}`;
    }
  }

  // where the car is parked, on the frontend's map (the house's zone with it), which a finger can move; none while the tracker gives no coordinates
  private renderLocation() {
    const {store} = this.storeController;
    const {t} = store;
    const car = this.inputs?.car;
    if (!car?.position || !this.ref) return nothing;
    const where = whereOf(car, t);
    return html`<div class="inner location">
      <h3>${t('car.item.map')}</h3>
      ${where ? html`<p class="where">${where}</p>` : nothing}
      <hp-car-map
        .hass=${store.hass}
        .trackerId=${this.ref.id('device_tracker', 'tracker')}
        .dark=${this.appearance.value?.theme === 'dark'}
        .interactive=${true}
        .failed=${t('car.map.unavailable')}
        .label=${t('car.map.label')}
      ></hp-car-map>
    </div>`;
  }

  // the charging history's sheet, over the screen on both shapes; what it holds exists only while it is open, so a closed sheet holds no chart
  private renderHistory({detail, error}: CarViewModel) {
    if (!detail) return nothing;
    const {history} = detail;
    return html`<hp-sheet
      class="history"
      .open=${this.historyOpen}
      .icon=${'cal'}
      .color=${'var(--c-ev)'}
      .heading=${history.title}
      .closeLabel=${history.done}
      @sheet-close=${this.dismissHistory}
    >
      ${
        this.historyOpen
          ? html`<hp-range-tabs
                slot="tabs"
                class="beside-ask"
                .ranges=${history.windows}
                .value=${this.historyWindow}
                @range-change=${this.onHistoryWindow}
              ></hp-range-tabs
              >${
                history.askEntity
                  ? html`<hp-ask-about
                      slot="tabs"
                      .entity=${history.askEntity}
                      .name=${history.title}
                      .kind=${'meter'}
                      .range=${this.historyWindow}
                    ></hp-ask-about>`
                  : nothing
              }<hp-car-history-sheet
                .view=${history}
                .sessions=${detail.sessions}
                .last=${detail.last}
                .error=${error}
                @sessions-toggle=${this.onSessionsToggle}
              ></hp-car-history-sheet>`
          : nothing
      }
    </hp-sheet>`;
  }

  // arrow fields, so the template hands the same functions at every render
  private readonly onSessionsToggle = (e: Event): void => {
    e.stopPropagation();
    this.allSessions = !this.allSessions;
    this.requestUpdate();
  };

  // a tab of the detail's trend: the range its chart covers, which the sheet keeps for the panel's life
  private readonly onRange = (e: CustomEvent<RangeChangeDetail>): void => {
    e.stopPropagation();
    this.range = e.detail.range;
    this.requestUpdate();
  };

  // a tab of the history sheet: the window the sessions cover; one that is not a window of the model's is no choice
  private readonly onHistoryWindow = (e: CustomEvent<RangeChangeDetail<string>>): void => {
    e.stopPropagation();
    const {range} = e.detail;
    if (!isHistoryWindow(range)) return;
    this.historyWindow = range;
    this.requestUpdate();
  };

  // a photo failed, wherever it drew: the pane keeps it and tells the others
  private readonly onImageFailed = (e: Event): void => {
    e.stopPropagation();
    this.imageFailed = true;
    this.requestUpdate();
  };

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the pane only says so
  private readonly dismissDetail = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(DETAIL_SHEET));
  };

  private readonly dismissHistory = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(HISTORY_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-car-pane': CarPane;
  }
}

if (!customElements.get('hp-car-pane')) customElements.define('hp-car-pane', CarPane);
