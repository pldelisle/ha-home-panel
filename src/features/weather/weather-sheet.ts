// <hp-weather-sheet>: the detail sheet of a Weather card: a day strip over the week, the card's figure and its word, the charts of the chosen day (the forecast's hours ahead, the recorder's hours behind) with a scrub, a line that says what they are, a few related facts and,
// under them, the history the card's old sheet held (a Day, Week, Month, Year range; for the Conditions sheet the last seven days, the alerts, the forecast and the season). The Sun's and the Moon's sheets are the sun's curve and the moon with its ruler and calendar.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the pure models (sheet-data.ts, sun-sheet.ts, moon-sheet.ts) and the drawings of weather-sheet-parts.ts. It holds what is the view's alone: the chosen day, the toggle of each chart, the scrub's hour, the moon's instant and the
// calendar's month. The recorder's hours come through the pane's statistics cache (read-through, spec 15) and load while the sheet is connected. A full-screen sheet under Liquid Glass and on a phone, dragged down to close (`<hp-sheet full-screen>`, ADR 0021).
// Must not: read an entity but to ask whether a sensor is there, call the API client but through the cache, mutate a cached reply, compute a figure or word a string (the models do), or open or close a sheet itself (it says it is done).
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {StaleReply} from '../../core/api.ts';
import type {EntityKey} from '../../core/entities.ts';
import type {ArchivedStatistics} from '../../core/archive-statistics.ts';
import {HOUR_MS, DAY_MS} from '../../core/figures.ts';
import {noonOf} from '../../core/i18n/format.ts';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import type {ForecastEntry, WeatherInputs} from '../../providers/weather-source.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import {weatherIcon} from '../../ui/icons.ts';
import {lens} from '../../ui/lens.ts';
import '../../ui/seg.ts'; // defines <hp-seg>
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {common, inner, tiles} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {idsWithoutStatistics, statisticsStart, tileHistory, type TileIds} from './history.ts';
import type {WeatherViewModel} from './model.ts';
import {monthOf, moonSheet, rulerAt, rulerBounds} from './moon-sheet.ts';
import {shiftMonth} from './moon.ts';
import {
  chartsOf,
  forecastDays,
  hasCharts,
  KIND_ICON,
  KIND_NAME,
  RANGE_TILE,
  sheetBody,
  TILES_OF_KIND,
  type ChartView,
  type SheetInput,
  type SheetRequest,
} from './sheet-data.ts';
import {dayList, dayStrip, PAST_DAYS} from './sheet-days.ts';
import {WEATHER_SHEET} from './sheets.ts';
import {sunSheet} from './sun-sheet.ts';
import {tileDefinition} from './tiles.ts';
import './weather-forecast.ts'; // defines <hp-weather-forecast>
import './weather-history.ts'; // defines <hp-weather-history>
import {
  chartIcons,
  chartSvg,
  dayStripTemplate,
  moonCalendar,
  moonDisc,
  moonRuler,
  sunSvg,
} from './weather-sheet-parts.ts';
import sheetOwn from './weather-sheet.element.css?inline';

type Points = Partial<Record<EntityKey, [number, number][]>>;

/** What the recorder's hours came back as, with what they were asked for. */
interface Loaded {
  key: string;
  points: Points;
}

/** What a failed read of the plain history comes to: an empty one, but a StaleReply stays one, to ask again under the new config. */
const optional = (error: unknown): Record<string, never> => {
  if (error instanceof StaleReply) throw error;
  return {};
};

