// <hp-room-card>: a room as a card with its picture behind it, its name, its readings over the name, capsules along the bottom (spec 30, A5) and the playing mark in its corner (spec 52).
// Pattern: humble object (Meszaros, xUnit Test Patterns) of the kit: it draws what its properties say, tells the shell which room was tapped by a
// `TabSelectEvent` (Lit docs, Events: properties down, events up) and shows the glass surface and the room's icon when it has no picture or the picture fails.
// Must not: know where its picture, figures, capsules or playing mark come from (the shell's `roomCardView` does), import a feature or the shell, or put a picture
// behind text with no veil: white text on a photograph is the only case, and the dark gradient is part of the card.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import type {PropertyValues} from 'lit';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {TabSelectEvent} from './events.ts';
import {ico, type IconName} from './icons.ts';
import {common, glass} from './styles/index.ts';
import roomCardOwn from './room-card.element.css?inline';
import {forShadow} from './styles/host.ts';

/** One capsule along the card's bottom: an icon and a worded fact ("2 lights on", "Blinds closed"). */
export interface RoomCapsule {
  icon: IconName;
  label: string;
}

export class RoomCard extends LitElement {
  static override properties = {
    areaId: {attribute: 'area-id', reflect: true},
    name: {},
    icon: {},
    image: {},
    figures: {attribute: false},
    capsules: {attribute: false},
    playing: {attribute: false},
    playingWords: {attribute: false},
    failed: {state: true},
  };
  /** The room's Home Assistant area: what a tap asks the shell to show. */
  declare areaId: string;
  declare name: string;
  /** The glyph of a room with no picture. */
  declare icon: IconName;
  /** The picture's URL, or null for none: the card then takes the glass surface and the room's icon. */
  declare image: string | null;
  /** The readings over the name ("21°", "45 %"), already worded. */
  declare figures: readonly string[];
  /** The capsules along the bottom, already worded. */
  declare capsules: readonly RoomCapsule[];
  /** What plays in the room (spec 52): drawn as glyphs in the corner. */
  declare playing: {music: boolean; tv: boolean};
  /** The same, worded by the shell, read only by a screen reader. */
  declare playingWords: readonly string[];
  /** The picture could not be loaded: the card is drawn as if it had none. */
  declare failed: boolean;

  static override styles = [common, glass, unsafeCSS(forShadow(roomCardOwn))];

  constructor() {
    super();
    // data-theme, compact, narrow, glass and large-text come from the shell, as host attributes the kit's rules test
    new AppearanceConsumer(this);
    this.areaId = '';
    this.name = '';
    this.icon = 'house';
    this.image = null;
    this.figures = [];
    this.capsules = [];
    this.playing = {music: false, tv: false};
    this.playingWords = [];
    this.failed = false;
  }

  // a new picture gets its chance, even after the last one failed
  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('image')) this.failed = false;
  }

  protected override render() {
    const picture = this.image && !this.failed ? this.image : null;
    // The picture is decoration (`alt=""`): the name, the readings and the capsules are text and carry the card's name. It loads lazily, only
    // near the screen, and decodes off the main thread; it is requested as the household named it, a Home Assistant area picture being
    // a rendition of its own size already.
    const {music, tv} = this.playing;
    const now = music && tv ? ' now2' : music || tv ? ' now1' : '';
    return html`<button type="button" class=${(picture ? 'rc pic' : 'rc plain hp-glass') + now} @click=${this.open}>
      ${
        picture
          ? html`<img
              class="photo"
              src=${picture}
              alt=""
              loading="lazy"
              decoding="async"
              draggable="false"
              @error=${this.fail}
            />`
          : html`<span class="glyph" aria-hidden="true">${ico(this.icon, 56)}</span>`
      }
      ${picture ? html`<span class="veil" aria-hidden="true"></span>` : nothing}
      <span class="rc-head">
        <span class="name">${this.name}</span>
        ${
          this.figures.length
            ? html`<span class="figs">${this.figures.map(figure => html`<span>${figure}</span>`)}</span>`
            : nothing
        }
        ${this.playingWords.length ? html`<span class="sr">${this.playingWords.join(', ')}</span>` : nothing}
      </span>
      ${
        music || tv
          ? html`<span class="rc-now" aria-hidden="true"
              >${music ? ico('note', 16) : nothing}${tv ? ico('tv', 16) : nothing}</span
            >`
          : nothing
      }
      <span class="rc-go" aria-hidden="true">${ico('chev', 18)}</span>
      ${
        this.capsules.length
          ? html`<span class="caps"
              >${this.capsules.map(c => html`<span class="cap">${ico(c.icon, 14)}${c.label}</span>`)}</span
            >`
          : nothing
      }
    </button>`;
  }

  // The button turns Enter and Space into a click, so this one listener covers a tap and the keyboard. The event leaves the shadow root
  // (`composed`), so the shell's frame hears it and shows the room view.
  private readonly open = (): void => {
    this.dispatchEvent(new TabSelectEvent({room: this.areaId}));
  };

  private readonly fail = (): void => {
    this.failed = true;
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-room-card': RoomCard;
  }
}

if (!customElements.get('hp-room-card')) customElements.define('hp-room-card', RoomCard);
