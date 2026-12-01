// <hp-item-controls>: the controls an arranged page draws over each of its items in edit mode (spec 40, C7): a size handle at the item's bottom right and a menu button at its top right, whose menu
// holds Move earlier, Move later, one entry per size and Remove. One element for the whole page, so that a control the page gains later (the remove badge, #696) is one more entry of the same overlay.
// Pattern: controlled component over a humble object (Meszaros, xUnit Test Patterns): the owner hands `items` down (what each is called, its size, the sizes it may take, whether it can move) and hears
// `item-control` up; it decides nothing and saves nothing. The overlay stands over its parent, the page's grid, and finds each item among the parent's children by `data-key`; it measures their boxes
// (`offsetLeft` and friends, which a wobble or a lift does not move) and follows them with a `ResizeObserver`. The menu is a native popover (top layer, so no card clips it), `role="menu"`, with the
// arrow keys, Home and End of the kit's `moveTo` (`seg-keys.ts`), Escape and a return of the focus to the button, as `<hp-seg>`'s overflow menu has them (WAI-ARIA Authoring Practices, menu button).
// Must not: save or reorder anything, word anything (the owner hands every word down), know what an item is, take the pointer outside its controls (the items under it stay draggable), or stay on screen
// while an item is lifted (the owner sets `hidden`).
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {stopEscape} from './dialogs.ts';
import {ItemControlEvent} from './events.ts';
import {ico} from './icons.ts';
import {moveTo} from './seg-keys.ts';
import ownCss from './item-controls.element.css?inline';
import {common} from './styles/index.ts';
import {forShadow} from './styles/host.ts';

/** One item's controls: its key (the `data-key` of the grid's child), its names for a screen reader, its size and the sizes it may take, and what its menu may do. */
export interface ItemControl {
  key: string;
  /** The size handle's name: what it does and where the item is now ("Change the size of Weather, now Large"). */
  resizeLabel: string;
  /** The menu button's, and the menu's, name ("Options for Weather"). */
  menuLabel: string;
  /** The size now. */
  size: string;
  /** The sizes the item may take, in the order the handle goes through them; the handle is drawn only for more than one. */
  sizes: readonly string[];
  canEarlier: boolean;
  canLater: boolean;
  /** Remove is offered, and enabled; until the page can remove an item, the entry is drawn disabled. */
  canRemove: boolean;
}

/** The words every menu has: its two moves, Remove, and each size by name. */
export interface ItemControlLabels {
  earlier: string;
  later: string;
  remove: string;
  sizes: Readonly<Record<string, string>>;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

// the menu's rows are 44px tall, with 6px around them, and it hangs 4px from its button: enough to say before it shows whether it fits under it
const ROW_PX = 44;
const PAD_PX = 12;
const GAP_PX = 4;
// the focus is given back to a control that was moved in the DOM by the redraw, for this long
const RESTORE_MS = 1_500;

type Which = 'menu' | 'handle';

export class HpItemControls extends LitElement {
  static override properties = {
    items: {attribute: false},
    labels: {attribute: false},
    boxes: {state: true},
    openKey: {state: true},
  };
  /** What to draw controls for, in the order the keyboard goes through them. */
  declare items: readonly ItemControl[];
  declare labels: ItemControlLabels;
  declare private boxes: ReadonlyMap<string, Box>;
  /** The key whose menu is open. */
  declare private openKey: string | null;

  static override styles = [common, unsafeCSS(forShadow(ownCss))];

  // reflects the design onto the host, which Material's menu is styled from
  protected readonly appearance = new AppearanceConsumer(this);
  private readonly observer = new ResizeObserver(() => this.measure());
  // the control that had the focus when an action was taken: the redraw may move it, and it is given back (a menu returns the focus to its button)
  private restore: {key: string; which: Which; until: number} | null = null;

  constructor() {
    super();
    this.items = [];
    this.labels = {earlier: '', later: '', remove: '', sizes: {}};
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
    this.stopWatching();
  }

  /** Opens the menu of the item `key` and puts the focus in it, as a press on its button does. */
  openMenu(key: string): void {
    void this.updateComplete.then(() => this.menuOf(key)?.showPopover?.());
  }

