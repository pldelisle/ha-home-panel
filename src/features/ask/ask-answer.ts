// <hp-ask-answer>: one answered question: a series is the summary line, the mean, <hp-chart> and the line that says what the panel understood; moments are the count and the total, the list of spans and that line; a total is the line of what it is of, the figure and its bars;
// a comparison (spec 36) is the series' or the total's first line, its second sentence, the period and what it is set against on one chart, and that line.
// Pattern: humble object (Meszaros, xUnit Test Patterns) placing `askView`'s texts and the options `seriesChartOptions`, `totalChartOptions` or `compareChartOptions` made; the options are made again only when the answer, the theme or the language changed,
// so an update for anything else does not ask the chart to draw again. The summary and the understood line are text, so the chart is never the only carrier (spec 29, "The elements").
// Must not: compute a figure or word a string (the model did), import ApexCharts (ADR 0027), call a model, or draw the chart before the sheet has a width (<hp-chart> waits for one, ADR 0029).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import ownCss from './ask-answer.element.css?inline';
import {ASK_CHART_HEIGHT, compareChartOptions, compareShape, seriesChartOptions, totalChartOptions} from './charts.ts';
import type {CompareAnswer, SeriesAnswer, TotalAnswer} from './evaluate.ts';
import type {Answer, AskView} from './model.ts';
import '../../ui/chart.ts'; // defines <hp-chart>
import type {ChartOptions} from '../../ui/chart-options.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {figureCell} from '../../ui/figure-cell.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class AskAnswer extends LitElement {
  static override properties = {view: {attribute: false}, answer: {attribute: false}, name: {}, unit: {}};
  /** The texts of the answered state, from `askView`. */
  declare view: AskView | undefined;
  /** What the chart draws, or the list lists. */
  declare answer: Answer | undefined;
  /** The sensor's display name, the chart series' name. */
  declare name: string;
  /** What the sensor's readings are measured in. */
  declare unit: string;

  static override styles = [common, unsafeCSS(forShadow(ownCss))];

  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly appearance = new AppearanceConsumer(this);
  // what the options in `cached` were made for
  private key = '';
  private drawn: SeriesAnswer | TotalAnswer | CompareAnswer | undefined;
  private cached: ChartOptions | undefined;

  constructor() {
    super();
    this.view = undefined;
    this.answer = undefined;
    this.name = '';
    this.unit = '';
  }

  // the chart's options, kept until what they are made of changed: the answer, the theme, the language
  private options(answer: SeriesAnswer | TotalAnswer | CompareAnswer): ChartOptions {
    const {store} = this.storeController;
    const compact = this.appearance.value?.compact === true;
    const key = `${this.appearance.value?.theme ?? 'light'}/${store.language}/${this.name}/${this.unit}/${compact}`;
    if (this.cached === undefined || key !== this.key || answer !== this.drawn) {
      this.key = key;
      this.drawn = answer;
      const style = getComputedStyle(this);
      const color = style.getPropertyValue('--c-home').trim();
      const series = {fmt: store.fmt, name: this.name, unit: this.unit, color};
      this.cached =
        answer.kind === 'total'
          ? totalChartOptions(answer, {
              fmt: store.fmt,
              name: this.name,
              color,
              today: store.t('ask.bar.today'),
              compact,
            })
          : answer.kind === 'compare'
            ? compareChartOptions(answer, {
                ...series,
                before: this.view?.otherName ?? '',
                muted: style.getPropertyValue('--fg3').trim(),
              })
            : seriesChartOptions(answer, series);
    }
    return this.cached;
  }

  // the moments, a list: the count and the total as the summary, then each span with its start, end and length (a span still going says so), what was understood and the coverage note
  private renderMoments(view: AskView) {
    return html`<div class="answer">
      <p class="summary" id="ask-summary">${view.summary}</p>
      ${
        view.moments
          ? html`<ul class="moments" id="ask-moments">
              ${view.moments.map(
                line =>
                  html`<li class=${line.ongoing ? 'ongoing' : ''}>
                    <span class="when num">${line.when}</span><span class="length num">${line.length}</span>
                  </li>`,
              )}
            </ul>`
          : nothing
      }
      ${view.more ? html`<p class="ask-more" id="ask-more">${view.more}</p>` : nothing}
      <p class="understood" id="ask-understood">${view.understood}</p>
      ${view.coverage ? html`<p class="coverage" id="ask-coverage">${view.coverage}</p>` : nothing}
    </div>`;
  }

  // a total: what it is of, the figure in the kit's cell, a bar for each hour or day, what was understood and the coverage note
  private renderTotal(view: AskView, answer: TotalAnswer) {
    return html`<div class="answer">
      <p class="summary" id="ask-summary">${view.summary}</p>
      ${view.total ? html`<div class="total" id="ask-total">${figureCell(view.total)}</div>` : nothing}
      <hp-chart .height=${ASK_CHART_HEIGHT} .label=${view.bars ?? ''} .options=${this.options(answer)}></hp-chart>
      <p class="understood" id="ask-understood">${view.understood}</p>
      ${view.coverage ? html`<p class="coverage" id="ask-coverage">${view.coverage}</p>` : nothing}
    </div>`;
  }

  // a comparison: the first sentence (the series' line and its mean, or the total's line and its figure), the second, both periods on one chart whose name is the two sentences, what was understood and the coverage note
  private renderCompare(view: AskView, answer: CompareAnswer) {
    const label = [view.summary, view.second].filter(Boolean).join('. ');
    return html`<div class="answer">
      <p class="summary" id="ask-summary">${view.summary}</p>
      ${view.mean ? html`<p class="mean num" id="ask-mean">${view.mean}</p>` : nothing}
      ${view.total ? html`<div class="total" id="ask-total">${figureCell(view.total)}</div>` : nothing}
      <p class="second" id="ask-second">${view.second}</p>
      <hp-chart
        .height=${ASK_CHART_HEIGHT}
        .shape=${compareShape(answer)}
        .label=${label}
        .options=${this.options(answer)}
      ></hp-chart>
      <p class="understood" id="ask-understood">${view.understood}</p>
      ${view.coverage ? html`<p class="coverage" id="ask-coverage">${view.coverage}</p>` : nothing}
    </div>`;
  }

  protected override render() {
    const {view, answer} = this;
    if (!view || !answer) return nothing;
    if (answer.kind === 'moments') return this.renderMoments(view);
    if (answer.kind === 'total') return this.renderTotal(view, answer);
    if (answer.kind === 'compare') return this.renderCompare(view, answer);
    return html`<div class="answer">
      <p class="summary" id="ask-summary">${view.summary}</p>
      <p class="mean num" id="ask-mean">${view.mean}</p>
      <hp-chart .height=${ASK_CHART_HEIGHT} .label=${view.summary ?? ''} .options=${this.options(answer)}></hp-chart>
      <p class="understood" id="ask-understood">${view.understood}</p>
      ${view.coverage ? html`<p class="coverage" id="ask-coverage">${view.coverage}</p>` : nothing}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-ask-answer': AskAnswer;
  }
}

if (!customElements.get('hp-ask-answer')) customElements.define('hp-ask-answer', AskAnswer);
