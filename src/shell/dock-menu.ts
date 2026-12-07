// <hp-dock-menu>: the menu a dock button opens outside edit mode, with its page's dock actions (spec 50, ADR 0071). One menu for the whole dock, hung under, above or beside whichever button asked for it.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the kit's `PopoverMenuController` (popover-menu.ts: the top layer, the place, the arrow keys, Escape and the focus handed back), as `<hp-page-menu>` is, but a `manual` popover that closes itself on a press outside (a hold opens it with the pointer still down); Command invoker through the kit's
// `CommandRunner` (ADR 0023), as `<hp-lights-all-off>` is for the bar's pill. Properties down (`vertical`), a method to open it for a button and an event up (`dock-menu-toggle`, so the shell can say which button has a menu open).
// Must not: decide which actions a page has (its descriptor does), build a command, know which page it is for beyond its name, or draw a dock button.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import type {DockAction} from '../ui/feature.ts';
import {CommandRunner} from '../ui/commands.ts';
import {OptimisticController} from '../ui/controllers/optimistic.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {ico} from '../ui/icons.ts';
import {PopoverMenuController, placeBeside} from '../ui/popover-menu.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import menuOwn from './dock-menu.element.css?inline';

/** The menu opened or closed: the shell marks the button it hangs from (`aria-expanded`). */
export class DockMenuToggleEvent extends CustomEvent<{open: boolean}> {
  constructor(open: boolean) {
    super('dock-menu-toggle', {bubbles: true, composed: true, detail: {open}});
  }
}

// the larger of the two designs' rows (Material's are 48 px): the controller only measures, to say whether the menu fits under its button
const ROW_PX = 48;
const PAD_PX = 12;

export class DockMenu extends LitElement {
  static override properties = {
    vertical: {type: Boolean},
    name: {state: true},
    actions: {state: true},
  };
  /** The tablist lies vertically (the side dock, Material's tablet rail): the menu hangs beside the button, to its right. */
  declare vertical: boolean;
  declare private name: string;
  declare private actions: readonly DockAction[];
  // the button the menu was opened from, where the focus goes back to when it closes
  private anchor: HTMLElement | null = null;

  // `display: contents`: the menu is a popover in the top layer. The element's own rules are in dock-menu.element.css.
  static override styles = [common, unsafeCSS(forShadow(menuOwn))];

  private readonly store = new StoreController(this, {ids: () => []});
  // `design` and the glass come from the shell as host attributes the rules test
  private readonly appearance = new AppearanceConsumer(this);
  private readonly runner = new CommandRunner(this, {
    overlay: new OptimisticController(this),
    t: () => this.store.store.t,
  });
  private readonly menus = new PopoverMenuController(this, {
    anchorOf: () => this.anchor,
    rowPx: ROW_PX,
    padPx: PAD_PX,
    onOpenChange: (_menu, open) => {
      this.watchOutside(open);
      this.dispatchEvent(new DockMenuToggleEvent(open));
    },
  });

  constructor() {
    super();
    this.vertical = false;
    this.name = '';
    this.actions = [];
  }

  private get menu(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>('.dockmenu-pop');
  }

  /** Whether the menu is showing. */
  get open(): boolean {
    return this.menu?.matches(':popover-open') ?? false;
  }

  /** Opens the menu of the page `name` with its `actions`, under, above or (on a vertical tablist) beside `anchor`, and puts the focus in it. */
  openFor(anchor: HTMLElement, name: string, actions: readonly DockAction[]): void {
    this.anchor = anchor;
    this.name = name;
    this.actions = actions;
    void this.updateComplete.then(() => this.menu?.showPopover?.());
  }

  /** Closes the menu with nothing run. */
  close(): void {
    if (this.open) this.menu?.hidePopover();
  }

  // the kit's controller puts the menu under the button, or above it where the room below is short; a column of buttons on the side has room only beside it
  private readonly onBeforeToggle = (e: Event): void => {
    this.menus.onBeforeToggle(e);
    if ((e as ToggleEvent).newState !== 'open') return;
    const menu = e.currentTarget as HTMLElement;
    if (this.vertical && this.anchor) {
      placeBeside(menu, this.anchor, this.actions.length * ROW_PX + PAD_PX);
      menu.dataset.origin = 'start';
    } else {
      // under the button the menu grows from its top edge, above it from its bottom edge
      const top = parseFloat(menu.style.top);
      menu.dataset.origin = this.anchor && top < this.anchor.getBoundingClientRect().top ? 'bottom' : 'top';
    }
  };

  // The menu is a `manual` popover that closes itself on a press outside: a hold opens it while the finger or the button is still down, and the `auto` popover's own light dismiss would close it at that press's pointerup.
  private watchOutside(open: boolean): void {
    window.removeEventListener('pointerdown', this.onOutside, true);
    if (open) window.addEventListener('pointerdown', this.onOutside, true);
  }

  private readonly onOutside = (e: PointerEvent): void => {
    if (!e.composedPath().includes(this.menu as EventTarget)) this.close();
  };

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.watchOutside(false);
  }

  private pick(action: DockAction): void {
    this.menu?.hidePopover();
    this.anchor?.focus();
    void this.runner.runAll([...action.commands]);
  }

  protected override render() {
    if (!this.actions.length) return nothing;
    const {t} = this.store.store;
    return html`<div
      class="dockmenu-pop"
      role="menu"
      popover="manual"
      aria-label=${t('dock.menu', {name: this.name})}
      @beforetoggle=${this.onBeforeToggle}
      @toggle=${this.menus.onToggle}
      @keydown=${this.menus.onKeyDown}
    >
      ${this.actions.map(
        action =>
          html`<button type="button" role="menuitem" data-action=${action.id} @click=${() => this.pick(action)}>
            ${ico(action.icon, 20)}<b>${action.label}</b>
          </button>`,
      )}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-dock-menu': DockMenu;
  }
  interface HTMLElementEventMap {
    'dock-menu-toggle': DockMenuToggleEvent;
  }
}

if (!customElements.get('hp-dock-menu')) customElements.define('hp-dock-menu', DockMenu);
