// <hp-battery-sheet>: the list of every battery of the house, the lowest first, each with its percent (or Low, or Normal); the low ones are marked.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `batterySheet`, the pure view. It listens to the batteries itself, since it is open over any tab
// while the pane behind it is paused, and exists only while it is open. The list is read only: a battery has no command.
// Must not: read an entity but through `readBatteries`, send a command, or open or close a sheet itself.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {batteryIds, batterySheet, readBatteries} from './batteries.ts';
import {BATTERY_SHEET} from './sheets.ts';
import own from './battery-sheet.element.css?inline';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../ui/events.ts';
import '../ui/sheet.ts'; // defines <hp-sheet>
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';

export class BatterySheet extends LitElement {
  static override styles = [common, unsafeCSS(forShadow(own))];

  private readonly storeController = new StoreController(this, {
    ids: ({hass, config, names}) => (hass ? batteryIds(readBatteries(hass, config, names)) : []),
  });

  protected override render() {
    const {store} = this.storeController;
    const {hass, t} = store;
    if (!hass) return nothing;
    const view = batterySheet(readBatteries(hass, store.config, store.names), t);
    return html`<hp-sheet
      .open=${true}
      .icon=${'bolt'}
      .color=${'var(--t-warn)'}
      .heading=${view.heading}
      .closeLabel=${t('devices.close')}
      @sheet-close=${this.dismiss}
    >
      <div slot="sub">${view.sub}</div>
      <ul class="blist">
        ${repeat(
          view.rows,
          row => row.id,
          row =>
            html`<li class="brow ${row.low ? 'low' : ''}" data-entity=${row.id}>
              <b>${row.name}</b><span>${row.figure}</span>
            </li>`,
        )}
      </ul>
    </hp-sheet>`;
  }

  private readonly dismiss = (event?: Event): void => {
    event?.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(BATTERY_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-battery-sheet': BatterySheet;
  }
}

if (!customElements.get('hp-battery-sheet')) customElements.define('hp-battery-sheet', BatterySheet);
