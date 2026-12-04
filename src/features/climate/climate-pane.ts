// <hp-climate-pane>: the sheets of the Climate dashboard (spec 44), the only thing of the old pane that stays: a room's, the heat pump's or the house's detail (the head, the gauge or the dial, the controls, the tiles and the chart)
// and the history (the chart first, then the heatmap and, for the house, the card that sets every room's controls). The page itself is the shell's: a header bar and the page grid of `<hp-climate-item>`s; a tile or a card asks for a sheet and this
// element, which the descriptor's `dashboard.sheets` draws after the grid, answers (ADR 0021). It keeps the selection the sheet was asked for; the range is the bar's (`dashboardRangeContext`), which the sheet's own tabs choose too.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over a view model: `climateModel` runs in `willUpdate` and the template places what it returns; a store controller on `climateIds` (ADR 0012), paused while no sheet is open,
// and `ClimateHistory`, which loads the range shown (ADR 0028), and `ClimateNotes`, the room's anomaly note (spec 37) while the detail is open. The held values the model reads are the panel's overlay (ADR 0023); the heater pictures the house chose are read and an admin's choice saved through `SystemDataController`.
// Must not: draw the page or a tile (the shell and `<hp-climate-item>` do), read an entity itself (`readClimate` does), hold a string the household reads, call the API but through its controllers (the history controller asks the cache),
// send a command (the detail's controls do), open a sheet (a tile asks), or hold the range (the dashboard pane does).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues, type TemplateResult} from 'lit';
import {ClimateCharts, type ClimateOptions} from './charts.ts';
import './climate-detail.ts'; // defines <hp-climate-detail>
import {chartPlace, legendItems} from './chart-place.ts';
import {detailIcon} from './climate-detail.ts';
import type {SelectDetail} from './select-detail.ts';
import paneOwn from './climate-pane.element.css?inline';
import './climate-controls.ts'; // defines <hp-climate-controls>
import './heatmap-legend.ts'; // defines <hp-heat-legend>
import {climateIds} from './ids.ts';
import {readClimate} from './inputs.ts';
import {ClimateHistory} from './loader.ts';
import {ClimateNotes} from './notes-loader.ts';
import type {ClimateHistoryData} from './history.ts';
import {climateModel, type ClimateSelection, type ClimateViewModel, type HeatmapBlock} from './model.ts';
import {DETAIL_SHEET, HISTORY_SHEET} from './sheets.ts';
import {rejectionReason, type PanelApi} from '../../core/api.ts';
import {registriesOf} from '../../core/registry.ts';
import {SYSTEM_DATA_KEY, isHeaterPicture, withPicture} from '../../core/system-data.ts';
import '../../ui/gear-menu.ts'; // defines <hp-gear-menu>
import type {GearPick} from '../../ui/gear-menu.ts';
import type {RoomPower} from '../../providers/power.ts';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import '../../ui/chart.ts'; // defines <hp-chart>
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {apiContext, dashboardRangeContext, statisticsCacheContext} from '../../ui/contexts.ts';
import {SystemDataController} from '../../ui/controllers/system-data.ts';
import {SystemDataEvent} from '../../ui/edit-events.ts';
import {SheetDismissEvent, ToastEvent} from '../../ui/events.ts';
import type {Overlay} from '../../ui/overlay-store.ts';
import '../../ui/range-tabs.ts'; // defines <hp-range-tabs>
import type {RangeChangeDetail, RangeTab} from '../../ui/range-tabs.ts';
import {RANGES, type Range} from '../../ui/ranges.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import '../../ui/ask-about.ts'; // defines <hp-ask-about>
import {chart, common, inner} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import type {Translate} from '../../core/i18n/messages.ts';

/** The range a sheet shows when its page has no range choice to give it. */
const DEFAULT_RANGE: Range = 'day';
/** The sheets' range tabs, worded by `t`. */
const rangeTabs = (t: Translate): RangeTab[] =>
  (Object.keys(RANGES) as Range[]).map(range => ({range, label: t(RANGES[range].tabKey)}));

/** What a sheet was asked to show: the room, the heat pump or the house a tile chose, or the house when it was asked with nothing (Home's tile). */
function selectionOf(detail: unknown): ClimateSelection {
  const sel = typeof detail === 'object' && detail !== null && 'sel' in detail ? detail.sel : undefined;
  return typeof sel === 'string' ? sel : 'house';
}

