// <hp-air-room>: one purifier's card in the Air detail: the room and its level as a `<hp-device-tile>` in the air tone, seven tiles that open their reading's history, and its controls (`<hp-air-controls>`).
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model's `RoomDetail`; the controls are their own element, which holds a tap in the panel's overlay store and sends the command (ADR 0023).
// A tile is a button: a tap asks the shell for the history's sheet (`air.history`, `{metric, room}`), which the pane draws.
// Must not: read an entity or the store's state (the detail hands it `room`), word a string, send a command (the controls do), or draw the history (the pane does).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import './air-controls.ts'; // defines <hp-air-controls>
import type {HistoryRequest, Metric} from './history.ts';
import type {RoomDetail} from './model.ts';
import {purifierTileModel} from './purifier-tile.ts';
import roomOwn from './room-card.element.css?inline';
import {HISTORY_SHEET} from './sheets.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {SheetRequestEvent} from '../../ui/events.ts';
import {lens} from '../../ui/lens.ts';
import {figureCell} from '../../ui/figure-cell.ts';
import '../../ui/device-tile.ts'; // defines <hp-device-tile>
import {tile as kitTile} from '../../ui/tile.ts';
import {common, glass, tiles} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class AirRoom extends LitElement {
  static override properties = {
    room: {attribute: false},
  };
  /** The room as the owner's model says it, held values included. */
  declare room: RoomDetail | undefined;

  // The element's own rules, its card and what only its tree has, are in room-card.element.css.
  static override styles = [common, glass, tiles, unsafeCSS(forShadow(roomOwn))];

  constructor() {
    super();
    this.room = undefined;
    // `glass` and `compact` come from the shell as host attributes the card's rules test
    new AppearanceConsumer(this);
  }

  // the card is an inner element: the glass's lens is looked up from the root the rule's element is in, and a host is in the detail's
  protected override render() {
    const {room} = this;
    if (!room) return nothing;
    const {kind, name, state, tone, active, attention, object, icon} = purifierTileModel(room);
    return html`<div class=${`aqcard hp-glass lv${room.tone}`}>
        <h3 class="sr">${room.name}</h3>
        <hp-device-tile
          class="aqtile"
          .kind=${kind}
          .name=${name}
          .state=${state}
          .tone=${tone ?? 'neutral'}
          .active=${active ?? false}
          .attention=${attention ?? false}
          .object=${object}
          .icon=${icon}
        ></hp-device-tile>
        <div class="tiles aqt">
          ${repeat(
            room.tiles,
            tile => tile.metric,
            tile =>
              kitTile(
                html`<div class="k">${tile.label}</div>
                  ${figureCell(tile)}`,
                {
                  leads: {description: tile.opens, onTap: () => this.openHistory(room, tile.metric)},
                  classes: {hi: tile.high},
                },
              ),
          )}
        </div>
        <hp-air-controls .room=${room}></hp-air-controls>
      </div>
      ${lens}`;
  }

  // a tile asks for its reading's history: the shell opens the sheet, and the pane draws it
  private openHistory(room: RoomDetail, metric: Metric): void {
    this.dispatchEvent(new SheetRequestEvent(HISTORY_SHEET, {metric, room: room.id} satisfies HistoryRequest));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-air-room': AirRoom;
  }
}

if (!customElements.get('hp-air-room')) customElements.define('hp-air-room', AirRoom);
