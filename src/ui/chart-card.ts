// <hp-chart-card>: a glass card with a title row (badge, name, a figure and its unit, a sub-line) over a curve drawn with the panel's own spline: an area under a line, dotted hour marks and up to five labelled points.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the pure `curveLayout` (curve-layout.ts) and the monotone spline (src/core/spline.ts): it draws the paths and positions the labels the layout returns,
// and tells its owner `card-open` on a tap and `range-change` on a range chip, the range tabs' event and detail (Lit docs, Events: properties down, events up). A button overlay is the tap, as the device tile's is,
// so the chips can be buttons above it; the curve is hidden from the tree and the overlay's name carries its text alternative (`summary`, or the labelled values).
// Must not: fetch a reading, hold the range, format a value for a locale (the owner passes `formatValue` and the figure worded), know the subject it charts, or use a chart library.
import {LitElement, html, nothing, svg, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {styleMap} from 'lit/directives/style-map.js';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {cardParts, toneStyle} from './card-parts.ts';
import {curveLayout, type CurveLayout, type CurvePoint} from './curve-layout.ts';
import type {Tone} from './device-tile-view.ts';
import {ico, type IconName} from './icons.ts';
import type {RangeChangeDetail, RangeTab} from './range-tabs.ts';
import {common, glass} from './styles/index.ts';
import {forShadow} from './styles/host.ts';
import chartCardOwn from './chart-card.element.css?inline';

// the curve's own units: the svg stretches this box over the card, and its strokes do not stretch (`vector-effect`)
const BOX = {width: 200, height: 80, margin: 0.22};

const plain = (v: number): string => String(Math.round(v * 10) / 10);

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

  // The host is a size container; the grid gives it a height (a `row` card gets its own from the stylesheet).
  static override styles = [common, glass, cardParts, unsafeCSS(forShadow(chartCardOwn))];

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
    return [this.name, [this.figure, this.unit].filter(Boolean).join(' '), this.sub, curve].filter(Boolean).join(', ');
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

  protected override render() {
    const layout = this.layout();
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
      ${this.plot(layout)}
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