export class ClimatePane extends LitElement {
  static override properties = {
    detailOpen: {type: Boolean},
    detail: {attribute: false},
    historyOpen: {type: Boolean},
    historyDetail: {attribute: false},
  };
  /** Bound by the descriptor to the sheet host's `isOpen('climate.detail')`: the detail's sheet is on screen. */
  declare detailOpen: boolean;
  /** Bound by the descriptor to what the open detail sheet was asked to show: `{sel}` from a tile, nothing from Home's. */
  declare detail: unknown;
  /** Bound by the descriptor to the sheet host's `isOpen('climate.history')`: the history's sheet is on screen. */
  declare historyOpen: boolean;
  /** Bound by the descriptor to what the open history sheet was asked to show: `{sel}`, the house or the room a figure names. */
  declare historyDetail: unknown;

  // The element's own rules, its `:host` and the history's notes, are in climate-pane.element.css.
  static override styles = [common, inner, chart, unsafeCSS(forShadow(paneOwn))];

  private cache: StatisticsCache | undefined;
  private readonly storeController = new StoreController(this, {ids: store => climateIds(store)});
  private readonly appearance = new AppearanceConsumer(this);
  // what the household asked for and Home Assistant has not confirmed: the dial and the controls hold it, the model reads it, and the sheet draws again when it changes
  private readonly optimistic = new OptimisticController(this);
  private readonly overlay: Overlay = (key, current) => this.optimistic.read(key, current);
  private readonly charts = new ClimateCharts();
  // the dashboard's range: the bar's tabs choose it, and so do the sheet's own
  private readonly rangeContext = new ContextConsumer(this, {context: dashboardRangeContext, subscribe: true});
  private api: PanelApi | undefined;
  // the api arrives with the connection; the pictures the house chose are read once the element has both
  private readonly apiConsumer = new ContextConsumer(this, {
    context: apiContext,
    subscribe: false,
    callback: api => {
      this.api = api;
    },
  });
  private readonly systemData = new SystemDataController(
    this,
    () => (this.api ? {api: this.api, store: this.storeController.store} : null),
    SYSTEM_DATA_KEY,
  );
  /** The sheet open reads the pictures: the element is not a pane, so it is shown whenever a sheet is. */
  get active(): boolean {
    return this.shown;
  }
  private view: ClimateViewModel | undefined;
  /** The options of the charts the view's range has the history for: null before the load. */
  private drawn: ClimateOptions | null = null;
  /** What the sheet shows, kept while it is open: the house until a tile says another. */
  private selection: ClimateSelection = 'house';
  private readonly history: ClimateHistory;
  // the room's anomaly note (spec 37) under the detail's title, read while the detail sheet is open
  private readonly notes: ClimateNotes;

  /** The phone's layout, as the appearance context says; false until the context is provided. */
  private get compact(): boolean {
    return this.appearance.value?.compact === true;
  }

  /** The range the page chose, a day when it has no choice. */
  private get range(): Range {
    return this.rangeContext.value?.value ?? DEFAULT_RANGE;
  }

  /** Liquid Glass: the sheet that is not Material's. */
  private get glass(): boolean {
    const design = this.appearance.value?.design;
    return design !== undefined && design !== 'material';
  }

  /** The detail sheet under Liquid Glass fills the screen and has the dial, on a tablet as on the phone (Controls 14). Material's tablet sheet keeps its panel, its gauge and its stepper. */
  private get fullScreen(): boolean {
    return this.glass;
  }

  constructor() {
    super();
    this.detailOpen = false;
    this.detail = undefined;
    this.historyOpen = false;
    this.historyDetail = undefined;
    // the panel's one cache is the shell's (ADR 0028): Energy's card and the legacy history ask it too, so each window is read once; the consumer
    // is made before the controller, so the cache is there when the controller's first update asks
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
    this.history = new ClimateHistory(this, () =>
      this.shown ? {cache: this.cache, store: this.storeController.store, range: this.range} : null,
    );
    this.notes = new ClimateNotes(
      this,
      () => {
        const {store} = this.storeController;
        if (!this.cache) throw new Error('ClimatePane: the cache arrives when the pane connects.');
        return {cache: this.cache, store, fmt: store.fmt};
      },
      () => this.detailOpen,
    );
  }

  /** A sheet of the element is on screen: nothing is read, listened to or asked of the recorder otherwise. */
  private get shown(): boolean {
    return this.detailOpen || this.historyOpen;
  }

