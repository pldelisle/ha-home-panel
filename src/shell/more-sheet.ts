// <hp-more-sheet>: the phone's More sheet, the sections the bar does not hold, one summary tile each, in its own shadow root.
// Pattern: humble object (Meszaros, xUnit Test Patterns) drawn from the dock's rows after the bar, composing the kit's <hp-sheet> for its chrome;
// properties down, events up (Lit docs, Events): a tile's `tile-open` becomes the kit's `TabSelectEvent`; the sheet's `sheet-close` passes through.
// Below the sections it lists the rooms, a Rooms heading and a row for each, since the phone has no room cards (ADR 0039, #511): the kit's list rows (`.arow`).
// Must not: draw a sheet's chrome, choose the tab, listen for Escape or know which sheet is open (the shell and its host do), or import a feature.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import '../ui/sheet.ts';
import '../ui/stat-tile.ts';
import type {TileOpenDetail} from '../ui/stat-tile.ts';
import {ico} from '../ui/icons.ts';
import {common, list, more} from '../ui/styles/index.ts';
import type {FeatureDescriptor, FeatureKey} from '../ui/feature.ts';
import {TabSelectEvent} from '../ui/events.ts';
import {isFeatureKey} from './features.ts';
import {roomIcon, type Room} from './room.ts';
import moreSheetOwn from './more-sheet.element.css?inline';
import {forShadow} from '../ui/styles/host.ts';

/** In edit mode a section of the list is hidden from the dock (its badge, or Delete on it): the shell saves it. */
export class HideSectionEvent extends CustomEvent<{key: FeatureKey}> {
  constructor(key: FeatureKey) {
    super('hide-section', {bubbles: true, composed: true, detail: {key}});
  }
}

export class MoreSheet extends LitElement {
  static override properties = {
    features: {attribute: false},
    shown: {attribute: false},
    rooms: {attribute: false},
    roomColor: {},
    summaries: {attribute: false},
    current: {},
    open: {type: Boolean, reflect: true},
    editing: {type: Boolean},
  };
  /** The sections it lists: the dock's rows after the phone's bar (`dockRows`), in the dock's order. */
  declare features: readonly FeatureDescriptor[];
  /** Which tabs this house shows; a section it hides is not listed. */
  declare shown: Readonly<Partial<Record<FeatureKey, boolean>>>;
  /** The rooms of the house, from the shell (`roomList`): a row each under the sections. */
  declare rooms: readonly Room[];
  /** The colour token of the rooms' icons: Home's. */
  declare roomColor: string;
  /** The word under each section, in the panel's language; none for a section that has nothing to say. */
  declare summaries: Readonly<Partial<Record<FeatureKey, string | null>>>;
  /** The tab shown: its tile carries the ring. */
  declare current: FeatureKey;
  declare open: boolean;
  /** Edit mode is on (an admin arranging the dock): each section carries a remove badge, and Delete on a tile hides it. */
  declare editing: boolean;
  // the tile that takes focus once the list is drawn again without the one that was hidden
  private refocus: FeatureKey | undefined;

  // `display: contents`: the sheet is `position: fixed`, so the host takes no room in the frame it sits in
  // The element's own rules, its `:host` and what only its tree has, are in more-sheet.element.css.
  static override styles = [common, more, list, unsafeCSS(forShadow(moreSheetOwn))];

  // the sheet's words are catalog messages, so it asks the store for `t`; it reads no entity
  private readonly store = new StoreController(this, {ids: () => []});
  // `compact` and `large-text` as host attributes, which the list's rule tests
  private readonly appearance = new AppearanceConsumer(this);

  constructor() {
    super();

    this.features = [];
    this.shown = {};
    this.rooms = [];
    this.roomColor = 'var(--c-grid)';
    this.summaries = {};
    this.current = 'home';
    this.open = false;
    this.editing = false;
  }

  protected override render() {
    const {t} = this.store.store;
    return html`<hp-sheet
      .open=${this.open}
      .icon=${'more'}
      .color=${'var(--c-home)'}
      .heading=${t('more.title')}
      .closeLabel=${t('more.close')}
    >
      <div slot="sub">${t('more.sub')}</div>
      <div class="morelist" id="morelist" @keydown=${this.onKey}>${this.open ? this.renderTiles() : nothing}</div>
      ${this.open ? this.renderRooms() : nothing}
    </hp-sheet>`;
  }

