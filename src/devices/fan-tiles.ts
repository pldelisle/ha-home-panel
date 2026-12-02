// <hp-fan-tiles>: a room's fans as a row of `<hp-device-tile>`s under a heading: a tap turns one on or off, a slide sets its speed in the fan's own
// steps, and the tile's aside opens the fan's sheet.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `fanTile`, the pure view; the device layer's `DeviceAsker` runs the commands and holds
// the asked-for values (ADR 0023), so the tile says the new speed at once.
// Must not: read an entity itself, or draw the sheet (the Devices pane does, over the screen).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {DeviceAsker} from './ask.ts';
import {fanTile, snapSpeed, type FanInputs} from './fans.ts';
import {FAN_SHEET} from './sheets.ts';
import tilesCss from './tiles.css?inline';
import own from './fan-tiles.element.css?inline';
import {fanCommands} from '../providers/device-commands.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import type {LevelDetail} from '../ui/device-tile.ts';
import {SheetRequestEvent} from '../ui/events.ts';
import {ico} from '../ui/icons.ts';
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import '../ui/device-tile.ts'; // defines <hp-device-tile>

export class FanTiles extends LitElement {
  static override properties = {fans: {attribute: false}};
  /** The fans to draw, read by the owner. */
  declare fans: readonly FanInputs[];

  static override styles = [common, button, unsafeCSS(forShadow(tilesCss)), unsafeCSS(forShadow(own))];

  // the catalog only: the owner hands the fans down on every change it hears
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly runner = new DeviceAsker(this, () => this.storeController.store.t, 'fan');

  constructor() {
    super();
    this.fans = [];
    new AppearanceConsumer(this);
  }

  protected override render() {
    if (!this.fans.length) return nothing;
    const {t} = this.storeController.store;
    return html`<h3 class="heading">${t('devices.fan.heading')}</h3>
      <div class="devrow">
        ${repeat(
          this.fans,
          fan => fan.id,
          fan => {
            const {model, tap} = fanTile(fan, this.runner.overlay, t);
            return html`<hp-device-tile
              data-entity=${fan.id}
              .name=${model.name}
              .state=${model.state}
              .tone=${model.tone ?? 'neutral'}
              .active=${model.active === true}
              .level=${model.level}
              .object=${model.object}
              .unavailable=${model.unavailable === true}
              .acts=${model.acts === true}
              .slide=${model.slide === true}
              @tile-tap=${() => {
                if (tap !== null) this.runner.send(fanCommands.turn(fan.id, tap));
              }}
              @level-change=${(e: CustomEvent<LevelDetail>) =>
                this.runner.send(fanCommands.setPercentage(fan.id, snapSpeed(fan, e.detail.level * 100)))}
              ><button
                slot="aside"
                type="button"
                class="details btn-clear round"
                aria-label=${t('devices.details', {name: fan.name})}
                @click=${() => this.dispatchEvent(new SheetRequestEvent(FAN_SHEET, {id: fan.id}))}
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
    'hp-fan-tiles': FanTiles;
  }
}

if (!customElements.get('hp-fan-tiles')) customElements.define('hp-fan-tiles', FanTiles);
