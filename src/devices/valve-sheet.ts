// <hp-valve-sheet>: one valve's sheet: its state, Open and Close, and its position when the valve sets one. Opening asks first.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `valveSheet`, the pure view; `ValveAsker` runs the commands, holds the asked-for values and
// the question (ADR 0023, ADR 0036). The position is the kit's <hp-slider>, which sends on `slider-change`; the actions are glass buttons.
// It listens to its valve itself, since it is open over any tab while the pane behind it is paused, and exists only while it is open.
// Must not: read an entity but through `readValves`, open a valve before its dialog's button, or open or close a sheet itself.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {VALVE_SHEET} from './sheets.ts';
import {ValveAsker} from './valve-ask.ts';
import {readValves, valveIds, valveSheet, type ValveInputs} from './valves.ts';
import askCss from './ask.css?inline';
import sheetCss from './sheet.css?inline';
import own from './valve-sheet.element.css?inline';
import type {PanelStore} from '../core/store.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../ui/events.ts';
import '../ui/sheet.ts'; // defines <hp-sheet>
import type {HpSlider, SliderDetail} from '../ui/slider.ts';
import '../ui/slider.ts'; // defines <hp-slider>
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';

/** The slider ticks under a finger every ten percent of a valve's opening, and at each end. */
const VALVE_DETENT = 10;

export class ValveSheet extends LitElement {
  static override properties = {valveId: {}};
  /** Which valve: the id the tile asked for, bound by the pane from the sheet host's detail. */
  declare valveId: string | undefined;

  static override styles = [
    common,
    button,
    unsafeCSS(forShadow(askCss)),
    unsafeCSS(forShadow(sheetCss)),
    unsafeCSS(forShadow(own)),
  ];

  private readonly storeController = new StoreController(this, {
    ids: store => {
      const valve = this.find(store);
      return valve ? valveIds([valve]) : [];
    },
  });
  private readonly asker = new ValveAsker(this, () => this.storeController.store.t);
  private valve: ValveInputs | undefined;

  constructor() {
    super();
    // the design and `glass` as host attributes, which the kit's glass buttons and the Material action block test (button.css, sheet.css)
    new AppearanceConsumer(this);
    this.valveId = undefined;
  }

  private find({hass, config, names}: PanelStore): ValveInputs | undefined {
    if (!this.valveId || !hass) return undefined;
    return readValves(hass, config, names).find(valve => valve.id === this.valveId);
  }

  protected override willUpdate(): void {
    this.valve = this.find(this.storeController.store);
    this.asker.checkValves(this.valve ? [this.valve] : []);
  }

  protected override render() {
    const {valve} = this;
    if (!valve) return nothing;
    const {t} = this.storeController.store;
    const view = valveSheet(valve, this.asker.overlay, t);
    return html`<hp-sheet
        .open=${true}
        .icon=${'drop'}
        .color=${'var(--m-blue)'}
        .heading=${view.heading}
        .closeLabel=${t('devices.close')}
        @sheet-close=${this.dismiss}
      >
        <div slot="sub">${view.state}</div>
        <div class="dacts">
          ${repeat(
            view.actions,
            a => a.action,
            a =>
              html`<button
                type="button"
                class="btn-clear"
                data-action=${a.action}
                ?disabled=${!a.enabled}
                @click=${() => this.asker.act(valve, a.action)}
              >
                ${a.label}
              </button>`,
          )}
        </div>
        ${
          view.position
            ? html`<div class="dslide" data-slider="position">
                <span>${view.position.label}<b>${view.position.text}</b></span>
                <hp-slider
                  .value=${view.position.value}
                  .detents=${VALVE_DETENT}
                  .label=${view.position.label}
                  .valueText=${view.position.text}
                  ?disabled=${!view.position.enabled}
                  @slider-change=${(e: CustomEvent<SliderDetail>) => this.slide(e, valve, view.position?.value ?? 0)}
                ></hp-slider>
              </div>`
            : nothing
        }
      </hp-sheet>
      ${this.asker.render()}`;
  }

  protected override updated(): void {
    // a valve Home Assistant no longer lists has no sheet to show: the host is asked to close it
    if (!this.valve && this.valveId && this.storeController.store.hass) this.dismiss();
  }

  /** A slide to a position; when it asks first, the slider goes back to where the valve is, and moves only if the question is answered Open. */
  private slide(event: CustomEvent<SliderDetail>, valve: ValveInputs, shown: number): void {
    if (this.asker.position(valve, Number(event.detail.value))) (event.target as HpSlider).value = shown;
  }

  private readonly dismiss = (event?: Event): void => {
    event?.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(VALVE_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-valve-sheet': ValveSheet;
  }
}

if (!customElements.get('hp-valve-sheet')) customElements.define('hp-valve-sheet', ValveSheet);
