// <hp-water-heater-tiles>: a room's water heaters as a row of `<hp-device-tile>`s under a heading: the tank's temperature and mode, and a tap opens the
// heater's sheet; a water heater its switch drives opens Energy's water heater sheet instead, which has its history and its On and Off.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `waterHeaterTile`, the pure view; the device layer's `DeviceAsker` holds the overlay, so a
// command sent from the sheet shows on the tile at once (ADR 0023).
// Must not: read an entity itself, send a command, or draw the sheet (the Devices pane does, over the screen).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {DeviceAsker} from './ask.ts';
import {WATER_HEATER_SHEET} from './sheets.ts';
import {ENERGY_WATER_SHEET} from '../providers/water-heater-switch.ts';
import {waterHeaterTile, type WaterHeaterInputs} from './water-heaters.ts';
import tilesCss from './tiles.css?inline';
import own from './water-heater-tiles.element.css?inline';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetRequestEvent} from '../ui/events.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import '../ui/device-tile.ts'; // defines <hp-device-tile>

export class WaterHeaterTiles extends LitElement {
  static override properties = {heaters: {attribute: false}};
  /** The water heaters to draw, read by the owner. */
  declare heaters: readonly WaterHeaterInputs[];

  static override styles = [common, unsafeCSS(forShadow(tilesCss)), unsafeCSS(forShadow(own))];

  // the catalog only: the owner hands the water heaters down on every change it hears
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly runner = new DeviceAsker(this, () => this.storeController.store.t, 'water-heater');

  constructor() {
    super();
    this.heaters = [];
    new AppearanceConsumer(this);
  }

  protected override render() {
    if (!this.heaters.length) return nothing;
    const {t} = this.storeController.store;
    return html`<h3 class="heading">${t('devices.waterHeater.heading')}</h3>
      <div class="devrow">
        ${repeat(
          this.heaters,
          heater => heater.id,
          heater => {
            const {model} = waterHeaterTile(heater, this.runner.overlay, t);
            return html`<hp-device-tile
              data-entity=${heater.id}
              .kind=${model.kind}
              .name=${model.name}
              .state=${model.state}
              .tone=${model.tone ?? 'neutral'}
              .active=${model.active === true}
              .object=${model.object}
              .unavailable=${model.unavailable === true}
              .acts=${model.acts === true}
              .hint=${model.hint}
              @tile-tap=${() => {
                if (!heater.available) return;
                this.dispatchEvent(
                  heater.switched
                    ? new SheetRequestEvent(ENERGY_WATER_SHEET)
                    : new SheetRequestEvent(WATER_HEATER_SHEET, {id: heater.id}),
                );
              }}
            ></hp-device-tile>`;
          },
        )}
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-water-heater-tiles': WaterHeaterTiles;
  }
}

if (!customElements.get('hp-water-heater-tiles')) customElements.define('hp-water-heater-tiles', WaterHeaterTiles);
