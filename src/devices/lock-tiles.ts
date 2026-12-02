// <hp-lock-tiles>: the house's locks, or one room's, as a row of `<hp-device-tile>`s under a heading: a tap locks at once and asks before it unlocks,
// and the tile's aside opens the lock's sheet (its latch and its battery).
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `lockTile`, the pure view; `LockAsker` runs the commands and holds the question (ADR 0023, ADR 0036).
// Its owner (the Security pane or a room's part) reads the locks and hands them down; the tiles read the panel's overlay so a tap shows Locking at once.
// Must not: read an entity itself, send an unlock before its dialog's button, or draw the sheet (the pane does, over the screen).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {LockAsker} from './lock-ask.ts';
import {lockTile, type LockInputs} from './locks.ts';
import {LOCK_SHEET} from './sheets.ts';
import askCss from './ask.css?inline';
import tilesCss from './tiles.css?inline';
import own from './lock-tiles.element.css?inline';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetRequestEvent} from '../ui/events.ts';
import {ico} from '../ui/icons.ts';
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import '../ui/device-tile.ts'; // defines <hp-device-tile>

export class LockTiles extends LitElement {
  static override properties = {locks: {attribute: false}};
  /** The locks to draw, read by the owner. */
  declare locks: readonly LockInputs[];

  static override styles = [
    common,
    button,
    unsafeCSS(forShadow(askCss)),
    unsafeCSS(forShadow(tilesCss)),
    unsafeCSS(forShadow(own)),
  ];

  // the catalog only: the owner hands the locks down on every change it hears
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly asker = new LockAsker(this, () => this.storeController.store.t);

  constructor() {
    super();
    this.locks = [];
    new AppearanceConsumer(this);
  }

  protected override willUpdate(): void {
    this.asker.checkLocks(this.locks);
  }

  protected override render() {
    if (!this.locks.length) return nothing;
    const {t} = this.storeController.store;
    return html`<h3 class="heading">${t('devices.lock.heading')}</h3>
      <div class="devrow">
        ${repeat(
          this.locks,
          lock => lock.id,
          lock => {
            const {model, tap} = lockTile(lock, this.asker.overlay, t);
            return html`<hp-device-tile
              data-entity=${lock.id}
              .kind=${model.kind}
              .name=${model.name}
              .state=${model.state}
              .tone=${model.tone ?? 'neutral'}
              .active=${model.active === true}
              .attention=${model.attention === true}
              .object=${model.object}
              .icon=${model.icon}
              .unavailable=${model.unavailable === true}
              .acts=${true}
              @tile-tap=${() => {
                if (tap) this.asker.act(lock, tap);
              }}
              ><button
                slot="aside"
                type="button"
                class="details btn-clear round"
                aria-label=${t('devices.details', {name: lock.name})}
                @click=${() => this.dispatchEvent(new SheetRequestEvent(LOCK_SHEET, {id: lock.id}))}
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
    'hp-lock-tiles': LockTiles;
  }
}

if (!customElements.get('hp-lock-tiles')) customElements.define('hp-lock-tiles', LockTiles);
