// <hp-switch-tiles>: a room's plugs, switches and helpers as a row of `<hp-device-tile>`s under a heading: a tap turns one on or off at once.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `switchTile`, the pure view; the device layer's `DeviceAsker` runs the command and
// holds the asked-for state (ADR 0023), so the tile says On at once. A switch has no sheet (spec 31), so the tile has no details button.
// Must not: read an entity itself, or ask before a switch turns (none is sensitive).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {DeviceAsker} from './ask.ts';
import {switchTile, type SwitchInputs} from './switches.ts';
import tilesCss from './tiles.css?inline';
import own from './switch-tiles.element.css?inline';
import {switchCommands} from '../providers/device-commands.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import '../ui/device-tile.ts'; // defines <hp-device-tile>

export class SwitchTiles extends LitElement {
  static override properties = {switches: {attribute: false}};
  /** The switches to draw, read by the owner. */
  declare switches: readonly SwitchInputs[];

  static override styles = [common, unsafeCSS(forShadow(tilesCss)), unsafeCSS(forShadow(own))];

  // the catalog only: the owner hands the switches down on every change it hears
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly runner = new DeviceAsker(this, () => this.storeController.store.t, 'switch');

  constructor() {
    super();
    this.switches = [];
    new AppearanceConsumer(this);
  }

  protected override render() {
    if (!this.switches.length) return nothing;
    const {t} = this.storeController.store;
    return html`<h3 class="heading">${t('devices.switch.heading')}</h3>
      <div class="devrow">
        ${repeat(
          this.switches,
          s => s.id,
          s => {
            const {model, tap} = switchTile(s, this.runner.overlay, t);
            return html`<hp-device-tile
              data-entity=${s.id}
              .kind=${model.kind ?? ''}
              .name=${model.name}
              .state=${model.state}
              .tone=${model.tone ?? 'neutral'}
              .active=${model.active === true}
              .object=${model.object}
              .icon=${model.icon}
              .unavailable=${model.unavailable === true}
              .acts=${model.acts === true}
              @tile-tap=${() => {
                if (tap !== null) this.runner.send(switchCommands.turn(s.id, tap));
              }}
            ></hp-device-tile>`;
          },
        )}
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-switch-tiles': SwitchTiles;
  }
}

if (!customElements.get('hp-switch-tiles')) customElements.define('hp-switch-tiles', SwitchTiles);
