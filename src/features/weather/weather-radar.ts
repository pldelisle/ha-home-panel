// <hp-weather-radar>: the Radar card's sheet: the map larger, under the note that says what its colours are.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `mountRadar`: the HACS card is a third party's element, created and removed by hand in a container Lit binds nothing in (ADR 0016). It exists only while its sheet is open, so it mounts the
// map when it connects and lets it go when it leaves; a change of the theme or of the window's shape makes a new map (the card reads them once), and any other update hands the map the newer `hass`. The map has no history to lead with: it is the sheet.
// Must not: draw anything of its own but the note, import the card at build time (it may not be installed), or open or close a sheet itself (it says it is done).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, unsafeCSS} from 'lit';
import type {PanelApi} from '../../core/api.ts';
import type {PanelHass} from '../../core/hass.ts';
import {apiContext} from '../../ui/contexts.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {MediaQueryController} from '../../ui/controllers/media-query.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import {lens} from '../../ui/lens.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {common, inner} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {weatherIds} from './ids.ts';
import {mountRadar, type RadarMount} from './radar.ts';
import radarMap from './radar-map.css?inline';
import {RADAR_SHEET} from './sheets.ts';
import radarOwn from './weather-radar.element.css?inline';

/** The radar's narrow shape: the same breakpoint the old pane's `phone` test used. */
const NARROW = '(max-width: 720px)';

export class WeatherRadar extends LitElement {
  // The host has no box of its own: the sheet it holds is fixed to the screen. The map's frame is radar-map.css's, the element's own rules weather-radar.element.css's.
  static override styles = [common, inner, unsafeCSS(forShadow(radarMap)), unsafeCSS(forShadow(radarOwn))];

  private readonly storeController = new StoreController(this, {ids: store => weatherIds(store.config)});
  private readonly appearance = new AppearanceConsumer(this);
  private readonly narrow = new MediaQueryController(this, NARROW);
  private api: PanelApi | undefined;
  private radar: RadarMount | undefined;
  private radarKey = '';
  private radarHass: PanelHass | null = null;

  constructor() {
    super();
    new ContextConsumer(this, {
      context: apiContext,
      subscribe: false,
      callback: api => {
        this.api = api;
      },
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // the map's timers and card go with the sheet
    this.radar?.destroy();
    this.radar = undefined;
    this.radarKey = '';
    this.radarHass = null;
  }

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the element only says so
  private readonly dismiss = (event: Event): void => {
    event.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(RADAR_SHEET));
  };

  protected override render() {
    const {t} = this.storeController.store;
    return html`<hp-sheet
        .open=${true}
        .icon=${'wx'}
        .color=${'var(--m-blue)'}
        .heading=${t('weather.detail.radar')}
        .closeLabel=${t('weather.history.close')}
        @sheet-close=${this.dismiss}
      >
        <div class="inner">
          <p>${t('weather.detail.radarNote')}</p>
          <div class="rmap radar" id="wradar"></div>
        </div>
      </hp-sheet>
      ${lens}`;
  }

  protected override updated(): void {
    this.mountRadarIfDue();
  }

  // The map is mounted once the sheet is drawn, again only when the theme or the window's shape changes, and any other update only hands it the newer `hass`.
  private mountRadarIfDue(): void {
    const box = this.renderRoot.querySelector<HTMLElement>('#wradar');
    const {api} = this;
    const {store} = this.storeController;
    if (!box || !api) return;
    const dark = this.appearance.value?.theme === 'dark';
    const phone = this.narrow.matches;
    const key = `${dark}/${phone}`;
    const {hass} = store;
    if (this.radar && key === this.radarKey) {
      if (hass && hass !== this.radarHass) this.radar.update(hass);
    } else {
      this.radar?.destroy();
      this.radar = mountRadar(box, api, {dark, phone, hass, failed: store.t('weather.detail.radarFailed')});
      this.radarKey = key;
    }
    this.radarHass = hass;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-weather-radar': WeatherRadar;
  }
}

if (!customElements.get('hp-weather-radar')) customElements.define('hp-weather-radar', WeatherRadar);
