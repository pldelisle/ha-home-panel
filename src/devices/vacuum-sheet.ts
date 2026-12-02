// <hp-vacuum-sheet>: one robot vacuum's sheet: its state and battery, Start, Pause, Return to the dock and Locate, and the fan speed, each only
// when the vacuum has it. Maps and rooms are out of scope (spec 31).
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `vacuumSheet`, the pure view; the device layer's `DeviceAsker` runs the commands and
// holds the asked-for state (ADR 0023). The kit's `<hp-seg>` is the fan-speed control.
// It listens to its vacuum itself, since it is open over any tab while the pane behind it is paused, and exists only while it is open.
// Must not: read an entity but through `readVacuums`, or open or close a sheet itself.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {DeviceAsker} from './ask.ts';
import {VACUUM_SHEET} from './sheets.ts';
import {readVacuums, vacuumIds, vacuumSheet, type VacuumAction, type VacuumInputs} from './vacuums.ts';
import sheetCss from './sheet.css?inline';
import own from './vacuum-sheet.element.css?inline';
import type {PanelStore} from '../core/store.ts';
import {vacuumCommands} from '../providers/device-commands.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../ui/events.ts';
import type {SegChangeDetail} from '../ui/seg.ts';
import '../ui/seg.ts'; // defines <hp-seg>
import '../ui/sheet.ts'; // defines <hp-sheet>
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';

const COMMAND: Record<VacuumAction, (id: string) => ReturnType<typeof vacuumCommands.start>> = {
  start: vacuumCommands.start,
  pause: vacuumCommands.pause,
  returnHome: vacuumCommands.returnToBase,
  locate: vacuumCommands.locate,
};

export class VacuumSheet extends LitElement {
  static override properties = {vacuumId: {}};
  /** Which vacuum: the id the tile asked for, bound by the pane from the sheet host's detail. */
  declare vacuumId: string | undefined;

  static override styles = [common, button, unsafeCSS(forShadow(sheetCss)), unsafeCSS(forShadow(own))];

  private readonly storeController = new StoreController(this, {
    ids: store => {
      const vacuum = this.find(store);
      return vacuum ? vacuumIds([vacuum]) : [];
    },
  });
  private readonly runner = new DeviceAsker(this, () => this.storeController.store.t, 'vacuum');
  private vacuum: VacuumInputs | undefined;

  constructor() {
    super();
    // the design and `glass` as host attributes, which the kit's glass buttons and the Material action block test (button.css, sheet.css)
    new AppearanceConsumer(this);
    this.vacuumId = undefined;
  }

  private find({hass, config, names}: PanelStore): VacuumInputs | undefined {
    if (!this.vacuumId || !hass) return undefined;
    return readVacuums(hass, config, names).find(vacuum => vacuum.id === this.vacuumId);
  }

  protected override willUpdate(): void {
    this.vacuum = this.find(this.storeController.store);
  }

  protected override render() {
    const {vacuum} = this;
    if (!vacuum) return nothing;
    const {t} = this.storeController.store;
    const view = vacuumSheet(vacuum, this.runner.overlay, t);
    return html`<hp-sheet
      .open=${true}
      .icon=${'house'}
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
              @click=${() => this.runner.send(COMMAND[a.action](vacuum.id))}
            >
              ${a.label}
            </button>`,
        )}
      </div>
      ${
        view.fanSpeed
          ? html`<div class="dslide" data-control="fan-speed">
              <span>${view.fanSpeed.label}</span>
              <hp-seg
                .label=${view.fanSpeed.label}
                .options=${view.fanSpeed.options}
                .value=${view.fanSpeed.value ?? undefined}
                .disabled=${!vacuum.available}
                @change=${(e: CustomEvent<SegChangeDetail>) =>
                  this.runner.send(vacuumCommands.setFanSpeed(vacuum.id, e.detail.value))}
              ></hp-seg>
            </div>`
          : nothing
      }
      ${view.battery ? html`<p class="dnote">${view.battery}</p>` : nothing}
    </hp-sheet>`;
  }

  protected override updated(): void {
    // a vacuum Home Assistant no longer lists has no sheet to show: the host is asked to close it
    if (!this.vacuum && this.vacuumId && this.storeController.store.hass) this.dismiss();
  }

  private readonly dismiss = (event?: Event): void => {
    event?.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(VACUUM_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-vacuum-sheet': VacuumSheet;
  }
}

if (!customElements.get('hp-vacuum-sheet')) customElements.define('hp-vacuum-sheet', VacuumSheet);
