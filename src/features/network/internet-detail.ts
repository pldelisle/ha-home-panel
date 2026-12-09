// <hp-internet-detail>: the Internet detail (spec 27, Network 15): a sheet over the screen on every shape that charts how fast the internet answered (the response time), how fast it carried (the download and the upload) and the speed tests (against
// the plan's speed), over a day, a week, a month or a year, with the range tabs in its header.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the pure `internet-history.ts` (the sensors, the series, the words and the options) and the loader `internet-loader.ts` (the recorder, through the shell's one statistics cache, ADR 0028),
// on the kit's `<hp-sheet>` (ADR 0021): the descriptor's `dashboard.sheets` draws it with whether the sheet host has it open, so it holds no chart, listens to no entity and asks the recorder for nothing while closed. It keeps the range the sheet last
// showed for the panel's life, as Air's does. One read for each opening and range: a reopening within the cache's fifteen minutes, or another tab and back, is the cache's hit. The charts are `<hp-chart>` (ADR 0022), made again only when a read, the theme or the
// language changed. A chart whose sensors the house lacks is not drawn; a failed read says so once for the sheet.
// Must not: read an entity but through `inputs.ts` (`networkOf`) and the sensors' presence, call the API client (only the loader, through the cache), mutate a cached reply, open a sheet, hold a string the household reads that the catalog does not, or pick a colour (the tokens).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {hasState} from '../../core/states.ts';
import '../../ui/chart.ts'; // defines <hp-chart>
import type {ChartOptions} from '../../ui/chart-options.ts';
import {emptyChartText} from '../../ui/chart-notice.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {statisticsCacheContext} from '../../ui/contexts.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import {lens} from '../../ui/lens.ts';
import '../../ui/range-tabs.ts'; // defines <hp-range-tabs>
import type {RangeChangeDetail} from '../../ui/range-tabs.ts';
import {RANGES, type Range} from '../../ui/ranges.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {forShadow} from '../../ui/styles/host.ts';
import {chart, common, inner} from '../../ui/styles/index.ts';
import {internetIds} from './ids.ts';
import {networkOf} from './inputs.ts';
import {
  chartText,
  DEFAULT_RANGE,
  hasSources,
  internetSources,
  internetTokensFrom,
  rangeTabs,
  responseOptions,
  speedOptions,
  testsOptions,
  type ChartText,
  type InternetChartDeps,
  type InternetSources,
} from './internet-history.ts';
import {InternetHistory, type InternetLoad} from './internet-loader.ts';
import {hasInternet, networkModel} from './model.ts';
import {INTERNET_SHEET} from './sheets.ts';
import detailOwn from './internet-detail.element.css?inline';

/** The height of each chart, in pixels. */
const CHART_HEIGHT = 240;

/** One chart as the sheet draws it: its words, its options and its legend, or the line that says why there is none. */
interface Block {
  id: 'response' | 'speed' | 'tests';
  text: ChartText;
  options: ChartOptions | null;
  legend: {name: string; color: string}[];
  /** What is said in place of the chart: a range with no point. */
  empty: string;
}

/** What was built for one read, in one theme and language: an update for anything else draws nothing again. */
interface Built {
  load: InternetLoad;
  base: string;
  blocks: Block[];
}

export class InternetDetailElement extends LitElement {
  static override properties = {
    open: {type: Boolean},
    range: {state: true},
  };
  /** Bound by the descriptor to the sheet host's `isOpen('network.internet')`: the sheet is on screen. */
  declare open: boolean;
  /** The range the tabs chose, kept for the panel's life and handed to each opening. */
  declare private range: Range;

  // The kit's inner card and the chart's legend; the element's own rules, its `:host` and the card on a phone, are in internet-detail.element.css.
  static override styles = [common, inner, chart, unsafeCSS(forShadow(detailOwn))];

  private readonly storeController = new StoreController(this, {ids: store => internetIds(store)});
  // reflects the design, the theme and the glass onto the host, which the card's rules and the chart read
  private readonly appearance = new AppearanceConsumer(this);
  private loader: InternetHistory | undefined;
  private sources: InternetSources | undefined;
  private headline = '';
  private built: Built | undefined;

