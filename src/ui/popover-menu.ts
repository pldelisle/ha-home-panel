// The kit's popover menu behaviour: where a native popover menu hangs under its button, what closes it, and the keys of its entries. Used by `<hp-seg>`'s overflow menu and `<hp-item-controls>`'s item menu.
// Pattern: Lit reactive controller (Lit docs, Reactive Controllers) holding no state of its own but the menus it has open; its three handlers are bound by the owner on each menu (`@beforetoggle`,
// `@toggle`, `@keydown`) and read the menu from the event, so one controller serves a menu or one per item; `show` opens one from script with the focus already in it. Keys after the WAI-ARIA Authoring Practices' menu button: the arrows, Home and End move
// among the entries that can be chosen (`moveTo`, `seg-keys.ts`), Tab leaves, Escape closes and hands the focus back, and stops there (`stopEscape`): one Escape, one thing.
// Must not: draw an entry, know what one does (the owner's `click` does), or hold the menu's open state for the owner (`onOpenChange` says it).
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import {stopEscape} from './dialogs.ts';
import {moveTo} from './seg-keys.ts';

export interface PopoverMenuOptions {
  /** The button the menu hangs from. */
  anchorOf(menu: HTMLElement): HTMLElement | null;
  /** Where the focus goes when Escape closes the menu; the anchor when this is absent or says null. */
  returnTo?(menu: HTMLElement): HTMLElement | null;
  /** The entry that takes the focus when the menu opens; the first that can be chosen when absent or undefined. */
  initialFocus?(entries: HTMLButtonElement[]): HTMLButtonElement | undefined;
  /** An entry's height and the box's padding, in pixels: enough to say before the menu shows whether it fits under its button. */
  rowPx: number;
  padPx: number;
  /** The menu opened or closed (by any means). */
  onOpenChange?(menu: HTMLElement, open: boolean): void;
}

const GAP_PX = 4;

/** The entries of a menu: its `menuitem`, `menuitemcheckbox` and `menuitemradio` buttons, in order. */
export const menuEntries = (menu: HTMLElement | null): HTMLButtonElement[] => [
  ...(menu?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]') ?? []),
];

/**
 * Hangs `menu` beside `anchor`, to its right, its top at the button's (kept `gap` pixels inside the viewport for a menu `height` pixels high): where a column of buttons on the side has room only beside a button
 * (the dock's page menu and dock menu). Call it after the controller's `onBeforeToggle`, which puts the menu under or above the button.
 */
export function placeBeside(menu: HTMLElement, anchor: HTMLElement, height: number, gap = GAP_PX): void {
  const box = anchor.getBoundingClientRect();
  menu.style.right = 'auto';
  menu.style.left = `${box.right + gap}px`;
  menu.style.top = `${Math.max(gap, Math.min(box.top, document.documentElement.clientHeight - gap - height))}px`;
}

export class PopoverMenuController implements ReactiveController {
  private readonly open = new Set<HTMLElement>();

  constructor(
    host: ReactiveControllerHost,
    private readonly options: PopoverMenuOptions,
  ) {
    host.addController(this);
  }

  hostDisconnected(): void {
    this.open.clear();
    this.stopWatching();
  }

  // the menu hangs under its button, right edges together, or above it where the room below is short; it is `position: fixed` in the top layer, so these are viewport pixels
  readonly onBeforeToggle = (e: Event): void => {
    if ((e as ToggleEvent).newState !== 'open') return;
    const menu = e.currentTarget as HTMLElement;
    const button = this.options.anchorOf(menu);
    if (!button) return;
    const anchor = button.getBoundingClientRect();
    const {clientWidth, clientHeight} = document.documentElement;
    const height = menuEntries(menu).length * this.options.rowPx + this.options.padPx;
    const fits = clientHeight - anchor.bottom - GAP_PX >= height;
    menu.style.right = `${Math.max(GAP_PX, clientWidth - anchor.right)}px`;
    menu.style.top = `${fits ? anchor.bottom + GAP_PX : Math.max(GAP_PX, anchor.top - GAP_PX - height)}px`;
  };

  /**
   * Opens `menu` and puts the focus in it at once. `toggle` comes a task or a frame after `showPopover()`, and a key pressed in between (Escape at once) would reach the button and the
   * page behind it, not the menu; an owner that opens its menu from script opens it here. A menu opened by `popovertarget` takes the focus on `toggle`.
   */
  show(menu: HTMLElement | null | undefined): void {
    if (!menu?.showPopover || menu.matches(':popover-open')) return;
    menu.showPopover();
    this.focusFirst(menu);
  }

  // the entry the owner names, else the first that can be chosen
  private focusFirst(menu: HTMLElement): void {
    const entries = menuEntries(menu);
    (this.options.initialFocus?.(entries) ?? entries.find(entry => !entry.disabled))?.focus();
  }

  // opened: an entry takes the focus (unless one already has it: `show` gave it, and an arrow may have moved it since), and a scroll or a resize closes the menu, as it would hang in
  // the air; closed: the watching stops with the last menu
  readonly onToggle = (e: Event): void => {
    const menu = e.currentTarget as HTMLElement;
    const open = (e as ToggleEvent).newState === 'open';
    if (open) this.open.add(menu);
    else this.open.delete(menu);
    if (this.open.size === 0) this.stopWatching();
    if (open) {
      if (this.open.size === 1) {
        window.addEventListener('scroll', this.closeAll, {capture: true, passive: true});
        window.addEventListener('resize', this.closeAll);
      }
      if (!menu.contains((menu.getRootNode() as ShadowRoot | Document).activeElement)) this.focusFirst(menu);
    }
    this.options.onOpenChange?.(menu, open);
  };

  readonly onKeyDown = (e: KeyboardEvent): void => {
    stopEscape(e);
    const menu = e.currentTarget as HTMLElement;
    if (e.key === 'Tab') {
      menu.hidePopover();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      menu.hidePopover();
      (this.options.returnTo?.(menu) ?? this.options.anchorOf(menu))?.focus();
      return;
    }
    // an arrow here is the menu's, never the page's (which moves an item with the arrows)
    e.stopPropagation();
    const entries = menuEntries(menu);
    const active = (menu.getRootNode() as ShadowRoot | Document).activeElement;
    const to = moveTo(
      entries,
      Math.max(
        entries.findIndex(entry => entry === active),
        0,
      ),
      e.key,
    );
    if (to === null) return;
    e.preventDefault();
    entries[to]?.focus();
  };

  private readonly closeAll = (): void => {
    for (const menu of [...this.open]) menu.hidePopover();
  };

  private stopWatching(): void {
    window.removeEventListener('scroll', this.closeAll, true);
    window.removeEventListener('resize', this.closeAll);
  }
}
