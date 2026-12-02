// <hp-cover-tiles>: covers (a room's blinds, the house's garage doors) as a row of `<hp-device-tile>`s under a heading: a tap opens, closes or
// stops, a garage door asks before it opens, a blind slides to a position, and the tile's aside opens the cover's sheet.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `coverTile`, the pure view; `CoverAsker` runs the commands and holds the question (ADR 0023, ADR 0036).
// Its owner (Security, or the Devices subject's room part) reads the covers and names the heading; the tiles read the panel's overlay so a tap shows Opening at once.
// Must not: read an entity itself, open a garage door before its dialog's button, or draw the sheet (the Devices pane does, over the screen).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {CoverAsker} from './cover-ask.ts';
import {coverTile, type CoverInputs} from './covers.ts';
import {COVER_SHEET} from './sheets.ts';
import askCss from './ask.css?inline';
import tilesCss from './tiles.css?inline';
import own from './cover-tiles.element.css?inline';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import type {LevelDetail} from '../ui/device-tile.ts';
import {SheetRequestEvent} from '../ui/events.ts';
import {ico} from '../ui/icons.ts';
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import '../ui/device-tile.ts'; // defines <hp-device-tile>

export class CoverTiles extends LitElement {
  static override properties = {covers: {attribute: false}, heading: {}};
  /** The covers to draw, read by the owner. */
  declare covers: readonly CoverInputs[];
  /** The row's heading, worded by the owner. */
  declare heading: string;

  static override styles = [
    common,
    button,
    unsafeCSS(forShadow(askCss)),
    unsafeCSS(forShadow(tilesCss)),
    unsafeCSS(forShadow(own)),
  ];

  // the catalog only: the owner hands the covers down on every change it hears
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly asker = new CoverAsker(this, () => this.storeController.store.t);

  constructor() {
    super();
    this.covers = [];
    this.heading = '';
    new AppearanceConsumer(this);
  }

  protected override willUpdate(): void {
    this.asker.checkCovers(this.covers);
  }

  protected override render() {
    if (!this.covers.length) return nothing;
    const {t} = this.storeController.store;
    return html`<h3 class="heading">${this.heading}</h3>
      <div class="devrow">
        ${repeat(
          this.covers,
          cover => cover.id,
          cover => {
            const {model, tap} = coverTile(cover, this.asker.overlay, t);
            return html`<hp-device-tile
              data-entity=${cover.id}
              .kind=${model.kind ?? ''}
              .name=${model.name}
              .state=${model.state}
              .tone=${model.tone ?? 'neutral'}
              .active=${model.active === true}
              .attention=${model.attention === true}
              .level=${model.level}
              .object=${model.object}
              .unavailable=${model.unavailable === true}
              .acts=${model.acts === true}
              .slide=${model.slide === true}
              @tile-tap=${() => {
                if (tap) this.asker.act(cover, tap);
              }}
              @level-change=${(e: CustomEvent<LevelDetail>) => this.asker.position(cover, e.detail.level * 100)}
              ><button
                slot="aside"
                type="button"
                class="details btn-clear round"
                aria-label=${t('devices.details', {name: cover.name})}
                @click=${() => this.dispatchEvent(new SheetRequestEvent(COVER_SHEET, {id: cover.id}))}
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
    'hp-cover-tiles': CoverTiles;
  }
}

if (!customElements.get('hp-cover-tiles')) customElements.define('hp-cover-tiles', CoverTiles);
