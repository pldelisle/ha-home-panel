// <hp-weather-sun>: the Sun card's sheet: the day's sun as the arc with the sun on it, how long the daylight is and how it changed since yesterday, and the sunrise, the solar noon and the sunset with the first and last light.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model's `SunView`, which the pane hands down; the arc is `sunArc`, the one the card draws. The sun is the one thing of the page that Home Assistant records no history of, so the sheet has
// no chart: it leads with the arc (spec 44: a history first where the house has one).
// Must not: work out where the sun is (`sunView` does), read an entity, or open or close a sheet itself (it says it is done).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import {lens} from '../../ui/lens.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {common, inner, tiles} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import type {SunView} from './model.ts';
import {SUN_SHEET} from './sheets.ts';
import {sunArc} from './sun-arc.ts';
import sunOwn from './weather-sun.element.css?inline';

export class WeatherSun extends LitElement {
  static override properties = {sun: {attribute: false}};
  /** The pane's view of the sun: the arc, the daylight and the events. */
  declare sun: SunView | null | undefined;

  // The host has no box of its own: the sheet it holds is fixed to the screen. The element's own rules are in weather-sun.element.css.
  static override styles = [common, inner, tiles, unsafeCSS(forShadow(sunOwn))];

  private readonly storeController = new StoreController(this, {ids: () => []});

  constructor() {
    super();
    // `compact` and the design come from the shell as host attributes the rules test
    new AppearanceConsumer(this);
    this.sun = undefined;
  }

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the element only says so
  private readonly dismiss = (event: Event): void => {
    event.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(SUN_SHEET));
  };

  protected override render() {
    const {sun} = this;
    if (!sun) return nothing;
    const {t} = this.storeController.store;
    return html`<hp-sheet
        .open=${true}
        .icon=${'sunup'}
        .color=${'var(--m-amber)'}
        .heading=${t('weather.detail.sun')}
        .closeLabel=${t('weather.history.close')}
        @sheet-close=${this.dismiss}
      >
        <div slot="sub">${sun.daylight}</div>
        <div class="inner">
          ${sunArc(sun)}
          <div class="tiles events">
            ${sun.events.map(
              event =>
                html`<div class="tile">
                  <div class="k">${event.label}</div>
                  <div class="v num">${event.time}</div>
                  ${event.sub ? html`<div class="s">${event.sub}</div>` : nothing}
                </div>`,
            )}
          </div>
        </div>
      </hp-sheet>
      ${lens}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-weather-sun': WeatherSun;
  }
}

if (!customElements.get('hp-weather-sun')) customElements.define('hp-weather-sun', WeatherSun);
