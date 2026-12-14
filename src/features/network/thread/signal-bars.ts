// <hp-signal-bars>: three bars filled by how well a Thread link carries, in `--ok`, `--warn` and `--crit` (spec 56, "Signal bars").
// Pattern: humble object (Meszaros, xUnit Test Patterns), a controlled component: `rating` and `label` down, nothing up. The count of filled bars is the rating (three good, two fair, one weak, none while it was not measured or is a LAN link) and the colour follows it, so the
// rating is never colour alone: with a `label` the bars are one picture a screen reader names ("Weak signal"); a row whose own name already says it leaves `label` out and the bars are decoration.
// Must not: read an entity, word a string (the label is given), rate a link (the rules do), or take a Tab stop.
import {LitElement, html, unsafeCSS} from 'lit';
import {ifDefined} from 'lit/directives/if-defined.js';
import {forShadow} from '../../../ui/styles/host.ts';
import {common} from '../../../ui/styles/index.ts';
import {BARS} from './model.ts';
import type {Rating} from './rules.ts';
import barsOwn from './signal-bars.element.css?inline';

export class SignalBarsElement extends LitElement {
  static override properties = {
    rating: {reflect: true},
    label: {},
  };
  /** How well the link carries; the bars filled are `BARS[rating]`. */
  declare rating: Rating;
  /** What a screen reader says of the bars; empty makes them decoration. */
  declare label: string;

  static override styles = [common, unsafeCSS(forShadow(barsOwn))];

  constructor() {
    super();
    this.rating = 'unknown';
    this.label = '';
  }

  protected override render() {
    const filled = BARS[this.rating];
    const named = this.label !== '';
    return html`<span
      class="bars"
      role=${ifDefined(named ? 'img' : undefined)}
      aria-label=${ifDefined(named ? this.label : undefined)}
      aria-hidden=${ifDefined(named ? undefined : 'true')}
      >${[1, 2, 3].map(bar => html`<i class=${bar <= filled ? 'on' : ''}></i>`)}</span
    >`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-signal-bars': SignalBarsElement;
  }
}

if (!customElements.get('hp-signal-bars')) customElements.define('hp-signal-bars', SignalBarsElement);
