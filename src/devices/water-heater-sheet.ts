// <hp-water-heater-sheet>: one water heater's sheet: its temperature and mode, the target, the operation modes and Away, each only when it has them.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `waterHeaterSheet`, the pure view; the device layer's `DeviceAsker` runs the commands and
// holds the asked-for values (ADR 0023). The kit's `<hp-switch-row>`, `<hp-slider>` (which sends on `slider-change`, the tank's reading as its marker) and `<hp-seg>` are the controls.
// It listens to its water heater itself, since it is open over any tab while the pane behind it is paused, and exists only while it is open.
// Must not: read an entity but through `readWaterHeaters`, or open or close a sheet itself.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {DeviceAsker} from './ask.ts';
import {WATER_HEATER_SHEET} from './sheets.ts';
import {readWaterHeaters, waterHeaterIds, waterHeaterSheet, type WaterHeaterInputs} from './water-heaters.ts';
import sheetCss from './sheet.css?inline';
import own from './water-heater-sheet.element.css?inline';
import type {PanelStore} from '../core/store.ts';
import {waterHeaterCommands} from '../providers/device-commands.ts';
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

/** The fill is heat's orange, the hue of the heating tiles' wash (`--tile-wash-heat`) at full strength; the fallback is the same colour for a sheet drawn where the token is not declared. */
const HEAT_TONE = 'var(--tile-glow-heat, #e0643a)';

export class WaterHeaterSheet extends LitElement {
  static override properties = {heaterId: {}};
  /** Which water heater: the id the tile asked for, bound by the pane from the sheet host's detail. */
  declare heaterId: string | undefined;

  static override styles = [common, unsafeCSS(forShadow(sheetCss)), unsafeCSS(forShadow(own))];

  private readonly storeController = new StoreController(this, {
    ids: store => {
      const heater = this.find(store);
      return heater ? waterHeaterIds([heater]) : [];
    },
  });
  private readonly runner = new DeviceAsker(this, () => this.storeController.store.t, 'water-heater');
  private heater: WaterHeaterInputs | undefined;

  constructor() {
    super();
    // `glass`, the theme and the design as host attributes, which sheet.css's frame rules test (the darker label ink on light glass, the Material action block)
    new AppearanceConsumer(this);
    this.heaterId = undefined;
  }

  private find({hass, config, names}: PanelStore): WaterHeaterInputs | undefined {
    if (!this.heaterId || !hass) return undefined;
    return readWaterHeaters(hass, config, names).find(heater => heater.id === this.heaterId);
  }

  protected override willUpdate(): void {
    this.heater = this.find(this.storeController.store);
  }

  protected override render() {
    const {heater} = this;
    if (!heater) return nothing;
    const {t} = this.storeController.store;
    const view = waterHeaterSheet(heater, this.runner.overlay, t);
    return html`<hp-sheet
      .open=${true}
      .icon=${'therm'}
      .color=${'var(--m-orange)'}
      .heading=${view.heading}
      .closeLabel=${t('devices.close')}
      @sheet-close=${this.dismiss}
    >
      <div slot="sub">${view.state}</div>
      ${
        view.target
          ? html`<div class="dslide" data-slider="target">
              <span>${view.target.label}<b>${view.target.text}</b></span>
              <hp-slider
                .value=${view.target.value}
                .min=${view.target.min}
                .max=${view.target.max}
                .detents=${'step'}
                .tone=${HEAT_TONE}
                .markers=${view.target.marker === null ? [] : [view.target.marker]}
                .label=${view.target.label}
                .valueText=${view.target.text}
                ?disabled=${!view.enabled}
                @slider-change=${(e: CustomEvent<SliderDetail>) =>
                  this.runner.send(waterHeaterCommands.setTemperature(heater.id, Number(e.detail.value)))}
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
                .value=${view.modes.value}
                .disabled=${!view.enabled}
                @change=${(e: CustomEvent<SegChangeDetail>) =>
                  this.runner.send(waterHeaterCommands.setMode(heater.id, e.detail.value))}
              ></hp-seg>
            </div>`
          : nothing
      }
      ${
        view.away
          ? html`<hp-switch-row
              data-control="away"
              .heading=${view.away.label}
              .line=${view.away.line}
              .checked=${view.away.on}
              .disabled=${!view.enabled}
              .label=${view.away.label}
              @change=${(e: CustomEvent<SwitchChangeDetail>) =>
                this.runner.send(waterHeaterCommands.setAway(heater.id, e.detail.checked))}
            ></hp-switch-row>`
          : nothing
      }
    </hp-sheet>`;
  }

  protected override updated(): void {
    // a water heater Home Assistant no longer lists has no sheet to show: the host is asked to close it
    if (!this.heater && this.heaterId && this.storeController.store.hass) this.dismiss();
  }

  private readonly dismiss = (event?: Event): void => {
    event?.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(WATER_HEATER_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-water-heater-sheet': WaterHeaterSheet;
  }
}

if (!customElements.get('hp-water-heater-sheet')) customElements.define('hp-water-heater-sheet', WaterHeaterSheet);
