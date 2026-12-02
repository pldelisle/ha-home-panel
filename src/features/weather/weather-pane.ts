// <hp-weather-pane>: the sheets of the Weather dashboard (spec 44), the only thing of the old pane that stays: the hero's (the last seven days, the alerts, the forecast and the season), a figure's history, the Sun's and the Radar's. The page itself is the shell's: a
// header bar and the page grid of `<hp-weather-item>`s; an item asks for a sheet and this element, which the descriptor's `dashboard.sheets` draws after the grid, answers (ADR 0021). It also holds the page's one forecast subscription, which the shell hears (ADR 0030)
// and hands on to the hero and to the smart stack, so it is drawn, empty, while no sheet is open.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over a view model: `weatherModel` runs in `willUpdate`, only while a sheet is open, and the template places what it returns, keyed (Lit docs, repeat); a store controller on the ids it reads (ADR 0012), paused while no
// sheet is open. It owns the statistics caches, over the recorder's reads with ECCC's archive in front (`withArchive`), and hands the model and a cache to the sheets, which it draws only while they are open.
// Must not: draw the page or a tile (the shell and `<hp-weather-item>` do), read an entity itself (`readWeather` does), format a figure or hold a string the household reads, or open a sheet (an item asks).
import {ContextConsumer} from '@lit/context';
import {LitElement, css, html, nothing} from 'lit';
import {readWeather} from './inputs.ts';
import {archiveKeys, weatherIds} from './ids.ts';
import {weatherModel, type WeatherViewModel} from './model.ts';
import {ForecastController} from './forecast-controller.ts';
import {HISTORY_TTL_MS, STATISTICS_TTL_MS} from './history.ts';
import type {TileKey} from './tiles.ts';
import './weather-forecast.ts'; // defines <hp-weather-forecast>
import './weather-history.ts'; // defines <hp-weather-history>
import './weather-radar.ts'; // defines <hp-weather-radar>
import './weather-sun.ts'; // defines <hp-weather-sun>
import type {PanelApi} from '../../core/api.ts';
import {withArchive, type ArchivedStatistics, type StatisticsArchive} from '../../core/archive-statistics.ts';
import {createStatisticsCache, type StatisticsCache} from '../../core/statistics-cache.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {apiContext, climateArchiveContext} from '../../ui/contexts.ts';

export class WeatherPane extends LitElement {
  static override properties = {
    historyTile: {},
    forecastOpen: {type: Boolean},
    sunOpen: {type: Boolean},
    radarOpen: {type: Boolean},
  };
  /** Bound by the descriptor to the tile whose history the sheet host has open, or undefined: a sheet over the screen, on any tab. */
  declare historyTile: TileKey | undefined;
  /** Bound by the descriptor to the sheet host's `isOpen('weather.forecast')`: the hero's sheet is on screen. */
  declare forecastOpen: boolean;
  /** Bound by the descriptor to the sheet host's `isOpen('weather.sun')`: the Sun card's sheet is on screen. */
  declare sunOpen: boolean;
  /** Bound by the descriptor to the sheet host's `isOpen('weather.radar')`: the Radar card's sheet is on screen. */
  declare radarOpen: boolean;

  // The host has no box of its own: its sheets are fixed to the screen, so it takes no room in the page.
  static override styles = [
    css`
      :host {
        display: contents;
      }
    `,
  ];

  private readonly storeController = new StoreController(this, {ids: store => weatherIds(store.config)});
  private readonly forecast = new ForecastController(this);
  private view: WeatherViewModel | undefined;
  // the client and the archive the shell provides; the caches are built when both have come
  private api: PanelApi | undefined;
  private archive: StatisticsArchive | undefined;
  private archived: ArchivedStatistics | undefined;
  private cache: StatisticsCache | undefined;
  private historyCache: StatisticsCache | undefined;
  private cacheGeneration = -1;

  constructor() {
    super();
    this.historyTile = undefined;
    this.forecastOpen = false;
    this.sunOpen = false;
    this.radarOpen = false;
    // no sheet is open: the pane listens to no entity until one is
    this.storeController.pause();
    // the caches are the pane's: a sheet is drawn and dropped as it is opened and closed, and a second opening within the
    // fifteen minutes is the cache's hit; a client and an archive never change for a given tree
    new ContextConsumer(this, {
      context: apiContext,
      subscribe: false,
      callback: api => {
        this.api = api;
        this.buildCaches();
      },
    });
    new ContextConsumer(this, {
      context: climateArchiveContext,
      subscribe: false,
      callback: archive => {
        this.archive = archive;
        this.buildCaches();
      },
    });
  }

  // one wrapped client under both caches: the detail's and the sheet's reads fill the same way
  private buildCaches(): void {
    if (!this.api || !this.archive) return;
    const archived = withArchive(this.api, this.archive, () => archiveKeys(this.storeController.store.config));
    this.archived = archived;
    this.cache = createStatisticsCache(archived, {ttlMs: STATISTICS_TTL_MS});
    this.historyCache = createStatisticsCache(archived, {ttlMs: HISTORY_TTL_MS});
  }

  /** A sheet of the page is open: the pane reads the house and the store tells it of a change, which it does not otherwise. */
  private get shown(): boolean {
    return this.historyTile !== undefined || this.forecastOpen || this.sunOpen || this.radarOpen;
  }

  private listening = false;

  // The pause and the resume sit in willUpdate and not in updated: a resume asks for an update, and one asked for inside
  // willUpdate is this one, where `updated` would draw twice.
  protected override willUpdate(): void {
    const shown = this.shown;
    if (shown !== this.listening) {
      this.listening = shown;
      if (shown) this.storeController.resume();
      else this.storeController.pause();
    }
    // With no sheet open there is nothing to keep fresh: the forecast is held by the controller and handed on by the shell, and the page's own items read the house themselves.
    if (!shown) return;
    const {store} = this.storeController;
    const {hass} = store;
    if (!hass) return;
    // the cached replies belong to the config they were asked under
    if (store.generation !== this.cacheGeneration) {
      this.cache?.clear();
      this.historyCache?.clear();
      this.cacheGeneration = store.generation;
    }
    this.view = weatherModel(
      readWeather(hass.states, store.config),
      {daily: this.forecast.daily, hourly: this.forecast.hourly},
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
    const {view} = this;
    if (!view || !this.shown) return nothing;
    return html`${this.renderForecast(view)}${this.renderSun(view)}${this.renderRadar()}${this.renderHistory()}`;
  }

  // a tile's history exists only while its sheet is open, so a closed one holds no chart and asks for nothing
  private renderHistory() {
    return this.historyTile
      ? html`<hp-weather-history
          .tile=${this.historyTile}
          .cache=${this.historyCache}
          .archiveNotice=${this.archived?.notice}
        ></hp-weather-history>`
      : nothing;
  }

  // the hero's sheet: the last seven days, the alerts, the forecast and the season, drawn only while it is open
  private renderForecast(view: WeatherViewModel) {
    return this.forecastOpen
      ? html`<hp-weather-forecast
          .view=${view}
          .cache=${this.cache}
          .archiveNotice=${this.archived?.notice}
        ></hp-weather-forecast>`
      : nothing;
  }

  private renderSun({sun}: WeatherViewModel) {
    return this.sunOpen ? html`<hp-weather-sun .sun=${sun}></hp-weather-sun>` : nothing;
  }

  private renderRadar() {
    return this.radarOpen ? html`<hp-weather-radar></hp-weather-radar>` : nothing;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-weather-pane': WeatherPane;
  }
}

if (!customElements.get('hp-weather-pane')) customElements.define('hp-weather-pane', WeatherPane);
