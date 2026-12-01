// <hp-rooms-sheet>: the tablet's Rooms sheet, one row for each room of the house, in its own shadow root; the dock's Rooms entry opens it (ADR 0043).
// Pattern: humble object (Meszaros, xUnit Test Patterns) composing the kit's <hp-sheet> for its chrome, as <hp-more-sheet> does; properties down, events up
// (Lit docs, Events): a row's tap becomes the kit's `TabSelectEvent` for the room, the sheet's `sheet-close` passes through.
// It lists what the shell hands it (`roomList`: the rooms that have a tile, sorted by name) and draws a row as the More sheet's rooms are drawn: the kit's list rows (`.arow`).
// Must not: draw a sheet's chrome, choose the tab, listen for Escape or know which sheet is open (the shell and its host do), or import a feature.
import {LitElement, css, html, nothing} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import '../ui/sheet.ts';
import {ico} from '../ui/icons.ts';
import {common, list} from '../ui/styles/index.ts';
import {TabSelectEvent} from '../ui/events.ts';
import {roomIcon, type Room} from './room.ts';

export class RoomsSheet extends LitElement {
  static override properties = {
    rooms: {attribute: false},
    roomColor: {},
    current: {},
    open: {type: Boolean, reflect: true},
  };
  /** The rooms of the house, from the shell (`roomList`): a row each. */
  declare rooms: readonly Room[];
  /** The colour token of the rooms' icons: Home's. */
  declare roomColor: string;
  /** The area of the room view shown, or null while a section is: its row says `aria-current`. */
  declare current: string | null;
  declare open: boolean;

  // `display: contents`: the sheet is `position: fixed`, so the host takes no room in the frame it sits in
  static override styles = [
    common,
    list,
    css`
      :host {
        display: contents;
      }
    `,
  ];

  // the sheet's words are catalog messages, so it asks the store for `t`; it reads no entity
  private readonly store = new StoreController(this, {ids: () => []});
  // `compact`, `large-text` and the design as host attributes, which the list's rules test
  private readonly appearance = new AppearanceConsumer(this);

  constructor() {
    super();
    this.rooms = [];
    this.roomColor = 'var(--c-grid)';
    this.current = null;
    this.open = false;
  }

  protected override render() {
    const {t} = this.store.store;
    return html`<hp-sheet
      .open=${this.open}
      .icon=${'door'}
      .color=${this.roomColor}
      .heading=${t('nav.rooms')}
      .closeLabel=${t('rooms.close')}
    >
      <div slot="sub">${t('rooms.sub')}</div>
      ${this.open ? this.renderRooms() : nothing}
    </hp-sheet>`;
  }

  // The rows exist only while the sheet is open, as the More sheet's tiles do.
  private renderRooms() {
    return html`<div class="att" id="roomslist" role="group" aria-label=${this.store.store.t('nav.rooms')}>
      ${repeat(
        this.rooms,
        room => room.areaId,
        room =>
          html`<button
            type="button"
            class="arow"
            data-room=${room.areaId}
            aria-current=${this.current === room.areaId ? 'true' : 'false'}
            @click=${() => this.select(room.areaId)}
          >
            <span class="ic acc" style="--acc: ${this.roomColor}">${ico(roomIcon(room.name), 20)}</span>
            <span class="at"><b>${room.name}</b></span>
          </button>`,
      )}
    </div>`;
  }

  private select(areaId: string): void {
    this.dispatchEvent(new TabSelectEvent({room: areaId}));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-rooms-sheet': RoomsSheet;
  }
}

if (!customElements.get('hp-rooms-sheet')) customElements.define('hp-rooms-sheet', RoomsSheet);