export class WeatherSheet extends LitElement {
  static override properties = {
    request: {attribute: false},
    view: {attribute: false},
    inputs: {attribute: false},
    daily: {attribute: false},
    hourly: {attribute: false},
    cache: {attribute: false},
    historyCache: {attribute: false},
    archiveNotice: {attribute: false},
    day: {state: true},
    variants: {state: true},
    scrub: {state: true},
    moonAt: {state: true},
    month: {state: true},
    loadedAt: {state: true},
  };
  /** What the sheet host has open: the card's kind, the day to open on and the chart to scroll to. */
  declare request: SheetRequest | undefined;
  /** The pane's view model (the cards' words) and the readings it was made of. */
  declare view: WeatherViewModel | undefined;
  declare inputs: WeatherInputs | undefined;
  /** The forecast, as the pane holds it. */
  declare daily: readonly ForecastEntry[];
  declare hourly: readonly ForecastEntry[];
  /** The pane's statistics caches: the fifteen-minute one for the seven days and the season, the ten-minute one for a tile's range. */
  declare cache: StatisticsCache | undefined;
  declare historyCache: StatisticsCache | undefined;
  declare archiveNotice: ArchivedStatistics['notice'] | undefined;
  /** The chosen day (`YYYY-MM-DD`), the variant chosen on each chart (the toggle), the hour the scrub is at, the moon's instant and the calendar's month. */
  declare day: string | undefined;
  declare variants: Record<string, string>;
  declare scrub: {chart: string; index: number} | null;
  declare moonAt: number | undefined;
  declare month: string | undefined;
  declare loadedAt: number;

  // The host has no box of its own: the sheet it holds is fixed to the screen. The element's own rules are in weather-sheet.element.css.
  static override styles = [common, inner, tiles, unsafeCSS(forShadow(sheetOwn))];

  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly appearance = new AppearanceConsumer(this);
  private now = Date.now();
  private loaded: Loaded | undefined;
  private requested: string | undefined;
  private token = 0;
  private focused: string | undefined;
  private requestKey = '';

  constructor() {
    super();
    this.request = undefined;
    this.view = undefined;
    this.inputs = undefined;
    this.daily = [];
    this.hourly = [];
    this.cache = undefined;
    this.historyCache = undefined;
    this.archiveNotice = undefined;
    this.day = undefined;
    this.variants = {};
    this.scrub = null;
    this.moonAt = undefined;
    this.month = undefined;
    this.loadedAt = 0;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // a reply on its way finds a newer token and is dropped
    this.token++;
    this.requested = undefined;
  }

  // a new request (another card's, another day) starts the view over: the day, the toggles and the scrub
  protected override willUpdate(changed: PropertyValues<this>): void {
    this.now = Date.now();
    const {request} = this;
    if (!request) return;
    const key = `${request.kind}/${request.day ?? ''}/${request.chart ?? ''}`;
    if (key !== this.requestKey) {
      this.requestKey = key;
      this.day = request.day;
      this.variants = {};
      this.scrub = null;
      this.moonAt = undefined;
      this.month = undefined;
      this.focused = undefined;
    }
    if (changed.has('request') && this.loaded && !this.loaded.key.startsWith(`${request.kind}/`))
      this.loaded = undefined;
  }

  // ---------- what the sheet is made of ----------

  private deps() {
    const {store} = this.storeController;
    const {hass} = store;
    return {
      now: this.now,
      fmt: store.fmt,
      t: store.t,
      latitude: hass?.config.latitude ?? 0,
      longitude: hass?.config.longitude ?? 0,
    };
  }

  private input(): SheetInput | undefined {
    const {inputs, view} = this;
    if (!inputs || !view) return undefined;
    return {
      inputs,
      cards: view.cards,
      daily: this.daily,
      hourly: this.hourly,
      history: this.loaded?.points ?? {},
      units: inputs.forecastUnits,
    };
  }

  /** The days of the strip: the recorder's, today and the forecast's (the days of the daily forecast alone for the averages); none for a card with no day to read. */
  private days(kind: SheetRequest['kind']): string[] {
    const {fmt} = this.storeController.store;
    const today = fmt.isoDay(this.now);
    if (kind === 'avg')
      return dayList(
        today,
        forecastDays([], this.daily, ms => fmt.isoDay(ms)),
        0,
      );
    return hasCharts(kind)
      ? dayList(
          today,
          forecastDays(this.hourly, this.daily, ms => fmt.isoDay(ms)),
          PAST_DAYS,
        )
      : [];
  }

  // ---------- the recorder's hours ----------

  protected override updated(): void {
    this.loadIfDue();
    const focus = this.request?.chart;
    if (focus && this.focused !== focus) {
      const target = this.renderRoot.querySelector('[data-focus]');
      if (target) {
        this.focused = focus;
        target.scrollIntoView?.({block: 'start', behavior: 'auto'});
      }
    }
  }

