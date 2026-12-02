// <hp-weather-item>: one item of the Weather dashboard (spec 44): the hero, the Sun card, a figure tile or the Radar card, as the page grid's cell.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model: the words and shapes are `weatherModel`'s, drawn with the kit's tile (`<hp-device-tile>` for a figure) and the feature's own cards (`<hp-weather-hero>`, the glass cards of the
// Sun and the Radar). A store controller on `weatherIds` (ADR 0012), only while the page is on screen; the forecast comes as the shell hands it (`forecastContext`, `hourlyForecastContext`: the pane's one subscription, ADR 0030). A tap on an item asks the sheet host
// for its sheet (ADR 0021): the hero's the last seven days and the forecast, a figure's its history, the Sun's the day's sun and the Radar's the map larger (`sheets.ts`), which the dashboard's sheets draw (`weather-pane.ts`). The radar's own map is the HACS card, mounted
// only while the page is on screen and again when the theme changes (`radar.ts`); it takes the drags and taps of the map, so only the card's title row opens the sheet.
// Must not: read an entity but through `inputs.ts`, send a command, open a sheet itself (it asks), word a string the model does not, or keep a range (Weather has none: a history sheet's tabs choose it).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import type {PanelApi} from '../../core/api.ts';
import type {PanelHass} from '../../core/hass.ts';
import type {ForecastEntry} from '../../providers/weather-source.ts';
import {apiContext, forecastContext, hourlyForecastContext} from '../../ui/contexts.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {MediaQueryController} from '../../ui/controllers/media-query.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import '../../ui/device-tile.ts'; // defines <hp-device-tile>
import {SheetRequestEvent} from '../../ui/events.ts';
import {ico} from '../../ui/icons.ts';
import {common, glass} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {figureLook} from './dashboard.ts';
import {weatherIds} from './ids.ts';
import {readWeather} from './inputs.ts';
import {weatherModel, type StatTileView, type WeatherViewModel} from './model.ts';
import type {WeatherInputs} from '../../providers/weather-source.ts';
import {mountRadar, type RadarMount} from './radar.ts';
import {FORECAST_SHEET, HISTORY_SHEET, RADAR_SHEET, SUN_SHEET} from './sheets.ts';
import {sunArc} from './sun-arc.ts';
import radarMap from './radar-map.css?inline';
import itemOwn from './weather-item.element.css?inline';
import './weather-hero.ts'; // defines <hp-weather-hero>

/** Which part of Weather an element is: the hero, the Sun card, a figure tile or the Radar card. */
export type ItemPart = 'hero' | 'sun' | 'figure' | 'radar';

/** The radar's narrow shape: the same breakpoint the old pane's `phone` test used. */
const NARROW = '(max-width: 720px)';

export class WeatherItem extends LitElement {
  static override properties = {
    which: {},
    sel: {},
    size: {},
    active: {type: Boolean},
  };
  /** Which part of Weather this cell is. */
  declare which: ItemPart;
  /** The tile's key for a figure (`wind`, `hum`, ...). */
  declare sel: string;
  /** The cell's size as the grid gave it. */
  declare size: string;
  /** The page is on screen: a hidden one listens to no entity, mounts no map and keeps what it drew. */
  declare active: boolean;

  // The element's own rules, its `:host`, the Sun and Radar cards and the figure tile's cell, are in weather-item.element.css.
  static override styles = [common, glass, unsafeCSS(forShadow(itemOwn)), unsafeCSS(forShadow(radarMap))];

  private readonly storeController = new StoreController(this, {ids: store => weatherIds(store.config)});
  // reflects the design, the theme and the glass onto the host, which weather-item.element.css reads (`:host([design='material'])`, `:host([glass])`)
  private readonly appearance = new AppearanceConsumer(this);
  private readonly narrow = new MediaQueryController(this, NARROW);
  private readonly daily = new ContextConsumer(this, {context: forecastContext, subscribe: true});
  private readonly hourly = new ContextConsumer(this, {context: hourlyForecastContext, subscribe: true});
  private api: PanelApi | undefined;
  private inputs: WeatherInputs | undefined;
  private view: WeatherViewModel | undefined;
  private radar: RadarMount | undefined;
  private radarKey = '';
  private radarHass: PanelHass | null = null;

  constructor() {
    super();
    this.which = 'hero';
    this.sel = '';
    this.size = 'row';
    this.active = false;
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
    this.dropRadar();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    // the radar is the one part that reads no model
    if (this.which === 'radar') return;
    // a hidden page keeps what it drew: a forecast heard by context while it is hidden is read when it is shown again (the resume asks for a draw)
    if (!this.active && this.view !== undefined && !changed.has('which') && !changed.has('sel')) return;
    const {store} = this.storeController;
    const {hass} = store;
    if (!hass) {
      this.inputs = undefined;
      this.view = undefined;
      return;
    }
    this.inputs = readWeather(hass.states, store.config);
    this.view = weatherModel(
      this.inputs,
      {
        daily: [...(this.daily.value ?? [])] as ForecastEntry[],
        hourly: [...(this.hourly.value ?? [])] as ForecastEntry[],
      },
      {
        now: Date.now(),
        fmt: store.fmt,
        t: store.t,
        latitude: hass.config.latitude ?? 0,
        longitude: hass.config.longitude ?? 0,
      },
    );
  }

