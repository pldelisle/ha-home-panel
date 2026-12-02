// <hp-air-pane>: the sheets of the Air dashboard (spec 44), the only thing of the old pane that stays: the detail of every room and the outside air (Home's tile and a room view's button open it), a reading's history (a tile's, or the room card's, with
// the room's controls under it) and the outside air's. The page itself is the shell's: a header bar and the page grid of `<hp-air-item>`s; a tile or a card asks for a sheet and this element, which the descriptor's `dashboard.sheets` draws after the grid,
// answers (ADR 0021). It keeps the range the sheets last showed, for the panel's life, as the legacy sheet kept its own.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over a view model: `airModel` runs in `willUpdate` and the template places what it returns; a store controller on `airIds` (ADR 0012), paused while no sheet is open, and an optimistic one
// (ADR 0023) so a held mode or speed draws the sheet again. The statistics come through the panel's one cache (ADR 0028).
// Must not: draw the page or a tile (the shell and `<hp-air-item>` do), read an entity itself (`readAir` does), hold a string the household reads, or open a sheet (a tile or a card elsewhere asks).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import './air-detail.ts'; // defines <hp-air-detail>
import {detailIcon} from './air-detail.ts';
import './air-history.ts'; // defines <hp-air-history>
import './air-outside.ts'; // defines <hp-air-outside>
import paneOwn from './air-pane.element.css?inline';
import {DEFAULT_RANGE, rangeTabs, type HistoryRequest} from './history.ts';
import {airIds} from './ids.ts';
import {readAir, type AirInputs} from './inputs.ts';
import {airModel, type AirViewModel} from './model.ts';
import {DETAIL_SHEET} from './sheets.ts';
import {registriesOf} from '../../core/registry.ts';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import {statisticsCacheContext} from '../../ui/contexts.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import type {Overlay} from '../../ui/overlay-store.ts';
import '../../ui/range-tabs.ts'; // defines <hp-range-tabs>
import type {RangeChangeDetail} from '../../ui/range-tabs.ts';
import type {Range} from '../../ui/ranges.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {forShadow} from '../../ui/styles/host.ts';

export class AirPane extends LitElement {
  static override properties = {
    detailOpen: {type: Boolean},
    outsideOpen: {type: Boolean},
    historyRequest: {attribute: false},
  };
  /** Bound by the descriptor to the sheet host's `isOpen('air.detail')`: the detail's sheet is on screen. */
  declare detailOpen: boolean;
  /** Bound by the descriptor to the sheet host's `isOpen('air.outside')`: the outside air's sheet is on screen. */
  declare outsideOpen: boolean;
  /** Bound by the descriptor to what the sheet host's `air.history` was asked for, or undefined: a reading's sheet over the screen, on any tab. */
  declare historyRequest: HistoryRequest | undefined;

  // The element's own rules, its `:host` with no box, are in air-pane.element.css.
  static override styles = unsafeCSS(forShadow(paneOwn));

  private readonly storeController = new StoreController(this, {ids: store => airIds(store)});
  // what the household asked for and Home Assistant has not confirmed: the controls hold it, the model reads it, and the sheet draws again when it changes
  private readonly optimistic = new OptimisticController(this);
  private readonly overlay: Overlay = (key, current) => this.optimistic.read(key, current);
  private inputs: AirInputs | undefined;
  private view: AirViewModel | undefined;
  private cache: StatisticsCache | undefined;
  /** What the sheets last showed, kept for the panel's life and handed to each opening, as the legacy sheet kept its own. */
  private range: Range = DEFAULT_RANGE;

  constructor() {
    super();
    this.detailOpen = false;
    this.outsideOpen = false;
    this.historyRequest = undefined;
    // the panel's one cache is the shell's (ADR 0028): the outside card's curve asks it too, so each window is read once; the consumer is made before the controller, so the cache is there when the sheet first loads
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
  }

  /** A sheet of the element is on screen: nothing is read, listened to or asked of the recorder otherwise. */
  private get shown(): boolean {
    return this.detailOpen || this.outsideOpen || this.historyRequest !== undefined;
  }

  // The pause and the resume sit in willUpdate: a resume asks for an update, and one asked for here is this one.
  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('detailOpen') || changed.has('outsideOpen') || changed.has('historyRequest')) {
      if (this.shown) this.storeController.resume();
      else this.storeController.pause();
    }
    if (!this.shown) return;
    const {store} = this.storeController;
    const {hass} = store;
    if (!hass) return;
    this.inputs = readAir(hass.states, registriesOf(hass), store.names, store.config);
    this.view = airModel(this.inputs, {
      now: Date.now(),
      t: store.t,
      fmt: store.fmt,
      overlay: this.overlay,
      range: this.range,
    });
  }

  protected override render() {
    const {view} = this;
    if (!view || !this.shown) return nothing;
    return html`${this.detailOpen ? this.renderSheet(view) : nothing}${this.renderHistory(view)}${
      this.outsideOpen ? this.renderOutside(view) : nothing
    }`;
  }

  // a reading's history exists only while its sheet is open, so a closed one holds no chart and asks for nothing
  private renderHistory(view: AirViewModel) {
    const request = this.historyRequest;
    if (!request) return nothing;
    return html`<hp-air-history
      .request=${request}
      .inputs=${this.inputs}
      .room=${view.detail.rooms.find(room => room.id === request.room)}
      .cache=${this.cache}
      .range=${this.range}
      @range-chosen=${this.onRange}
    ></hp-air-history>`;
  }

  // the outside air's sheet, which the outside card and the pollen tiles open
  private renderOutside(view: AirViewModel) {
    return html`<hp-air-outside
      .detail=${view.detail}
      .inputs=${this.inputs}
      .cache=${this.cache}
      .range=${this.range}
      @range-chosen=${this.onRange}
    ></hp-air-outside>`;
  }

  // Home's tile and a room view's button open the detail in a sheet over the screen; it exists only while open, so a closed sheet holds no chart
  private renderSheet(view: AirViewModel) {
    const {t} = this.storeController.store;
    return html`<hp-sheet
      .open=${this.detailOpen}
      .icon=${'aq'}
      .color=${'var(--ok)'}
      .heading=${view.detail.title}
      .closeLabel=${t('air.close')}
      @sheet-close=${this.dismissDetail}
    >
      <span slot="icon" style="display:contents">${detailIcon}</span>
      <div slot="sub">${view.detail.sub}</div>
      <hp-range-tabs
        slot="tabs"
        .ranges=${rangeTabs(t)}
        .value=${this.range}
        @range-change=${this.onRange}
      ></hp-range-tabs>
      <hp-air-detail
        .view=${view.detail}
        .inputs=${this.inputs}
        .cache=${this.cache}
        .range=${this.range}
      ></hp-air-detail>
    </hp-sheet>`;
  }

  // arrow fields, so the template hands the same functions at every render

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the pane only says so
  private readonly dismissDetail = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(DETAIL_SHEET));
  };

  // the sheets' tabs choose the range for all of them; the model, the charts and the history get the choice back
  private readonly onRange = (e: CustomEvent<RangeChangeDetail>): void => {
    e.stopPropagation();
    this.range = e.detail.range;
    this.requestUpdate();
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-air-pane': AirPane;
  }
}

if (!customElements.get('hp-air-pane')) customElements.define('hp-air-pane', AirPane);
