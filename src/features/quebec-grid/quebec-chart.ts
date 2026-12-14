// <hp-quebec-chart>: one of the Québec grid's charts, drawn as an SVG from the picture `timeChartPicture` makes for the width the element has, with its legend under it; in place of the picture, the sentence that says why there is none.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over pure geometry (charts.ts): the element measures its box (`ResizeController`), asks the function for the picture at that width and places the marks and the texts it returns, one SVG unit being one pixel so the axis words keep their
// size. The card and the sheet draw the same element at two heights. The words come in (`deps` is the card's own `t` and `fmt`), the colours are the marks' tokens; the SVG is an image with the card's sentence for its name (`label`), so a screen reader hears what the chart shows and not its marks.
// Must not: read an entity, a store or the clock, work out a value or a word (charts.ts and the model do), or draw before it has a width.
import {LitElement, html, nothing, svg, unsafeCSS, type TemplateResult} from 'lit';
import {ResizeController} from '../../ui/controllers/resize.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {timeChartPicture, type ChartDeps, type Mark, type PictureText, type TimeChart} from './charts.ts';
import type {LegendItem} from './model.ts';
import legendCss from './legend.css?inline';
import chartOwn from './quebec-chart.element.css?inline';

const text = ({x, y, text: words, anchor}: PictureText, className: string) =>
  svg`<text class=${className} x=${x} y=${y} text-anchor=${anchor}>${words}</text>`;

/** One mark, as the SVG element that draws it: the colours are tokens, in `style` so a custom property resolves there. */
function markOf(mark: Mark): TemplateResult {
  switch (mark.type) {
    case 'path':
      return svg`<path
        d=${mark.d}
        style="fill:${mark.fill ?? 'none'};stroke:${mark.stroke ?? 'none'};stroke-width:${mark.width};opacity:${mark.opacity}"
        stroke-dasharray=${mark.dash ? '5 4' : nothing}
        stroke-linejoin="round"
        stroke-linecap="round"
      />`;
    case 'rect':
      return svg`<rect x=${mark.x} y=${mark.y} width=${mark.width} height=${mark.height} style="fill:${mark.fill};opacity:${mark.opacity}" />`;
    case 'dot':
      return svg`<circle cx=${mark.cx} cy=${mark.cy} r="4" style="fill:${mark.fill}" />`;
  }
}

export class QuebecChart extends LitElement {
  static override properties = {
    chart: {attribute: false},
    deps: {attribute: false},
    label: {},
    legend: {attribute: false},
    notice: {},
    height: {type: Number},
  };
  /** What to draw; null draws nothing (the card says why in words). */
  declare chart: TimeChart | null;
  /** The words and the numbers' formats of the card. */
  declare deps: ChartDeps | undefined;
  /** The sentence that is the chart's name for a screen reader. */
  declare label: string;
  /** What each colour or line is, under the picture. */
  declare legend: readonly LegendItem[];
  /** The sentence in the picture's place ("No data yet"), or null while it is drawn. */
  declare notice: string | null;
  /** The picture's height in pixels: the card's, or the sheet's taller one. */
  declare height: number;

  // The element's own rules, its `:host` and the drawing's texts and lines, are in quebec-chart.element.css; the legend's are legend.css's, which the item adopts too.
  static override styles = [common, unsafeCSS(forShadow(legendCss)), unsafeCSS(forShadow(chartOwn))];

  private readonly size = new ResizeController(this, () => this.renderRoot.querySelector('.qg-box'));

  constructor() {
    super();
    this.chart = null;
    this.deps = undefined;
    this.label = '';
    this.legend = [];
    this.notice = null;
    this.height = 190;
  }

  protected override render() {
    return html`${this.renderPicture()}${this.renderLegend()}`;
  }

  private renderPicture() {
    const {chart, deps, height, notice} = this;
    const width = Math.round(this.size.width);
    // the box is always there, so it can be measured before the first picture
    if (!chart || !deps) return html`<div class="qg-box qg-empty" style="height:${height}px">${notice}</div>`;
    if (width < 60) return html`<div class="qg-box" style="height:${height}px"></div>`;
    const picture = timeChartPicture(chart, width, height, deps);
    const {plot} = picture;
    return html`<div class="qg-box" style="height:${height}px">
      <svg
        role="img"
        aria-label=${this.label}
        viewBox="0 0 ${picture.width} ${picture.height}"
        width=${picture.width}
        height=${picture.height}
      >
        ${picture.lines.map(
          line =>
            svg`<line class="qg-grid" x1=${plot.x1} x2=${plot.x2} y1=${line.y} y2=${line.y} />${text(line.label, 'qg-axis')}`,
        )}
        ${picture.right.map(label => text(label, 'qg-axis'))} ${picture.marks.map(markOf)}
        ${picture.bandText ? text(picture.bandText, 'qg-band') : nothing}
        ${picture.ticks.map(tick => text(tick.label, 'qg-axis'))}
      </svg>
    </div>`;
  }

  // what each line and colour is: a swatch or a short line (solid or dashed) in the series' token, and its name, so colour is never the only key
  private renderLegend() {
    if (!this.chart || !this.legend.length) return nothing;
    return html`<ul class="qg-legend qg-legend-under">
      ${this.legend.map(
        item => html`<li><span class="qg-key qg-key-${item.kind}" style="--k:${item.color}"></span>${item.label}</li>`,
      )}
    </ul>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-quebec-chart': QuebecChart;
  }
}

if (!customElements.get('hp-quebec-chart')) customElements.define('hp-quebec-chart', QuebecChart);
