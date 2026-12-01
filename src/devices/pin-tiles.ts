// <hp-pin-tiles>: the pinned sensors of Home, or of one room, as a row of `<hp-device-tile>`s under a heading: the name, the value and its unit,
// and, for a numeric sensor the recorder has statistics for, a sparkline of its last 24 hours in the tile's aside (spec 31, B14).
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `pinTile` and `pinSpark`, the pure views; the history comes through the panel's statistics
// cache by `PinHistory`, asked once for each numeric pin and again only when the cache would let it go, whatever the sensor's own rate of change.
// It hides itself when it has no pin to show, as `<hp-todo-tiles>` does, and is paused with `active` (Home is the tab shown, or the room is): a hidden Home reads no
// entity and asks the recorder for nothing. A pin has nothing to open, so its tile is no button.
// Must not: read an entity but through `readPins`, send a command, call the API client (only the cache, through `PinHistory`), or draw a pin of another place.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, svg, unsafeCSS, type PropertyValues} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {PinHistory} from './pin-history.ts';
import {numericPins, pinSpark, pinTile, pinsInArea, pinsOnHome, readPins, type PinInputs} from './pins.ts';
import tilesCss from './tiles.css?inline';
import own from './pin-tiles.element.css?inline';
import type {StatisticsCache} from '../core/statistics-cache.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {TickController} from '../ui/controllers/tick.ts';
import {statisticsCacheContext} from '../ui/contexts.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import '../ui/device-tile.ts'; // defines <hp-device-tile>

export class PinTiles extends LitElement {
  static override properties = {areaId: {attribute: false}, active: {type: Boolean}};
  /** The room whose pins to draw, by area id; null draws Home's. */
  declare areaId: string | null;
  /** The pane or room that holds the pins is the one shown: a hidden Home neither ticks nor asks the recorder. Rooms draw only while shown, so it is true by default. */
  declare active: boolean;

  static override styles = [common, unsafeCSS(forShadow(tilesCss)), unsafeCSS(forShadow(own))];

  // every pin's sensor, wherever it shows: the config is the list, and the house answers which are here
  private readonly storeController = new StoreController(this, {
    ids: store => store.config.pins.map(pin => pin.entity),
  });
  private cache: StatisticsCache | undefined;
  private readonly history = new PinHistory(this, () => ({cache: this.cache, store: this.storeController.store}));
  private pins: PinInputs[] = [];

  constructor() {
    super();
    this.areaId = null;
    this.active = true;
    new AppearanceConsumer(this);
    // the panel's one cache (ADR 0028)
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
        this.requestUpdate();
      },
    });
    // each minute the window of the line moves on, and once the cache would let the rows go they are asked for again
    new TickController(this, 60_000, () => this.active && this.pins.some(pin => pin.value !== null));
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.history.release();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const all = store.hass ? readPins(store.hass, store.config, store.names) : [];
    this.pins = this.areaId === null ? pinsOnHome(all) : pinsInArea(all, this.areaId);
    this.hidden = this.pins.length === 0;
    if (this.active) this.history.ask(numericPins(this.pins).map(pin => pin.id));
  }

  protected override render() {
    if (!this.pins.length) return nothing;
    const {t, fmt} = this.storeController.store;
    const now = Date.now();
    // Home has no heading above its sections but the pane's own, so its pins' is a level 2; in a room it follows the room's title at level 3
    const heading = t('devices.pin.heading');
    return html`${this.areaId === null ? html`<h2 class="heading">${heading}</h2>` : html`<h3 class="heading">${heading}</h3>`}
      <div class="devrow">
        ${repeat(
          this.pins,
          pin => pin.key,
          pin => {
            const {model} = pinTile(pin, fmt, t);
            const spark = pinSpark(pin, this.history.rowsOf(pin.id), now, t);
            return html`<hp-device-tile
              data-entity=${pin.id}
              .kind=${model.kind ?? ''}
              .name=${model.name}
              .state=${model.state}
              .tone=${model.tone ?? 'neutral'}
              .icon=${model.icon}
              .unavailable=${model.unavailable === true}
              >${
                spark
                  ? html`<svg
                      slot="aside"
                      class="spark"
                      viewBox="0 0 64 26"
                      role="img"
                      aria-label=${spark.label}
                      focusable="false"
                    >
                      ${svg`<path class="fill" d=${spark.area}></path><path class="line" d=${spark.line}></path>`}
                    </svg>`
                  : nothing
              }</hp-device-tile
            >`;
          },
        )}
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-pin-tiles': PinTiles;
  }
}

if (!customElements.get('hp-pin-tiles')) customElements.define('hp-pin-tiles', PinTiles);
