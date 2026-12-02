// <hp-valve-tiles>: a room's valves as a row of `<hp-device-tile>`s under a heading: a tap closes an open valve and asks before it opens a closed one,
// and the tile's aside opens the valve's sheet.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `valveTile`, the pure view; `ValveAsker` runs the commands and holds the question (ADR 0023, ADR 0036).
// Must not: read an entity itself, open a valve before its dialog's button, or draw the sheet (the Devices pane does, over the screen).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {VALVE_SHEET} from './sheets.ts';
import {ValveAsker} from './valve-ask.ts';
import {valveTile, type ValveInputs} from './valves.ts';
import askCss from './ask.css?inline';
import tilesCss from './tiles.css?inline';
import own from './valve-tiles.element.css?inline';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetRequestEvent} from '../ui/events.ts';
import {ico} from '../ui/icons.ts';
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import '../ui/device-tile.ts'; // defines <hp-device-tile>

export class ValveTiles extends LitElement {
  static override properties = {valves: {attribute: false}};
  /** The valves to draw, read by the owner. */
  declare valves: readonly ValveInputs[];

  static override styles = [
    common,
    button,
    unsafeCSS(forShadow(askCss)),
    unsafeCSS(forShadow(tilesCss)),
    unsafeCSS(forShadow(own)),
  ];

  // the catalog only: the owner hands the valves down on every change it hears
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly asker = new ValveAsker(this, () => this.storeController.store.t);

  constructor() {
    super();
    this.valves = [];
    new AppearanceConsumer(this);
  }

  protected override willUpdate(): void {
    this.asker.checkValves(this.valves);
  }

  protected override render() {
    if (!this.valves.length) return nothing;
    const {t} = this.storeController.store;
    return html`<h3 class="heading">${t('devices.valve.heading')}</h3>
      <div class="devrow">
        ${repeat(
          this.valves,
          valve => valve.id,
          valve => {
            const {model, tap} = valveTile(valve, this.asker.overlay, t);
            return html`<hp-device-tile
              data-entity=${valve.id}
              .kind=${model.kind ?? ''}
              .name=${model.name}
              .state=${model.state}
              .tone=${model.tone ?? 'neutral'}
              .active=${model.active === true}
              .level=${model.level}
              .icon=${model.icon}
              .unavailable=${model.unavailable === true}
              .acts=${model.acts === true}
              @tile-tap=${() => {
                if (tap) this.asker.act(valve, tap);
              }}
              ><button
                slot="aside"
                type="button"
                class="details btn-clear round"
                aria-label=${t('devices.details', {name: valve.name})}
                @click=${() => this.dispatchEvent(new SheetRequestEvent(VALVE_SHEET, {id: valve.id}))}
              >
                ${ico('more', 18)}
              </button></hp-device-tile
            >`;
          },
        )}
      </div>
      ${this.asker.render()}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-valve-tiles': ValveTiles;
  }
}

if (!customElements.get('hp-valve-tiles')) customElements.define('hp-valve-tiles', ValveTiles);
