// <hp-group-tile>: a device tile for a group (a room's lights, the blinds of a floor): the device tile with a count line ("2 of 3 on") and a badge that opens the group's sheet.
// Pattern: composition over inheritance (Gamma et al., Design Patterns, Decorator; Lit docs, Composition): it draws one `<hp-device-tile>` in its own root, passes the tile's properties through
// and puts the count on the tile's line, so a tap, a slide and the glass are the tile's and nothing is written twice. The tile's events cross the root as they are (`tile-tap`, `level-input`,
// `level-change`); the badge's own press is `badge-tap`, and it is a button over the tile's badge, as big as it, so a tap on the badge never reaches the tile's tap or slide.
// The tile's badge is hidden from the tree, so a screen reader hears one button for it; the button comes first, as the badge is drawn first, and dips the tile's `badge` part.
// Must not: know a group or its members, count them (the owner passes the line worded), word a string, or send a command.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import './device-tile.ts'; // defines <hp-device-tile>
import type {Tone} from './device-tile-view.ts';
import type {IconName} from './icons.ts';
import type {ObjectKey} from './object-keys.ts';
import {common} from './styles/index.ts';
import {forShadow} from './styles/host.ts';
import groupTileOwn from './group-tile.element.css?inline';

export class HpGroupTile extends LitElement {
  static override properties = {
    kind: {},
    name: {},
    state: {},
    count: {},
    tone: {},
    active: {type: Boolean},
    attention: {type: Boolean},
    washed: {type: Boolean},
    level: {type: Number},
    object: {},
    unavailable: {type: Boolean},
    icon: {},
    acts: {type: Boolean},
    slide: {type: Boolean},
    slideLabel: {},
    hint: {},
    badgeLabel: {},
  };
  /** The small line over the name ("Lights · 3 bulbs"). */
  declare kind: string | undefined;
  declare name: string;
  /** The state, shown large ("64 %", "Off"). */
  declare state: string;
  /** The count line under the state ("2 of 3 on"), already in the panel's language. */
  declare count: string | undefined;
  declare tone: Tone;
  /** At least one member is on. */
  declare active: boolean;
  declare attention: boolean;
  declare washed: boolean;
  /** 0 to 1: the group's fill from the left, which a slide sets. */
  declare level: number | undefined;
  /** The group's object: a key of the device tile's set. */
  declare object: ObjectKey | undefined;
  declare unavailable: boolean;
  declare icon: IconName | undefined;
  /** A tap acts (toggles the group): the tile is a button. */
  declare acts: boolean;
  /** A sideways slide sets the group's level. */
  declare slide: boolean;
  declare slideLabel: string | undefined;
  declare hint: string | undefined;
  /** What the badge is called for a screen reader ("Living room lights, members"); the name when left out. */
  declare badgeLabel: string | undefined;

  // The host is a size container with the tile's own square when no layout gives it a height; the tile fills it.
  static override styles = [common, unsafeCSS(forShadow(groupTileOwn))];

  constructor() {
    super();
    // data-theme, design, compact and glass come from the shell as host attributes the rules test
    new AppearanceConsumer(this);
    this.name = '';
    this.state = '';
    this.tone = 'neutral';
    this.active = false;
    this.attention = false;
    this.washed = false;
    this.unavailable = false;
    this.acts = false;
    this.slide = false;
  }

  private readonly onBadge = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new CustomEvent('badge-tap', {bubbles: true, composed: true}));
  };

  protected override render() {
    // the badge's button comes first: it is at the top left, so a keyboard meets it before the tile's tap and slider, in the order they are drawn
    return html`${
        this.unavailable
          ? nothing
          : html`<button
              type="button"
              class="badge-tap"
              aria-label=${this.badgeLabel || this.name}
              @click=${this.onBadge}
            ></button>`
      }<hp-device-tile
        .kind=${this.kind}
        .name=${this.name}
        .state=${this.state}
        .line=${this.count}
        .tone=${this.tone}
        .active=${this.active}
        .attention=${this.attention}
        .washed=${this.washed}
        .level=${this.level}
        .object=${this.object}
        .unavailable=${this.unavailable}
        .icon=${this.icon}
        .acts=${this.acts}
        .slide=${this.slide}
        .slideLabel=${this.slideLabel}
        .hint=${this.hint}
        ><slot name="controls" slot="controls"></slot><slot name="aside" slot="aside"></slot
      ></hp-device-tile>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-group-tile': HpGroupTile;
  }
  interface HTMLElementEventMap {
    'badge-tap': CustomEvent<void>;
  }
}

if (!customElements.get('hp-group-tile')) customElements.define('hp-group-tile', HpGroupTile);
