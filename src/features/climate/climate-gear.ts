// <hp-climate-gear>: the round glass gear in a climate sheet's header, which opens the small menu of what a person rarely changes there: today the Picture of a room's heater (which of the four the room's tile draws).
// Pattern: menu button after the WAI-ARIA Authoring Practices (a button with `aria-haspopup="menu"` and `aria-expanded`, a native popover `role="menu"` of `menuitemradio`s), its place, keys and focus the kit's `PopoverMenuController`
// (`popover-menu.ts`, shared with `<hp-seg>` and `<hp-item-controls>`); a humble object (Meszaros, xUnit Test Patterns): the pane hands the Picture row and the button's name down, a choice goes up as `picture-change`. The button is the kit's
// `.btn-clear.round`; the gear is the header's own icon. It lives inside the sheet it is slotted into (`slot="actions"`), so a sheet that holds the focus inside itself holds this menu too.
// Must not: save a picture (it says `picture-change`; the pane saves), word anything (the pane hands every word down), draw anything when there is no choice to make (a room that is not an admin's to set, the heat pump, the house), or close the sheet.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import type {HeaterPicture} from '../../core/ha.ts';
import {isHeaterPicture} from '../../core/system-data.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {haptic} from '../../ui/haptics.ts';
import {ico} from '../../ui/icons.ts';
import {PopoverMenuController} from '../../ui/popover-menu.ts';
import {button, common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import gearOwn from './climate-gear.element.css?inline';
import type {PictureView} from './model.ts';

/** What a choice in the menu says upward (`picture-change`, bubbling and composed): the room's item key and the picture chosen for it; the pane saves it. */
export interface PictureChange {
  key: string;
  picture: HeaterPicture;
}

// the menu's entries are 44px tall, the box has 6px around them and the caption over them is 32px: enough to say before it shows whether it fits under the button
const ROW_PX = 44;
const PAD_PX = 12 + 32;

export class ClimateGear extends LitElement {
  static override properties = {
    picture: {attribute: false},
    label: {},
    open: {state: true},
  };
  /** The Picture row of the room the sheet shows; null where there is nothing to choose, and then the element draws nothing. */
  declare picture: PictureView | null;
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
    this.picture = null;
    this.label = '';
    this.open = false;
  }

  protected override render() {
    const {picture} = this;
    if (!picture) return nothing;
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
        aria-label=${picture.label}
        @beforetoggle=${this.menus.onBeforeToggle}
        @toggle=${this.menus.onToggle}
        @keydown=${this.menus.onKeyDown}
      >
        <div class="caption" aria-hidden="true">${picture.label}</div>
        ${repeat(
          picture.options,
          ({value}) => value,
          ({value, label, checked}) =>
            html`<button
              type="button"
              role="menuitemradio"
              aria-checked=${checked ? 'true' : 'false'}
              tabindex="-1"
              @click=${() => this.pick(picture.key, value)}
            >
              <span class="mark">${checked ? ico('check', 18) : nothing}</span><b>${label}</b>
            </button>`,
        )}
      </div>`;
  }

  private get menu(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>('.gearmenu');
  }

  private get gear(): HTMLButtonElement | null {
    return this.renderRoot.querySelector<HTMLButtonElement>('button.gear');
  }

  // the press, a click or Enter or Space: opened by the kit's `show`, so an entry has the focus at once and an Escape right after reaches the menu, not the sheet
  // (`popovertarget` stays, which makes the button the menu's invoker: a press on it is no light dismiss, so a second press closes the menu)
  private readonly onGear = (e: Event): void => {
    e.preventDefault();
    if (this.menu?.matches(':popover-open')) this.menu.hidePopover();
    else this.menus.show(this.menu);
  };

  // ArrowDown on the button opens the menu, as on any menu button
  private readonly onGearKey = (e: KeyboardEvent): void => {
    if (e.key !== 'ArrowDown') return;
    e.preventDefault();
    this.menus.show(this.menu);
  };

  // a choice: said upward, then the menu closes and the focus goes back to the gear
  private pick(key: string, value: string): void {
    if (isHeaterPicture(value)) {
      haptic('selection');
      this.dispatchEvent(
        new CustomEvent<PictureChange>('picture-change', {
          detail: {key, picture: value},
          bubbles: true,
          composed: true,
        }),
      );
    }
    this.menu?.hidePopover();
    this.gear?.focus();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-climate-gear': ClimateGear;
  }
}

if (!customElements.get('hp-climate-gear')) customElements.define('hp-climate-gear', ClimateGear);
