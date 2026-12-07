// <hp-ap-sheet>: the sheet of an access point: its state and its devices, its airtime, CPU and memory as rings, its retries, uptime and firmware as lines, and a note when it is not online.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `apSheetModel`, on the kit's `<hp-sheet>` (ADR 0021): the descriptor's `dashboard.sheets` draws it only while the sheet host has it open (`env.sheetOpen`, `env.sheetDetail`), so a closed one does not exist,
// holds nothing and listens to no entity (Weather's history is drawn the same way). A store controller on `apIds` (ADR 0012): one reading's change redraws this sheet and nothing else. The rings are in the subject's colour whatever the value (the health rules own what is too busy).
// Must not: read an entity but through `inputs.ts` (`networkOf`), open a sheet (the tile asks), send a command (the tab is read-only), hold a string the household reads, or colour a ring by its value.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import '../../ui/ring.ts'; // defines <hp-ring>
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {forShadow} from '../../ui/styles/host.ts';
import {common, inner} from '../../ui/styles/index.ts';
import {apSheetModel, type ApRing, type ApSheetView} from './ap-sheet-model.ts';
import sheetOwn from './ap-sheet.element.css?inline';
import {apIds} from './ids.ts';
import {networkOf} from './inputs.ts';
import {AP_SHEET} from './sheets.ts';

/** The rings' colour: the subject's, whatever the value. */
const RING_COLOR = 'var(--m-teal)';
/** The rings' side, in pixels. */
const RING_SIZE = 54;

export class ApSheetElement extends LitElement {
  static override properties = {sel: {}};
  /** Bound by the descriptor to the device registry id the sheet host has open. */
  declare sel: string | undefined;

  // The element's own rules, its `:host` with no box, the rings and the lines, are in ap-sheet.element.css.
  static override styles = [common, inner, unsafeCSS(forShadow(sheetOwn))];

  private readonly storeController = new StoreController(this, {ids: store => apIds(store)});
  // reflects the design, the theme and the glass onto the host, which the sheet's cards read
  private readonly appearance = new AppearanceConsumer(this);
  private view: ApSheetView | undefined;

  constructor() {
    super();
    this.sel = undefined;
  }

  protected override willUpdate(): void {
    this.view = undefined;
    if (!this.sel) return;
    const {store} = this.storeController;
    const inputs = networkOf(store);
    if (inputs)
      this.view =
        apSheetModel(inputs, this.sel, {t: store.t, fmt: store.fmt, now: Date.now(), isAdmin: store.isAdmin}) ??
        undefined;
  }

  // an access point Home Assistant no longer lists has nothing to show: the host is asked to close the sheet
  protected override updated(): void {
    if (this.sel && !this.view && networkOf(this.storeController.store))
      this.dispatchEvent(new SheetDismissEvent(AP_SHEET));
  }

  private ring(ring: ApRing) {
    return html`<div class="gauge" data-ring=${ring.id}>
      <hp-ring .value=${ring.value} .color=${RING_COLOR} .size=${RING_SIZE}></hp-ring>
      <span class="fig">${ring.text}</span>
      <span class="lab">${ring.label}</span>
    </div>`;
  }

  protected override render() {
    const {view} = this;
    if (!view) return nothing;
    const {t} = this.storeController.store;
    return html`<hp-sheet
      .open=${true}
      .icon=${'ap'}
      .color=${'var(--m-teal)'}
      .heading=${view.name}
      .closeLabel=${t('network.close')}
      @sheet-close=${this.dismiss}
    >
      <div slot="sub" class=${view.tone}>${view.sub}</div>
      <div class="inner">
        ${view.rings.length ? html`<div class="rings">${view.rings.map(ring => this.ring(ring))}</div>` : nothing}
        ${
          view.facts.length
            ? html`<dl class="facts">
                ${view.facts.map(
                  fact =>
                    html`<div data-fact=${fact.id}>
                      <dt>${fact.label}</dt>
                      <dd>${fact.value}</dd>
                    </div>`,
                )}
              </dl>`
            : nothing
        }
        ${view.note ? html`<p class="note">${view.note}</p>` : nothing}
      </div>
    </hp-sheet>`;
  }

  // arrow fields, so the template hands the same functions at every render

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the sheet only says so
  private readonly dismiss = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(AP_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-ap-sheet': ApSheetElement;
  }
}

if (!customElements.get('hp-ap-sheet')) customElements.define('hp-ap-sheet', ApSheetElement);
