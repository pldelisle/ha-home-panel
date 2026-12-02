// <hp-page-menu>: the menu of a custom page's dock button in edit mode: Rename and Delete (spec 40, "The dock and custom pages"). One menu for the whole dock, hung under whichever button asked for it.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the kit's popover menu behaviour (`PopoverMenuController`, popover-menu.ts: the top layer, the place under the button, the arrow keys, Escape and the focus handed back, as `<hp-item-controls>`'s
// menu has them); properties down (`side`), a method to open it for a button and events up (`page-menu-pick` with the page's id and what was chosen). The page's name is only the menu's accessible name, drawn as text.
// Must not: rename or delete anything (the shell does), know which pages there are, or draw a button of the dock.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {PopoverMenuController} from '../ui/popover-menu.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import menuOwn from './page-menu.element.css?inline';

/** What the menu offers a page. */
export type PageMenuAction = 'rename' | 'delete';

/** An entry was chosen: the menu has closed, and the page it was opened for is named by its id. */
export class PageMenuPickEvent extends CustomEvent<{id: string; action: PageMenuAction}> {
  constructor(id: string, action: PageMenuAction) {
    super('page-menu-pick', {bubbles: true, composed: true, detail: {id, action}});
  }
}

const ROW_PX = 44;
const PAD_PX = 12;
const GAP_PX = 4;

export class PageMenu extends LitElement {
  static override properties = {
    side: {type: Boolean},
    pageId: {state: true},
    pageName: {state: true},
  };
  /** The dock stands on the side: the menu hangs beside the button, to its right, rather than under it. */
  declare side: boolean;
  declare private pageId: string;
  declare private pageName: string;
  // the button the menu was opened from, where the focus goes back to when it closes
  private anchor: HTMLElement | null = null;

  // `display: contents`: the menu is a popover in the top layer. The element's own rules are in page-menu.element.css.
  static override styles = [common, unsafeCSS(forShadow(menuOwn))];

  private readonly store = new StoreController(this, {ids: () => []});
  // `design` and the glass come from the shell as host attributes the rules test
  private readonly appearance = new AppearanceConsumer(this);
  private readonly menus = new PopoverMenuController(this, {
    anchorOf: () => this.anchor,
    rowPx: ROW_PX,
    padPx: PAD_PX,
  });

  constructor() {
    super();
    this.side = false;
    this.pageId = '';
    this.pageName = '';
  }

  private get menu(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>('.pagemenu');
  }

  /** Opens the menu of the page `id`, named `name`, under (or, on the side, beside) `anchor`, and puts the focus in it. */
  openFor(anchor: HTMLElement, id: string, name: string): void {
    this.anchor = anchor;
    this.pageId = id;
    this.pageName = name;
    void this.updateComplete.then(() => this.menu?.showPopover?.());
  }

  // the kit's controller puts the menu under the button; a column of buttons on the side has room only beside it
  private readonly onBeforeToggle = (e: Event): void => {
    this.menus.onBeforeToggle(e);
    if (!this.side || (e as ToggleEvent).newState !== 'open' || !this.anchor) return;
    const menu = e.currentTarget as HTMLElement;
    const box = this.anchor.getBoundingClientRect();
    menu.style.right = 'auto';
    menu.style.left = `${box.right + GAP_PX}px`;
    menu.style.top = `${Math.max(GAP_PX, Math.min(box.top, document.documentElement.clientHeight - GAP_PX - (2 * ROW_PX + PAD_PX)))}px`;
  };

  private pick(action: PageMenuAction): void {
    this.menu?.hidePopover();
    this.dispatchEvent(new PageMenuPickEvent(this.pageId, action));
  }

  protected override render() {
    if (!this.pageId) return nothing;
    const {t} = this.store.store;
    return html`<div
      class="pagemenu"
      role="menu"
      popover="auto"
      aria-label=${t('arrange.itemMenu', {name: this.pageName})}
      @beforetoggle=${this.onBeforeToggle}
      @toggle=${this.menus.onToggle}
      @keydown=${this.menus.onKeyDown}
    >
      <button type="button" role="menuitem" data-action="rename" @click=${() => this.pick('rename')}>
        <b>${t('pages.rename')}</b>
      </button>
      <button type="button" role="menuitem" data-action="delete" class="danger" @click=${() => this.pick('delete')}>
        <b>${t('pages.delete')}</b>
      </button>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-page-menu': PageMenu;
  }
  interface HTMLElementEventMap {
    'page-menu-pick': PageMenuPickEvent;
  }
}

if (!customElements.get('hp-page-menu')) customElements.define('hp-page-menu', PageMenu);
