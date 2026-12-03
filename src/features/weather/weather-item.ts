// <hp-weather-item>: one item of the Weather dashboard (spec 44): the hero, the Conditions card, the daily list, the Sun card, a card for each reading (Wind, Humidity, Pressure, UV index, Air quality, Feels like, Averages, Precipitation), the Moon, the Visibility and the Radar card, as the page grid's cell.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model: the words and shapes are `weatherModel`'s (cards.ts), laid out by `weather-parts.ts` in the glass cards of this element and the hero's `<hp-weather-hero>`. A store controller on `weatherIds` (ADR 0012), only
// while the page is on screen; the forecast comes as the shell hands it (`forecastContext`, `hourlyForecastContext`: the pane's one subscription, ADR 0030). A tap on an item asks the sheet host for its sheet (ADR 0021): the hero's, the Conditions card's and the days' the last seven days and the
// forecast, a reading's its history, the Sun's the day's sun and the Radar's the map larger (`sheets.ts`), which the dashboard's sheets draw (`weather-pane.ts`); the Moon and the Visibility record nothing and open none. The radar's own map is the HACS card, mounted only while the page is on screen and again when the theme
// changes (`radar.ts`); it takes the drags and taps of the map, so only the card's title row opens the sheet. The Conditions card's toggle (temperature, precipitation, wind) is the one thing the element keeps, as a view of the card, not of the house.
// Must not: read an entity but through `inputs.ts`, send a command, open a sheet itself (it asks), word a string the model does not, or keep a range (Weather has none: a history sheet's tabs choose it).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {ifDefined} from 'lit/directives/if-defined.js';
import type {PanelApi} from '../../core/api.ts';
import type {PanelHass} from '../../core/hass.ts';
import type {ForecastEntry} from '../../providers/weather-source.ts';
import {apiContext, forecastContext, hourlyForecastContext} from '../../ui/contexts.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {MediaQueryController} from '../../ui/controllers/media-query.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetRequestEvent} from '../../ui/events.ts';
import {ico} from '../../ui/icons.ts';
import {common, glass} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {weatherIds} from './ids.ts';
import {readWeather} from './inputs.ts';
import {weatherModel, type WeatherViewModel} from './model.ts';
import type {ConditionsMode} from './cards.ts';
import type {TileKey} from './tiles.ts';
import {
  averagesBody,
  barCard,
  cardTitle,
  dayRows,
  feelsBody,
  hoursColumns,
  ICONS,
  modeToggle,
  moonBody,
  precipitationBody,
  pressureBody,
  sunBody,
  textBody,
  windBody,
} from './weather-parts.ts';
import type {WeatherInputs} from '../../providers/weather-source.ts';
import {mountRadar, type RadarMount} from './radar.ts';
import {KIND_OF_TILE, type SheetRequest} from './sheet-data.ts';
import {RADAR_SHEET, WEATHER_SHEET} from './sheets.ts';
import {sunArc} from './sun-arc.ts';
import radarMap from './radar-map.css?inline';
import itemOwn from './weather-item.element.css?inline';
import cardsOwn from './weather-cards.element.css?inline';
import './weather-hero.ts'; // defines <hp-weather-hero>

/** Which part of Weather an element is: the hero, the Conditions card (`hours`), the daily list (`days`), the Sun card, a reading's card (`figure`), the Moon, the Visibility or the Radar card. */
export type ItemPart = 'hero' | 'hours' | 'days' | 'sun' | 'figure' | 'moon' | 'visibility' | 'radar';

/** The radar's narrow shape: the same breakpoint the old pane's `phone` test used. */
const NARROW = '(max-width: 720px)';

export class WeatherItem extends LitElement {
  static override properties = {
    which: {},
    sel: {},
    size: {},
    active: {type: Boolean},
    mode: {state: true},
  };
  /** Which part of Weather this cell is. */
  declare which: ItemPart;
  /** The tile's key for a figure (`wind`, `hum`, ...). */
  declare sel: string;
  /** The cell's size as the grid gave it. */
  declare size: string;
  /** The page is on screen: a hidden one listens to no entity, mounts no map and keeps what it drew. */
  declare active: boolean;
  /** What the Conditions card shows under each hour; the card's own view, not the house's. */
  declare mode: ConditionsMode;

