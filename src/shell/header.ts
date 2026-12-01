// <hp-header>: the panel's header: the sidebar button, the greeting and its line (on Home only, #380; every other tab has a hidden h1 naming the panel, so a page has exactly one), the chips (weather, peak, the live pill), the gear,
// the clock, and the two popups the shell keeps open or shut (the Status checks under the pill, the settings under the gear).
// Pattern: a humble composition (Meszaros, xUnit Test Patterns), the composition root's child, drawn in light DOM (ADR 0033) so the legacy
// `.head` rules still lay out its row, as the Home pane is (ADR 0032); its own rules are header.css. It replaced the guest's header (#269).
// The Ask button, when the shell says the house has the Ask sheet (`ask`), sits after the chips and only sends `ask-toggle`: the sheet is the shell's to open (the feature's code loads on the first tap).
// Its accessible names (the gear, the settings popup, the Status checks, the Ask button) are catalog messages. Must not: decide whether a popup is open (the shell does, from the events the gear, the pill and the popups send up), or read an entity.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {keyed} from 'lit/directives/keyed.js';
import './clock-line.ts'; // defines <hp-clock-line>
import './greeting.ts'; // defines <hp-greeting>
import './header-capsules.ts'; // defines <hp-header-capsules>
import headerCss from './header.css?inline';
import './settings-popup.ts'; // defines <hp-settings-popup>
import '../features/live/index.ts'; // defines <hp-peak-chip>, <hp-live-pill> and <hp-status-popup>
import '../features/people/index.ts'; // defines <hp-who-avatars>
import '../features/weather/index.ts'; // defines <hp-weather-chip>
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {ico} from '../ui/icons.ts';

/** The header's rules, joined after the legacy sheet in the shell's root, where the header draws (ADR 0033). */
export const headerStyles = unsafeCSS(headerCss);

/** The gear asks the shell to open or close the settings popup. */
export class SettingsToggleEvent extends Event {
  constructor() {
    super('settings-toggle', {bubbles: true, composed: true});
  }
}

/** The Ask button asks the shell to open or close the Ask sheet. */
export class AskToggleEvent extends Event {
  constructor() {
    super('ask-toggle', {bubbles: true, composed: true});
  }
}

export class Header extends LitElement {
  static override properties = {
    statusOpen: {type: Boolean},
    settingsOpen: {type: Boolean},
    live: {type: Boolean},
    ask: {type: Boolean},
    askOpen: {type: Boolean},
    liveKey: {type: Number},
    historyAt: {attribute: false},
    historyAnsweredAt: {attribute: false},
    tab: {type: String},
    attention: {type: Number},
    arrange: {type: Boolean},
  };
  /** The Status checks are open under the pill. */
  declare statusOpen: boolean;
  /** The settings popup is open under the gear. */
  declare settingsOpen: boolean;
  /** A live activity shows in the pill: the weather chip slims beside it. */
  declare live: boolean;
  /** The house has the Ask sheet (its config names an AI Task entity that exists): the button is drawn. */
  declare ask: boolean;
  /** The Ask sheet is open: the button says so (`aria-expanded`). */
  declare askOpen: boolean;
  /** Counts the pill's changes: the weather chip is drawn anew at each, see `render`. */
  declare liveKey: number;
  /** When the statistics cache last answered, null before its first reply: the settings popup's version line. */
  declare historyAt: number | null;
  /** When the history the shown pane reads was last answered, null for a pane that reads none: the clock's small line asks it at each tick. */
  declare historyAnsweredAt: () => number | null;
  /** The tab shown: the greeting, the date and Who's home are Home's, every other tab's title is the page's large title (#380). */
  declare tab: string;
  /** How many Status checks need attention: the greeting's line says it. */
  declare attention: number;
  /** An admin is on a page that can be arranged: the settings popup offers "Edit this page". */
  declare arrange: boolean;

  // the catalog's words only: the header reads no entity
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly appearance = new AppearanceConsumer(this);

