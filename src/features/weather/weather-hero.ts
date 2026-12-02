// <hp-weather-hero>: the weather as one large glass card of the Weather dashboard: the sky behind the big figure and the condition, the next hours as a curve with a strip of icons under it, and the days as range bars.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the view model: every word and number is `weatherModel`'s (`view`), the curve is the kit's pure `curveLayout`, the card is the glass recipe's with the sky as its fill (`--hero-sky`, tokens.css), and a
// button laid over it is the tap, as the kit's hero card's is (it says `card-open`). The host is an inline-size container: it gives up the days and the house under 560 px and the strip's icons under 360 px, and a `l` card (two units tall) drops the days.
// Under Material it is a tonal card with the ink of the page (no sky). The text is in the sky's ink, which is chosen for the sky and not for the wallpaper behind it (tokens.css).
// Must not: read an entity or the clock (the owner's model did), fetch a forecast, word a string the model does not, or open a sheet (it says `card-open`).
import {LitElement, html, nothing, svg, unsafeCSS} from 'lit';
import {ifDefined} from 'lit/directives/if-defined.js';
import {repeat} from 'lit/directives/repeat.js';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {curveLayout, type CurveBox, type CurvePoint} from '../../ui/curve-layout.ts';
import {ico, weatherIcon} from '../../ui/icons.ts';
import {common, glass} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import type {WeatherViewModel} from './model.ts';
import heroOwn from './weather-hero.element.css?inline';

/** The curve's own units: the svg stretches this box over its place, and its stroke does not stretch (`vector-effect`). */
const BOX: CurveBox = {width: 240, height: 56, margin: 0.18};

/** The house's picture of itself by theme, as the config names it. */
export interface HousePicture {
  day: string | null;
  night: string | null;
}

export class WeatherHero extends LitElement {
  static override properties = {
    view: {attribute: false},
    house: {attribute: false},
    name: {},
    hint: {},
  };
  /** The pane's view model: the reading now, the next hours and the days. */
  declare view: WeatherViewModel | undefined;
  /** The picture of the house the config names, drawn under the figure on a wide card; none when the config names none. */
  declare house: HousePicture | null;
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
    this.house = null;
    this.name = '';
  }

  private readonly onOpen = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new CustomEvent('card-open', {bubbles: true, composed: true}));
  };

  // the card's name for a screen reader: its words in the order they are read on the card
  private words({now, hours, days}: WeatherViewModel): string {
    const next = hours.slice(0, 3).map(hour => `${hour.label} ${hour.temperature}`);
    const coming = days.slice(0, 3).map(day => `${day.label} ${day.lo} ${day.hi}`.replace(/\s+/g, ' ').trim());
    return [this.name, now.temperature, now.condition, now.line, ...next, ...coming].filter(Boolean).join(', ');
  }

  // the next hours' curve: an area under a line, through the readings the forecast has, none while it has fewer than two
  private curve({hourSeries}: WeatherViewModel) {
    const points: CurvePoint[] = hourSeries.temperature.flatMap(([t, v]) => (v === null ? [] : [{t, v}]));
    const layout = curveLayout(points, undefined, BOX, {maxLabels: 0});
    if (layout.empty) return nothing;
    return html`<svg
      class="curve"
      viewBox="0 0 ${BOX.width} ${BOX.height}"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      ${svg`<path class="area" d=${layout.area}></path><path class="line" d=${layout.line}></path>`}
    </svg>`;
  }

  private renderHours(view: WeatherViewModel) {
    if (!view.hours.length) return nothing;
    return html`<div class="hours" aria-hidden="true">
      ${this.curve(view)}
      <div class="strip">
        ${repeat(
          view.hours,
          hour => hour.key,
          ({label, icon, temperature, pop}) =>
            html`<div class="hour">
              <span class="hl">${label}</span>${weatherIcon(icon.condition, 26, icon.day, '')}<b class="num"
                >${temperature}</b
              ><small>${pop || html`&nbsp;`}</small>
            </div>`,
        )}
      </div>
    </div>`;
  }

  private renderDays(view: WeatherViewModel) {
    if (!view.days.length) return nothing;
    return html`<ol class="days" aria-hidden="true">
      ${repeat(
        view.days.slice(0, 5),
        day => day.dayKey,
        day =>
          html`<li class="day">
            <span class="dn">${day.label}</span>${weatherIcon(day.icon.condition, 22, day.icon.day, '')}<span
              class="lo num"
              >${day.lo}</span
            ><span class="scale"
              ><b style="left:${day.barLeft}%;width:${day.barWidth}%"></b>${
                day.dot === null ? nothing : html`<i style="left:${day.dot}%"></i>`
              }</span
            ><span class="hi num">${day.hi}</span>
          </li>`,
      )}
    </ol>`;
  }

  private renderHouse() {
    const {house} = this;
    return house
      ? html`<div class="house" aria-hidden="true">
          <img class="day" alt="" src=${house.day ?? ''} /><img class="night" alt="" src=${house.night ?? ''} />
        </div>`
      : nothing;
  }

  protected override render() {
    const {view} = this;
    if (!view) return nothing;
    const {now} = view;
    return html`<div class="wx-hero hp-glass">
      <div class="now" aria-hidden="true">
        <div class="hhead">
          <span class="badge">${ico('wx', 22)}</span
          >${this.name ? html`<span class="name">${this.name}</span>` : nothing}
        </div>
        <div class="big">
          <span class="icon wicon">${weatherIcon(now.icon.condition, 64, now.icon.day, '')}</span>
          <div class="fig-box">
            <span class="${now.temperatureMissing ? 'na' : 'num fig'}">${now.temperature}</span>
            <span class="cond">${now.condition}</span>
            <span class="line">${now.line}</span>
          </div>
        </div>
        ${this.renderHouse()}
      </div>
      ${this.renderHours(view)}${this.renderDays(view)}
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
