// <hp-humidifier-sheet>: one humidifier's sheet: its switch, the target humidity within its limits and its modes, each only when it has them.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `humidifierSheet`, the pure view; the device layer's `DeviceAsker` runs the commands and
// holds the asked-for values (ADR 0023). The kit's `<hp-switch-row>`, `<hp-slider>` (which sends on `slider-change`, the room's humidity as its marker) and `<hp-seg>` are the controls.
// It listens to its humidifier itself, since it is open over any tab while the pane behind it is paused, and exists only while it is open.
// Must not: read an entity but through `readHumidifiers`, or open or close a sheet itself.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {DeviceAsker} from './ask.ts';
import {humidifierIds, humidifierSheet, readHumidifiers, snapTarget, type HumidifierInputs} from './humidifiers.ts';
import {HUMIDIFIER_SHEET} from './sheets.ts';
import sheetCss from './sheet.css?inline';
import own from './humidifier-sheet.element.css?inline';
import type {PanelStore} from '../core/store.ts';
import {humidifierCommands} from '../providers/device-commands.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../ui/events.ts';
import type {SegChangeDetail} from '../ui/seg.ts';
import type {SwitchChangeDetail} from '../ui/switch.ts';
import '../ui/seg.ts'; // defines <hp-seg>
import '../ui/sheet.ts'; // defines <hp-sheet>
import '../ui/switch-row.ts'; // defines <hp-switch-row>
import type {SliderDetail} from '../ui/slider.ts';
import '../ui/slider.ts'; // defines <hp-slider>
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';

/** The slider ticks under a finger every ten percent of humidity, and at each end. */
const HUMIDITY_DETENT = 10;

export class HumidifierSheet extends LitElement {
  static override properties = {humidifierId: {}};
  /** Which humidifier: the id the tile asked for, bound by the pane from the sheet host's detail. */
  declare humidifierId: string | undefined;

  static override styles = [common, unsafeCSS(forShadow(sheetCss)), unsafeCSS(forShadow(own))];

  private readonly storeController = new StoreController(this, {
    ids: store => {
      const humidifier = this.find(store);
      return humidifier ? humidifierIds([humidifier]) : [];
    },
  });
  private readonly runner = new DeviceAsker(this, () => this.storeController.store.t, 'humidifier');
  private humidifier: HumidifierInputs | undefined;

  constructor() {
    super();
    // `glass`, the theme and the design as host attributes, which sheet.css's frame rules test (the darker label ink on light glass, the Material action block)
    new AppearanceConsumer(this);
    this.humidifierId = undefined;
  }

  private find({hass, config, names}: PanelStore): HumidifierInputs | undefined {
    if (!this.humidifierId || !hass) return undefined;
    return readHumidifiers(hass, config, names).find(humidifier => humidifier.id === this.humidifierId);
  }

  protected override willUpdate(): void {
    this.humidifier = this.find(this.storeController.store);
  }

  protected override render() {
    const {humidifier} = this;
    if (!humidifier) return nothing;
    const {t} = this.storeController.store;
    const view = humidifierSheet(humidifier, this.runner.overlay, t);
    return html`<hp-sheet
      .open=${true}
      .icon=${'hum'}
      .color=${'var(--m-blue)'}
      .heading=${view.heading}
      .closeLabel=${t('devices.close')}
      @sheet-close=${this.dismiss}
    >
      <div slot="sub">${view.state}</div>
      <hp-switch-row
        data-control="power"
        .heading=${view.heading}
        .line=${view.state}
        .checked=${view.on}
        .disabled=${!view.enabled}
        .label=${view.heading}
        @change=${(e: CustomEvent<SwitchChangeDetail>) =>
          this.runner.send(humidifierCommands.turn(humidifier.id, e.detail.checked))}
      ></hp-switch-row>
      ${
        view.target
          ? html`<div class="dslide" data-slider="target">
              <span>${view.target.label}<b>${view.target.text}</b></span>
              <hp-slider
                .value=${view.target.value}
                .min=${view.target.min}
                .max=${view.target.max}
                .detents=${HUMIDITY_DETENT}
                .markers=${view.target.marker === null ? [] : [view.target.marker]}
                .label=${view.target.label}
                .valueText=${view.target.text}
                ?disabled=${!view.enabled}
                @slider-change=${(e: CustomEvent<SliderDetail>) =>
                  this.runner.send(
                    humidifierCommands.setHumidity(humidifier.id, snapTarget(humidifier, Number(e.detail.value))),
                  )}
              ></hp-slider>
            </div>`
          : nothing
      }
      ${
        view.modes
          ? html`<div class="dslide" data-control="mode">
              <span>${view.modes.label}</span>
              <hp-seg
                .label=${view.modes.label}
                .options=${view.modes.options}
                .value=${view.modes.value ?? undefined}
                .disabled=${!view.enabled}
                @change=${(e: CustomEvent<SegChangeDetail>) =>
                  this.runner.send(humidifierCommands.setMode(humidifier.id, e.detail.value))}
              ></hp-seg>
            </div>`
          : nothing
      }
      ${view.room ? html`<p class="dnote">${view.room}</p>` : nothing}
    </hp-sheet>`;
  }

  protected override updated(): void {
    // a humidifier Home Assistant no longer lists has no sheet to show: the host is asked to close it
    if (!this.humidifier && this.humidifierId && this.storeController.store.hass) this.dismiss();
  }

  private readonly dismiss = (event?: Event): void => {
    event?.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(HUMIDIFIER_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-humidifier-sheet': HumidifierSheet;
  }
}

if (!customElements.get('hp-humidifier-sheet')) customElements.define('hp-humidifier-sheet', HumidifierSheet);
