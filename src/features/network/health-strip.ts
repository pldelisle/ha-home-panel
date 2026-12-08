// <hp-health-strip>: the last 24 hours of an area as a thin strip, one stretch for each state, drawn in the foot of a health tile (spec 27, Network 14).
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `healthStrip`'s view: `strip` and `label` down, nothing up; each stretch is as long as its time (a flex share in minutes: WebKit loses a flex-grow as large as a day's milliseconds and gives the first stretch nothing), in the state's colour (`stripColor`, the tile's tokens),
// and the whole is one picture with the sentence a screen reader hears (`role="img"`), so the colours never carry the meaning alone. It draws nothing without a strip (the read has not come, or failed): a tile never shows a day it does not know.
// Must not: read an entity, ask the recorder, read the clock, word a string (the label is given), or take a Tab stop.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {forShadow} from '../../ui/styles/host.ts';
import {common} from '../../ui/styles/index.ts';
import stripOwn from './health-strip.element.css?inline';
import {stripColor, type StripView} from './history.ts';

const MINUTE = 60_000;

export class HealthStripElement extends LitElement {
  static override properties = {
    strip: {attribute: false},
    label: {},
  };
  /** The area's last 24 hours; none while it is not known. */
  declare strip: StripView | undefined;
  /** What a screen reader hears: the sentence of `stripSentence`. */
  declare label: string;

  static override styles = [common, unsafeCSS(forShadow(stripOwn))];

  constructor() {
    super();
    this.label = '';
  }

  protected override render() {
    if (!this.strip) return nothing;
    return html`<div class="strip" role="img" aria-label=${this.label}>
      ${repeat(
        this.strip.segments,
        segment => segment.from,
        segment =>
          html`<span
            data-state=${segment.state}
            style="flex: ${(segment.to - segment.from) / MINUTE} 1 0; background: ${stripColor(segment.state)}"
          ></span>`,
      )}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-health-strip': HealthStripElement;
  }
}

if (!customElements.get('hp-health-strip')) customElements.define('hp-health-strip', HealthStripElement);
