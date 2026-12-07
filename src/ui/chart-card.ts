// <hp-chart-card>: a glass card with a title row (badge, name, a figure and its unit, a sub-line) over a curve drawn with the panel's own spline: an area under a line, dotted hour marks and up to five labelled points;
// or, given `bars`, over stacked bars (one column per slot, each part in the colour the owner names for it, with axis words under them), a `legend` (the kit's, a swatch and a name per colour, so colour is not the only key) and, given `meter`, a line of words with a thin progress bar under the plot.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the pure `curveLayout` (curve-layout.ts) and the monotone spline (src/core/spline.ts): it draws the paths and positions the labels the layout returns,
// and tells its owner `card-open` on a tap and `range-change` on a range chip, the range tabs' event and detail (Lit docs, Events: properties down, events up). A button overlay is the tap, as the device tile's is,
// so the chips can be buttons above it; the curve is hidden from the tree and the overlay's name carries its text alternative (`summary`, or the labelled values).
// Must not: fetch a reading, hold the range, format a value for a locale (the owner passes `formatValue`, the figure and the axis worded), know the subject it charts, or use a chart library.
import {LitElement, html, nothing, svg, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {styleMap} from 'lit/directives/style-map.js';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {cardParts, toneStyle} from './card-parts.ts';
import {barLayout, type StackedBar} from './bar-layout.ts';
import {curveLayout, type CurveLayout, type CurvePoint} from './curve-layout.ts';
import type {Tone} from './device-tile-view.ts';
import {ico, type IconName} from './icons.ts';
import type {RangeChangeDetail, RangeTab} from './range-tabs.ts';
import {chart, common, glass} from './styles/index.ts';
import {forShadow} from './styles/host.ts';
import chartCardOwn from './chart-card.element.css?inline';

// the curve's own units: the svg stretches this box over the card, and its strokes do not stretch (`vector-effect`)
const BOX = {width: 200, height: 80, margin: 0.22};

const plain = (v: number): string => String(Math.round(v * 10) / 10);

/** The line under the plot: what it says and how full its bar is. */
/** One entry of the legend of a card's bars: the part's name and its colour (a CSS colour or `var(--token)`). */
export interface ChartLegendItem {
  name: string;
  color: string;
}

export interface ChartMeter {
  text: string;
  aside: string;
  fraction: number;
  /** The bar's colour (a CSS colour or `var(--token)`); the card's tone when left out. */
  color?: string;
}

export class HpChartCard extends LitElement {
  static override properties = {
    icon: {},
    tone: {reflect: true},
    name: {},
    figure: {},
    unit: {},
    sub: {},
    points: {attribute: false},
    second: {attribute: false},
    under: {attribute: false},
    ranges: {attribute: false},
    range: {},
    hint: {},
    summary: {},
    now: {type: Number},
    formatValue: {attribute: false},
    maxLabels: {type: Number},
    bars: {attribute: false},
    barColors: {attribute: false},
    slots: {type: Number},
    axis: {attribute: false},
    meter: {attribute: false},
    legend: {attribute: false},
  };
  /** The badge's icon. */
  declare icon: IconName;
  /** The colour of the curve and its area; neutral draws it in the secondary text colour. */
  declare tone: Tone;
  declare name: string;
  /** The figure in the title row ("19.0"), already formatted. */
  declare figure: string;
  /** Its unit ("°C"). */
  declare unit: string | undefined;
  /** The sub-line under the name ("Last 24 hours"). */
  declare sub: string | undefined;
  /** The readings: `t` in epoch milliseconds and `v` the value. Any order; the layout sorts them. */
  declare points: readonly CurvePoint[];
  /** A second series on the same scale, drawn as a dashed line with no area (outside beside inside, a setpoint). */
  declare second: readonly CurvePoint[] | undefined;
  /** A series on a scale of its own, drawn as a muted area low in the card under the curves (the heating power under the temperatures). */
  declare under: readonly CurvePoint[] | undefined;
  /** Range chips under the title row ("Now", "Today", "Week"): the range tabs' own shape, a key and its word. */
  declare ranges: readonly RangeTab<string>[];
  /** The chip that is chosen, by its key. */
  declare range: string | undefined;
  /** What a tap does, said after the card's name ("Opens the history"). */
  declare hint: string | undefined;
  /** What the curve shows, in words, for a screen reader ("Low 16° at 4:00, high 22° at 15:00"); the labelled points' values when left out. */
  declare summary: string | undefined;
  /** A moment (epoch milliseconds) to mark on the curve with a line and a dot, when it is within the readings: where "now" is on today's curve. */
  declare now: number | undefined;
  /** How a labelled point's value is written; one decimal when left out. */
  declare formatValue: ((v: number) => string) | undefined;
  /** The most labelled points on the curve (five). */
  declare maxLabels: number;
  /** Stacked bars in place of the curve, one per slot from the first; the curve is drawn while this is empty or left out. */
  declare bars: readonly StackedBar[] | undefined;
  /** The colour of each part of a bar, by its index (a CSS colour or `var(--token)`). */
  declare barColors: readonly string[];
  /** How many slots the bars stand in (24 for a day's hours); the slots past the readings are drawn as empty columns. */
  declare slots: number;
  /** The words under the bars, spread evenly from the first slot's left to the last one's right ("12 am", "6 am", "noon", ...). */
  declare axis: readonly string[];
  /** A line under the plot: words at the left, words at the right and a thin bar filled to `fraction` (0 to 1). */
  declare meter: ChartMeter | undefined;
  /** What the bars' colours mean, as the kit's legend draws it (a swatch and a name each) under the plot; none for the curve. */
  declare legend: readonly ChartLegendItem[];

  // The host is a size container; the grid gives it a height (a `row` card gets its own from the stylesheet).
  static override styles = [common, glass, chart, cardParts, unsafeCSS(forShadow(chartCardOwn))];

  constructor() {
    super();
    // data-theme, design, compact and glass come from the shell as host attributes the rules test
    new AppearanceConsumer(this);
    this.icon = 'clock';
    this.tone = 'neutral';
    this.name = '';
    this.figure = '';
    this.points = [];
    this.ranges = [];
    this.maxLabels = 5;
    this.now = undefined;
    this.barColors = [];
    this.legend = [];
    this.slots = 0;
    this.axis = [];
  }

  private onOpen = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new CustomEvent('card-open', {bubbles: true, composed: true}));
  };

  // a tap on the chip already chosen says nothing, as the range tabs' does
  private onRange(range: string, e: Event): void {
    e.stopPropagation();
    if (range === this.range) return;
    this.dispatchEvent(
      new CustomEvent<RangeChangeDetail<string>>('range-change', {bubbles: true, composed: true, detail: {range}}),
    );
  }

  private layout() {
    const first = this.points[0]?.t ?? 0;
    return curveLayout(this.points, this.second, BOX, {
      maxLabels: this.maxLabels,
      under: this.under,
      now: this.now,
      // the zone's own whole hours, from the first reading
      utcOffsetMinutes: -new Date(first).getTimezoneOffset(),
    });
  }

  // The card's name for a screen reader: its words, then what the curve shows. The curve is hidden from the tree, so its text alternative is the owner's `summary`
  // or, without one, the labelled points' values left to right as the card writes them.
  private words(layout: CurveLayout): string {
    const write = this.formatValue ?? plain;
    const curve = this.summary || layout.labels.map(l => write(l.v)).join(', ');
    const meter = this.meter ? `${this.meter.text}, ${this.meter.aside}` : '';
    const key = this.legend.map(item => item.name).join(', ');
    return [this.name, [this.figure, this.unit].filter(Boolean).join(' '), this.sub, curve, key, meter]
      .filter(Boolean)
      .join(', ');
  }

  private plot(layout: CurveLayout) {
    if (layout.empty) return nothing;
    const write = this.formatValue ?? plain;
    return html`<div class="plot" aria-hidden="true">
      <svg viewBox="0 0 ${BOX.width} ${BOX.height}" preserveAspectRatio="none" focusable="false">
        <defs>
          <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="var(--tone)" stop-opacity="0.38"></stop>
            <stop offset="1" stop-color="var(--tone)" stop-opacity="0"></stop>
          </linearGradient>
        </defs>
        <g class="marks">${layout.marks.map(x => svg`<line x1=${x} y1="0" x2=${x} y2=${BOX.height}></line>`)}</g>
        ${
          layout.under.line
            ? svg`<path class="under-area" d=${layout.under.area}></path><path class="under" d=${layout.under.line}></path>`
            : nothing
        }
        <path class="area" d=${layout.area}></path>
        ${layout.second ? svg`<path class="second" d=${layout.second}></path>` : nothing}
        <path class="line" d=${layout.line}></path>
      </svg>
      ${
        layout.now
          ? html`<span
              class="now"
              style=${styleMap({
                left: `${(layout.now.x / BOX.width) * 100}%`,
                '--y': `${(layout.now.y / BOX.height) * 100}%`,
              })}
              ><i></i
            ></span>`
          : nothing
      }
      ${repeat(
        layout.labels,
        l => l.t,
        l =>
          html`<span
            class="pt ${l.align}"
            style=${styleMap({left: `${(l.x / BOX.width) * 100}%`, top: `${(l.y / BOX.height) * 100}%`})}
            ><i></i><b>${write(l.v)}</b></span
          >`,
      )}
    </div>`;
  }

  // the stacked bars in place of the curve, and the axis's words under them
  private barPlot() {
    const columns = barLayout(this.bars ?? [], this.slots);
    return html`<div class="plot bars" aria-hidden="true">
      <div class="cols">
        ${columns.map(
          column =>
            html`<div class="col ${column.empty ? 'empty' : ''}">
              ${column.heights.map(
                (height, i) =>
                  html`<i
                    style=${styleMap({height: `${height}%`, background: this.barColors[i] ?? 'var(--tone)'})}
                  ></i>`,
              )}
            </div>`,
        )}
      </div>
      ${this.axis.length ? html`<div class="axis">${this.axis.map(word => html`<span>${word}</span>`)}</div>` : nothing}
    </div>`;
  }

  private meterLine() {
    const meter = this.meter;
    if (!meter) return nothing;
    const fraction = Math.min(1, Math.max(0, meter.fraction));
    return html`<div class="meter" aria-hidden="true">
      <div class="meter-words"><span>${meter.text}</span><span class="aside">${meter.aside}</span></div>
      <div class="meter-track">
        <i style=${styleMap({width: `${fraction * 100}%`, ...(meter.color ? {background: meter.color} : {})})}></i>
      </div>
    </div>`;
  }

  // under the plot: the legend of the bars' colours, then the meter; one grid row, so a card with neither keeps its rows
  private foot() {
    if (!this.legend.length && !this.meter) return nothing;
    return html`<div class="ch-foot">
      ${
        this.legend.length
          ? html`<div class="legend" aria-hidden="true">
              ${this.legend.map(({name, color}) => html`<span><b style=${styleMap({background: color})}></b>${name}</span>`)}
            </div>`
          : nothing
      }
      ${this.meterLine()}
    </div>`;
  }

  protected override render() {
    const layout = this.layout();
    const bars = !!this.bars?.length;
    return html`<div class="ch-card hp-glass" style=${styleMap(toneStyle(this.tone, false))}>
      <div class="ch-head">
        <span class="badge" aria-hidden="true">${ico(this.icon, 22)}</span>
        <div class="who" aria-hidden="true">
          <span class="name">${this.name}</span>${this.sub ? html`<span class="sub">${this.sub}</span>` : nothing}
        </div>
        <span class="fig" aria-hidden="true"
          >${this.figure}${this.unit ? html`<small>${this.unit}</small>` : nothing}</span
        >
      </div>
      ${
        this.ranges.length
          ? html`<div class="ranges" role="group" aria-label=${this.name} data-no-swipe>
              ${this.ranges.map(
                r =>
                  html`<button
                    type="button"
                    class="ch-rng"
                    aria-pressed=${r.range === this.range ? 'true' : 'false'}
                    @click=${(e: Event) => this.onRange(r.range, e)}
                  >
                    ${r.label}
                  </button>`,
              )}
            </div>`
          : nothing
      }
      ${bars ? this.barPlot() : this.plot(layout)} ${this.foot()}
      <button
        type="button"
        class="tap"
        aria-label=${this.words(layout)}
        aria-description=${this.hint ?? nothing}
        @click=${this.onOpen}
      ></button>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-chart-card': HpChartCard;
  }
  interface HTMLElementEventMap {
    'card-open': CustomEvent<void>;
  }
}

if (!customElements.get('hp-chart-card')) customElements.define('hp-chart-card', HpChartCard);
