// <hp-todo-tiles>: the house's to-do lists as a row of `<hp-device-tile>`s under a heading, one tile per list, for Home: a tile says how many items are
// left and the first one, and a tap opens the list's sheet. It draws nothing, and hides itself, in a house with no list.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `todoTile`, the pure view; the items come from the device layer's `TodoItemsController`, and
// the panel's overlay shows a checked item as done at once, so the tile's count and first item follow a tap in the sheet (ADR 0023).
// Paused with `active` (Home is the tab shown): a hidden Home reads no entity and follows no list, and its lists are subscribed again when it returns.
// Must not: send a command, draw the sheet (the Devices pane does, over the screen), or read an entity but through `readTodos`.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {TODO_SHEET} from './sheets.ts';
import {TodoItemsController} from './todo-items.ts';
import {readTodos, todoIds, todoTile, type TodoInputs} from './todos.ts';
import tilesCss from './tiles.css?inline';
import own from './todo-tiles.element.css?inline';
import type {PanelStore} from '../core/store.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {OptimisticController} from '../ui/controllers/optimistic.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetRequestEvent} from '../ui/events.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import '../ui/device-tile.ts'; // defines <hp-device-tile>

const listsOf = ({hass, config, names}: Pick<PanelStore, 'hass' | 'config' | 'names'>): TodoInputs[] =>
  hass ? readTodos(hass, config, names) : [];

export class TodoTiles extends LitElement {
  static override styles = [common, unsafeCSS(forShadow(tilesCss)), unsafeCSS(forShadow(own))];

  private readonly storeController = new StoreController(this, {ids: store => todoIds(listsOf(store))});
  private readonly items = new TodoItemsController(this, store => (this.active ? todoIds(listsOf(store)) : []));
  private readonly optimistic = new OptimisticController(this);
  private todos: TodoInputs[] = [];

  static override properties = {active: {type: Boolean}};
  /** Set by the Home part: Home is the tab on screen. A hidden part listens to no entity and follows no list. */
  declare active: boolean;

  constructor() {
    super();
    this.active = false;
    new AppearanceConsumer(this);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    this.todos = listsOf(this.storeController.store);
    this.hidden = this.todos.length === 0;
  }

  protected override render() {
    if (!this.todos.length) return nothing;
    const {t} = this.storeController.store;
    return html`<h2 class="heading">${t('devices.todo.heading')}</h2>
      <div class="devrow">
        ${repeat(
          this.todos,
          todo => todo.id,
          todo => {
            const {model} = todoTile(
              todo,
              this.items.items(todo.id),
              (key, current) => this.optimistic.read(key, current),
              t,
            );
            return html`<hp-device-tile
              data-entity=${todo.id}
              .kind=${model.kind}
              .name=${model.name}
              .state=${model.state}
              .line=${model.line}
              .icon=${model.icon}
              .tone=${model.tone ?? 'neutral'}
              .unavailable=${model.unavailable === true}
              .acts=${model.acts === true}
              .hint=${model.hint}
              @tile-tap=${() => {
                if (todo.available) this.dispatchEvent(new SheetRequestEvent(TODO_SHEET, {id: todo.id}));
              }}
            ></hp-device-tile>`;
          },
        )}
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-todo-tiles': TodoTiles;
  }
}

if (!customElements.get('hp-todo-tiles')) customElements.define('hp-todo-tiles', TodoTiles);
