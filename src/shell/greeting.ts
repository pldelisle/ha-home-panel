// <hp-greeting>: Home's one title: the greeting by the hour with the user's first name, and the line under it, the date, the inside and
// outside temperatures (the date alone under glass, `brief`, where the page draws the sentence) and the Status checks that need attention (#426; the Home pane's own heading, which said them on a tablet, is gone); under them
// the live feature's Home sentence (spec 33), which says the attention itself, so the line drops its count while the sentence is drawn (`home_sentence: false` draws none).
// Pattern: a humble object (Meszaros, xUnit Test Patterns) over `homeLine`, drawn in light DOM (ADR 0033) so the legacy `.hello` rules still
// place its heading and its line; it is the shell's, as the header is (spec 14). It replaced the legacy `renderHeader`'s greeting (#269).
// Must not: show Who's home (the Home card does, once), read an entity `homeTemperatureIds` does not list, or word anything but through the catalog.
import {LitElement, html, nothing} from 'lit';
import {firstName, greetingKey, homeLine} from './home-line.ts';
import '../features/live/index.ts'; // defines <hp-home-sentence>, which the greeting places (spec 33)
import {homeTemperatureIds, readHomeTemperatures} from '../providers/home-temperatures.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {TickController} from '../ui/controllers/tick.ts';

export class Greeting extends LitElement {
  // `hidden` is the header's (on any tab but Home), observed so the sentence under the line is told when Home is shown
  static override properties = {
    attention: {type: Number},
    hidden: {type: Boolean, reflect: true},
    brief: {type: Boolean},
  };
  /** How many Status checks need attention, which the line says; the header hands it down. */
  declare attention: number;
  /** Home under glass (the header's `brief`): the line is the date alone (the weather card and the Climate tile say the temperatures), and
   *  Home's sentence is drawn on the page instead, as the smart stack's leading cards on a tablet (ADR 0076) and in the Who's home card on a phone (the owner, 2026-12-05). */
  declare brief: boolean;

  // the temperatures the line says; the user's name and the language come with every hass
  private readonly storeController = new StoreController(this, {ids: store => homeTemperatureIds(store.config)});

  constructor() {
    super();
    this.attention = 0;
    this.brief = false;
    // the greeting follows the hour and the line the day, as the legacy header redrew them every twenty seconds
    new TickController(this, 20_000);
  }

  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  protected override render() {
    const {hass, config, t, fmt} = this.storeController.store;
    if (!hass) return nothing;
    const now = Date.now();
    const name = firstName(hass.user?.name);
    // the sentence's lead says what needs attention, so the line does not count it again; `home_sentence: false` gives the line its count back (spec 33)
    const attention = config.homeSentence ? 0 : this.attention;
    // under glass the sentence is the page's (src/shell/items.ts), which says the attention as well
    const sentence = config.homeSentence && !this.brief;
    const temperatures = this.brief ? {} : readHomeTemperatures(hass.states, config);
    const line = homeLine({now, ...temperatures, attention}, {t, fmt});
    return html`<h1>
        ${t(greetingKey(fmt.hourNow(now)))}${name ? html`, <span style="white-space:nowrap">${name}</span>` : nothing}
      </h1>
      <div>${line}</div>
      ${sentence ? html`<hp-home-sentence class="sentence" .active=${!this.hidden}></hp-home-sentence>` : nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-greeting': Greeting;
  }
}

if (!customElements.get('hp-greeting')) customElements.define('hp-greeting', Greeting);