  // The element's own rules, its `:host`, the Sun and Radar cards and the figure tile's cell, are in weather-item.element.css.
  static override styles = [
    common,
    glass,
    unsafeCSS(forShadow(itemOwn)),
    unsafeCSS(forShadow(cardsOwn)),
    unsafeCSS(forShadow(radarMap)),
  ];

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
    this.mode = 'temperature';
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
      case 'hours':
        return this.renderHours();
      case 'days':
        return this.renderDays();
      case 'sun':
        return this.renderSun();
      case 'figure':
        return this.renderFigure();
      case 'moon':
        return this.renderMoon();
      case 'visibility':
        return this.renderVisibility();
      case 'radar':
        return this.renderRadar();
    }
  }

  // a card's sheet: the one sheet of every card, told which card (and, for a day of the list, which day) it is
  private open(request: SheetRequest): void {
    this.dispatchEvent(new SheetRequestEvent(WEATHER_SHEET, request));
  }

  private renderHero() {
    const {view} = this;
    if (!view) return nothing;
    const {store} = this.storeController;
    return html`<hp-weather-hero
      .view=${view}
      .name=${store.t('weather.title')}
      .hint=${store.t('weather.hero.hint')}
      @card-open=${(e: Event) => {
        e.stopPropagation();
        this.open({kind: 'conditions'});
      }}
    ></hp-weather-hero>`;
  }

  // a card of the page: a glass section with its title, its body and the tap that opens its sheet (a card with none draws no tap)
  private card(
    cls: string,
    icon: Parameters<typeof cardTitle>[0],
    name: string,
    body: unknown,
    words: string,
    open?: () => void,
    hint?: string,
  ) {
    return html`<section class="wcard rd ${cls} hp-glass" aria-label=${open ? nothing : name}>
      ${cardTitle(icon, name)}
      <div class="cwrap" aria-hidden="true">${body}</div>
      ${
        open
          ? html`<button
              type="button"
              class="tap"
              aria-label=${`${name}, ${words}`}
              aria-description=${ifDefined(hint)}
              @click=${(e: Event) => {
                e.stopPropagation();
                open();
              }}
            ></button>`
          : html`<span class="sr">${words}</span>`
      }
    </section>`;
  }

  // the Conditions card: the next hours as columns, a toggle for what they say (a sheet-less view of the forecast; a tap elsewhere opens the forecast)
  private renderHours() {
    const {view} = this;
    if (!view) return nothing;
    const {t} = this.storeController.store;
    const {conditions} = view;
    const mode = conditions.modes.includes(this.mode) ? this.mode : 'temperature';
    const name = t('weather.hours.title');
    const names = {
      temperature: t('weather.hours.modeTemperature'),
      precipitation: t('weather.hours.modePrecipitation'),
      wind: t('weather.hours.modeWind'),
    };
    const first = conditions.columns.slice(0, 3).map(column => `${column.label} ${column.values[mode]}`);
    return html`<section class="wcard rd hours ${this.size === 'row' ? 'flow' : ''} hp-glass" aria-label=${name}>
      <div class="chead">
        <div class="who"><span class="name">${name}</span><span class="sub">${t(`weather.hours.${mode}`)}</span></div>
        ${modeToggle(conditions, mode, names, t('weather.hours.mode'), next => {
          this.mode = next;
        })}
      </div>
      ${conditions.columns.length ? hoursColumns(conditions, mode, () => this.open({kind: 'conditions', chart: mode})) : html`<p class="empty">${t('weather.hours.empty')}</p>`}
      <button
        type="button"
        class="tap"
        aria-label=${`${name}, ${t(`weather.hours.${mode}`)}: ${first.join(', ')}`}
        aria-description=${t('weather.hero.hint')}
        @click=${(e: Event) => {
          e.stopPropagation();
          this.open({kind: 'conditions', chart: mode});
        }}
      ></button>
    </section>`;
  }

  // the daily list: a row for each day of the forecast, up to ten
  private renderDays() {
    const {view} = this;
    if (!view) return nothing;
    const {t} = this.storeController.store;
    const name = t('weather.days.title');
    const words = view.days.slice(0, 3).map(day => `${day.label} ${day.lo} ${day.hi}`.replace(/\s+/g, ' ').trim());
    return html`<section class="wcard rd days ${this.size === 'row' ? 'flow' : ''} hp-glass" aria-label=${name}>
      <div class="chead">
        <div class="who"><span class="name">${name}</span></div>
      </div>
      ${view.days.length ? dayRows(view.days, day => this.open({kind: 'conditions', day})) : html`<p class="empty">${t('weather.days.empty')}</p>`}
      <button
        type="button"
        class="tap"
        aria-label=${`${name}: ${words.join(', ')}`}
        aria-description=${t('weather.hero.hint')}
        @click=${(e: Event) => {
          e.stopPropagation();
          this.open({kind: 'conditions'});
        }}
      ></button>
    </section>`;
  }

  // the narrow Sun card: the next event, the day's arc and the other event; a tap opens the sun's sheet
  private renderNarrowSun(percent: number) {
    const next = this.view?.cards.sun;
    if (!next) return nothing;
    const {t} = this.storeController.store;
    return this.card(
      'sunn',
      'sunup',
      next.label,
      sunBody(next, percent),
      `${next.time}. ${next.other}`,
      () => this.open({kind: 'sun'}),
      t('weather.sun.hint'),
    );
  }

  private renderMoon() {
    const moon = this.view?.cards.moon;
    if (!moon) return nothing;
    const {t} = this.storeController.store;
    const labels = {
      illumination: t('weather.moon.illumination'),
      nextFull: t('weather.moon.nextFull'),
      nextNew: t('weather.moon.nextNew'),
    };
    return this.card(
      'moonc',
      'moon',
      moon.name,
      moonBody(moon, labels),
      `${moon.illumination}. ${labels.nextFull} ${moon.nextFull}`,
      () => this.open({kind: 'moon'}),
      t('weather.detail.opensHistory'),
    );
  }

  private renderVisibility() {
    const vis = this.view?.cards.visibility;
    if (!vis) return nothing;
    const {t} = this.storeController.store;
    return this.card(
      'vis',
      ICONS.eye,
      t('weather.cards.visibility'),
      textBody({...vis, unit: 'km'}),
      `${vis.value} km. ${vis.sentence}`,
      () => this.open({kind: 'vis'}),
      t('weather.detail.opensHistory'),
    );
  }

  // a reading of the house as a card that opens its history: the figure, what it means, and what it is drawn with (a bar, a compass, a gauge)
  private renderFigure() {
    const {view} = this;
    if (!view) return nothing;
    const {t} = this.storeController.store;
    const tile = this.sel as TileKey;
    const {cards} = view;
    const history = () => this.open({kind: KIND_OF_TILE[tile]});
    const hint = t('weather.detail.opensHistory');
    const label = (key: Parameters<typeof t>[0]) => t(key);
    switch (tile) {
      case 'uv':
        return cards.uv
          ? this.card(
              'uvc',
              'sun',
              label('weather.tile.uv.label'),
              barCard('uv', cards.uv),
              `${cards.uv.value}, ${cards.uv.word}`,
              history,
              hint,
            )
          : nothing;
      case 'aqhi':
        return cards.aqhi
          ? this.card(
              'aqc',
              'aq',
              label('weather.tile.aqhi.label'),
              barCard('air', cards.aqhi),
              `${cards.aqhi.value}, ${cards.aqhi.word}`,
              history,
              hint,
            )
          : nothing;
      case 'feels':
        return cards.feels
          ? this.card(
              'feelsc',
              'therm',
              label('weather.tile.feels.label'),
              feelsBody(cards.feels),
              `${cards.feels.value}. ${cards.feels.sentence}`,
              history,
              hint,
            )
          : nothing;
      case 'normal':
        return cards.averages
          ? this.card(
              'avgc',
              'cal',
              label('weather.cards.averages'),
              averagesBody(cards.averages, t('weather.today'), t('weather.avg.average')),
              `${cards.averages.value} ${cards.averages.sentence}`,
              history,
              hint,
            )
          : nothing;
      case 'wind':
        return this.card(
          'windc',
          'wind',
          label('weather.tile.wind.label'),
          windBody(cards.wind),
          cards.wind.rows.map(row => `${row.label} ${row.value}`).join(', '),
          history,
          hint,
        );
      case 'pop':
        return cards.precipitation
          ? this.card(
              'popc',
              'drop',
              label('weather.cards.precipitation'),
              precipitationBody(cards.precipitation),
              `${cards.precipitation.value} ${cards.precipitation.label}. ${cards.precipitation.sentence}`,
              history,
              hint,
            )
          : nothing;
      case 'hum':
        return cards.humidity
          ? this.card(
              'humc',
              'hum',
              label('weather.tile.hum.label'),
              textBody({...cards.humidity, unit: '%'}),
              `${cards.humidity.value}%. ${cards.humidity.sentence}`,
              history,
              hint,
            )
          : nothing;
      case 'pres':
        return cards.pressure
          ? this.card(
              'presc',
              ICONS.gauge,
              label('weather.tile.pres.label'),
              pressureBody(cards.pressure, t('weather.pres.low'), t('weather.pres.high')),
              `${cards.pressure.value} kPa ${cards.pressure.word}`,
              history,
              hint,
            )
          : nothing;
    }
  }

  // the Sun card: the sunrise and sunset in its sub-line, the arc, and, when the card is tall enough, the three events
  private renderSun() {
    const sun = this.view?.sun;
    if (!sun) return nothing;
    if (this.size === 's') return this.renderNarrowSun(sun.percent);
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
          this.open({kind: 'sun'});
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
          this.dispatchEvent(new SheetRequestEvent(RADAR_SHEET));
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
