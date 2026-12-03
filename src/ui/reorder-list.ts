// <hp-reorder-list>: the kit's list an admin reorders: a row for each item with a drag handle, Move up, Move down and Remove, and an Add button at the end.
// Pattern: controlled component over a humble object (Meszaros, xUnit Test Patterns), with the kit's `DragReorderController` for the drag (ADR 0019): `items` down; `move`, `remove` and `add` up. The handle takes the
// pointer and nothing else does, so the buttons keep their taps; the buttons are the way for a keyboard and a screen reader, who get the same `move`. After a button moves a row the focus stays on that button.
// A `fixed` list has no Remove and no Add: its rows are a set the owner keeps whole (House settings' People), and only their order changes.
// A row can show its owner's content instead of its words (`own`, a slot named by the row's key), as a form's list of blocks does with each element's fields.
// Must not: hold the items (its owner does, and sets `items` back after each event), know what a row stands for, or draw the field that Add opens.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {DragReorderController, moveBy} from './controllers/drag-reorder.ts';
import {StoreController} from './controllers/store-controller.ts';
import {ico} from './icons.ts';
import reorderOwn from './reorder-list.element.css?inline';
import {common} from './styles/index.ts';
import {forShadow} from './styles/host.ts';

/** One row: the key the owner knows it by and the words it shows; an `own` row shows instead what its owner puts in the slot named by its key (a form's fields), and its words still name its buttons. */
export interface ReorderItem {
  key: string;
  label: string;
  own?: boolean;
}

/** A row was moved, by a button or a drag, to the place `to` (an index among the items as they will be). */
export interface MoveDetail {
  key: string;
  from: number;
  to: number;
}

/** A row's Remove was pressed. */
export interface RemoveDetail {
  key: string;
}

type Control = 'up' | 'down' | 'remove';

export class HpReorderList extends LitElement {
  static override properties = {
    items: {attribute: false},
    label: {},
    addLabel: {},
    disabled: {type: Boolean, reflect: true},
    fixed: {type: Boolean},
  };
  /** The rows, in order. */
  declare items: readonly ReorderItem[];
  /** What a screen reader calls the list. */
  declare label: string;
  /** The Add button's words; empty, the catalog's "Add". */
  declare addLabel: string;
  /** Read-only: every button is disabled and the handle takes no drag. */
  declare disabled: boolean;
  /** No Remove and no Add: only the order changes. */
  declare fixed: boolean;

  static override styles = [common, unsafeCSS(forShadow(reorderOwn))];

  private readonly storeController = new StoreController(this, {ids: () => []});
  private dragKey: string | null = null;
  private pressed: {to: number; control: Control} | null = null;
  private readonly drag = new DragReorderController(this, {
    enabled: () => !this.disabled,
    keys: () => this.items.map(i => i.key),
    keyOf: unit => unit.dataset.key,
    onReorder: keys => {
      const key = this.dragKey;
      if (key === null) return;
      this.emitMove(key, keys.indexOf(key));
    },
  });

  constructor() {
    super();
    this.items = [];
    this.label = '';
    this.addLabel = '';
    this.disabled = false;
    this.fixed = false;
    new AppearanceConsumer(this);
  }

  // after a button moved a row, the focus goes back to that button in the row's new place (to its twin at an end of the list, where it is now disabled); the place, not the key, finds it,
  // since an owner that keys its rows by their index gives the moved row a new key
  protected override updated(): void {
    const pressed = this.pressed;
    if (!pressed) return;
    this.pressed = null;
    const row = this.renderRoot.querySelectorAll<HTMLElement>('li')[pressed.to];
    const wanted = row?.querySelector<HTMLButtonElement>(`[data-control="${pressed.control}"]`);
    const twin = row?.querySelector<HTMLButtonElement>(`[data-control="${pressed.control === 'up' ? 'down' : 'up'}"]`);
    (wanted && !wanted.disabled ? wanted : twin)?.focus();
  }

  protected override render() {
    const {t} = this.storeController.store;
    const rows = this.drag.arrange(this.items, i => i.key);
    const last = this.items.length - 1;
    return html`<ul
        role="list"
        aria-label=${this.label || nothing}
        @pointerdown=${this.onPointerDown}
        @pointermove=${this.drag.onPointerMove}
        @pointerup=${this.drag.onPointerUp}
        @pointercancel=${this.drag.onPointerUp}
      >
        ${repeat(
          rows,
          i => i.key,
          item => {
            const index = this.items.findIndex(i => i.key === item.key);
            const name = item.label;
            return html`<li
              data-key=${item.key}
              ?data-lifted=${this.drag.lifted === item.key}
              ?data-own=${item.own === true}
            >
              <span class="handle" aria-hidden="${this.disabled}" title=${t('form.list.drag', {name})}
                >${ico('grip', 20)}</span
              >
              ${item.own ? html`<div class="name own"><slot name=${item.key}></slot></div>` : html`<span class="name">${name}</span>`}
              <button
                type="button"
                class="up"
                data-control="up"
                aria-label=${t('form.list.up', {name})}
                ?disabled=${this.disabled || index <= 0}
                @click=${() => this.moveByButton(item.key, -1, 'up')}
              >
                ${ico('chev', 20)}
              </button>
              <button
                type="button"
                class="down"
                data-control="down"
                aria-label=${t('form.list.down', {name})}
                ?disabled=${this.disabled || index === last}
                @click=${() => this.moveByButton(item.key, 1, 'down')}
              >
                ${ico('chev', 20)}
              </button>
              ${
                this.fixed
                  ? nothing
                  : html`<button
                      type="button"
                      data-control="remove"
                      aria-label=${t('form.list.remove', {name})}
                      ?disabled=${this.disabled}
                      @click=${() =>
                        this.dispatchEvent(new CustomEvent<RemoveDetail>('remove', {detail: {key: item.key}}))}
                    >
                      ${ico('minus', 20)}
                    </button>`
              }
            </li>`;
          },
        )}
      </ul>
      ${
        this.fixed
          ? nothing
          : html`<button
              type="button"
              class="add"
              ?disabled=${this.disabled}
              @click=${() => this.dispatchEvent(new CustomEvent('add'))}
            >
              ${ico('plus', 18)}<span>${this.addLabel || t('form.list.add')}</span>
            </button>`
      }`;
  }

  // only the handle starts a drag: a tap on a button is a tap
  private readonly onPointerDown = (e: PointerEvent): void => {
    const handle = e
      .composedPath()
      .find((n): n is HTMLElement => n instanceof HTMLElement && n.classList.contains('handle'));
    if (!handle || this.disabled) return;
    this.dragKey = handle.parentElement?.dataset.key ?? null;
    this.drag.onPointerDown(e);
  };

  private moveByButton(key: string, step: number, control: Control): void {
    const keys = this.items.map(i => i.key);
    const next = moveBy(keys, key, step);
    if (!next) return;
    this.pressed = {to: next.indexOf(key), control};
    this.emitMove(key, next.indexOf(key));
  }

  private emitMove(key: string, to: number): void {
    const from = this.items.findIndex(i => i.key === key);
    if (from < 0 || to < 0 || from === to) return;
    this.dispatchEvent(new CustomEvent<MoveDetail>('move', {detail: {key, from, to}}));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-reorder-list': HpReorderList;
  }
}

if (!customElements.get('hp-reorder-list')) customElements.define('hp-reorder-list', HpReorderList);
