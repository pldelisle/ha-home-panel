// <hp-air-outdoor>: the outdoor air's two charts: the station's US AQI and Environment Canada's AQHI, each with its heading and its caption, or the line that says why there is none.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the pure history.ts, moved out of `<hp-air-detail>` so the detail and the dashboard's outside sheet draw the same charts; the statistics come through the owner's cache (read-through, spec 15)
// and the chart through <hp-chart> (ADR 0022). The range is the owner's (controlled component): it hands the choice in and tells nothing back.
// Must not: read an entity (the owner's inputs name the sensors), call the API client for statistics but through the cache, mutate a cached reply, or open a sheet.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {StaleReply} from '../../core/api.ts';
import type {StatisticRow} from '../../core/ha.ts';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import outdoorOwn from './air-outdoor.element.css?inline';
import {
  airTokensFrom,
  aqhiOptions,
  outdoorAqiOptions,
  outdoorSeries,
  statisticsStart,
  type OutdoorSeries,
} from './history.ts';
import type {AirInputs} from './inputs.ts';
import type {AirViewModel} from './model.ts';
import '../../ui/chart.ts'; // defines <hp-chart>
import type {ChartOptions} from '../../ui/chart-options.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {RANGES, type Range} from '../../ui/ranges.ts';
import {common, inner} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

type Rows = Readonly<Record<string, readonly StatisticRow[]>>;

/** The words the charts carry: each chart's title and caption, and the line for a range with no point at all. */
export type OutdoorWords = NonNullable<AirViewModel['detail']['outdoorChart']>;

/** The outdoor air's statistics as they arrived, with what they were asked for and the instant they were asked at (the axis ends there). */
interface OutdoorLoad {
  range: Range;
  series: OutdoorSeries;
  at: number;
}

/** The two outdoor charts' options, built for one load in one theme and language: a chart with no points has none, and an update for anything else draws nothing again. */
interface Built {
  load: OutdoorLoad;
  base: string;
  aqi: ChartOptions | null;
  aqhi: ChartOptions | null;
}

/** The height of each of the two charts. */
const CHART_HEIGHT = 180;

/** The mean of each sensor over the range, through the cache; no sensor, no request (a house with none has nothing to chart). */
const rowsOf = (cache: StatisticsCache, ids: readonly string[], range: Range, now: number): Promise<Rows> =>
  ids.length
    ? cache.statistics([...ids], RANGES[range].period, statisticsStart(now, range), ['mean'])
    : Promise.resolve({});

export class AirOutdoor extends LitElement {
  static override properties = {
    words: {attribute: false},
    inputs: {attribute: false},
    cache: {attribute: false},
    range: {},
  };
  /** The charts' titles and captions, from the owner's view model. */
  declare words: OutdoorWords | undefined;
  /** What the owner read: the station's index sensor and the AQHI sensor, which the statistics are asked for. */
  declare inputs: AirInputs | undefined;
  /** The owner's statistics cache. */
  declare cache: StatisticsCache | undefined;
  /** The range chosen: the owner keeps the last choice for the panel's life and passes it in. */
  declare range: Range;

  // The kit's `.loading` line (inner.css); the element's own rules, the charts' blocks and their captions, are in air-outdoor.element.css.
  static override styles = [common, inner, unsafeCSS(forShadow(outdoorOwn))];

  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly appearance = new AppearanceConsumer(this);

  // the request, the reply and the options of the charts
  private asked: string | undefined;
  private load: OutdoorLoad | undefined;
  private failed = false;
  private built: Built | undefined;

  constructor() {
    super();
    this.words = undefined;
    this.inputs = undefined;
    this.cache = undefined;
    this.range = 'day';
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // a reply on its way finds the charts gone and is dropped; coming back asks again
    this.asked = undefined;
  }

  // The options are rebuilt only when what they are made of changed: new statistics, the theme or the language. An update for
  // anything else (a room's reading) leaves each chart's `options` the object it was, so `<hp-chart>` is not asked to draw the same lines again.
  protected override willUpdate(): void {
    const {load} = this;
    const base = `${this.appearance.value?.theme ?? 'light'}/${this.storeController.store.language}`;
    if (!load || (this.built?.load === load && this.built.base === base)) return;
    const style = getComputedStyle(this);
    const {fmt, t} = this.storeController.store;
    const deps = {fmt, t, tokens: airTokensFrom(name => style.getPropertyValue(name).trim()), now: load.at};
    const {aqi, aqhi} = load.series;
    this.built = {
      load,
      base,
      aqi: aqi.length ? outdoorAqiOptions(aqi, load.range, deps) : null,
      aqhi: aqhi.length ? aqhiOptions(aqhi, load.range, deps) : null,
    };
  }

  // one chart's block: its name, what its scale means, and the chart
  private renderChart(title: string, caption: string, options: ChartOptions) {
    return html`<section class="outdoor-chart">
      <h4>${title}</h4>
      <p>${caption}</p>
      <hp-chart .height=${CHART_HEIGHT} .label=${`${title}. ${caption}`} .options=${options}></hp-chart>
    </section>`;
  }

  // the failure word, the loading word, the empty word when neither series has a point, else a chart for each that has
  protected override render() {
    const {words, built} = this;
    if (!words) return nothing;
    const {aqi, aqhi, empty} = words;
    const {t} = this.storeController.store;
    if (this.failed) return html`<p>${t('air.historyUnavailable')}</p>`;
    if (!built) return html`<p class="loading">${t('air.historyLoading')}</p>`;
    if (!built.aqi && !built.aqhi) return html`<p class="loading">${empty}</p>`;
    return html`${built.aqi ? this.renderChart(aqi.title, aqi.caption, built.aqi) : nothing}
    ${built.aqhi ? this.renderChart(aqhi.title, aqhi.caption, built.aqhi) : nothing}`;
  }

  protected override updated(): void {
    this.loadIfDue();
  }

  // The statistics are asked for when the charts first show and when the range chosen, the config or the sensors listed change;
  // a pair seen before, within the ten minutes the cache keeps, is the cache's hit, the start being the hour's top.
  private loadIfDue(): void {
    const {cache, inputs, words, range} = this;
    if (!cache || !inputs || !words) return;
    const {generation} = this.storeController.store;
    const ids = [inputs.outside?.aqi ?? null, inputs.aqhiId].filter((id): id is string => !!id);
    const key = `${generation}/${range}/${ids.join(',')}`;
    if (this.asked === key) return;
    this.asked = key;
    this.failed = false;
    const now = Date.now();
    const outdoor = {aqi: inputs.outside?.aqi ?? null, aqhi: inputs.aqhiId};
    void this.fetch(key, async () => {
      const rows = await rowsOf(cache, ids, range, now);
      return {range, series: outdoorSeries(rows, outdoor, range), at: now};
    });
  }

  // One request for the charts: a stale reply (the charts left, or another range, config or list of sensors was asked for meanwhile) is dropped, a `StaleReply`
  // (the cache's own word for a request it superseded) is no failure, and any other error is logged and shown as unavailable.
  private async fetch(key: string, run: () => Promise<OutdoorLoad>): Promise<void> {
    try {
      const load = await run();
      if (!this.isConnected || this.asked !== key) return;
      this.load = load;
    } catch (error) {
      if (!this.isConnected || this.asked !== key || error instanceof StaleReply) return;
      console.error('home-panel outdoor air history', error);
      this.failed = true;
    }
    this.requestUpdate();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-air-outdoor': AirOutdoor;
  }
}

if (!customElements.get('hp-air-outdoor')) customElements.define('hp-air-outdoor', AirOutdoor);
