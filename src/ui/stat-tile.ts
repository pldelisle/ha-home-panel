// <hp-stat-tile>: the summary tile of the phone, an icon, a label, a line under it and optionally a value, in its own shadow root.
// Pattern: humble object (Meszaros, xUnit Test Patterns) of the kit: it draws what its properties say and tells its parent
// by an event (Lit docs, Events: properties down, events up); its look is the kit's `.stile` rules, adopted (ADR 0019). A tile that opens nothing (`still`)
// is a `<div>`, not a button: no Tab stop, no pointer, no tap (docs/design.md, "a tile without one is not a button"). A tile may carry a `ring` (0 to 1): its icon is then drawn inside the kit's `<hp-ring>`, in the tile's colour (the text's when the tile has none).
// Its one slot, `foot`, is the last thing in the tile, under the words, for a parent that draws something of its own there (a thin strip, say); with nothing slotted it takes no room.
// Must not: know what it stands for (a section, a room), import a feature or the shell, or draw anything the parent should.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {ifDefined} from 'lit/directives/if-defined.js';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {ico, type IconName} from './icons.ts';
import './ring.ts'; // defines <hp-ring>
import {common, statTile} from './styles/index.ts';
import statTileOwn from './stat-tile.element.css?inline';
import {forShadow} from './styles/host.ts';

/** What a tile says when it is tapped: the key its parent gave it, so one listener serves a list of them. */
export interface TileOpenDetail {
  key: string;
}

/** The side of the ring around the icon, in pixels: the icon's box. */
const RING_SIZE = 36;

// a line with nothing to say still takes its height, so the tiles beside it stay one height
const NBSP = ' ';

export class StatTile extends LitElement {
  static override properties = {
    key: {reflect: true},
    icon: {},
    size: {type: Number},
    label: {},
    sub: {},
    value: {},
    unit: {},
    missing: {type: Boolean},
    still: {type: Boolean},
    ring: {type: Number},
    tone: {},
    color: {},
  };
  /** What the parent calls this tile, sent back in `tile-open`; reflected, so a parent's own markup can find it. */
  declare key: string;
  declare icon: IconName;
  /** The icon's size in pixels. */
  declare size: number;
  declare label: string;
  /** The line under the label. */
  declare sub: string;
  /** A number or word shown big, before the label; the tile has no value slot without one. */
  declare value: string | undefined;
  /** What follows the value, smaller. */
  declare unit: string | undefined;
  /** The sensor reads nothing: `value` is the word that says so, drawn in the line's style, not as a big figure (never a dash as the big number). */
  declare missing: boolean;
  /** The tile opens nothing: it is drawn as a `<div>` and says no `tile-open`, so a screen reader and the Tab key do not meet a button that does nothing. */
  declare still: boolean;
  /** How far along the ring around the icon is, 0 to 1 (the ring never colours by its value: the parent's `color` does); null draws the icon alone. The ring is a picture: the figure it stands for is in the words, for a screen reader. */
  declare ring: number | null;
  /**
   * What the tile looks like, as the words of the modifier classes it grew from, separated by spaces: `blue`, `grid`,
   * `home`, `on`, `tint` (the icon in the tile's `color`), `wide` (with `trail`, its figure after its words), `sel` (the ring of the one shown) and `list` (an icon beside its words, as the More list sets them).
   */
  declare tone: string;
  /** A colour token for the tile's accent (`--rc`), such as `var(--m-blue)`. */
  declare color: string | undefined;

  // `display: contents`: the host has no box of its own, so the button is a child of whatever lays the tiles out, as the
  // legacy tile was
  // The element's own rules, its `:host` and what only its tree has, are in stat-tile.element.css.
  static override styles = [common, statTile, unsafeCSS(forShadow(statTileOwn))];

  constructor() {
    super();
    // data-theme, compact, narrow, glass and large-text come from the shell, as host attributes the kit's rules test
    new AppearanceConsumer(this);
    this.key = '';
    this.icon = 'house';
    this.size = 20;
    this.label = '';
    this.sub = '';
    this.tone = '';
    this.missing = false;
    this.still = false;
    this.ring = null;
  }

  protected override render() {
    const style = this.color ? `--rc:${this.color}` : undefined;
    const icon =
      this.ring === null
        ? html`<span class="ic">${ico(this.icon, this.size)}</span>`
        : html`<span class="ic ringed"
            ><hp-ring
              .value=${this.ring}
              .color=${'var(--rc, var(--fg2))'}
              .size=${RING_SIZE}
              .icon=${this.icon}
            ></hp-ring
          ></span>`;
    const body = html`${icon}
      ${
        this.value === undefined
          ? nothing
          : html`<span class=${this.missing ? 'tv na' : 'tv num'}
              >${this.value}${this.unit ? html`<small>${this.unit}</small>` : nothing}</span
            >`
      }
      <span class="tx"><b>${this.label}</b><small>${this.sub || NBSP}</small></span>
      <slot name="foot"></slot>`;
    if (this.still) return html`<div class="stile still ${this.tone}" style=${ifDefined(style)}>${body}</div>`;
    return html`<button type="button" class="stile ${this.tone}" style=${ifDefined(style)} @click=${this.open}>
      ${body}
    </button>`;
  }

  // The button turns Enter and Space into a click, so this one listener covers a tap and the keyboard. The event leaves
  // the shadow root (`composed`), so a list's parent hears it.
  private readonly open = (): void => {
    this.dispatchEvent(
      new CustomEvent<TileOpenDetail>('tile-open', {bubbles: true, composed: true, detail: {key: this.key}}),
    );
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-stat-tile': StatTile;
  }
  interface HTMLElementEventMap {
    'tile-open': CustomEvent<TileOpenDetail>;
  }
}

if (!customElements.get('hp-stat-tile')) customElements.define('hp-stat-tile', StatTile);