  constructor() {
    super();
    this.statusOpen = false;
    this.settingsOpen = false;
    this.live = false;
    this.ask = false;
    this.askOpen = false;
    this.liveKey = 0;
    this.historyAt = null;
    this.historyAnsweredAt = () => null;
    this.tab = 'home';
    this.attention = 0;
    this.arrange = false;
  }

  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  private readonly openSidebar = (): void => {
    this.dispatchEvent(new Event('hass-toggle-menu', {bubbles: true, composed: true}));
  };

  private readonly toggleAsk = (): void => {
    this.dispatchEvent(new AskToggleEvent());
  };

  private readonly toggleSettings = (): void => {
    this.dispatchEvent(new SettingsToggleEvent());
  };

  // The bar (spec 30 ticket A6): on Home under Liquid Glass on a tablet the header is a glass bar and carries who is home and the two capsules between the greeting and
  // the controls; every other tab, the phone and Material keep the plain header, which draws none of them.
  private get bar(): boolean {
    const a = this.appearance.value;
    return this.tab === 'home' && !!a && a.glass.on && !a.compact;
  }

  // the house's own name, as Home Assistant has it, over the people: a caption of the bar, none when the house has none
  private renderPeople() {
    const name = this.storeController.store.hass?.config.location_name;
    return html`<div class="hpeople">
      ${name ? html`<span class="hhouse">${name}</span>` : nothing}<hp-who-avatars></hp-who-avatars>
    </div>`;
  }

  // The weather chip is drawn anew whenever the pill changes, as the legacy header redrew it: the pill moves the chips, and Chromium
  // keeps a moved glass chip's old sub-pixel raster where a new one is drawn fresh.
  protected override render() {
    const {t} = this.storeController.store;
    return html`<header class="head${this.tab === 'home' ? '' : ' slim'}${this.bar ? ' bar' : ''}">
      <button class="icon menu" id="menu" type="button" aria-label="Open the sidebar" @click=${this.openSidebar}>
        ${ico('menu')}
      </button>
      <hp-greeting class="hello" id="hello" .attention=${this.attention} ?hidden=${this.tab !== 'home'}></hp-greeting>
      ${this.tab === 'home' ? nothing : html`<h1 class="sr">${t('header.panel')}</h1>`}
      ${
        this.bar
          ? html`${this.renderPeople()}
              <div class="hcaps"><hp-header-capsules></hp-header-capsules></div>`
          : nothing
      }
      <div class="chips">
        <div id="chips">
          ${keyed(this.liveKey, html`<hp-weather-chip .slim=${this.live}></hp-weather-chip>`)}<hp-peak-chip
          ></hp-peak-chip> <hp-live-pill .open=${this.statusOpen}></hp-live-pill>${
            this.ask
              ? html`<button
                  class="icon"
                  id="ask"
                  type="button"
                  aria-label=${t('ask.button')}
                  aria-haspopup="dialog"
                  aria-expanded=${this.askOpen}
                  @click=${this.toggleAsk}
                >
                  ${ico('ask', 20)}
                </button>`
              : nothing
          }
        </div>
        <button
          class="icon"
          id="gear"
          type="button"
          aria-label=${t('settings.title')}
          aria-haspopup="dialog"
          aria-expanded=${this.settingsOpen}
          @click=${this.toggleSettings}
        >
          ${ico('gear', 20)}
        </button>
      </div>
      <hp-clock-line class="clock" id="clock" .answeredAt=${this.historyAnsweredAt}></hp-clock-line>
      <hp-status-popup
        class="pop"
        id="attpop"
        role="dialog"
        aria-label=${t('header.statusChecks')}
        ?hidden=${!this.statusOpen}
        .open=${this.statusOpen}
      ></hp-status-popup>
      <div class="pop" id="setpop" ?hidden=${!this.settingsOpen} role="dialog" aria-label=${t('settings.title')}>
        <hp-settings-popup
          .version=${__VERSION__}
          .statistics=${this.historyAt !== null}
          .arrangeable=${this.arrange}
          .open=${this.settingsOpen}
        ></hp-settings-popup>
      </div>
    </header>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-header': Header;
  }
  interface HTMLElementEventMap {
    'settings-toggle': SettingsToggleEvent;
    'ask-toggle': AskToggleEvent;
  }
}

if (!customElements.get('hp-header')) customElements.define('hp-header', Header);