  protected override render() {
    switch (this.which) {
      case 'hero':
        return this.renderHero();
      case 'sun':
        return this.renderSun();
      case 'figure':
        return this.renderFigure();
      case 'radar':
        return this.renderRadar();
    }
  }

  private open(id: string, detail?: unknown): void {
    this.dispatchEvent(new SheetRequestEvent(id, detail));
  }

  private renderHero() {
    const {view} = this;
    if (!view) return nothing;
    const {store} = this.storeController;
    return html`<hp-weather-hero
      .view=${view}
      .house=${store.config.house}
      .name=${store.t('weather.title')}
      .hint=${store.t('weather.hero.hint')}
      @card-open=${(e: Event) => {
        e.stopPropagation();
        this.open(FORECAST_SHEET);
      }}
    ></hp-weather-hero>`;
  }

  // one reading of the house as a small tile that opens its history
  private renderFigure() {
    const tile: StatTileView | undefined = this.view?.now.tiles.find(candidate => candidate.key === this.sel);
    const {inputs} = this;
    if (!tile || !inputs) return nothing;
    const {store} = this.storeController;
    const look = figureLook(tile.key, inputs);
    return html`<hp-device-tile
      .kind=${tile.sub}
      .name=${tile.label}
      .state=${tile.unit && !tile.missing ? `${tile.value} ${tile.unit}` : tile.value}
      .icon=${look.icon}
      .tone=${look.tone}
      .attention=${look.attention}
      .acts=${true}
      .hint=${store.t('weather.detail.opensHistory')}
      @tile-tap=${(e: Event) => {
        e.stopPropagation();
        this.open(HISTORY_SHEET, {key: tile.key});
      }}
      >${
        // the wind's bearing arrow, as the old pane drew it after the compass point: where the wind blows to, a drawing beside the words that say it
        tile.arrow
          ? html`<svg
              slot="aside"
              class="bearing"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              style=${`transform:rotate(${tile.arrow.bearing + 180}deg)`}
              aria-hidden="true"
              focusable="false"
            >
              <path d="M12 3l6 16-6-4-6 4z" fill="currentColor" />
            </svg>`
          : nothing
      }</hp-device-tile
    >`;
  }

  // the Sun card: the sunrise and sunset in its sub-line, the arc, and, when the card is tall enough, the three events
  private renderSun() {
    const sun = this.view?.sun;
    if (!sun) return nothing;
    const {t} = this.storeController.store;
    const name = t('weather.detail.sun');
    const [rise, noon, set] = sun.events;
    const line = `${rise.label} ${rise.time} · ${set.label} ${set.time}`;
    return html`<section class="wcard sun hp-glass" aria-label=${name}>
      <div class="chead" aria-hidden="true">
        <span class="badge">${ico('sunup', 22)}</span>
        <div class="who"><span class="name">${name}</span><span class="sub">${line}</span></div>
      </div>
      <div class="arc" aria-hidden="true">${sunArc(sun)}</div>
      <ul class="events" aria-hidden="true">
        ${[rise, noon, set].map(
          event =>
            html`<li>
              <span class="k">${event.label}</span><b class="num">${event.time}</b>${
                event.sub ? html`<small>${event.sub}</small>` : nothing
              }
            </li>`,
        )}
      </ul>
      <button
        type="button"
        class="tap"
        aria-label=${`${name}, ${line}. ${sun.daylight}`}
        aria-description=${t('weather.sun.hint')}
        @click=${(e: Event) => {
          e.stopPropagation();
          this.open(SUN_SHEET);
        }}
      ></button>
    </section>`;
  }

  // the Radar card: the HACS card's map in a glass card whose title row opens the map larger; the map keeps its own taps and drags
  private renderRadar() {
    const {t} = this.storeController.store;
    const name = t('weather.detail.radar');
    return html`<section class="wcard radar hp-glass" aria-label=${name}>
      <button
        type="button"
        class="chead"
        aria-description=${t('weather.radar.hint')}
        @click=${(e: Event) => {
          e.stopPropagation();
          this.open(RADAR_SHEET);
        }}
      >
        <span class="badge" aria-hidden="true">${ico('wx', 22)}</span>
        <span class="who"><span class="name">${name}</span></span>
        <span class="chev" aria-hidden="true">${ico('chev', 18)}</span>
      </button>
      <div class="rmap rbox" data-radar></div>
    </section>`;
  }

  protected override updated(): void {
    this.mountRadarIfDue();
  }

  private dropRadar(): void {
    this.radar?.destroy();
    this.radar = undefined;
    this.radarKey = '';
    this.radarHass = null;
  }

  // The map is mounted while the page is on screen and the card is drawn, again only when the theme or the window's shape changes (the card reads them once),
  // and any other update only hands it the newer `hass`; a page that is left lets it go.
  private mountRadarIfDue(): void {
    if (this.which !== 'radar') return;
    const box = this.renderRoot.querySelector<HTMLElement>('[data-radar]');
    const {api} = this;
    const {store} = this.storeController;
    if (!box || !api || !this.active) {
      if (!this.active) this.dropRadar();
      return;
    }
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
    'hp-weather-item': WeatherItem;
  }
}

if (!customElements.get('hp-weather-item')) customElements.define('hp-weather-item', WeatherItem);