  // The pause and the resume sit in willUpdate: a resume asks for an update, and one asked for here is this one.
  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('detailOpen') || changed.has('historyOpen')) {
      if (this.shown) this.storeController.resume();
      else this.storeController.pause();
    }
    // a sheet opens on what it was asked for: a tile's room, or the house from Home's tile or a card
    if (changed.has('detailOpen') && this.detailOpen) this.selection = selectionOf(this.detail);
    if (changed.has('historyOpen') && this.historyOpen) this.selection = selectionOf(this.historyDetail);
    if (!this.shown) return;
    const {store} = this.storeController;
    const {hass} = store;
    if (!hass) return;
    const inputs = readClimate(hass.states, registriesOf(hass), store.config);
    const {range} = this;
    const history = this.history.data(range, store.generation);
    // the history's sheet is the tablet's page of the old pane: it has the heatmap, whatever the shape; the detail keeps the phone's dial
    const compact = this.detailOpen && this.compact;
    const view = (this.view = climateModel(inputs, history, this.selection, {
      t: store.t,
      fmt: store.fmt,
      names: store.names,
      language: store.language,
      overlay: this.overlay,
      admin: store.isAdmin,
      pictures: this.systemData.parsed.pictures,
      compact,
      dial: this.detailOpen && this.fullScreen,
      range,
      historyFailed: this.history.failed(range, store.generation),
      notes: this.notes.notes,
    }));
    this.drawn = history ? this.drawCharts(history, view, inputs.rooms) : null;
  }

  // The charts' options for the view: the same objects as the last update's unless the history, the selection, the theme or the language changed (ClimateCharts)
  private drawCharts(
    history: ClimateHistoryData,
    {selection, detail}: ClimateViewModel,
    rooms: readonly RoomPower[],
  ): ClimateOptions {
    const {store} = this.storeController;
    const style = getComputedStyle(this);
    const token = (name: string) => style.getPropertyValue(name).trim();
    return this.charts.build(
      {
        history,
        selection,
        name: detail.chart.name,
        roomKeys: rooms.map(({key}) => key),
        heatmapRooms: detail.heatmap?.rooms ?? null,
      },
      {
        fmt: store.fmt,
        t: store.t,
        dark: this.appearance.value?.theme === 'dark',
        language: store.language,
        compact: this.compact,
        tokens: () => ({
          room: token('--c-wh'),
          heating: token('--c-wh'),
          outside: token('--c-home'),
          setpoint: token('--fg2'),
          card: token('--card'),
        }),
      },
    );
  }

  protected override render() {
    const {view} = this;
    if (!view) return nothing;
    if (this.detailOpen) return this.renderSheet(view);
    return this.historyOpen ? this.renderHistory(view) : nothing;
  }

  /** The range tabs, for the sheet's header: the page's range, which a tap here chooses for the page; after them, a room's Ask about (spec 36), over the same range. */
  private renderTabs(t: Translate, {detail}: ClimateViewModel) {
    const {askEntity} = detail.chart;
    return html`<hp-range-tabs
        slot="tabs"
        class="beside-ask"
        .ranges=${rangeTabs(t)}
        .value=${this.range}
        @range-change=${this.onRange}
      ></hp-range-tabs
      >${
        askEntity
          ? html`<hp-ask-about
              slot="tabs"
              .entity=${askEntity}
              .name=${detail.title}
              .kind=${'measure'}
              .range=${this.range}
            ></hp-ask-about>`
          : nothing
      }`;
  }

  // The detail in a sheet: a room's, the heat pump's or the house's; it exists only while open, so a closed sheet holds no chart.
  private renderSheet(view: ClimateViewModel) {
    const {t} = this.storeController.store;
    return html`<hp-sheet
      .open=${this.detailOpen}
      .fullScreen=${this.fullScreen}
      .icon=${'therm'}
      .color=${'var(--c-home)'}
      .heading=${t('climate.homeClimate')}
      .closeLabel=${t('climate.close')}
      @sheet-close=${this.dismissDetail}
    >
      <span slot="icon" style="display:contents">${detailIcon}</span>
      <div slot="sub">${view.summary}</div>
      ${this.renderTabs(t, view)}${this.renderGear(view, t)}
      <hp-climate-detail
        .view=${view.detail}
        .selection=${view.selection}
        .chart=${this.drawn?.chart ?? null}
        @select=${this.onSelect}
      ></hp-climate-detail>
    </hp-sheet>`;
  }

  /** The gear in the sheet's header, beside Close: what a room's heater is drawn as is behind it. Drawn for the room an admin may set it for, and for no other detail. */
  private renderGear({detail}: ClimateViewModel, t: Translate) {
    const {controls} = detail;
    const picture = controls.kind === 'room' && !controls.offline ? controls.picture : null;
    return picture
      ? html`<hp-gear-menu
          slot="actions"
          corner
          .menu=${picture}
          .label=${t('settings.title')}
          @gear-pick=${this.onPicture}
        ></hp-gear-menu>`
      : nothing;
  }

  // The history in a sheet: the chart first, with its legend and the range chosen, then the heatmap of every room, and for the house the controls that set every room.
  private renderHistory(view: ClimateViewModel) {
    const {t} = this.storeController.store;
    const {detail} = view;
    return html`<hp-sheet
      .open=${this.historyOpen}
      .icon=${'therm'}
      .color=${'var(--c-home)'}
      .heading=${detail.title}
      .closeLabel=${t('climate.close')}
      @sheet-close=${this.dismissHistory}
    >
      <span slot="icon" style="display:contents">${detailIcon}</span>
      <div slot="sub">${detail.chart.rangeLabel}</div>
      ${this.renderTabs(t, view)}
      <div class="inner hist" aria-live="polite">
        <h3>${detail.chart.name}</h3>
        <div class="legend">
          ${legendItems(detail.chart.legend)}<span class="muted">${detail.chart.rangeLabel}</span>
        </div>
        ${chartPlace(detail.chart, this.drawn?.chart, 230, `${detail.title}. ${detail.sub}`)}
        ${detail.note ? html`<p class="note">${detail.note}</p>` : nothing}
      </div>
      ${this.renderHeatmap(detail.heatmap)}
      ${
        view.selection === 'house'
          ? html`<div class="inner"><hp-climate-controls .view=${detail.controls}></hp-climate-controls></div>`
          : nothing
      }
    </hp-sheet>`;
  }

  // The heatmap: its title and line, the colour bar, and the chart, or what stands in for it while the range loads
  private renderHeatmap(block: HeatmapBlock | null): TemplateResult | typeof nothing {
    if (!block) return nothing;
    return html`<div class="inner">
      <h3>${block.title}</h3>
      <p>${block.hint}</p>
      <hp-heat-legend></hp-heat-legend>
      ${chartPlace(block, this.drawn?.heatmap, 300, `${block.title}. ${block.hint}`)}
    </div>`;
  }

  // arrow fields, so the template hands the same functions at every render

  // a sheet's Close button, its backdrop and its swipe: the host closes it, the element only says so
  private readonly dismissDetail = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(DETAIL_SHEET));
  };

  private readonly dismissHistory = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(HISTORY_SHEET));
  };

  // a tile of the detail that leads to a room (the house's Warmest and Coolest): the sheet shows that room
  private readonly onSelect = (e: CustomEvent<SelectDetail>): void => {
    e.stopPropagation();
    this.selection = e.detail.sel;
    this.requestUpdate();
  };

  // the sheet's own tabs choose the page's range: the bar and the items follow, and the history is loaded for it
  private readonly onRange = (e: CustomEvent<RangeChangeDetail>): void => {
    e.stopPropagation();
    this.rangeContext.value?.set(e.detail.range);
    this.requestUpdate();
  };

  // an admin's choice in the gear's menu: shown here at once, then merged into what the house has now (a choice another screen made meanwhile stays) and
  // saved for every screen; a refusal puts the old one back and says why
  private readonly onPicture = (e: CustomEvent<GearPick>): void => {
    e.stopPropagation();
    const {key, value: picture} = e.detail;
    if (!isHeaterPicture(picture)) return;
    const {t} = this.storeController.store;
    const saving = this.systemData.set(fresh => withPicture(fresh, key, picture));
    // the page's tiles draw the picture from their own read of the house's data: tell them what this one holds, now and once it is saved or put back
    this.tellData();
    saving.then(
      () => {
        this.tellData();
        this.dispatchEvent(new ToastEvent(t('climate.pictureSaved')));
      },
      (error: unknown) => {
        this.tellData();
        this.dispatchEvent(new ToastEvent(t('climate.pictureNotSaved', {reason: rejectionReason(error)}), true));
      },
    );
  };

  // what this pane holds of the house's system data, for the page it is a sheet of and for the shell
  private tellData(): void {
    this.dispatchEvent(new SystemDataEvent(this.systemData.value));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-climate-pane': ClimatePane;
  }
}

if (!customElements.get('hp-climate-pane')) customElements.define('hp-climate-pane', ClimatePane);
