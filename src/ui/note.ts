// <hp-note>: an observation in a sheet, one sentence in the secondary text after a small marker (an anomaly note, spec 37: "Used 3.1 kWh more than usual yesterday."), the same look as a device tile's `note` line.
// Pattern: humble object (Meszaros, xUnit Test Patterns): it draws the sentence its owner worded and nothing else. The marker is decoration, hidden from assistive technology, so the sentence stands alone;
// it is read where it sits, after what comes before it, and is no live region: it is there when the sheet is drawn.
// Must not: word a string, take a tone (an observation is not an alert: never red, no fill, no button), or announce itself.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {ico} from './icons.ts';
import {common} from './styles/index.ts';
import {forShadow} from './styles/host.ts';
import noteOwn from './note.element.css?inline';

export class HpNote extends LitElement {
  static override properties = {
    text: {},
  };
  /** The sentence, already in the panel's language; nothing is drawn without one. */
  declare text: string;

  // The element's own rules, the row and its marker, are in note.element.css.
  static override styles = [common, unsafeCSS(forShadow(noteOwn))];

  constructor() {
    super();
    this.text = '';
  }

  protected override render() {
    if (!this.text) return nothing;
    return html`<p class="obs"><span class="mark">${ico('info', 14)}</span><span>${this.text}</span></p>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-note': HpNote;
  }
}

if (!customElements.get('hp-note')) customElements.define('hp-note', HpNote);
