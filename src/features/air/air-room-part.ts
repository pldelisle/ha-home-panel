// <hp-air-room-part>: the Air part of a room view: the room's purifier cards, as the Air tab draws them. The whole detail (every room and the outside air) is the Air tab's and Home's Air tile's to open, not the room's: its button took a row for nothing.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `roomDetailsIn`, the Air model cut to one area (ADR 0039): the same `<hp-air-room>` cards,
// read by `readAir`, and a card runs the same commands as on the Air tab. A tile's tap asks for its history (`air.history`); the Air pane stays in the page behind it (`overSheets`), so the room view stays.
// Must not: draw a sheet, call the API (the cards do, through their commands), read an entity itself, or hold a string the household reads.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import './room-card.ts'; // defines <hp-air-room>
import partOwn from './air-room-part.element.css?inline';
import {airIds} from './ids.ts';
import {readAir} from './inputs.ts';
import {roomDetailsIn, type RoomDetail} from './model.ts';
import {registriesOf} from '../../core/registry.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import type {Overlay} from '../../ui/overlay-store.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class AirRoomPart extends LitElement {
  static override properties = {
    areaId: {},
  };
  /** The area of the room shown, set by the room view. */
  declare areaId: string;

  // The element's own rules, its `:host` and the cards' column, are in air-room-part.element.css.
  static override styles = [common, unsafeCSS(forShadow(partOwn))];

  private readonly storeController = new StoreController(this, {ids: store => airIds(store)});
  private readonly appearance = new AppearanceConsumer(this);
  // a held mode or speed shows in the card at once (ADR 0023), as on the Air tab
  private readonly optimistic = new OptimisticController(this);
  private readonly overlay: Overlay = (key, current) => this.optimistic.read(key, current);
  private rooms: RoomDetail[] = [];

  constructor() {
    super();
    this.areaId = '';
  }

  protected override willUpdate(): void {
    const {store} = this.storeController;
    const {hass} = store;
    if (!hass) return;
    const inputs = readAir(hass.states, registriesOf(hass), store.names, store.config);
    this.rooms = roomDetailsIn(inputs, this.areaId, {
      now: Date.now(),
      t: store.t,
      fmt: store.fmt,
      overlay: this.overlay,
    });
  }

  protected override render() {
    if (!this.rooms.length) return nothing;
    return html`${repeat(
      this.rooms,
      room => room.id,
      room => html`<hp-air-room .room=${room}></hp-air-room>`,
    )}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-air-room-part': AirRoomPart;
  }
}

if (!customElements.get('hp-air-room-part')) customElements.define('hp-air-room-part', AirRoomPart);
