// <hp-weather-forecast>: the hero's sheet: the last seven days first (the temperature and the dew point), then the alerts, the text forecast, the next hours, the days and the season so far.
// Pattern: humble object (Meszaros, xUnit Test Patterns) placing the view model the pane hands down and the pure history of history.ts, keyed
// (Lit docs, repeat); the statistics come through the pane's cache (read-through, spec 15) and the charts through <hp-chart> (ADR 0022). The sheet leads with the history, as every sheet of a dashboard does (spec 44).
// It loads while connected and lets go on disconnect: the pane draws it only while its sheet is open. The sun, the radar and the figures are the cards' own (a figure's history is `<hp-weather-history>`); what the old detail drew of them is in their sheets.
// Must not: read an entity (the pane's model did), call the API client for statistics except through the cache, mutate a cached reply, or open or close a sheet itself (it says it is done).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {StaleReply} from '../../core/api.ts';
import type {StatisticRow} from '../../core/ha.ts';
import type {ArchiveNotice, ArchivedStatistics} from '../../core/archive-statistics.ts';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import '../../ui/chart.ts'; // defines <hp-chart>
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import {weatherIcon} from '../../ui/icons.ts';
import {lens} from '../../ui/lens.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {chart, common, inner, tiles} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {
  archiveSource,
  detailChartOptions,
  SEASON_DAYS,
  seasonTicks,
  seasonView,
  sevenDaySeries,
  statisticsStart,
  STATISTICS_TTL_MS,
  WEEK_DAYS,
  type DetailCharts,
  type SeasonView,
} from './history.ts';
import {sevenDayIds} from './ids.ts';
import type {DayRow, HourCell, WeatherViewModel} from './model.ts';
import {FORECAST_SHEET} from './sheets.ts';
import detailStyles from './styles.css?inline';
import weatherForecastOwn from './weather-forecast.element.css?inline';

type Rows = Record<string, readonly StatisticRow[]>;

/** The statistics as the cache returned them, with the instant and the config generation they were asked under. */
interface Loaded {
  hour: Rows;
  day: Rows;
  at: number;
  generation: number;
  /** Where the season's earlier part came from, when the archive filled it. */
  notice: ArchiveNotice | null;
}

export class WeatherForecast extends LitElement {
  static override properties = {
    view: {attribute: false},
    cache: {attribute: false},
    archiveNotice: {attribute: false},
  };
  /** The pane's view model: the reading now, the alerts, the hours and the days. */
  declare view: WeatherViewModel | undefined;
  /** The pane's statistics cache. */
  declare cache: StatisticsCache | undefined;
  /** The pane's archive notice: where the rows before the recorder's first came from, asked with the arguments of the read. */
  declare archiveNotice: ArchivedStatistics['notice'] | undefined;

  // The host has no box of its own: the sheet it holds is fixed to the screen, and its blocks are one column with sixteen pixels between them (fourteen on the phone).
  // The element's own rules, its `:host` and what only its tree has, are in weather-forecast.element.css.
  static override styles = [
    common,
    inner,
    tiles,
    chart,
    unsafeCSS(forShadow(detailStyles)),
    unsafeCSS(forShadow(weatherForecastOwn)),
  ];

  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly appearance = new AppearanceConsumer(this);

  private loaded: Loaded | undefined;
  /** The load in flight: which one (a later one, or a disconnect, makes an earlier reply stale) and under which config. */
  private request: {token: number; generation: number} | undefined;
  private token = 0;
  /** When the last load failed, so a house with no history is not asked again at every update. */
  private failedAt: number | undefined;
  private failed = false;

  // the options of each chart, rebuilt only when what they are made of changed
  private hoursKey = '';
  private hoursOptions: DetailCharts['hours'] | undefined;
  private weekKey = '';
  private week: Pick<DetailCharts, 'temperature' | 'wind' | 'pressure'> | undefined;
  private season: SeasonView | null = null;

