// <hp-todo-sheet>: one to-do list's sheet: its items with their due dates, a check on each, and one field that adds an item. Due dates are shown, never edited;
// reordering and deleting are out of scope (spec 31).
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `todoSheet`, the pure view; the device layer's `DeviceAsker` runs the commands and holds the
// asked-for status (ADR 0023), so a checked item is struck at once and, if the call fails, the runner releases the hold and the item is as it was.
// It follows its list's items itself (`TodoItemsController`), since it is open over any tab while the pane behind it is paused, and exists only while it is open.
// Must not: read an entity but through `readTodos`, keep a checkbox's own state (the model says it), or open or close a sheet itself.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {live} from 'lit/directives/live.js';
import {repeat} from 'lit/directives/repeat.js';
import {DeviceAsker} from './ask.ts';
import {TODO_SHEET} from './sheets.ts';
import {TodoItemsController} from './todo-items.ts';
import {readTodos, todoIds, todoSheet, type TodoInputs} from './todos.ts';
import own from './todo-sheet.element.css?inline';
import type {PanelStore} from '../core/store.ts';
import {todoCommands} from '../providers/device-commands.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../ui/events.ts';
import {ico} from '../ui/icons.ts';
import '../ui/sheet.ts'; // defines <hp-sheet>
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';

export class TodoSheet extends LitElement {
  static override properties = {todoId: {}, adding: {state: true}};
  /** Which list: the id the tile asked for, bound by the pane from the sheet host's detail. */
  declare todoId: string | undefined;
  /** An item is on its way: the Add button waits, so a second tap does not add it twice. */
  declare private adding: boolean;

  static override styles = [common, button, unsafeCSS(forShadow(own))];

  private readonly storeController = new StoreController(this, {
    ids: store => {
      const todo = this.find(store);
      return todo ? todoIds([todo]) : [];
    },
  });
  private readonly items = new TodoItemsController(this, store => {
    const todo = this.find(store);
    return todo ? todoIds([todo]) : [];
  });
  private readonly runner = new DeviceAsker(this, () => this.storeController.store.t, 'todo');
  private todo: TodoInputs | undefined;

  constructor() {
    super();
    this.todoId = undefined;
    this.adding = false;
  }

  private find({hass, config, names}: PanelStore): TodoInputs | undefined {
    if (!this.todoId || !hass) return undefined;
    return readTodos(hass, config, names).find(todo => todo.id === this.todoId);
  }

  protected override willUpdate(): void {
    this.todo = this.find(this.storeController.store);
  }

  protected override render() {
    const {todo} = this;
    if (!todo) return nothing;
    const {t, fmt} = this.storeController.store;
    const view = todoSheet(todo, this.items.items(todo.id), this.runner.overlay, t, fmt, this.items.failed(todo.id));
    return html`<hp-sheet
      .open=${true}
      .icon=${'check'}
      .color=${'var(--m-blue)'}
      .heading=${view.heading}
      .closeLabel=${t('devices.close')}
      @sheet-close=${this.dismiss}
    >
      <div slot="sub">${view.state}</div>
      ${
        view.empty
          ? html`<p class="tnote" data-empty>${view.empty}</p>`
          : html`<ul class="titems" aria-label=${view.heading}>
              ${repeat(
                view.items,
                item => item.uid,
                item =>
                  html`<li>
                    <label class="titem${item.done ? ' done' : ''}" data-uid=${item.uid}>
                      <input
                        type="checkbox"
                        .checked=${live(item.done)}
                        ?disabled=${!view.canCheck}
                        @change=${(e: Event) => this.check(todo.id, item.uid, (e.target as HTMLInputElement).checked)}
                      />
                      <span class="tbox" aria-hidden="true">${ico('check', 16)}</span>
                      <span class="ttext">
                        <span class="tsum">${item.summary}</span>
                        ${item.due ? html`<span class="tdue">${item.due}</span>` : nothing}
                      </span>
                    </label>
                  </li>`,
              )}
            </ul>`
      }
      ${
        view.add
          ? html`<form class="tadd" @submit=${(e: SubmitEvent) => this.add(e, todo.id)}>
              <input
                class="tfield"
                type="text"
                name="item"
                autocomplete="off"
                .enterKeyHint=${'done'}
                aria-label=${view.add.label}
                placeholder=${view.add.label}
              />
              <button class="abtn" type="submit" ?disabled=${this.adding}>${view.add.button}</button>
            </form>`
          : nothing
      }
    </hp-sheet>`;
  }

  protected override updated(): void {
    // a list Home Assistant no longer has leaves no sheet to show: the host is asked to close it
    if (!this.todo && this.todoId && this.storeController.store.hass) this.dismiss();
  }

  // the item is struck at once (the held status); a failure releases it and the runner says why
  private check(id: string, uid: string, done: boolean): void {
    this.runner.send(todoCommands.setDone(id, uid, done));
  }

  // the field is emptied once Home Assistant took the item, and kept when it did not, so the words typed are not lost
  private async add(event: SubmitEvent, id: string): Promise<void> {
    event.preventDefault();
    const field = (event.target as HTMLFormElement).elements.namedItem('item') as HTMLInputElement;
    const summary = field.value.trim();
    if (!summary || this.adding) return;
    this.adding = true;
    let accepted: boolean;
    try {
      accepted = await this.runner.run(todoCommands.add(id, summary));
    } finally {
      this.adding = false;
    }
    if (accepted && field.value.trim() === summary) field.value = '';
  }

  private readonly dismiss = (event?: Event): void => {
    event?.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(TODO_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-todo-sheet': TodoSheet;
  }
}

if (!customElements.get('hp-todo-sheet')) customElements.define('hp-todo-sheet', TodoSheet);
