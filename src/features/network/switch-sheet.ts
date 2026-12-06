// <hp-switch-sheet>: the sheet of a gateway or a switch: its ports drawn as on the front of the device and coloured by link speed, a legend, and, for an admin, the line that says what to turn on when Home Assistant lists no port sensor for it.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `switchSheetModel`, on the kit's `<hp-sheet>` (ADR 0021): the descriptor's `dashboard.sheets` draws it with the device the sheet host has open (`env.sheetOpen`, `env.sheetDetail`), so it exists
// only while open, as Weather's history does, and a closed one holds no port and listens to no entity. A store controller on `switchIds` (ADR 0012), paused while the sheet is closed, so one port's flap redraws this sheet and nothing else.
// A press on a port reads it out under the panel (its name and its speed): a named port has no number on the panel.
// Must not: read an entity but through `inputs.ts` (`networkOf`), open a sheet (the card asks), send a command (the tab is read-only), hold a string the household reads, or place a port (`portLayout` does).
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {forShadow} from '../../ui/styles/host.ts';
import {common, inner} from '../../ui/styles/index.ts';
import {switchIds} from './ids.ts';
import {networkOf} from './inputs.ts';
import {switchSheetModel, type SwitchSheetView} from './model.ts';
import './port-panel.ts'; // defines <hp-port-panel>
import type {PortPickDetail} from './port-panel.ts';
import {SWITCH_SHEET} from './sheets.ts';
import sheetOwn from './switch-sheet.element.css?inline';

export class SwitchSheetElement extends LitElement {
  static override properties = {
    sel: {},
    picked: {state: true},
  };
  /** Bound by the descriptor to the device registry id the sheet host has open, or undefined while the sheet is closed. */
  declare sel: string | undefined;
  /** The key of the port the household pressed last, read out under the panel. */
  declare private picked: string | undefined;

  // The element's own rules, its `:host` with no box and the legend, are in switch-sheet.element.css.
  static override styles = [common, inner, unsafeCSS(forShadow(sheetOwn))];

  private readonly storeController = new StoreController(this, {ids: store => switchIds(store)});
  // reflects the design, the theme and the glass onto the host, which the sheet's cards read
  private readonly appearance = new AppearanceConsumer(this);
  private view: SwitchSheetView | undefined;

  constructor() {
    super();
    this.sel = undefined;
    this.picked = undefined;
  }

  // The pause and the resume sit in willUpdate: a resume asks for an update, and one asked for here is this one.
  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('sel')) {
      if (this.sel) this.storeController.resume();
      else this.storeController.pause();
      this.picked = undefined;
    }
    this.view = undefined;
    if (!this.sel) return;
    const {store} = this.storeController;
    const inputs = networkOf(store);
    if (inputs)
      this.view =
        switchSheetModel(inputs, this.sel, {
          t: store.t,
          fmt: store.fmt,
          now: Date.now(),
          isAdmin: store.isAdmin,
        }) ?? undefined;
  }

  // a device Home Assistant no longer lists has no ports to show: the host is asked to close the sheet
  protected override updated(): void {
    if (this.sel && !this.view && networkOf(this.storeController.store))
      this.dispatchEvent(new SheetDismissEvent(SWITCH_SHEET));
  }

  protected override render() {
    const {view} = this;
    if (!view) return nothing;
    const {t} = this.storeController.store;
    return html`<hp-sheet
      .open=${true}
      .icon=${view.icon}
      .color=${'var(--m-teal)'}
      .heading=${view.name}
      .closeLabel=${t('network.close')}
      @sheet-close=${this.dismiss}
    >
      <div slot="sub">${view.sub}</div>
      <div class="inner">${this.body(view)}</div>
    </hp-sheet>`;
  }

  private body(view: SwitchSheetView) {
    const {t} = this.storeController.store;
    const port = view.panel?.ports.find(candidate => candidate.key === this.picked);
    return html`${
        view.panel
          ? html`<hp-port-panel
              .panel=${view.panel}
              .label=${t('network.ports.label', {name: view.name})}
              .selected=${this.picked}
              @port-pick=${this.onPick}
            ></hp-port-panel>`
          : nothing
      }
      <p class="picked" aria-live="polite">${port?.aria}</p>
      ${
        view.panel
          ? html`<ul class="speeds" aria-label=${t('network.legend.label')}>
              ${view.legend.map(
                entry =>
                  html`<li>
                    <b
                      class=${entry.speed === 'down' ? 'down' : ''}
                      style=${`--pc:${entry.color}`}
                      aria-hidden="true"
                    ></b
                    >${entry.label}
                  </li>`,
              )}
            </ul>`
          : nothing
      }
      ${view.hint ? html`<p class="note">${view.hint}</p>` : nothing}`;
  }

  // arrow fields, so the template hands the same functions at every render

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the sheet only says so
  private readonly dismiss = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(SWITCH_SHEET));
  };

  private readonly onPick = (e: CustomEvent<PortPickDetail>): void => {
    this.picked = e.detail.key;
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-switch-sheet': SwitchSheetElement;
  }
}

if (!customElements.get('hp-switch-sheet')) customElements.define('hp-switch-sheet', SwitchSheetElement);