  constructor() {
    super();
    this.view = undefined;
    this.cache = undefined;
    this.archiveNotice = undefined;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // a reply on its way finds a newer token and is dropped
    this.token++;
    this.request = undefined;
  }

  // The options of a chart are rebuilt only when what they are made of changed: the hours when the forecast's points or the theme or
  // language did, the week and the season when new statistics arrived. An update for anything else (the temperature now) leaves the
  // charts' `options` the objects they were, so `<hp-chart>` is not asked to draw the same lines again.
  protected override willUpdate(): void {
    const {view, loaded} = this;
    if (!view) return;
    const {store} = this.storeController;
    const base = `${this.appearance.value?.theme ?? 'light'}/${store.language}`;
    const hoursKey = `${base}/${JSON.stringify(view.hourSeries)}`;
    const weekKey = loaded ? `${base}/${loaded.at}` : '';
    if (hoursKey === this.hoursKey && weekKey === this.weekKey) return;
    const style = getComputedStyle(this);
    const token = (name: string) => style.getPropertyValue(name).trim();
    const tokens = {warm: token('--c-wh'), cool: token('--c-home'), purple: token('--m-purple'), muted: token('--fg3')};
    const {fmt, t} = store;
    const ids = sevenDayIds(store.config);
    const series = loaded ? sevenDaySeries(loaded.hour, ids) : sevenDaySeries({}, ids);
    const charts = detailChartOptions(view.hourSeries, series, {fmt, t, tokens, now: loaded?.at ?? Date.now()});
    if (hoursKey !== this.hoursKey) {
      this.hoursKey = hoursKey;
      this.hoursOptions = charts.hours;
    }
    if (loaded && weekKey !== this.weekKey) {
      this.weekKey = weekKey;
      this.week = charts;
      const days = (id: string | null): readonly StatisticRow[] => (id ? (loaded.day[id] ?? []) : []);
      this.season = seasonView(days(ids.temperature), days(ids.gusts), {fmt, t, now: loaded.at});
    }
  }

