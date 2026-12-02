// <hp-air-outside>: the outside air's sheet: the station's two charts first (the US AQI and the AQHI, with the range tabs), then the station's words, the AQHI and the pollen it reports.
// Pattern: humble object (Meszaros, xUnit Test Patterns) placing the view model the pane hands down: the charts are `<hp-air-outdoor>` and the station's card `<hp-air-station>`, the same two the detail draws (moved out of it for this).
// The range is the pane's (controlled component): a tap on a tab is told upward as `range-chosen`, and the pane hands the choice back. It exists only while the sheet is open, so a closed sheet holds no chart.
// Must not: read an entity (the pane's inputs name the sensors), call the API client for statistics (the charts do, through the cache), or open or close a sheet itself.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import './air-outdoor.ts'; // defines <hp-air-outdoor>
import './air-station.ts'; // defines <hp-air-station>
import outsideOwn from './air-outside.element.css?inline';
import {rangeTabs} from './history.ts';
import type {AirInputs} from './inputs.ts';
import type {AirViewModel} from './model.ts';
import {OUTSIDE_SHEET} from './sheets.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import {lens} from '../../ui/lens.ts';
import '../../ui/range-tabs.ts'; // defines <hp-range-tabs>
import type {RangeChangeDetail} from '../../ui/range-tabs.ts';
import type {Range} from '../../ui/ranges.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {common, inner} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class AirOutside extends LitElement {
  static override properties = {
    detail: {attribute: false},
    inputs: {attribute: false},
    cache: {attribute: false},
    range: {},
  };
  /** The pane's view model of the detail: the outside block and the charts' words. */
  declare detail: AirViewModel['detail'] | undefined;
  /** What the pane read: the station's index sensor and the AQHI sensor, which the charts ask the recorder for. */
  declare inputs: AirInputs | undefined;
  /** The pane's statistics cache. */
  declare cache: StatisticsCache | undefined;
  /** The range chosen: the pane keeps the last choice for the panel's life and passes it in. */
  declare range: Range;

  // The kit's inner card; the element's own rules, its `:host` and the card on a phone, are in air-outside.element.css.
  static override styles = [common, inner, unsafeCSS(forShadow(outsideOwn))];

  private readonly storeController = new StoreController(this, {ids: () => []});

  constructor() {
    super();
    this.detail = undefined;
    this.inputs = undefined;
    this.cache = undefined;
    this.range = 'day';
    // `glass` and `compact` come from the shell as host attributes the rules test
    new AppearanceConsumer(this);
  }

  protected override render() {
    const {detail} = this;
    if (!detail) return nothing;
    const {t} = this.storeController.store;
    const {outside, outdoorChart} = detail;
    return html`<hp-sheet
        .open=${true}
        .icon=${'wind'}
        .color=${'var(--ok)'}
        .heading=${outside?.title ?? t('air.outside')}
        .closeLabel=${t('air.close')}
        @sheet-close=${this.dismiss}
      >
        ${outside ? html`<div slot="sub">${outside.state}</div>` : nothing}
        <hp-range-tabs
          slot="tabs"
          .ranges=${rangeTabs(t)}
          .value=${this.range}
          @range-change=${this.onRange}
        ></hp-range-tabs>
        ${
          outdoorChart
            ? html`<div class="inner">
                <h3>${outdoorChart.title}</h3>
                <hp-air-outdoor
                  .words=${outdoorChart}
                  .inputs=${this.inputs}
                  .cache=${this.cache}
                  .range=${this.range}
                ></hp-air-outdoor>
              </div>`
            : nothing
        }
        ${outside ? html`<hp-air-station .outside=${outside}></hp-air-station>` : nothing}
      </hp-sheet>
      ${lens}`;
  }

  // the tabs' choice goes to the pane, which hands it back
  private readonly onRange = (event: CustomEvent<RangeChangeDetail>): void => {
    event.stopPropagation();
    this.dispatchEvent(new CustomEvent<RangeChangeDetail>('range-chosen', {detail: event.detail}));
  };

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the element only says so
  private readonly dismiss = (event: Event): void => {
    event.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(OUTSIDE_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-air-outside': AirOutside;
  }
}

if (!customElements.get('hp-air-outside')) customElements.define('hp-air-outside', AirOutside);