  // The tiles exist only while the sheet is open: a tablet never opens it, and a phone draws six tiles when it is asked to. In edit mode each is in a cell with its remove badge (a real button here: this is no tablist).
  private renderTiles() {
    const {t} = this.store.store;
    return repeat(
      this.features.filter(f => this.shown[f.key] !== false),
      f => f.key,
      f => {
        const tile = html`<hp-stat-tile
          .key=${f.key}
          .icon=${f.icon}
          .size=${22}
          .label=${t(f.title)}
          .sub=${this.summaries[f.key] ?? ''}
          .color=${f.color}
          .tone=${f.key === this.current ? 'list sel' : 'list'}
          @tile-open=${this.select}
        ></hp-stat-tile>`;
        return this.editing
          ? html`<div class="morecell" data-key=${f.key}>
              ${tile}
              <button
                type="button"
                class="morerm"
                aria-label=${t('arrange.remove', {name: t(f.title)})}
                @click=${() => this.hide(f.key)}
              >
                ${ico('minus', 14)}
              </button>
            </div>`
          : tile;
      },
    );
  }

  // Delete or Backspace on a tile hides its section, in edit mode; focus goes to the next tile once the list is drawn again.
  private readonly onKey = (e: KeyboardEvent): void => {
    if (!this.editing || (e.key !== 'Delete' && e.key !== 'Backspace') || e.altKey || e.ctrlKey || e.metaKey) return;
    const cell = e
      .composedPath()
      .find((n): n is HTMLElement => n instanceof HTMLElement && n.classList.contains('morecell'));
    const key = cell?.dataset.key;
    if (!key || !isFeatureKey(key)) return;
    e.preventDefault();
    this.hide(key);
  };

  private hide(key: FeatureKey): void {
    const cells = [...this.renderRoot.querySelectorAll<HTMLElement>('.morecell')];
    const at = cells.findIndex(c => c.dataset.key === key);
    this.refocus = (cells[at + 1] ?? cells[at - 1])?.dataset.key as FeatureKey | undefined;
    this.dispatchEvent(new HideSectionEvent(key));
  }

  protected override updated(): void {
    if (this.refocus === undefined) return;
    const cell = [...this.renderRoot.querySelectorAll<HTMLElement>('.morecell')].find(
      c => c.dataset.key === this.refocus,
    );
    cell?.querySelector('hp-stat-tile')?.shadowRoot?.querySelector<HTMLElement>('button')?.focus();
    if (cell) this.refocus = undefined;
  }

  // One row for each room, under a Rooms heading; a tap asks for the room as a tile asks for its section.
  private renderRooms() {
    if (!this.rooms.length) return nothing;
    const {t} = this.store.store;
    return html`<h3 class="roomshead" id="roomshead">${t('nav.rooms')}</h3>
      <div class="att morerooms" id="morerooms" role="group" aria-labelledby="roomshead">
        ${repeat(
          this.rooms,
          room => room.areaId,
          room =>
            html`<button
              type="button"
              class="arow"
              data-room=${room.areaId}
              @click=${() => this.selectRoom(room.areaId)}
            >
              <span class="ic acc" style="--acc: ${this.roomColor}">${ico(roomIcon(room.name), 20)}</span>
              <span class="at"><b>${room.name}</b></span>
            </button>`,
        )}
      </div>`;
  }

  private selectRoom(areaId: string): void {
    this.dispatchEvent(new TabSelectEvent({room: areaId}));
  }

  // A tile says which one was tapped; the shell decides what that does, so the sheet turns it into its own event.
  private readonly select = (e: CustomEvent<TileOpenDetail>): void => {
    e.stopPropagation();
    const {key} = e.detail;
    if (isFeatureKey(key)) this.dispatchEvent(new TabSelectEvent(key));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-more-sheet': MoreSheet;
  }
}

if (!customElements.get('hp-more-sheet')) customElements.define('hp-more-sheet', MoreSheet);
