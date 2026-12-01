// <hp-vacuum-tiles>: a room's robot vacuums as a row of `<hp-device-tile>`s under a heading: a tap opens the vacuum's sheet.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `vacuumTile`, the pure view; the device layer's `DeviceAsker` holds the overlay, so a
// command sent from the sheet shows on the tile at once (ADR 0023).
// Must not: read an entity itself, send a command, or draw the sheet (the Devices pane does, over the screen).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {DeviceAsker} from './ask.ts';
import {VACUUM_SHEET} from './sheets.ts';
import {vacuumTile, type VacuumInputs} from './vacuums.ts';
import tilesCss from './tiles.css?inline';
import own from './vacuum-tiles.element.css?inline';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetRequestEvent} from '../ui/events.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import '../ui/device-tile.ts'; // defines <hp-device-tile>

export class VacuumTiles extends LitElement {
  static override properties = {vacuums: {attribute: false}};
  /** The vacuums to draw, read by the owner. */
  declare vacuums: readonly VacuumInputs[];

  static override styles = [common, unsafeCSS(forShadow(tilesCss)), unsafeCSS(forShadow(own))];

  // the catalog only: the owner hands the vacuums down on every change it hears
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly runner = new DeviceAsker(this, () => this.storeController.store.t, 'vacuum');

  constructor() {
    super();
    this.vacuums = [];
    new AppearanceConsumer(this);
  }

  protected override render() {
    if (!this.vacuums.length) return nothing;
    const {t} = this.storeController.store;
    return html`<h3 class="heading">${t('devices.vacuum.heading')}</h3>
      <div class="devrow">
        ${repeat(
          this.vacuums,
          vacuum => vacuum.id,
          vacuum => {
            const {model} = vacuumTile(vacuum, this.runner.overlay, t);
            return html`<hp-device-tile
              data-entity=${vacuum.id}
              .kind=${model.kind}
              .name=${model.name}
              .state=${model.state}
              .tone=${model.tone ?? 'neutral'}
              .active=${model.active === true}
              .attention=${model.attention === true}
              .object=${model.object}
              .unavailable=${model.unavailable === true}
              .acts=${model.acts === true}
              .hint=${model.hint}
              @tile-tap=${() => {
                if (vacuum.available) this.dispatchEvent(new SheetRequestEvent(VACUUM_SHEET, {id: vacuum.id}));
              }}
            ></hp-device-tile>`;
          },
        )}
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-vacuum-tiles': VacuumTiles;
  }
}

if (!customElements.get('hp-vacuum-tiles')) customElements.define('hp-vacuum-tiles', VacuumTiles);