  private idsOf(kind: SheetRequest['kind']): TileIds[] {
    const {store} = this.storeController;
    return TILES_OF_KIND[kind].map(tile =>
      Object.fromEntries(
        tileDefinition(tile).series.map(({entity}) => {
          const id = store.config.entities[entity];
          return [entity, id && store.hass?.states[id] ? id : null];
        }),
      ),
    );
  }

  private loadIfDue(): void {
    const kind = this.request?.kind;
    // a reading's sheet asks its week of hours through the cache its range history reads (the same ids, period, start and types), so opening it is one
    // request, not two; the Conditions sheet's through the pane's, which its seven days read
    const cache = kind && RANGE_TILE[kind] ? (this.historyCache ?? this.cache) : this.cache;
    if (!cache || !kind) return;
    const ids = [
      ...new Set(this.idsOf(kind).flatMap(tile => Object.values(tile).filter((id): id is string => id !== null))),
    ];
    if (!ids.length) return;
    const key = `${kind}/${this.storeController.store.generation}`;
    if (this.loaded?.key === key || this.requested === key) return;
    void this.load(cache, key, kind, ids);
  }

  private async load(cache: StatisticsCache, key: string, kind: SheetRequest['kind'], ids: string[]): Promise<void> {
    const token = ++this.token;
    this.requested = key;
    const now = Date.now();
    const start = statisticsStart(now, 7);
    try {
      const statistics = await cache.statistics(ids, 'hour', start, ['mean', 'min', 'max']);
      // the sensors the recorder keeps no statistics for (Environment Canada's chance, UV and AQHI) are drawn from their plain history
      const missing = idsWithoutStatistics(statistics, ids);
      const history = missing.length
        ? await cache.history(missing, start, {minimal: true, attributes: false}).catch(optional)
        : {};
      if (token !== this.token) return;
      const points: Points = {};
      TILES_OF_KIND[kind].forEach((tile, index) => {
        for (const series of tileHistory(
          tileDefinition(tile),
          this.idsOf(kind)[index],
          statistics,
          history,
          'week',
          now,
        ))
          points[series.entity] = series.points;
      });
      this.loaded = {key, points};
      this.loadedAt = now;
    } catch (error) {
      if (token !== this.token) return;
      // a reply of a config that is gone: the update that follows the change asks again; any other failure leaves the hours of the forecast alone
      if (!(error instanceof StaleReply)) {
        console.error('home-panel weather sheet', error);
        this.loaded = {key, points: {}};
      }
    }
    this.requested = undefined;
    this.requestUpdate();
  }

  // ---------- what a person does ----------