  protected override updated(changed: PropertyValues): void {
    // the items were measured before this draw; they are measured again after it, whatever moved
    this.measure();
    if (changed.has('items')) this.watchItems();
    this.giveBackFocus();
  }

  // every item's box is observed, so that an item that grows or shrinks (a resize, a card that fills) moves its controls
  private watchItems(): void {
    this.observer.disconnect();
    if (this.parentElement) this.observer.observe(this.parentElement);
    for (const el of this.itemElements().values()) this.observer.observe(el);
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

  private buttonOf(key: string, which: Which): HTMLButtonElement | null {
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
    const button = this.buttonOf(want.key, want.which);
    if (button && this.shadowRoot?.activeElement !== button) button.focus();
  }

  private act(key: string, action: 'resize' | 'earlier' | 'later' | 'remove', which: Which, size?: string): void {
    this.restore = {key, which, until: Date.now() + RESTORE_MS};
    this.dispatchEvent(new ItemControlEvent(key, action, size));
  }

  // someone moved the focus elsewhere: it is theirs
  private readonly onFocusOut = (e: FocusEvent): void => {
    const to = e.relatedTarget;
    if (this.restore && to instanceof Element && to !== this.buttonOf(this.restore.key, this.restore.which))
      this.restore = null;
  };

  // ---- the menu ----

  private readonly openFrom = (key: string) => (): void => {
    const menu = this.menuOf(key);
    if (menu?.matches(':popover-open')) menu.hidePopover();
    else menu?.showPopover?.();
  };

  // the menu hangs under its button, right edges together, or above it where the room below is short; it is `position: fixed` in the top layer, so these are viewport pixels
  private readonly onBeforeToggle = (key: string) => (e: Event) => {
    if ((e as ToggleEvent).newState !== 'open') return;
    const menu = e.currentTarget as HTMLElement;
    const button = this.buttonOf(key, 'menu');
    if (!button) return;
    const anchor = button.getBoundingClientRect();
    const {clientWidth, clientHeight} = document.documentElement;
    const height = menu.querySelectorAll('[role^="menuitem"]').length * ROW_PX + PAD_PX;
    const fits = clientHeight - anchor.bottom - GAP_PX >= height;
    menu.style.right = `${Math.max(GAP_PX, clientWidth - anchor.right)}px`;
    menu.style.top = `${fits ? anchor.bottom + GAP_PX : Math.max(GAP_PX, anchor.top - GAP_PX - height)}px`;
  };

  // opened: the first entry that can be chosen takes the focus; the state follows the popover, and a scroll or a resize closes it, as it would hang in the air
  private readonly onToggle = (key: string) => (e: Event) => {
    const open = (e as ToggleEvent).newState === 'open';
    if (!open) {
      if (this.openKey === key) this.openKey = null;
      this.stopWatching();
      return;
    }
    this.openKey = key;
    window.addEventListener('scroll', this.closeMenus, {capture: true, passive: true});
    window.addEventListener('resize', this.closeMenus);
    this.entries(key)
      .find(item => !item.disabled)
      ?.focus();
  };

  private readonly closeMenus = (): void => {
    for (const menu of this.renderRoot.querySelectorAll<HTMLElement>('.itemmenu:popover-open')) menu.hidePopover();
  };

  private stopWatching(): void {
    window.removeEventListener('scroll', this.closeMenus, true);
    window.removeEventListener('resize', this.closeMenus);
  }

  private entries(key: string): HTMLButtonElement[] {
    return [...(this.menuOf(key)?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]') ?? [])];
  }

  // ArrowDown on the button opens the menu, as on any menu button
  private readonly onButtonKey = (key: string) => (e: KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    e.stopPropagation();
    this.menuOf(key)?.showPopover?.();
  };

  // the menu's keys: the arrows, Home and End move among the entries that can be chosen (no choice is made until Enter or Space presses one); Tab leaves it; Escape closes it and the focus goes back to
  // the button, and stops there: one Escape, one thing, so edit mode does not end with the menu
  private readonly onMenuKey = (key: string) => (e: KeyboardEvent) => {
    stopEscape(e);
    const menu = e.currentTarget as HTMLElement;
    if (e.key === 'Tab') {
      menu.hidePopover();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      menu.hidePopover();
      this.buttonOf(key, 'menu')?.focus();
      return;
    }
    // an arrow or a letter here is the menu's, never the page's (which moves the item with the arrows)
    e.stopPropagation();
    const entries = this.entries(key);
    const from = entries.findIndex(entry => entry === this.shadowRoot?.activeElement);
    const to = moveTo(entries, Math.max(from, 0), e.key);
    if (to === null) return;
    e.preventDefault();
    entries[to]?.focus();
  };

  // a choice: the menu closes and the focus goes back to the button
  private pick(key: string, action: 'resize' | 'earlier' | 'later' | 'remove', size?: string): void {
    this.menuOf(key)?.hidePopover();
    this.buttonOf(key, 'menu')?.focus();
    this.act(key, action, 'menu', size);
  }

  // ---- drawing ----

  private renderEntry(
    key: string,
    label: string,
    {
      action,
      disabled = false,
      size,
      checked,
    }: {action: 'resize' | 'earlier' | 'later' | 'remove'; disabled?: boolean; size?: string; checked?: boolean},
  ) {
    const inner = html`<span class="mark">${checked ? ico('check', 18) : nothing}</span><b>${label}</b>`;
    const name = size === undefined ? action : `size-${size}`;
    const click = () => this.pick(key, action, size);
    // a size is a radio of the menu (the one now is checked); a move and Remove are plain entries, which take no `aria-checked`
    return checked === undefined
      ? html`<button
          type="button"
          role="menuitem"
          data-action=${name}
          tabindex="-1"
          ?disabled=${disabled}
          @click=${click}
        >
          ${inner}
        </button>`
      : html`<button
          type="button"
          role="menuitemradio"
          aria-checked=${checked ? 'true' : 'false'}
          data-action=${name}
          tabindex="-1"
          ?disabled=${disabled}
          @click=${click}
        >
          ${inner}
        </button>`;
  }

  private renderBox(item: ItemControl) {
    const box = this.boxes.get(item.key);
    const {labels} = this;
    const style = box ? `left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px` : '';
    const open = this.openKey === item.key;
    return html`<div class="box" data-key=${item.key} style=${style} ?hidden=${!box}>
      ${
        item.sizes.length > 1
          ? html`<button
              type="button"
              class="btn handle"
              aria-label=${item.resizeLabel}
              @click=${() => this.act(item.key, 'resize', 'handle')}
            >
              ${ico('resize', 18)}
            </button>`
          : nothing
      }
      <button
        type="button"
        class="btn menu-btn"
        aria-label=${item.menuLabel}
        aria-haspopup="menu"
        aria-expanded=${open ? 'true' : 'false'}
        @click=${this.openFrom(item.key)}
        @keydown=${this.onButtonKey(item.key)}
      >
        ${ico('dots', 18)}
      </button>
      <div
        class="itemmenu"
        role="menu"
        popover="auto"
        aria-label=${item.menuLabel}
        @beforetoggle=${this.onBeforeToggle(item.key)}
        @toggle=${this.onToggle(item.key)}
        @keydown=${this.onMenuKey(item.key)}
      >
        ${this.renderEntry(item.key, labels.earlier, {action: 'earlier', disabled: !item.canEarlier})}
        ${this.renderEntry(item.key, labels.later, {action: 'later', disabled: !item.canLater})}
        ${
          item.sizes.length > 1
            ? item.sizes.map(size =>
                this.renderEntry(item.key, labels.sizes[size] ?? size, {
                  action: 'resize',
                  size,
                  checked: size === item.size,
                }),
              )
            : nothing
        }
        ${this.renderEntry(item.key, labels.remove, {action: 'remove', disabled: !item.canRemove})}
      </div>
    </div>`;
  }

  protected override render() {
    return html`<div class="layer" @focusout=${this.onFocusOut}>
      ${repeat(
        this.items,
        item => item.key,
        item => this.renderBox(item),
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
