// <hp-timer-tiles>: a room's timers as a row of `<hp-device-tile>`s under a heading: a tap starts an idle or paused timer and pauses a running one, and the
// time left counts down on the tile.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `timerTile`, the pure view; the kit's `TickController` draws it again every second while a timer
// runs and skips the tick when none does, and the clock is read here, once per draw, and handed to the model as `now`. The count is the browser's from the
// entity's `finishes_at`: Home Assistant is asked nothing each second. The device layer's `DeviceAsker` holds the overlay, so a tap shows at once (ADR 0023).
// The count is text, not motion, so Reduce Motion keeps it. The tile's aside button asks for the sheet, which the Devices pane draws over the screen.
// Must not: read an entity itself, send a command but through the runner, or draw the sheet.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {DeviceAsker} from './ask.ts';
import {TIMER_SHEET} from './sheets.ts';
import {isCounting, timerTile, type TimerInputs} from './timers.ts';
import tilesCss from './tiles.css?inline';
import own from './timer-tiles.element.css?inline';
import {timerCommands} from '../providers/device-commands.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {TickController} from '../ui/controllers/tick.ts';
import {SheetRequestEvent} from '../ui/events.ts';
import {ico} from '../ui/icons.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import '../ui/device-tile.ts'; // defines <hp-device-tile>

/** The count is drawn again this often, in milliseconds: it moves by the second. */
const COUNT_MS = 1_000;

export class TimerTiles extends LitElement {
  static override properties = {timers: {attribute: false}};
  /** The timers to draw, read by the owner. */
  declare timers: readonly TimerInputs[];

  static override styles = [common, unsafeCSS(forShadow(tilesCss)), unsafeCSS(forShadow(own))];

  // the catalog only: the owner hands the timers down on every change it hears
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly runner = new DeviceAsker(this, () => this.storeController.store.t, 'timer');

  constructor() {
    super();
    this.timers = [];
    new AppearanceConsumer(this);
    // no redraw while no timer runs, or while the browser tab is hidden
    new TickController(
      this,
      COUNT_MS,
      () => !document.hidden && this.timers.some(timer => isCounting(timer, this.runner.overlay, Date.now())),
    );
  }

  protected override render() {
    if (!this.timers.length) return nothing;
    const {t} = this.storeController.store;
    const now = Date.now();
    return html`<h3 class="heading">${t('devices.timer.heading')}</h3>
      <div class="devrow">
        ${repeat(
          this.timers,
          timer => timer.id,
          timer => {
            const {model, tap} = timerTile(timer, this.runner.overlay, t, now);
            return html`<hp-device-tile
              data-entity=${timer.id}
              .kind=${model.kind}
              .name=${model.name}
              .state=${model.state}
              .tone=${model.tone ?? 'neutral'}
              .active=${model.active === true}
              .icon=${model.icon}
              .counting=${model.counting === true}
              .unavailable=${model.unavailable === true}
              .acts=${model.acts === true}
              .hint=${model.hint}
              @tile-tap=${() => {
                if (tap !== null) this.runner.send(timerCommands[tap](timer.id));
              }}
              ><button
                slot="aside"
                type="button"
                class="details"
                aria-label=${t('devices.details', {name: timer.name})}
                @click=${() => this.dispatchEvent(new SheetRequestEvent(TIMER_SHEET, {id: timer.id}))}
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
    'hp-timer-tiles': TimerTiles;
  }
}

if (!customElements.get('hp-timer-tiles')) customElements.define('hp-timer-tiles', TimerTiles);
