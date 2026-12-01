// <hp-calendar-tile>: the house's one calendar tile, a row of one `<hp-device-tile>`: today's next event and how many follow it. A tap opens the agenda sheet.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `calendarTile`, the pure view; its owner reads the calendars and today's events and hands the tile down.
// Must not: read an entity itself, ask for events, draw the sheet (the Devices pane does, over the screen), or draw anything when it has no tile.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import type {CalendarTile} from './calendars.ts';
import {CALENDAR_SHEET} from './sheets.ts';
import tilesCss from './tiles.css?inline';
import own from './calendar-tile.element.css?inline';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {SheetRequestEvent} from '../ui/events.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import '../ui/device-tile.ts'; // defines <hp-device-tile>

export class CalendarTileElement extends LitElement {
  static override properties = {tile: {attribute: false}};
  /** The tile to draw, from `calendarTile`; null when the house has no calendar. */
  declare tile: CalendarTile | null;

  static override styles = [common, unsafeCSS(forShadow(tilesCss)), unsafeCSS(forShadow(own))];

  constructor() {
    super();
    this.tile = null;
    new AppearanceConsumer(this);
  }

  protected override render() {
    if (!this.tile) return nothing;
    const {model} = this.tile;
    return html`<div class="devrow">
      <hp-device-tile
        data-entity="calendar"
        .kind=${model.kind}
        .name=${model.name}
        .state=${model.state}
        .tone=${model.tone ?? 'neutral'}
        .icon=${model.icon}
        .unavailable=${model.unavailable === true}
        .acts=${model.acts === true}
        .hint=${model.hint}
        @tile-tap=${() => this.dispatchEvent(new SheetRequestEvent(CALENDAR_SHEET))}
      ></hp-device-tile>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-calendar-tile': CalendarTileElement;
  }
}

if (!customElements.get('hp-calendar-tile')) customElements.define('hp-calendar-tile', CalendarTileElement);
