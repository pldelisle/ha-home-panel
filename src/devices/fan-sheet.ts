// <hp-fan-sheet>: one fan's sheet: its switch, the speed slider, the presets, oscillation and direction, each only when the fan has it.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `fanSheet`, the pure view; the device layer's `DeviceAsker` runs the commands and holds
// the asked-for values (ADR 0023). The kit's `<hp-switch-row>`, `<hp-slider>` (which sends on `slider-change`, ticking at the fan's own steps) and `<hp-seg>` are the controls.
// It listens to its fan itself, since it is open over any tab while the pane behind it is paused, and exists only while it is open.
// Must not: read an entity but through `readFans`, or open or close a sheet itself.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {DeviceAsker} from './ask.ts';
import {fanIds, fanSheet, readFans, snapSpeed, type FanInputs} from './fans.ts';
import {FAN_SHEET} from './sheets.ts';
import sheetCss from './sheet.css?inline';
import own from './fan-sheet.element.css?inline';
import type {PanelStore} from '../core/store.ts';
import {fanCommands} from '../providers/device-commands.ts';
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

export class FanSheet extends LitElement {
  static override properties = {fanId: {}};
  /** Which fan: the id the tile asked for, bound by the pane from the sheet host's detail. */
  declare fanId: string | undefined;

  static override styles = [common, unsafeCSS(forShadow(sheetCss)), unsafeCSS(forShadow(own))];

  private readonly storeController = new StoreController(this, {
    ids: store => {
      const fan = this.find(store);
      return fan ? fanIds([fan]) : [];
    },
  });
  private readonly runner = new DeviceAsker(this, () => this.storeController.store.t, 'fan');
  private fan: FanInputs | undefined;

  constructor() {
    super();
    // `glass`, the theme and the design as host attributes, which sheet.css's frame rules test (the darker label ink on light glass, the Material action block)
    new AppearanceConsumer(this);
    this.fanId = undefined;
  }

  private find({hass, config, names}: PanelStore): FanInputs | undefined {
    if (!this.fanId || !hass) return undefined;
    return readFans(hass, config, names).find(fan => fan.id === this.fanId);
  }

  protected override willUpdate(): void {
    this.fan = this.find(this.storeController.store);
  }

  protected override render() {
    const {fan} = this;
    if (!fan) return nothing;
    const {t} = this.storeController.store;
    const view = fanSheet(fan, this.runner.overlay, t);
    return html`<hp-sheet
      .open=${true}
      .icon=${'fan'}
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
        @change=${(e: CustomEvent<SwitchChangeDetail>) => this.runner.send(fanCommands.turn(fan.id, e.detail.checked))}
      ></hp-switch-row>
      ${
        view.speed
          ? html`<div class="dslide" data-slider="speed">
              <span>${view.speed.label}<b>${view.speed.value} %</b></span>
              <hp-slider
                .value=${view.speed.value}
                .step=${view.speed.step}
                .detents=${view.speed.detents}
                .label=${view.speed.label}
                .valueText=${`${view.speed.value} %`}
                ?disabled=${!view.enabled}
                @slider-change=${(e: CustomEvent<SliderDetail>) =>
                  this.runner.send(fanCommands.setPercentage(fan.id, snapSpeed(fan, Number(e.detail.value))))}
              ></hp-slider>
            </div>`
          : nothing
      }
      ${
        view.presets
          ? html`<div class="dslide" data-control="preset">
              <span>${view.presets.label}</span>
              <hp-seg
                .label=${view.presets.label}
                .options=${view.presets.options}
                .value=${view.presets.value ?? undefined}
                .disabled=${!view.enabled}
                @change=${(e: CustomEvent<SegChangeDetail>) => this.runner.send(fanCommands.setPreset(fan.id, e.detail.value))}
              ></hp-seg>
            </div>`
          : nothing
      }
      ${
        view.oscillate
          ? html`<hp-switch-row
              data-control="oscillate"
              .heading=${view.oscillate.label}
              .line=${view.oscillate.line}
              .checked=${view.oscillate.on}
              .disabled=${!view.enabled}
              .label=${view.oscillate.label}
              @change=${(e: CustomEvent<SwitchChangeDetail>) => this.runner.send(fanCommands.oscillate(fan.id, e.detail.checked))}
            ></hp-switch-row>`
          : nothing
      }
      ${
        view.direction
          ? html`<div class="dslide" data-control="direction">
              <span>${view.direction.label}</span>
              <hp-seg
                .label=${view.direction.label}
                .options=${view.direction.options}
                .value=${view.direction.value}
                .disabled=${!view.enabled}
                @change=${(e: CustomEvent<SegChangeDetail<'forward' | 'reverse'>>) =>
                  this.runner.send(fanCommands.setDirection(fan.id, e.detail.value))}
              ></hp-seg>
            </div>`
          : nothing
      }
    </hp-sheet>`;
  }

  protected override updated(): void {
    // a fan Home Assistant no longer lists has no sheet to show: the host is asked to close it
    if (!this.fan && this.fanId && this.storeController.store.hass) this.dismiss();
  }

  private readonly dismiss = (event?: Event): void => {
    event?.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(FAN_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-fan-sheet': FanSheet;
  }
}

if (!customElements.get('hp-fan-sheet')) customElements.define('hp-fan-sheet', FanSheet);
