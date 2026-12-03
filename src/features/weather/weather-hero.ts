// <hp-weather-hero>: the head of the Weather page: the weather as one centred card on its sky, the big figure, the condition and the day's high and low. The next hours and the days are the Conditions card's and the daily list's, below it.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the view model: every word and number is `weatherModel`'s (`view`), the card is the glass recipe's with the sky as its fill (`--hero-sky`, tokens.css), and a button laid over it is the tap,
// as the kit's hero card's is (it says `card-open`). The host is an inline-size container: the figure scales with it (a phone's is smaller). Under Material it is a tonal card with the ink of the page (no sky). The text is in the sky's ink, which is chosen
// for the sky and not for the wallpaper behind it (tokens.css).
// Must not: read an entity or the clock (the owner's model did), fetch a forecast, word a string the model does not, or open a sheet (it says `card-open`).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {ifDefined} from 'lit/directives/if-defined.js';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {weatherIcon} from '../../ui/icons.ts';
import {common, glass} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import type {WeatherViewModel} from './model.ts';
import heroOwn from './weather-hero.element.css?inline';

export class WeatherHero extends LitElement {
  static override properties = {
    view: {attribute: false},
    name: {},
    hint: {},
  };
  /** The pane's view model: the reading now, the next hours and the days. */
  declare view: WeatherViewModel | undefined;
  /** The card's name ("Weather"), small over the figure. */
  declare name: string;
  /** What a tap does, said after the card's words ("Opens the last 7 days and the forecast"). */
  declare hint: string | undefined;

  // The host is an inline-size container, as tall as its content in a `row` and the grid's two units in an `l`; the element's own rules are in weather-hero.element.css.
  static override styles = [common, glass, unsafeCSS(forShadow(heroOwn))];

  constructor() {
    super();
    // data-theme, design, compact and glass come from the shell as host attributes the rules test
    new AppearanceConsumer(this);
    this.view = undefined;
    this.name = '';
  }

  private readonly onOpen = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new CustomEvent('card-open', {bubbles: true, composed: true}));
  };

  // the card's name for a screen reader: its words in the order they are read on the card
  private words({now}: WeatherViewModel): string {
    return [this.name, now.temperature, now.condition, now.line].filter(Boolean).join(', ');
  }

  protected override render() {
    const {view} = this;
    if (!view) return nothing;
    const {now} = view;
    return html`<div class="wx-hero hp-glass">
      <div class="now" aria-hidden="true">
        ${this.name ? html`<span class="name">${this.name}</span>` : nothing}
        <div class="big">
          <span class="icon wicon">${weatherIcon(now.icon.condition, 64, now.icon.day, '')}</span>
          <span class="${now.temperatureMissing ? 'na' : 'num fig'}">${now.temperature}</span>
        </div>
        <span class="cond">${now.condition}</span>
        <span class="line">${now.line}</span>
      </div>
      <button
        type="button"
        class="tap"
        aria-label=${this.words(view)}
        aria-description=${ifDefined(this.hint)}
        @click=${this.onOpen}
      ></button>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-weather-hero': WeatherHero;
  }
}

if (!customElements.get('hp-weather-hero')) customElements.define('hp-weather-hero', WeatherHero);
