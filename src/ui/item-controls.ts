// <hp-item-controls>: the controls an arranged page draws over each of its items in edit mode (spec 40, C7): a menu button at the item's top right, whose menu holds Move earlier, Move later, one entry per size
// and Remove, and a size handle at its bottom right. One element for the whole page: the remove badge (#696) at the top left is one more part of the same overlay.
// Pattern: controlled component over a humble object (Meszaros, xUnit Test Patterns): the owner hands `items` down (what each is called, its size, the sizes it may take, whether it can be removed) and hears
// `item-control` up; it decides nothing and saves nothing. The overlay stands over its parent, the page's grid, and finds each item among the parent's children by `data-key`; it measures their boxes
// (`offsetLeft` and friends, which a wobble or a lift does not move) and follows them with a `ResizeObserver`, and says whether an item can move earlier or later from the order of the items it finds
// drawn (a card with nothing to say is not one). The menu is a native popover (top layer, so no card clips it), `role="menu"`, its place, keys and focus the kit's `PopoverMenuController`
// (`popover-menu.ts`, shared with `<hp-seg>`'s overflow menu). None of the three is a stop of the Tab key (`tabindex="-1"`, still in the accessibility tree for a screen reader's own swipe and a switch): each item is one stop of the page with its name, its Enter opens the menu, which has every move, every size and Remove,
// and a walk that stopped on a menu button and a badge for each of a dozen items would put the edit bar fifty Tab presses away (the keyboard pass of #705).
// Must not: save or reorder anything, word anything (the owner hands every word down), know what an item is, take the pointer outside its controls (the items under it stay draggable), or stay on screen
// while an item is lifted (the owner sets `hidden`) or slides (the owner sets `sliding`).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import type {Size} from '../core/layout.ts';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {ItemControlEvent, type ItemAction} from './events.ts';
import {ico} from './icons.ts';
import {PopoverMenuController} from './popover-menu.ts';
import ownCss from './item-controls.element.css?inline';
import {common} from './styles/index.ts';
import {forShadow} from './styles/host.ts';

/** One item's controls: its key (the `data-key` of the grid's child), its names for a screen reader, its size and the sizes it may take, and whether it can be removed. */
export interface ItemControl {
  key: string;
  /** The size handle's name: what it does and where the item is now ("Change the size of Weather, now Large"). */
  resizeLabel: string;
  /** The menu button's, and the menu's, name ("Options for Weather"). */
  menuLabel: string;
  /** The size now. */
  size: Size;
  /** The sizes the item may take, in the order the handle goes through them; the handle and the menu's sizes are drawn only for more than one. */
  sizes: readonly Size[];
  /** Remove is offered: the menu's entry is enabled, and a remove badge is drawn at the item's top left. Until the page can remove an item, the entry is disabled and there is no badge. */
  canRemove: boolean;
  /** The badge's name ("Remove Weather"). */
  removeLabel: string;
  /** The item is on its way out (fading): its controls are not drawn. */
  leaving?: boolean;
}

/** The words every menu has: its two moves, Remove, and each size by name. */
export interface ItemControlLabels {
  earlier: string;
  later: string;
  remove: string;
  sizes: Readonly<Record<Size, string>>;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

// the menu's rows are 44px tall, with 6px around them
const ROW_PX = 44;
const PAD_PX = 12;
// the focus is given back to a control that was moved in the DOM by the redraw, for this long
const RESTORE_MS = 1_500;

export class HpItemControls extends LitElement {
  static override properties = {
    items: {attribute: false},
    labels: {attribute: false},
    sliding: {type: Boolean, reflect: true},
    boxes: {state: true},
    openKey: {state: true},
  };
  /** What to draw controls for, in the order the page has them. */
  declare items: readonly ItemControl[];
  declare labels: ItemControlLabels;
  /** The items are sliding to their places: the controls are not drawn until they have settled. */
  declare sliding: boolean;
  declare private boxes: ReadonlyMap<string, Box>;
  /** The key whose menu is open. */
  declare private openKey: string | null;

  static override styles = [common, unsafeCSS(forShadow(ownCss))];

