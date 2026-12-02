// <hp-al-card>: the Adaptive Lighting card of the Lights dashboard (spec 44): today's colour temperature as the kit's chart card, a curve over the local day with now marked, the kelvin now in its title row and how many switches are on under the name.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model's `alCardView`: the curve and the words are the model's (`alDayPoints`, the provider's `curveKelvin`), drawn by `<hp-chart-card>`; a tap asks the sheet host for the day's sheet
// (`lights.history`, `{al: true}`, ADR 0021), which `<hp-lights-pane>` draws: the curve as a chart first, then the strip with the sun's marks. A store controller on `lightIds` (ADR 0012) and a tick each minute that moves the now mark, only while the page is on screen.
// Must not: read an entity but through `inputs.ts`, read the clock but at a draw, hold a string the household reads, open a sheet itself (it asks), or send a command.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {sunToday} from '../../providers/sun.ts';
import '../../ui/chart-card.ts'; // defines <hp-chart-card>
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {TickController} from '../../ui/controllers/tick.ts';
import {SheetRequestEvent} from '../../ui/events.ts';
import {common, glass} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import alOwn from './al-card.element.css?inline';
import {lightIds} from './ids.ts';
import {adaptiveReading, houseLightTiles} from './inputs.ts';
import {alCardView, type AlCardView} from './model.ts';
import {HISTORY_SHEET} from './sheets.ts';

/** The now mark moves each minute. */
const TICK_MS = 60_000;

export class AlCard extends LitElement {
  static override properties = {active: {type: Boolean}};
  /** The page is on screen: a hidden card listens to no entity and keeps what it drew. */
  declare active: boolean;

  // The element's own rules, its `:host` and the chart card filling it, are in al-card.element.css.
  static override styles = [common, glass, unsafeCSS(forShadow(alOwn))];

  private readonly storeController = new StoreController(this, {ids: store => lightIds(store)});
  private view: AlCardView | undefined;
  private now = 0;

  constructor() {
    super();
    this.active = false;
    new TickController(this, TICK_MS, () => this.active);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const {hass, fmt} = store;
    if (!hass) {
      this.view = undefined;
      return;
    }
    const now = (this.now = Date.now());
    // the one pair every tab says; a noon is only drawn between a rise and a set, so a house with neither has none to give
    const today = sunToday(hass.states, store.config, {
      latitude: hass.config.latitude,
      longitude: hass.config.longitude,
      day: fmt.isoDay(now),
    });
    this.view =
      alCardView(
        {adaptive: adaptiveReading(houseLightTiles(store), hass.states)},
        {t: store.t, fmt, now, sun: {rise: today.rise, set: today.set, noon: today.noon ?? now}},
      ) ?? undefined;
  }

  protected override render() {
    const view = this.view;
    if (!view) return nothing;
    const {t} = this.storeController.store;
    return html`<hp-chart-card
      .icon=${'lsun'}
      .tone=${view.adaptive.on ? 'light' : 'neutral'}
      .name=${view.name}
      .figure=${view.figure}
      .unit=${view.unit}
      .sub=${view.sub}
      .points=${view.points}
      .now=${this.now}
      .maxLabels=${3}
      .formatValue=${(v: number) => t('lights.kelvin', {k: String(Math.round(v))})}
      .hint=${t('lights.history.hint')}
      @card-open=${this.onOpen}
    ></hp-chart-card>`;
  }

  private readonly onOpen = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetRequestEvent(HISTORY_SHEET, {al: true}));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-al-card': AlCard;
  }
}

if (!customElements.get('hp-al-card')) customElements.define('hp-al-card', AlCard);
