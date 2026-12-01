// <hp-battery-tiles>: the house's one battery tile, drawn only while a battery is low: it says how many and names the lowest, and a tap opens the list.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `batteryTile`, the pure view, with a store controller on the ids `readBatteries` reads (ADR 0012),
// so the tile comes and goes as a battery crosses the threshold. Its owner (Home's pane) only places it.
// Must not: send a command, or draw the sheet (the Devices pane does, over the screen).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {batteryIds, batteryTile, readBatteries} from './batteries.ts';
import {BATTERY_SHEET} from './sheets.ts';
import tilesCss from './tiles.css?inline';
import own from './battery-tiles.element.css?inline';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetRequestEvent} from '../ui/events.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import '../ui/device-tile.ts'; // defines <hp-device-tile>

export class BatteryTiles extends LitElement {
  static override styles = [common, unsafeCSS(forShadow(tilesCss)), unsafeCSS(forShadow(own))];

  private readonly storeController = new StoreController(this, {
    ids: ({hass, config, names}) => (hass ? batteryIds(readBatteries(hass, config, names)) : []),
  });

  constructor() {
    super();
    new AppearanceConsumer(this);
  }

  protected override render() {
    const {store} = this.storeController;
    const {hass} = store;
    const model = hass ? batteryTile(readBatteries(hass, store.config, store.names), store.t) : null;
    if (!model) return nothing;
    return html`<div class="devrow">
      <hp-device-tile
        data-kind="battery"
        .kind=${model.kind}
        .name=${model.name}
        .state=${model.state}
        .tone=${model.tone ?? 'neutral'}
        .active=${model.active === true}
        .attention=${model.attention === true}
        .icon=${model.icon}
        .acts=${model.acts === true}
        .hint=${model.hint}
        @tile-tap=${() => this.dispatchEvent(new SheetRequestEvent(BATTERY_SHEET))}
      ></hp-device-tile>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-battery-tiles': BatteryTiles;
  }
}

if (!customElements.get('hp-battery-tiles')) customElements.define('hp-battery-tiles', BatteryTiles);