  protected override render() {
    const {view} = this;
    if (!view) return nothing;
    const {t} = this.storeController.store;
    return html`<hp-sheet
        .open=${true}
        .icon=${'wx'}
        .color=${'var(--m-blue)'}
        .heading=${t('weather.title')}
        .closeLabel=${t('weather.history.close')}
        @sheet-close=${this.dismiss}
      >
        <div slot="sub">${view.summary}</div>
        <div class="blocks">
          ${this.renderWeek()} ${this.renderAlerts(view)} ${this.renderNow(view)}
          <div class="inner">${this.renderHours(view)}</div>
          <div class="inner">
            <h3>${t('weather.detail.days')}</h3>
            <p>${t('weather.detail.daysNote')}</p>
            <div id="wdays">${this.renderDays(view.days)}</div>
          </div>
          <div class="inner">${this.renderSeason()}</div>
        </div>
      </hp-sheet>
      ${lens}`;
  }

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the element only says so
  private readonly dismiss = (event: Event): void => {
    event.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(FORECAST_SHEET));
  };

  private renderAlerts({alerts}: WeatherViewModel) {
    return html`<div class="walerts" ?hidden=${!alerts.length}>
      ${alerts.map(
        alert =>
          html`<div class="walert ${alert.tone}">
            <b>${alert.kind}</b><span>${alert.title}</span>${alert.time ? html`<small>${alert.time}</small>` : nothing}
          </div>`,
      )}
    </div>`;
  }

  // the high and the low, and Environment Canada's text forecast when the house has it: what the old detail's first block said under the big figure
  private renderNow({now}: WeatherViewModel) {
    return now.line || now.summary
      ? html`<div class="inner">
          ${now.line ? html`<p class="muted">${now.line}</p>` : nothing}
          ${now.summary ? html`<p class="wsum">${now.summary}</p>` : nothing}
        </div>`
      : nothing;
  }

  private plainTile(label: string, value: string, unit: string, sub: string) {
    return html`<div class="tile">
      <div class="k">${label}</div>
      <div class="v num">${value}<small>${unit}</small></div>
      ${sub ? html`<div class="s">${sub}</div>` : nothing}
    </div>`;
  }

  private renderHours({hours}: WeatherViewModel) {
    const {t} = this.storeController.store;
    return html`<h3>${t('weather.detail.hours')}</h3>
      <p>${t('weather.detail.hoursNote')}</p>
      <div id="whours">
        ${
          hours.length
            ? html`<div class="hstrip">
                  ${repeat(
                    hours,
                    hour => hour.key,
                    hour => this.renderHour(hour),
                  )}
                </div>
                <hp-chart
                  .height=${200}
                  .label=${`${t('weather.detail.hours')}. ${t('weather.detail.hoursNote')}`}
                  .options=${this.hoursOptions}
                ></hp-chart>`
            : html`<p>${t('weather.detail.noHours')}</p>`
        }
      </div>`;
  }

  private renderHour(hour: HourCell) {
    const {icon} = hour;
    return html`<div>
      <span>${hour.label}</span>${weatherIcon(icon.condition, 28, icon.day, icon.label)}<b class="num"
        >${hour.temperature}</b
      >${hour.pop ? html`<small>${hour.pop}</small>` : html`<small>&nbsp;</small>`}
    </div>`;
  }

  private renderDays(days: DayRow[]) {
    const {t} = this.storeController.store;
    if (!days.length) return html`<p>${t('weather.detail.noDays')}</p>`;
    return repeat(
      days,
      day => day.dayKey,
      day =>
        html`<div class="drow">
          <span class="dn">${day.label}</span>${weatherIcon(day.icon.condition, 26, day.icon.day, day.icon.label)}<span
            class="dc"
            >${day.condition}</span
          ><span class="dp">${day.pop}</span> <span class="num dl">${day.lo}</span
          ><span class="rng"
            ><b style="left:${day.barLeft}%;width:${day.barWidth}%"></b>${
              day.dot === null ? nothing : html`<i style="left:${day.dot}%"></i>`
            }</span
          ><span class="num dh">${day.hi}</span>
        </div>`,
    );
  }

  private renderWeek() {
    const {t} = this.storeController.store;
    const {week} = this;
    return html`<div class="inner">
        <h3>${t('weather.detail.week')}</h3>
        <p>${t('weather.detail.weekNote')}</p>
        <div class="legend">
          <span><b style="background:var(--c-wh)"></b>${t('weather.series.temperature')}</span>
          <span><b style="background:var(--c-home)"></b>${t('weather.series.dewPoint')}</span>
        </div>
        <hp-chart
          .height=${250}
          .label=${`${t('weather.detail.week')}. ${t('weather.detail.weekNote')}`}
          .options=${week?.temperature}
        ></hp-chart>
      </div>
      <div class="two">
        <div class="inner">
          <h3>${t('weather.tile.wind.label')}</h3>
          <p>${t('weather.detail.windNote')}</p>
          <hp-chart
            .height=${200}
            .label=${`${t('weather.tile.wind.label')}. ${t('weather.detail.windNote')}`}
            .options=${week?.wind}
          ></hp-chart>
        </div>
        <div class="inner">
          <h3>${t('weather.tile.pres.label')}</h3>
          <p>${t('weather.detail.pressureNote')}</p>
          <hp-chart
            .height=${200}
            .label=${`${t('weather.tile.pres.label')}. ${t('weather.detail.pressureNote')}`}
            .options=${week?.pressure}
          ></hp-chart>
        </div>
      </div>`;
  }

  private renderSeason() {
    const {fmt, t} = this.storeController.store;
    const {season} = this;
    const notice = this.loaded?.notice;
    const step = this.appearance.value?.compact ? 20 : 10;
    return html`<h3>${t('weather.detail.season')}</h3>
      <p id="wseasonp">${season?.since ?? ''}</p>
      <div class="tiles" id="wrec" style="margin:12px 0 8px" ?hidden=${!season}>
        ${season?.tiles.map(tile => this.plainTile(tile.label, tile.value, tile.unit, tile.sub))}
      </div>
      <div>
        ${
          this.failed
            ? html`<p>${t('weather.detail.historyFailed')}</p>`
            : season
              ? html`${repeat(
                    season.rows,
                    row => row.key,
                    row =>
                      html`<div class="mrow">
                        <span class="dn">${row.name}${row.from ? html`<small> ${row.from}</small>` : nothing}</span
                        ><span class="num dl">${row.low}</span>
                        <span class="rng season"
                          >${
                            season.freezingAt === null ? nothing : html`<em style=${`left:${season.freezingAt}%`}></em>`
                          }<b style="left:${row.barLeft}%;width:${row.barWidth}%"></b
                          ><i style="left:${row.averageAt}%" title=${row.title}></i></span
                        ><span class="num dh">${row.high}</span><span class="dp muted">${row.note}</span>
                      </div>`,
                  )}
                  <div class="mrow axis">
                    <span></span><span></span
                    ><span class="rng season" style="background:none"
                      >${seasonTicks(season, step).map(
                        tick => html`<span class="tick" style="left:${tick.at}%">${tick.value}°</span>`,
                      )}</span
                    ><span></span><span></span>
                  </div>`
              : nothing
        }
      </div>
      ${season && notice ? html`<p class="muted">${archiveSource(notice, {fmt, t})}</p>` : nothing}`;
  }

  protected override updated(): void {
    this.loadIfDue();
  }

  // The statistics are asked for when the sheet first shows, and again when they are older than the cache keeps them or the config
  // changed; the cache answers a second opening within the time with the first one's reply (the hour-aligned start makes the call the same).
  private loadIfDue(): void {
    const {cache} = this;
    if (!cache) return;
    const {generation} = this.storeController.store;
    const now = Date.now();
    if (this.request) {
      if (this.request.generation === generation) return;
    } else if (this.loaded?.generation === generation && now - this.loaded.at < STATISTICS_TTL_MS) return;
    else if (this.failedAt !== undefined && now - this.failedAt < STATISTICS_TTL_MS) return;
    void this.load(cache, generation, now);
  }

  private async load(cache: StatisticsCache, generation: number, now: number): Promise<void> {
    const {store} = this.storeController;
    const ids = sevenDayIds(store.config);
    const token = ++this.token;
    this.request = {token, generation};
    try {
      const seasonIds = [ids.gusts, ids.temperature];
      const seasonStart = statisticsStart(now, SEASON_DAYS);
      const [hour, day] = await Promise.all([
        cache.statistics(Object.values(ids), 'hour', statisticsStart(now, WEEK_DAYS), ['mean', 'min', 'max']),
        cache.statistics(seasonIds, 'day', seasonStart, ['mean', 'min', 'max']),
      ]);
      if (token !== this.token) return;
      this.loaded = {
        hour,
        day,
        at: now,
        generation,
        notice: this.archiveNotice?.(seasonIds, 'day', seasonStart) ?? null,
      };
      this.failed = false;
      this.failedAt = undefined;
    } catch (error) {
      // a reply of a config that is gone: the update that follows the change asks again, and says nothing
      if (token !== this.token || error instanceof StaleReply) return;
      console.error('home-panel weather history', error);
      this.failed = true;
      this.failedAt = now;
    } finally {
      if (token === this.token) this.request = undefined;
    }
    this.requestUpdate();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-weather-forecast': WeatherForecast;
  }
}

if (!customElements.get('hp-weather-forecast')) customElements.define('hp-weather-forecast', WeatherForecast);
