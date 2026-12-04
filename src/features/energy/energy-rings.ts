// <hp-energy-rings>: the energy rings (spec 38, ADR 0063): three concentric rings, heating outermost, the water heater, the car innermost, each in its use's colour, and a row per ring, in the Today tile (`short`) and in its sheet (`framed`).
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model's `rings` view: the numbers are `ringsLayout`'s and the words `ringsView`'s, bound as attributes of one SVG with `svg` templates (the pure-geometry style of spec 19),
// so a reading that moves no figure writes no attribute. The colours are the loads' tokens by key (energy-rings.element.css), the second lap mixed toward `--c-lap-ink`: no other colour, no reward, no warning.
// Must not: compute a fraction, a radius or a word (the model does), read an entity or the clock, open anything (the tile asks for the sheet), or import another feature.
import {LitElement, html, nothing, svg, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import type {RingRow, RingsView} from './model.ts';
import type {RingArc, RingsGeometry} from './rings-layout.ts';
import ownCss from './energy-rings.element.css?inline';
import energyShared from './styles.css?inline';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {lens} from '../../ui/lens.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class EnergyRings extends LitElement {
  static override properties = {
    view: {attribute: false},
    short: {type: Boolean, reflect: true},
    framed: {type: Boolean, reflect: true},
  };
  /** The model's rings: the geometry and the worded rows. */
  declare view: RingsView | undefined;
  /** The Today tile's short rows: a use's name and its percentage (or its kWh). */
  declare short: boolean;
  /** Drawn inside a sheet: the feature's box around the rings and the full rows. */
  declare framed: boolean;

  // The feature's box (styles.css), and the element's own rules, the rings' colours and the rows, last (energy-rings.element.css).
  static override styles = [common, unsafeCSS(forShadow(energyShared)), unsafeCSS(forShadow(ownCss))];

  constructor() {
    super();
    this.view = undefined;
    this.short = false;
    this.framed = false;
    // `glass` and `design` come from the shell as host attributes the box's rules test
    new AppearanceConsumer(this);
  }

  protected override render() {
    const geometry = this.view?.geometry;
    if (!this.view || !geometry) return nothing;
    const body = html`<div class="body">
      <svg class="art" viewBox="0 0 ${geometry.size} ${geometry.size}" aria-hidden="true">
        ${repeat(
          geometry.arcs,
          arc => arc.key,
          arc => this.ring(arc, geometry),
        )}
      </svg>
      ${
        this.view.loaded
          ? html`<ul class="rows">
              ${repeat(
                this.view.rows,
                row => row.key,
                row => this.row(row),
              )}
            </ul>`
          : nothing
      }
    </div>`;
    // in a sheet the box carries the glass on an inner element, as the water heater's card does, so the lens reaches it
    return this.framed
      ? html`<div class="ebox">${body}</div>
          ${lens}`
      : body;
  }

  // one ring: its tinted track, the first lap from twelve o'clock, clockwise, and past 100 % the second, darker lap over it
  private ring(arc: RingArc, {center, stroke}: RingsGeometry) {
    const turn = `rotate(-90 ${center} ${center})`;
    const lap = (kind: 'first' | 'second', dash: string | null) =>
      dash === null
        ? nothing
        : svg`<circle class="lap ${kind}" cx=${center} cy=${center} r=${arc.r} stroke-width=${stroke} stroke-dasharray=${dash} transform=${turn} />`;
    return svg`<g class="ring" data-key=${arc.key}>
      <circle class="track" cx=${center} cy=${center} r=${arc.r} stroke-width=${stroke} />
      ${lap('first', arc.first)}${lap('second', arc.second)}
    </g>`;
  }

  // a row: the use's dot and name, then the tile's short figure, or the kWh and the goal's sentence
  private row(row: RingRow) {
    return this.short
      ? html`<li data-key=${row.key}>
          <i class="dot" aria-hidden="true"></i><span class="name">${row.name}</span
          ><span class="fig">${row.short}</span>
        </li>`
      : html`<li data-key=${row.key}>
          <i class="dot" aria-hidden="true"></i>
          <div class="text">
            <span class="name">${row.name}</span> · <span class="kwh">${row.kwh}</span>
            <div class="line">${row.line}</div>
          </div>
        </li>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-energy-rings': EnergyRings;
  }
}

if (!customElements.get('hp-energy-rings')) customElements.define('hp-energy-rings', EnergyRings);