  private readonly dismiss = (event: Event): void => {
    event.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(WEATHER_SHEET));
  };

  // a day of the strip, by a tap, an arrow button or a key; a key moves the focus with the choice, so the roving tab stays on the chosen day
  private readonly select = (day: string, byKey = false): void => {
    this.day = day;
    this.scrub = null;
    if (byKey)
      void this.updateComplete.then(() =>
        this.renderRoot.querySelector<HTMLElement>(`[role="tab"][data-day="${day}"]`)?.focus(),
      );
  };

  // ---------- the drawing ----------

  protected override render() {
    const {request, view, inputs} = this;
    if (!request || !view || !inputs) return nothing;
    const {t} = this.storeController.store;
    const {kind} = request;
    return html`<hp-sheet
        .open=${true}
        .fullScreen=${true}
        .icon=${KIND_ICON[kind]}
        .color=${'var(--m-blue)'}
        .heading=${t(KIND_NAME[kind])}
        .closeLabel=${t('weather.sheet.close')}
        @sheet-close=${this.dismiss}
      >
        <div class="wsheet" data-kind=${kind}>${this.body(kind)}</div>
      </hp-sheet>
      ${lens}`;
  }

  private body(kind: SheetRequest['kind']) {
    if (kind === 'sun') return this.renderSun();
    if (kind === 'moon') return this.renderMoon();
    return this.renderDay(kind);
  }

  // a card read by day: the strip, the figure and its word, the charts, the sentence, the facts and the history under them
  private renderDay(kind: SheetRequest['kind']) {
    const {store} = this.storeController;
    const {t, fmt} = store;
    const input = this.input()!;
    const days = this.days(kind);
    const today = fmt.isoDay(this.now);
    const day = this.day && (days.length === 0 || days.includes(this.day)) ? this.day : today;
    const deps = this.deps();
    const strip = days.length ? dayStrip(days, days.includes(day) ? day : days[0], today, {fmt, t}) : null;
    const body = sheetBody(kind, day, input, deps);
    const charts = chartsOf(kind, day, input, deps, this.request?.chart);
    const loading =
      hasCharts(kind) && this.idsOf(kind).some(tile => Object.values(tile).some(id => id !== null)) && !this.loaded;
    const {head} = body;
    return html`
      ${strip ? dayStripTemplate(strip, {days: t('weather.sheet.days'), previous: t('weather.sheet.previousDay'), next: t('weather.sheet.nextDay')}, this.select) : nothing}
      <section class="inner head">
        <div class="big">
          <b class="num fig">${head.value}</b>
          ${head.secondary ? html`<span class="num sec">${head.secondary}</span>` : nothing}
          ${head.icon ? html`<span class="wicon" aria-hidden="true">${weatherIcon(head.icon.condition, 44, head.icon.day, '')}</span>` : nothing}
        </div>
        ${head.word ? html`<div class="word">${head.word}</div>` : nothing}
      </section>
      ${charts.map(chart => this.renderChart(chart, loading))}
      ${
        body.explain && charts.length === 0
          ? html`<section class="inner"><p class="explain">${body.explain}</p></section>`
          : nothing
      }
      ${
        body.facts.length
          ? html`<section class="inner facts">
              <dl>
                ${body.facts.map(
                  fact =>
                    html`<div>
                      <dt>${fact.label}</dt>
                      <dd class="num">${fact.value}</dd>
                    </div>`,
                )}
              </dl>
            </section>`
          : nothing
      }
      ${this.renderHistory(kind)}
    `;
  }

  private renderChart(chart: ChartView, loading: boolean) {
    const {t} = this.storeController.store;
    const chosen = chart.variants.find(v => v.key === this.variants[chart.key]) ?? chart.variants[0];
    const scrub = this.scrub?.chart === chart.key ? this.scrub.index : null;
    const node = scrub === null ? null : chosen.model.nodes[scrub];
    const name = (variant: typeof chosen, index: number) => `${variant.times[index]}: ${variant.readings[index]}`;
    return html`<section class="inner chart-card" ?data-focus=${chart.focus}>
      <h3>${chart.title}</h3>
      ${chart.sub ? html`<p class="sub">${chart.sub}</p>` : nothing}
      ${
        chart.empty
          ? html`<p class="empty">${loading ? t('weather.sheet.loading') : t('weather.sheet.noDay')}</p>`
          : html`
              <div class="readout" aria-hidden="true">
                ${
                  node
                    ? html`<span class="at">${chosen.times[scrub!]}</span><b class="num">${chosen.readings[scrub!]}</b>`
                    : nothing
                }
              </div>
              <div class="plot">
                ${chart.icons.length ? chartIcons(chart) : nothing}
                ${chartSvg(
                  chart,
                  chosen,
                  scrub,
                  `${t('weather.sheet.chartName', {title: chart.title})}. ${t('weather.sheet.scrubHint')}`,
                  {
                    scrub: index => {
                      this.scrub = index === null ? null : {chart: chart.key, index};
                    },
                    name,
                  },
                )}
              </div>
              ${
                chart.variants.length > 1
                  ? html`<hp-seg
                      class="toggle"
                      local
                      .options=${chart.variants.map(v => ({value: v.key, label: v.label}))}
                      .value=${chosen.key}
                      .label=${chart.title}
                      @change=${(event: CustomEvent<{value: string}>) => {
                        this.variants = {...this.variants, [chart.key]: event.detail.value};
                        this.scrub = null;
                      }}
                    ></hp-seg>`
                  : nothing
              }
              <p class="explain">${chosen.explain}</p>
            `
      }
    </section>`;
  }

  // the history the card's old sheet held, under the day view: a tile's range (Day, Week, Month, Year), the Conditions sheet's seven days and season
  private renderHistory(kind: SheetRequest['kind']) {
    if (kind === 'conditions')
      return html`<hp-weather-forecast
        .view=${this.view}
        .cache=${this.cache}
        .archiveNotice=${this.archiveNotice}
      ></hp-weather-forecast>`;
    const tile = RANGE_TILE[kind];
    return tile
      ? html`<hp-weather-history
          .tile=${tile}
          .cache=${this.historyCache}
          .archiveNotice=${this.archiveNotice}
        ></hp-weather-history>`
      : nothing;
  }

  // ---------- the sun ----------

  private renderSun() {
    const {t} = this.storeController.store;
    const sun = sunSheet(this.deps());
    return html`
      <section class="inner head">
        <div class="big"><b class="num fig">${sun.next.time}</b></div>
        <div class="word">${sun.next.label}</div>
      </section>
      <section class="inner sunbox">${sunSvg(sun)}</section>
      <section class="inner facts">
        <dl>
          ${sun.rows.map(
            row =>
              html`<div data-row=${row.key}>
                <dt>${row.label}</dt>
                <dd class="num">${row.value}</dd>
              </div>`,
          )}
        </dl>
        <p class="explain">${t('weather.sheet.sun.civil')}</p>
      </section>
      ${
        sun.averages
          ? html`<section class="inner">
              <h3>${t('weather.sheet.sun.averages')}</h3>
              <p class="sub">${sun.averages.longest}</p>
              <p class="sub">${sun.averages.shortest}</p>
            </section>`
          : nothing
      }
    `;
  }

  // ---------- the moon ----------

  private readonly onRulerKey = (event: KeyboardEvent): void => {
    const {fmt} = this.storeController.store;
    const {start, end} = rulerBounds(this.now, fmt);
    const at = this.moonAt ?? this.now;
    const next =
      event.key === 'ArrowLeft' || event.key === 'ArrowDown'
        ? at - HOUR_MS
        : event.key === 'ArrowRight' || event.key === 'ArrowUp'
          ? at + HOUR_MS
          : event.key === 'PageDown'
            ? at - DAY_MS
            : event.key === 'PageUp'
              ? at + DAY_MS
              : event.key === 'Home'
                ? start
                : event.key === 'End'
                  ? end
                  : null;
    if (next === null) return;
    event.preventDefault();
    this.moonAt = Math.min(end, Math.max(start, next));
  };

  private renderMoon() {
    const {store} = this.storeController;
    const {t, fmt} = store;
    const at = this.moonAt ?? this.now;
    const month = this.month ?? monthOf(at, fmt);
    const moon = moonSheet(at, month, this.deps());
    return html`
      <section class="inner head moonhead">
        <div class="disc">
          ${moonDisc(moon.age, 220, t('weather.sheet.moon.drawing', {name: moon.name, illumination: moon.rows[0].value}))}
        </div>
        <div class="word big-word">${moon.name}</div>
        <div class="sub" aria-live="polite">${moon.moment}</div>
        ${moonRuler(moon, at, t('weather.sheet.moon.ruler'), moon.moment, {
          at: fraction => {
            this.moonAt = rulerAt(this.now, fraction, fmt);
            this.month = undefined;
          },
          key: this.onRulerKey,
        })}
      </section>
      <section class="inner facts">
        <dl>
          ${moon.rows.map(
            row =>
              html`<div data-row=${row.key}>
                <dt>${row.label}</dt>
                <dd class="num">${row.value}</dd>
              </div>`,
          )}
        </dl>
      </section>
      <section class="inner">
        <h3>${t('weather.sheet.moon.calendar')}</h3>
        ${moonCalendar(
          moon,
          {previous: t('weather.sheet.moon.previousMonth'), next: t('weather.sheet.moon.nextMonth')},
          {
            month: by => {
              this.month = shiftMonth(month, by);
            },
            choose: key => {
              // a day of the calendar is the moon at its noon in the house's zone
              this.moonAt = noonOf(key, fmt);
              this.month = undefined;
            },
          },
        )}
        <dl class="next">
          ${moon.next.map(
            row =>
              html`<div>
                <dt>${row.label}</dt>
                <dd class="num">${row.date}</dd>
              </div>`,
          )}
        </dl>
      </section>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-weather-sheet': WeatherSheet;
  }
}

if (!customElements.get('hp-weather-sheet')) customElements.define('hp-weather-sheet', WeatherSheet);
