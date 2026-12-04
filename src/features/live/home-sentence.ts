// <hp-home-sentence>: Home's sentence under the greeting's line (spec 33, ADR 0058), "All good. Car charging, at 64%, doors closed, 4 lights on.", or nothing
// (its host `hidden`) when the model has no sentence. Plain text: no button, no link, no live region, no tab stop.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `liveModel`'s `sentence` (the pure `homeSentence`), read through `LiveReading` as the pill
// and the popup read it; `active` (Home is the tab shown) pauses its tick and its history while the greeting is hidden. The shell's greeting places it.
// Must not: keep the pill's state (it reads from `INITIAL_LIVE_STATE` and keeps nothing), word anything, or be a control.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {INITIAL_LIVE_STATE} from './done.ts';
import ownCss from './home-sentence.element.css?inline';
import {LiveReading} from './reading.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class HomeSentence extends LitElement {
  static override properties = {active: {type: Boolean}};
  /** Home is the tab shown: the greeting, and so the sentence, are on screen. */
  declare active: boolean;

  static override styles = [unsafeCSS(forShadow(ownCss))];

  // `compact` and `large-text` come from the shell as host attributes: a phone clamps to two lines
  private readonly appearance = new AppearanceConsumer(this);
  private readonly reading = new LiveReading(this, {active: () => this.active});
  private sentence: string | null = null;

  constructor() {
    super();
    this.active = false;
  }

  protected override willUpdate(): void {
    const model = this.reading.model(INITIAL_LIVE_STATE, this.appearance.value?.compact === true);
    this.sentence = model?.sentence ?? null;
    this.hidden = this.sentence === null;
  }

  protected override render() {
    return this.sentence === null ? nothing : html`<p>${this.sentence}</p>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-home-sentence': HomeSentence;
  }
}

if (!customElements.get('hp-home-sentence')) customElements.define('hp-home-sentence', HomeSentence);
