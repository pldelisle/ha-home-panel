// <hp-listed-tiles>: the calendars, the to-do lists and the batteries of one group of the Devices pane, as rows of `<hp-device-tile>`s under a heading each, one tile per entity.
// Home draws these three as one tile for the house; the pane lists them one at a time, as it lists every counted entity. A tap asks for the entity's sheet (the agenda, the list, the batteries' list), which the Devices pane draws.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `calendarEntry`, `todoEntry` and `batteryEntry`, the pure views. Its owner reads the entities and hands them down.
// Must not: read an entity itself, send a command, or draw a sheet.
import {LitElement, html, nothing, unsafeCSS, type TemplateResult} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import type {BatteryInputs} from './batteries.ts';
import type {CalendarInputs} from './calendars.ts';
import {batteryEntry, calendarEntry, todoEntry} from './overview.ts';
import {BATTERY_SHEET, CALENDAR_SHEET, TODO_SHEET} from './sheets.ts';
import type {TodoInputs} from './todos.ts';
import tilesCss from './tiles.css?inline';
import own from './listed-tiles.element.css?inline';
import type {TileModel} from '../ui/device-tile-view.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetRequestEvent} from '../ui/events.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import '../ui/device-tile.ts'; // defines <hp-device-tile>

export class ListedTiles extends LitElement {
  static override properties = {
    calendars: {attribute: false},
    todos: {attribute: false},
    batteries: {attribute: false},
  };
  /** The calendars to draw, read by the owner. */
  declare calendars: readonly CalendarInputs[];
  /** The to-do lists to draw. */
  declare todos: readonly TodoInputs[];
  /** The batteries to draw. */
  declare batteries: readonly BatteryInputs[];

  static override styles = [common, unsafeCSS(forShadow(tilesCss)), unsafeCSS(forShadow(own))];

  // the catalog only: the owner hands the entities down on every change it hears
  private readonly storeController = new StoreController(this, {ids: () => []});

  constructor() {
    super();
    this.calendars = [];
    this.todos = [];
    this.batteries = [];
    new AppearanceConsumer(this);
  }

  private row<T extends {id: string}>(
    heading: string,
    entries: readonly T[],
    model: (entry: T) => TileModel,
    tap: (entry: T) => SheetRequestEvent | null,
  ): TemplateResult | typeof nothing {
    if (!entries.length) return nothing;
    return html`<h3 class="heading">${heading}</h3>
      <div class="devrow">
        ${repeat(
          entries,
          entry => entry.id,
          entry => {
            const m = model(entry);
            return html`<hp-device-tile
              data-entity=${entry.id}
              .kind=${m.kind ?? ''}
              .name=${m.name}
              .state=${m.state}
              .tone=${m.tone ?? 'neutral'}
              .active=${m.active === true}
              .attention=${m.attention === true}
              .icon=${m.icon}
              .unavailable=${m.unavailable === true}
              .acts=${m.acts === true}
              .hint=${m.hint}
              @tile-tap=${() => {
                const event = tap(entry);
                if (event) this.dispatchEvent(event);
              }}
            ></hp-device-tile>`;
          },
        )}
      </div>`;
  }

  protected override render() {
    const {t} = this.storeController.store;
    return html`${this.row(
      t('devices.calendar.heading'),
      this.calendars,
      calendar => calendarEntry(calendar, t),
      calendar => (calendar.available ? new SheetRequestEvent(CALENDAR_SHEET) : null),
    )}${this.row(
      t('devices.todo.heading'),
      this.todos,
      todo => todoEntry(todo, (_key, current) => current, t),
      todo => (todo.available ? new SheetRequestEvent(TODO_SHEET, {id: todo.id}) : null),
    )}${this.row(
      t('devices.battery.title'),
      this.batteries,
      battery => batteryEntry(battery, t),
      () => new SheetRequestEvent(BATTERY_SHEET),
    )}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-listed-tiles': ListedTiles;
  }
}

if (!customElements.get('hp-listed-tiles')) customElements.define('hp-listed-tiles', ListedTiles);
