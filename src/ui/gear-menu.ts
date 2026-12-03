// <hp-gear-menu>: the round glass gear in a sheet's header, which opens the small menu of what a person rarely changes there: one caption and a few entries, one of them checked (the Picture of a room's heater, the Type of a light).
// Pattern: menu button after the WAI-ARIA Authoring Practices (a button with `aria-haspopup="menu"` and `aria-expanded`, a native popover `role="menu"` of `menuitemradio`s), its place, keys and focus the kit's `PopoverMenuController`
// (`popover-menu.ts`, shared with `<hp-seg>` and `<hp-item-controls>`); a humble object (Meszaros, xUnit Test Patterns): the owner hands the menu and the button's name down, a choice goes up as `gear-pick`. The button is the kit's
// `.btn-clear.round`; the gear is the header's own icon. It lives inside the sheet it is slotted into (`slot="actions"`), so a sheet that holds the focus inside itself holds this menu too. With the `corner` attribute, on a phone it
// sits in the sheet's top corner, clear of Close, to its left (for a sheet that is `<hp-sheet>`); without it, it is an inline button in the header's row (the Lights sheet's own header).
// Must not: save a choice (it says `gear-pick`; the owner saves), word anything (the owner hands every word down), know what the choices are, draw anything when there is no choice to make, or close the sheet.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {haptic} from './haptics.ts';
import {ico} from './icons.ts';
import {PopoverMenuController} from './popover-menu.ts';
import {button, common} from './styles/index.ts';
import {forShadow} from './styles/host.ts';
import gearOwn from './gear-menu.element.css?inline';

/** The menu behind the gear: what it is saved under, its name (the caption and the menu's accessible name) and its entries, one of them checked. */
export interface GearMenu {
  key: string;
  label: string;
  options: readonly {value: string; label: string; checked: boolean}[];
}

/** What a choice in the menu says upward (`gear-pick`, bubbling and composed): the menu's key and the value chosen; the owner checks and saves it. */
export interface GearPick {
  key: string;
  value: string;
}

// the menu's entries are 44px tall, the box has 6px around them and the caption over them is 32px: enough to say before it shows whether it fits under the button
const ROW_PX = 44;
const PAD_PX = 12 + 32;

export class GearMenuElement extends LitElement {
  static override properties = {
    menu: {attribute: false},
    label: {},
    open: {state: true},
  };
  /** The menu the gear opens; null where there is nothing to choose, and then the element draws nothing. */
  declare menu: GearMenu | null;
  /** The button's accessible name, already in the panel's language ("Settings"). */
  declare label: string;
  /** The menu is showing (the popover's own state, mirrored for `aria-expanded`). */
  declare private open: boolean;

  static override styles = [common, button, unsafeCSS(forShadow(gearOwn))];

  // `design` and `glass` come from the shell as host attributes the element's rules test
  private readonly menus = new PopoverMenuController(this, {
    anchorOf: () => this.gear,
    rowPx: ROW_PX,
    padPx: PAD_PX,
    initialFocus: entries => entries.find(entry => entry.getAttribute('aria-checked') === 'true' && !entry.disabled),
    onOpenChange: (_menu, open) => {
      this.open = open;
    },
  });

  constructor() {
    super();
    new AppearanceConsumer(this);
    this.menu = null;
    this.label = '';
    this.open = false;
  }

  protected override render() {
    const {menu} = this;
    if (!menu) return nothing;
    return html`<button
        type="button"
        class="btn-clear round gear"
        aria-label=${this.label}
        aria-haspopup="menu"
        aria-expanded=${this.open ? 'true' : 'false'}
        aria-controls="menu"
        popovertarget="menu"
        @click=${this.onGear}
        @keydown=${this.onGearKey}
      >
        ${ico('gear', 20)}
      </button>
      <div
        id="menu"
        class="gearmenu"
        role="menu"
        popover="auto"
        aria-label=${menu.label}
        @beforetoggle=${this.menus.onBeforeToggle}
        @toggle=${this.menus.onToggle}
        @keydown=${this.menus.onKeyDown}
      >
        <div class="caption" aria-hidden="true">${menu.label}</div>
        ${repeat(
          menu.options,
          ({value}) => value,
          ({value, label, checked}) =>
            html`<button
              type="button"
              role="menuitemradio"
              aria-checked=${checked ? 'true' : 'false'}
              tabindex="-1"
              @click=${() => this.pick(menu.key, value)}
            >
              <span class="mark">${checked ? ico('check', 18) : nothing}</span><b>${label}</b>
            </button>`,
        )}
      </div>`;
  }

  private get menuEl(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>('.gearmenu');
  }

  private get gear(): HTMLButtonElement | null {
    return this.renderRoot.querySelector<HTMLButtonElement>('button.gear');
  }

  // the press, a click or Enter or Space: opened by the kit's `show`, so an entry has the focus at once and an Escape right after reaches the menu, not the sheet
  // (`popovertarget` stays, which makes the button the menu's invoker: a press on it is no light dismiss, so a second press closes the menu)
  private readonly onGear = (e: Event): void => {
    e.preventDefault();
    if (this.menuEl?.matches(':popover-open')) this.menuEl.hidePopover();
    else this.menus.show(this.menuEl);
  };

  // ArrowDown on the button opens the menu, as on any menu button
  private readonly onGearKey = (e: KeyboardEvent): void => {
    if (e.key !== 'ArrowDown') return;
    e.preventDefault();
    this.menus.show(this.menuEl);
  };

  // a choice: said upward, then the menu closes and the focus goes back to the gear
  private pick(key: string, value: string): void {
    haptic('selection');
    this.dispatchEvent(new CustomEvent<GearPick>('gear-pick', {detail: {key, value}, bubbles: true, composed: true}));
    this.menuEl?.hidePopover();
    this.gear?.focus();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-gear-menu': GearMenuElement;
  }
}

if (!customElements.get('hp-gear-menu')) customElements.define('hp-gear-menu', GearMenuElement);