  // reflects the design onto the host, which Material's menu is styled from
  protected readonly appearance = new AppearanceConsumer(this);
  private readonly observer = new ResizeObserver(() => this.measure());
  // the keys of the items observed, so that the observer is set again only when they change
  private watched = '';
  // the control that had the focus when an action was taken: the redraw may move it, and it is given back
  private restore: {target: () => HTMLElement | null; until: number} | null = null;
  // where the focus goes when the open menu closes without a choice, or with one: the item that opened it, else the button
  private returnTo: HTMLElement | null = null;
  private readonly menus = new PopoverMenuController(this, {
    anchorOf: menu => this.buttonOf(this.keyOf(menu), 'menu'),
    returnTo: () => this.returnTo,
    rowPx: ROW_PX,
    padPx: PAD_PX,
    onOpenChange: (menu, open) => {
      const key = this.keyOf(menu);
      // a menu that opens is the focus's now, whatever an action just before it was to be given back
      if (open) {
        this.openKey = key;
        this.restore = null;
      } else if (this.openKey === key) this.openKey = null;
    },
  });

  constructor() {
    super();
    this.items = [];
    this.labels = {earlier: '', later: '', remove: '', sizes: {s: '', w: '', t: '', l: '', x: '', row: ''}};
    this.sliding = false;
    this.boxes = new Map();
    this.openKey = null;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.parentElement) this.observer.observe(this.parentElement);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.observer.disconnect();
    this.watched = '';
  }

  /**
   * Opens the menu of the item `key` and puts the focus in it, as a press on its button does. `returnTo`, the item's own element when it was a key on the item that asked, is where the focus goes when
   * Escape or a choice closes the menu; the menu button otherwise.
   */
  openMenu(key: string, returnTo?: HTMLElement): void {
    this.returnTo = returnTo ?? null;
    void this.updateComplete.then(() => this.menus.show(this.menuOf(key)));
  }

  // the items are measured before each draw, in the same update: what is drawn is where they stand now
  protected override willUpdate(): void {
    this.measure();
    const keys = this.items.map(item => item.key).join('\n');
    if (keys === this.watched) return;
    this.watched = keys;
    this.observer.disconnect();
    if (this.parentElement) this.observer.observe(this.parentElement);
    for (const el of this.itemElements().values()) this.observer.observe(el);
  }

  protected override updated(): void {
    this.giveBackFocus();
  }

  private itemElements(): Map<string, HTMLElement> {
    const found = new Map<string, HTMLElement>();
    for (const child of this.parentElement?.children ?? []) {
      const key = child instanceof HTMLElement && !child.hidden ? child.dataset.key : undefined;
      if (key !== undefined) found.set(key, child as HTMLElement);
    }
    return found;
  }

  private measure(): void {
    const next = new Map<string, Box>();
    for (const [key, el] of this.itemElements())
      next.set(key, {x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight});
    const same =
      next.size === this.boxes.size &&
      [...next].every(([key, b]) => {
        const old = this.boxes.get(key);
        return old && old.x === b.x && old.y === b.y && old.w === b.w && old.h === b.h;
      });
    if (!same) this.boxes = next;
  }

  private keyOf(menu: HTMLElement): string {
    return menu.closest<HTMLElement>('.box')?.dataset.key ?? '';
  }

  private buttonOf(key: string, which: 'menu' | 'handle'): HTMLButtonElement | null {
    const cls = which === 'menu' ? 'menu-btn' : 'handle';
    return this.renderRoot.querySelector<HTMLButtonElement>(`.box[data-key="${CSS.escape(key)}"] .${cls}`);
  }

