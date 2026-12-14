// <hp-quebec-pane>: the Québec grid dashboard's sheet (spec 55) and the page's source line: the chart of the Demand, Where it comes from, Neighbours or Exchanges card at full size, with the range tabs in the sheet's header.
// The page itself is the shell's: a header bar and the page grid of `<hp-quebec-item>`s; a card asks for the chart sheet, which this element, drawn after the grid by the descriptor's `dashboard.sheets`, answers (ADR 0021). It keeps the card the sheet was asked for (`{sel}`);
// the range is the page's one (`dashboardRangeContext`): the bar's tabs choose it and the sheet's own tabs choose it too.
// The source line at the foot of the page ("Source: Hydro-Québec open data (CC BY-NC 4.0)", which the licence asks for) is drawn here, after the grid, because it is no item and cannot be removed.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model: `quebecCard` runs in `willUpdate` for the chart the sheet shows and the template places what it returns; a store controller on `quebecIds` (ADR 0012), paused while the sheet is closed, and `QuebecHistory`
// with `OutsideTrace`, which load while the sheet is on screen (ADR 0028). A sheet exists only while open, so a closed sheet holds no chart.
// Must not: draw the page or a card (the shell and `<hp-quebec-item>` do), read an entity itself (`gridOf` does), hold a string the household reads, call the API (the controllers ask the cache), or open a sheet (it asks).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {dashboardRangeContext, statisticsCacheContext} from '../../ui/contexts.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import '../../ui/range-tabs.ts'; // defines <hp-range-tabs>
import type {RangeChangeDetail, RangeTab} from '../../ui/range-tabs.ts';
import {RANGES, type Range} from '../../ui/ranges.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {ico} from '../../ui/icons.ts';
import {quebecIds} from './ids.ts';
import {gridOf} from './inputs.ts';
import {OutsideTrace, QuebecHistory, hostFor} from './loader.ts';
import {quebecCard, type ChartCardView} from './model.ts';
import paneOwn from './quebec-pane.element.css?inline';
import './quebec-chart.ts'; // defines <hp-quebec-chart>
import {CHART_SHEET, chartOf, type ChartSel} from './sheets.ts';

/** The sheet's tall chart. */
const SHEET_HEIGHT = 280;

/** What each chart's sheet is headed with: the badge's icon. */
const SHEET_ICONS = {demand: 'bolt', mix: 'leaf', exchanges: 'swap'} as const;

export class QuebecPane extends LitElement {
  static override properties = {
    open: {type: Boolean},
    detail: {attribute: false},
  };
  /** Bound by the descriptor to the sheet host's `isOpen('quebec.chart')`: the chart's sheet is on screen. */
  declare open: boolean;
  /** Bound by the descriptor to what the open sheet was asked to show: `{sel}`. */
  declare detail: unknown;

  // The element's own rules, its `:host` and the source line, are in quebec-pane.element.css.
  static override styles = [common, unsafeCSS(forShadow(paneOwn))];

  private readonly storeController = new StoreController(this, {ids: store => quebecIds(store)});
  private readonly appearance = new AppearanceConsumer(this);
  // the page's range: the bar's tabs choose it, and so do the sheet's
  private readonly rangeContext = new ContextConsumer(this, {context: dashboardRangeContext, subscribe: true});
  private cache: StatisticsCache | undefined;
  private readonly history: QuebecHistory;
  private readonly outside: OutsideTrace;
  // the chart the sheet shows, worked out alone (`quebecCard`)
  private view: ChartCardView | undefined;

  constructor() {
    super();
    this.open = false;
    this.detail = undefined;
    // the panel's one cache is the shell's (ADR 0028): the page's cards ask it too, so each window is read once; the consumer is made before the controllers
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
    this.history = new QuebecHistory(
      hostFor(this, () => this.open),
      () => {
        const {store} = this.storeController;
        if (!this.cache) throw new Error('QuebecPane: the cache arrives when the pane connects.');
        return {cache: this.cache, store, fmt: store.fmt};
      },
    );
    this.outside = new OutsideTrace(
      hostFor(this, () => this.open && this.chart === 'demand' && this.range === 'day'),
      () => {
        const {store} = this.storeController;
        if (!this.cache) throw new Error('QuebecPane: the cache arrives when the pane connects.');
        return {cache: this.cache, store, weather: gridOf(store)?.weather ?? null};
      },
    );
  }

  private get range(): Range {
    return this.rangeContext.value?.value ?? 'day';
  }

  private get chart(): ChartSel {
    return chartOf(this.detail);
  }

  // The pause and the resume sit in willUpdate: a resume asks for an update, and one asked for here is this one.
  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('open')) {
      if (this.open) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const inputs = gridOf(store);
    this.view =
      inputs && this.open
        ? quebecCard(this.chart, inputs, this.history.state, this.outside.trace, this.range, {
            t: store.t,
            fmt: store.fmt,
            now: Date.now(),
          })
        : undefined;
  }

  protected override render() {
    const {store} = this.storeController;
    // the source line is the page's, so it is there while the house has the grid and the page is drawn
    const source = gridOf(store) ? html`<p class="qg-source">${store.t('quebec.source')}</p>` : nothing;
    return html`${source}${this.renderSheet()}`;
  }

  // a sheet asked for in a house with no grid (a stale link) has nothing to show: the host is asked to close it
  protected override updated(): void {
    const {store} = this.storeController;
    if (this.open && store.hass && !gridOf(store)) this.dispatchEvent(new SheetDismissEvent(CHART_SHEET));
  }

  private get tabs(): RangeTab[] {
    const {t} = this.storeController.store;
    return (Object.keys(RANGES) as Range[]).map(range => ({
      range,
      label: t(range === 'day' ? 'quebec.range.day' : RANGES[range].tabKey),
    }));
  }

  // the chart a card asked for, at full size: the tabs are in the sheet's header, and the chart and its legend are its body
  private renderSheet() {
    const {t, fmt} = this.storeController.store;
    const chart = this.chart;
    const card = this.view;
    return html`<hp-sheet
      .open=${this.open}
      .icon=${SHEET_ICONS[chart]}
      .color=${'var(--c-home)'}
      .heading=${card?.title ?? ''}
      .closeLabel=${t('quebec.close')}
      @sheet-close=${this.dismiss}
    >
      ${
        this.open && card
          ? html`<span slot="icon" style="display:contents">${ico(SHEET_ICONS[chart], 22)}</span>
              <div slot="sub">${card.sub}</div>
              <hp-range-tabs
                slot="tabs"
                .ranges=${this.tabs}
                .value=${this.range}
                @range-change=${this.onRange}
              ></hp-range-tabs>
              <hp-quebec-chart
                .chart=${card.chart}
                .deps=${{t, fmt}}
                .label=${card.label}
                .legend=${card.legend}
                .notice=${card.notice}
                .height=${SHEET_HEIGHT}
              ></hp-quebec-chart>`
          : nothing
      }
    </hp-sheet>`;
  }

  // arrow fields, so the template hands the same functions at every render

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the pane only says so
  private readonly dismiss = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(CHART_SHEET));
  };

  // the sheet's tabs: the page's one range, which the bar's tabs follow
  private readonly onRange = (e: CustomEvent<RangeChangeDetail<string>>): void => {
    e.stopPropagation();
    const range = e.detail.range;
    if (range in RANGES) this.rangeContext.value?.set(range as Range);
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-quebec-pane': QuebecPane;
  }
}

if (!customElements.get('hp-quebec-pane')) customElements.define('hp-quebec-pane', QuebecPane);
