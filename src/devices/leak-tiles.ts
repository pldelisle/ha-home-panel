// <hp-leak-tiles>: the house's leak sensors, or one room's, as a row of `<hp-device-tile>`s under a heading: Dry, or Leak with the attention glow. A tap does nothing.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `leakTile`, the pure view. Its owner (the Security pane or a room's part) reads the sensors and hands them down.
// Must not: read an entity itself, send a command, or open a sheet (a leak sensor has none).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {leakTile, type LeakInputs} from './leaks.ts';
import tilesCss from './tiles.css?inline';
import own from './leak-tiles.element.css?inline';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import '../ui/device-tile.ts'; // defines <hp-device-tile>

export class LeakTiles extends LitElement {
  static override properties = {leaks: {attribute: false}};
  /** The leak sensors to draw, read by the owner. */
  declare leaks: readonly LeakInputs[];

  static override styles = [common, unsafeCSS(forShadow(tilesCss)), unsafeCSS(forShadow(own))];

  // the catalog only: the owner hands the sensors down on every change it hears
  private readonly storeController = new StoreController(this, {ids: () => []});

  constructor() {
    super();
    this.leaks = [];
    new AppearanceConsumer(this);
  }

  protected override render() {
    if (!this.leaks.length) return nothing;
    const {t} = this.storeController.store;
    return html`<h3 class="heading">${t('devices.leak.heading')}</h3>
      <div class="devrow">
        ${repeat(
          this.leaks,
          leak => leak.id,
          leak => {
            const {model} = leakTile(leak, t);
            return html`<hp-device-tile
              data-entity=${leak.id}
              .kind=${model.kind}
              .name=${model.name}
              .state=${model.state}
              .tone=${model.tone ?? 'neutral'}
              .active=${model.active === true}
              .attention=${model.attention === true}
              .icon=${model.icon}
              .unavailable=${model.unavailable === true}
            ></hp-device-tile>`;
          },
        )}
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-leak-tiles': LeakTiles;
  }
}

if (!customElements.get('hp-leak-tiles')) customElements.define('hp-leak-tiles', LeakTiles);