  private menuOf(key: string): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>(`.box[data-key="${CSS.escape(key)}"] .itemmenu`);
  }

  // a control moved in the DOM loses the focus; while the action that moved it is fresh, it has it back
  private giveBackFocus(): void {
    const want = this.restore;
    if (!want) return;
    if (Date.now() > want.until) {
      this.restore = null;
      return;
    }
    // the focus is given back only when it was lost (the control moved in the DOM and the document has none): a person who has gone on to another control, the edit bar's Add after a resize, keeps it
    let active: Element | null = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    if (active && active !== document.body && active !== document.documentElement) {
      if (active !== want.target()) this.restore = null;
      return;
    }
    want.target()?.focus();
  }

  private act(key: string, action: ItemAction, target: () => HTMLElement | null, size?: Size): void {
    this.restore = {target, until: Date.now() + RESTORE_MS};
    this.dispatchEvent(new ItemControlEvent(key, action, size));
  }

  // someone moved the focus to something else: it is theirs
  private readonly onFocusOut = (e: FocusEvent): void => {
    const to = e.relatedTarget;
    if (this.restore && to instanceof Element && to !== this.restore.target()) this.restore = null;
  };

  // ---- the menu ----

  private readonly toggleMenu = (key: string) => (): void => {
    this.returnTo = null;
    const menu = this.menuOf(key);
    if (menu?.matches(':popover-open')) menu.hidePopover();
    else this.menus.show(menu);
  };

  // ArrowDown or ArrowUp on the button opens the menu, as on any menu button
  private readonly onButtonKey = (key: string) => (e: KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    e.stopPropagation();
    this.returnTo = null;
    this.menus.show(this.menuOf(key));
  };

  // a choice: the menu closes, the focus goes back to where the menu was asked from, and the owner is told
  private pick(key: string, action: ItemAction, size?: Size): void {
    const back = this.returnTo ?? this.buttonOf(key, 'menu');
    this.menuOf(key)?.hidePopover();
    back?.focus();
    this.act(key, action, () => back, size);
  }

  // ---- drawing ----

  private renderEntry(
    key: string,
    label: string,
    action: ItemAction,
    opts: {disabled?: boolean; size?: Size; checked?: boolean} = {},
  ) {
    const {disabled = false, size, checked} = opts;
    // a size is a radio of the menu (the one now is checked); a move and Remove are plain entries, which take no `aria-checked`
    return html`<button
      type="button"
      role=${checked === undefined ? 'menuitem' : 'menuitemradio'}
      .ariaChecked=${checked === undefined ? null : String(checked)}
      data-action=${size === undefined ? action : `size-${size}`}
      tabindex="-1"
      ?disabled=${disabled}
      @click=${() => this.pick(key, action, size)}
    >
      <span class="mark">${checked ? ico('check', 18) : nothing}</span><b>${label}</b>
    </button>`;
  }

  private renderBox(item: ItemControl, at: number, last: number) {
    const box = this.boxes.get(item.key);
    const {labels} = this;
    const style = box ? `left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px` : '';
    const open = this.openKey === item.key;
    const sized = item.sizes.length > 1;
    return html`<div class="box" data-key=${item.key} style=${style} ?hidden=${!box || item.leaving}>
      <button
        type="button"
        class="btn menu-btn"
        tabindex="-1"
        aria-label=${item.menuLabel}
        aria-haspopup="menu"
        aria-expanded=${open ? 'true' : 'false'}
        @click=${this.toggleMenu(item.key)}
        @keydown=${this.onButtonKey(item.key)}
      >
        ${ico('dots', 18)}
      </button>
      ${
        item.canRemove
          ? html`<button
              type="button"
              class="btn badge"
              tabindex="-1"
              aria-label=${item.removeLabel}
              @click=${() => this.act(item.key, 'remove', () => null)}
            >
              ${ico('minus', 14)}
            </button>`
          : nothing
      }
      ${
        sized
          ? html`<button
              type="button"
              class="btn handle"
              tabindex="-1"
              aria-label=${item.resizeLabel}
              @click=${() => this.act(item.key, 'resize', () => this.buttonOf(item.key, 'handle'))}
            >
              ${ico('resize', 18)}
            </button>`
          : nothing
      }
      <div
        class="itemmenu"
        role="menu"
        popover="auto"
        aria-label=${item.menuLabel}
        @beforetoggle=${this.menus.onBeforeToggle}
        @toggle=${this.menus.onToggle}
        @keydown=${this.menus.onKeyDown}
      >
        ${this.renderEntry(item.key, labels.earlier, 'earlier', {disabled: at <= 0})}
        ${this.renderEntry(item.key, labels.later, 'later', {disabled: at < 0 || at >= last})}
        ${
          sized
            ? item.sizes.map(size =>
                this.renderEntry(item.key, labels.sizes[size], 'resize', {size, checked: size === item.size}),
              )
            : nothing
        }
        ${this.renderEntry(item.key, labels.remove, 'remove', {disabled: !item.canRemove})}
      </div>
    </div>`;
  }

  protected override render() {
    // the order among the items that are drawn (a card with nothing to say has no box): where Move earlier and Move later stop
    const drawn = this.items.filter(item => this.boxes.has(item.key));
    return html`<div class="layer" @focusout=${this.onFocusOut}>
      ${repeat(
        this.items,
        item => item.key,
        item =>
          this.renderBox(
            item,
            drawn.findIndex(d => d.key === item.key),
            drawn.length - 1,
          ),
      )}
    </div>`;
  }
}

if (!customElements.get('hp-item-controls')) customElements.define('hp-item-controls', HpItemControls);

declare global {
  interface HTMLElementTagNameMap {
    'hp-item-controls': HpItemControls;
  }
}
