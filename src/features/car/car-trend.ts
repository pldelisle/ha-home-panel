// <hp-car-trend>: the first region of a Car sheet (spec 44: "a tap shows the history"): the part's heading and its trend as a chart on a card, the sentence that says there is none yet, or its place held while the recorder answers.
// Pattern: humble object (Meszaros, xUnit Test Patterns) placing the pane's `TrendData`: the chart is `<hp-chart>` drawn from the options of `trendOptions` (trend.ts), made again only when the data, the theme or the language changed
// (a memo, as the history sheet's `ChargedChart`); the lines' colours are the page's tokens, read when the options are made. A trend with no line is the kit's empty sentence, not empty axes; a read that failed says so.
// Must not: read an entity or call the cache (the pane's `CarTrend`, trend-loader.ts, does), word a string but through the catalog, or hold the range (the sheet's tabs do).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import type {ChartOptions} from '../../ui/chart-options.ts';
import '../../ui/chart.ts'; // defines <hp-chart>
import {common, inner} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import ownCss from './car-trend.element.css?inline';
import {trendOptions, type TrendData} from './trend.ts';

/** The chart's height in pixels. */
export const TREND_HEIGHT = 220;

export class CarTrendChart extends LitElement {
  static override properties = {data: {attribute: false}, heading: {}, failed: {type: Boolean}, caption: {}};
  /** The trend the sheet's part and range read; null while the recorder has not answered. */
  declare data: TrendData | null;
  /** The region's heading, already worded: the part's. */
  declare heading: string;
  /** The read failed: the sheet says the history is not available. */
  declare failed: boolean;
  /** What a screen reader hears under the heading: the range's words. */
  declare caption: string;

  static override styles = [common, inner, unsafeCSS(forShadow(ownCss))];

  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly appearance = new AppearanceConsumer(this);
  private key = '';
  private drawn: TrendData | null = null;
  private options: ChartOptions | undefined;

  constructor() {
    super();
    this.data = null;
    this.heading = '';
    this.failed = false;
    this.caption = '';
  }

  // the options of the data, kept until the data, the theme or the language changes
  private optionsOf(data: TrendData): ChartOptions {
    const {store} = this.storeController;
    const key = `${this.appearance.value?.theme ?? 'light'}/${store.language}/${this.heading}`;
    if (this.options === undefined || data !== this.drawn || key !== this.key) {
      const style = getComputedStyle(this);
      const token = (name: string) => style.getPropertyValue(name).trim();
      this.drawn = data;
      this.key = key;
      this.options = trendOptions(data, {
        fmt: store.fmt,
        t: store.t,
        title: this.heading,
        colors: [token('--c-ev'), token('--c-wh'), token('--c-home'), token('--c-heat')],
      });
    }
    return this.options;
  }

  protected override render() {
    const {data, heading, failed} = this;
    const {t} = this.storeController.store;
    const lines = data?.lines.length ?? 0;
    return html`<div
      class="inner trend"
      role="region"
      aria-label=${heading}
      aria-busy=${data || failed ? 'false' : 'true'}
    >
      <h3>${heading}</h3>
      ${
        data && lines
          ? html`<hp-chart
              .height=${TREND_HEIGHT}
              .label=${[heading, this.caption].filter(Boolean).join(', ')}
              .options=${this.optionsOf(data)}
            ></hp-chart>`
          : data || failed
            ? html`<p class="note">${failed ? t('car.trend.failed') : t('chart.empty')}</p>`
            : html`<div class="held" style=${`height:${TREND_HEIGHT}px`}></div>`
      }
      ${data && lines && this.caption ? html`<p class="cap">${this.caption}</p>` : nothing}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-car-trend': CarTrendChart;
  }
}

if (!customElements.get('hp-car-trend')) customElements.define('hp-car-trend', CarTrendChart);
