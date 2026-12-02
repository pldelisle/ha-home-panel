// <hp-humidifier-tiles>: a room's humidifiers as a row of `<hp-device-tile>`s under a heading: a tap turns one on or off, a slide sets its target
// within its own limits, and the tile's aside opens the humidifier's sheet.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `humidifierTile`, the pure view; the device layer's `DeviceAsker` runs the commands and holds
// the asked-for values (ADR 0023), so the tile says the new target at once.
// Must not: read an entity itself, or draw the sheet (the Devices pane does, over the screen).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {DeviceAsker} from './ask.ts';
import {humidifierTile, snapTarget, type HumidifierInputs} from './humidifiers.ts';
import {HUMIDIFIER_SHEET} from './sheets.ts';
import tilesCss from './tiles.css?inline';
import own from './humidifier-tiles.element.css?inline';
import {humidifierCommands} from '../providers/device-commands.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import type {LevelDetail} from '../ui/device-tile.ts';
import {SheetRequestEvent} from '../ui/events.ts';
import {ico} from '../ui/icons.ts';
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import '../ui/device-tile.ts'; // defines <hp-device-tile>

export class HumidifierTiles extends LitElement {
  static override properties = {humidifiers: {attribute: false}};
  /** The humidifiers to draw, read by the owner. */
  declare humidifiers: readonly HumidifierInputs[];

  static override styles = [common, button, unsafeCSS(forShadow(tilesCss)), unsafeCSS(forShadow(own))];

  // the catalog only: the owner hands the humidifiers down on every change it hears
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly runner = new DeviceAsker(this, () => this.storeController.store.t, 'humidifier');

  constructor() {
    super();
    this.humidifiers = [];
    new AppearanceConsumer(this);
  }

  protected override render() {
    if (!this.humidifiers.length) return nothing;
    const {t} = this.storeController.store;
    return html`<h3 class="heading">${t('devices.humidifier.heading')}</h3>
      <div class="devrow">
        ${repeat(
          this.humidifiers,
          humidifier => humidifier.id,
          humidifier => {
            const {model, tap} = humidifierTile(humidifier, this.runner.overlay, t);
            return html`<hp-device-tile
              data-entity=${humidifier.id}
              .kind=${model.kind ?? ''}
              .name=${model.name}
              .state=${model.state}
              .tone=${model.tone ?? 'neutral'}
              .active=${model.active === true}
              .level=${model.level}
              .icon=${model.icon}
              .unavailable=${model.unavailable === true}
              .acts=${model.acts === true}
              .slide=${model.slide === true}
              @tile-tap=${() => {
                if (tap !== null) this.runner.send(humidifierCommands.turn(humidifier.id, tap));
              }}
              @level-change=${(e: CustomEvent<LevelDetail>) =>
                this.runner.send(
                  humidifierCommands.setHumidity(humidifier.id, snapTarget(humidifier, e.detail.level * 100)),
                )}
              ><button
                slot="aside"
                type="button"
                class="details btn-clear round"
                aria-label=${t('devices.details', {name: humidifier.name})}
                @click=${() => this.dispatchEvent(new SheetRequestEvent(HUMIDIFIER_SHEET, {id: humidifier.id}))}
              >
                ${ico('more', 18)}
              </button></hp-device-tile
            >`;
          },
        )}
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-humidifier-tiles': HumidifierTiles;
  }
}

if (!customElements.get('hp-humidifier-tiles')) customElements.define('hp-humidifier-tiles', HumidifierTiles);