  constructor() {
    super();
    this.open = false;
    this.range = DEFAULT_RANGE;
    // the panel's one cache is the shell's (ADR 0028): the Internet card's sparkline asks it too; the consumer is made before the first update, so the cache is there when the sheet first loads
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.loader = new InternetHistory(cache, () => this.requestUpdate());
      },
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // a reply on its way finds the sheet gone and is let go; the sheet is asked afresh when it comes back
    this.loader?.release();
  }

  // The pause and the resume sit in willUpdate: a resume asks for an update, and one asked for here is this one.
  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('open')) {
      if (this.open) this.storeController.resume();
      else {
        this.storeController.pause();
        this.loader?.release();
        this.built = undefined;
      }
    }
    this.sources = undefined;
    if (!this.open) return;
    const {store} = this.storeController;
    const inputs = networkOf(store);
    if (!inputs) return;
    const states = store.hass?.states;
    this.sources = internetSources(inputs, store.config, id => hasState(states, id));
    this.headline =
      networkModel(inputs, {t: store.t, fmt: store.fmt, now: Date.now(), isAdmin: store.isAdmin}).internet?.headline ??
      '';
    if (hasSources(this.sources))
      this.loader?.ask({range: this.range, sources: this.sources, generation: store.generation});
    this.build();
  }

  // a house that no longer has the internet's sensors has nothing to show: the host is asked to close the sheet
  protected override updated(): void {
    const inputs = networkOf(this.storeController.store);
    if (this.open && inputs && !hasInternet(inputs)) this.dispatchEvent(new SheetDismissEvent(INTERNET_SHEET));
  }

  // The options are made again only when a read, the theme or the language changed: an update for anything else (a sensor's reading) leaves each chart's `options` the object it was, so <hp-chart> is not asked to draw the same lines again.
  private build(): void {
    const state = this.loader?.state;
    if (state?.status !== 'ready') return;
    const {load} = state;
    const {store} = this.storeController;
    const base = `${this.appearance.value?.theme ?? 'light'}/${store.language}`;
    if (this.built?.load === load && this.built.base === base) return;
    const style = getComputedStyle(this);
    const deps: InternetChartDeps = {
      fmt: store.fmt,
      t: store.t,
      tokens: internetTokensFrom(name => style.getPropertyValue(name).trim()),
      now: load.at,
    };
    const {sources, series, range} = load;
    const {t} = store;
    const blocks: Block[] = [];
    const add = (id: Block['id'], options: ChartOptions, hasPoints: boolean, empty: string) => {
      const legend = (options.series as {name: string}[]).map(({name}, index) => ({
        name,
        color: (options.colors as string[])[index],
      }));
      blocks.push({
        id,
        text: chartText(id, range, sources.plan, t),
        options: hasPoints ? options : null,
        legend,
        empty,
      });
    };
    if (sources.response.length)
      add('response', responseOptions(series.response, range, deps), series.response.length > 0, emptyChartText(t));
    if (sources.down || sources.up)
      add('speed', speedOptions(series, range, deps), series.down.length + series.up.length > 0, emptyChartText(t));
    if (sources.testDown || sources.testUp)
      add(
        'tests',
        testsOptions(series, sources.plan, range, deps),
        series.testsDown.length + series.testsUp.length > 0,
        t('network.internet.noTests', {range: t(RANGES[range].shortKey)}),
      );
    this.built = {load, base, blocks};
  }

  protected override render() {
    if (!this.open) return nothing;
    const {t} = this.storeController.store;
    return html`<hp-sheet
        .open=${true}
        .icon=${'globe'}
        .color=${'var(--m-teal)'}
        .heading=${t('network.item.internet')}
        .closeLabel=${t('network.close')}
        @sheet-close=${this.dismiss}
      >
        <div slot="sub">${this.headline}</div>
        <hp-range-tabs
          slot="tabs"
          .ranges=${rangeTabs(t)}
          .value=${this.range}
          @range-change=${this.onRange}
        ></hp-range-tabs>
        ${this.body()}
      </hp-sheet>
      ${lens}`;
  }

  // the charts, or the line that says why there are none: nothing to chart, the failure, the wait
  private body() {
    const {t} = this.storeController.store;
    const {sources} = this;
    if (!sources || !hasSources(sources))
      return html`<div class="inner"><p class="loading">${emptyChartText(t)}</p></div>`;
    const state = this.loader?.state;
    if (state?.status === 'failed')
      return html`<div class="inner"><p class="loading">${t('network.internet.historyUnavailable')}</p></div>`;
    const blocks = state?.status === 'ready' ? this.built?.blocks : undefined;
    if (!blocks) return html`<div class="inner"><p class="loading">${t('network.internet.historyLoading')}</p></div>`;
    return blocks.map(block => this.renderBlock(block));
  }

  private renderBlock({id, text, options, legend, empty}: Block) {
    return html`<div class="inner" data-chart=${id}>
      <h3>${text.title}</h3>
      <p>${text.caption}</p>
      ${
        options
          ? html`<div class="legend">
                ${legend.map(({color, name}) => html`<span><b style=${`background:${color}`}></b>${name}</span>`)}
              </div>
              <hp-chart .height=${CHART_HEIGHT} .label=${text.label} .options=${options}></hp-chart>`
          : html`<p class="loading">${empty}</p>`
      }
    </div>`;
  }

  // arrow fields, so the template hands the same functions at every render

  // the tabs' choice: the range is read again for the new one (the cache answers a range seen within the fifteen minutes)
  private readonly onRange = (e: CustomEvent<RangeChangeDetail>): void => {
    e.stopPropagation();
    this.range = e.detail.range;
  };

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the element only says so
  private readonly dismiss = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(INTERNET_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-internet-detail': InternetDetailElement;
  }
}

if (!customElements.get('hp-internet-detail')) customElements.define('hp-internet-detail', InternetDetailElement);
