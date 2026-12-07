// <hp-hero-card>: a large glass card with a big figure and its unit, a sub-line, chips, and an object picture at the bottom right or a photograph behind a scrim ("Right now", the weather, the car).
// Pattern: humble object (Meszaros, xUnit Test Patterns): it draws what its owner passes and says `card-open` on a tap, through a button overlay as the device tile's tap is (Lit docs, Events). The object set is the device
// tile's one lazy chunk (ADR 0041, object-set.ts). A photograph sits under a scrim that holds the text at 4.5:1: the text never sits directly on a photo.
// Two slots let an owner add what the card's own props do not draw: `art`, a picture of its own that fills the card behind the text (the Car's photograph, which the owner places), and the default slot, a line of its own under the sub-line
// (the Car's battery bar), which goes first when the card is short. Both are decoration for the pointer: the card's tap lies over them, and its name is made of the card's words.
// Its chips are read-only facts: plain text with a small icon, no fill, no edge (a filled capsule is a button, #1018); the card's one button is its tap.
// Must not: draw a fact as a capsule, fetch a reading or a photograph, word a string, know the subject, or draw the text on the picture: the scrim and the column the text keeps to are what make it legible.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {styleMap} from 'lit/directives/style-map.js';
import {unsafeSVG} from 'lit/directives/unsafe-svg.js';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {cardParts, chipsView, toneStyle, type Chip} from './card-parts.ts';
import type {Tone} from './device-tile-view.ts';
import {ico, type IconName} from './icons.ts';
import {loadDrawings, loadedDrawings} from './object-set.ts';
import type {ObjectKey} from './object-keys.ts';
import {common, glass} from './styles/index.ts';
import {forShadow} from './styles/host.ts';
import heroCardOwn from './hero-card.element.css?inline';

export class HpHeroCard extends LitElement {
  static override properties = {
    icon: {},
    tone: {reflect: true},
    name: {},
    figure: {},
    unit: {},
    sub: {},
    chips: {attribute: false},
    picture: {reflect: true},
    drawing: {},
    photo: {},
    hint: {},
  };
  /** The badge's icon. */
  declare icon: IconName | undefined;
  /** The colour the card's wash and badge take; neutral has none. */
  declare tone: Tone;
  /** The card's name ("Right now"), small over the figure. */
  declare name: string;
  /** The big figure ("3.2"), already formatted. */
  declare figure: string;
  declare unit: string | undefined;
  /** The line under the figure. */
  declare sub: string | undefined;
  declare chips: readonly Chip[];
  /** An object of the device tile's set, drawn at the bottom right. */
  declare picture: ObjectKey | undefined;
  /** A drawing of the owner's own, as the inner markup of a 96 by 96 svg in the object set's classes (`.h .b .s .d .k .gl .g .sh`), where the set has no object for the thing (a house): drawn as a `picture` is, and a `picture` wins over it. */
  declare drawing: string | undefined;
  /** The address of a photograph, drawn as the backdrop under a scrim. A `picture` is not drawn with it. */
  declare photo: string | undefined;
  /** What a tap does, said after the card's name ("Opens the history"). */
  declare hint: string | undefined;

  // The host is a size container; the grid gives it a height (a `row` card gets its own from the stylesheet).
  static override styles = [common, glass, cardParts, unsafeCSS(forShadow(heroCardOwn))];

  constructor() {
    super();
    // data-theme, design, compact and glass come from the shell as host attributes the rules test
    new AppearanceConsumer(this);
    this.tone = 'neutral';
    this.name = '';
    this.figure = '';
    this.chips = [];
  }

  protected override willUpdate(): void {
    // a card whose drawing cannot be fetched stays without its picture (the rest of it is complete) and asks again on its next update
    if (this.picture && !this.photo && !loadedDrawings())
      loadDrawings().then(
        () => this.requestUpdate(),
        () => undefined,
      );
  }

  private readonly onOpen = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new CustomEvent('card-open', {bubbles: true, composed: true}));
  };

  /** How many characters wide the figure draws (its unit is 0.42 of its size), which the stylesheet divides the room by so a long figure ("October", "Moderate") shrinks to fit instead of running into the picture. */
  private get figLength(): number {
    return Math.max(1, this.figure.length + (this.unit ? 0.12 + this.unit.length * 0.42 : 0));
  }

  private get words(): string {
    const chips = this.chips.map(c => c.label ?? c.text);
    return [this.name, [this.figure, this.unit].filter(Boolean).join(' '), this.sub, ...chips]
      .filter(Boolean)
      .join(', ');
  }

  protected override render() {
    const drawings = loadedDrawings();
    const photo = this.photo;
    // an object of the set, once its chunk is in, else the owner's own drawing; a photograph has neither
    const drawn = photo ? undefined : this.picture ? drawings?.[this.picture] : this.drawing;
    // a card with no picture, photograph or art of the owner's has no corner to keep clear: its text may take the whole width
    const open = !photo && !this.picture && !this.drawing && this.querySelector(':scope > [slot="art"]') === null;
    return html`<div
      class="hr-card hp-glass ${photo ? 'has-photo' : ''} ${open ? 'open' : ''} ${this.tone === 'neutral' ? '' : 'toned'}"
      style=${styleMap(toneStyle(this.tone, !photo))}
    >
      ${
        photo
          ? html`<img class="photo" src=${photo} alt="" loading="lazy" />
              <div class="scrim"></div>`
          : nothing
      }
      <div class="art" aria-hidden="true"><slot name="art"></slot></div>
      <div class="hr-head">
        ${this.icon ? html`<span class="badge" aria-hidden="true">${ico(this.icon, 22)}</span>` : nothing}
        ${this.name ? html`<span class="name" aria-hidden="true">${this.name}</span>` : nothing}
      </div>
      <div class="main" aria-hidden="true">
        <span class="fig" style="--fig-len:${this.figLength}"
          >${this.figure}${this.unit ? html`<small>${this.unit}</small>` : nothing}</span
        >
        ${this.sub ? html`<span class="sub">${this.sub}</span>` : nothing}
        <div class="extra"><slot></slot></div>
      </div>
      ${chipsView(this.chips)}
      ${
        drawn
          ? html`<svg class="obj" viewBox="0 0 96 96" aria-hidden="true" focusable="false">${unsafeSVG(drawn)}</svg>`
          : nothing
      }
      <button
        type="button"
        class="tap"
        aria-label=${this.words}
        aria-description=${this.hint ?? nothing}
        @click=${this.onOpen}
      ></button>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-hero-card': HpHeroCard;
  }
  interface HTMLElementEventMap {
    'card-open': CustomEvent<void>;
  }
}

if (!customElements.get('hp-hero-card')) customElements.define('hp-hero-card', HpHeroCard);
