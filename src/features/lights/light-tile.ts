// <hp-light-tile>: one room of the Lights tab as a use of the kit's `<hp-device-tile>` (ADR 0044): the wash is the room's brightness in the colour of its
// lights, a sideways slide dims it, the bulb at the top right switches the room and the rest of the tile opens the room's sheet.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model's `TileView`: it hands the device tile a model and says what was done, with events up
// (Lit docs, Events); the bulb is a button in the tile's `aside` slot, a sibling of the tile's own tap and never inside it (Apple HIG, Lists and tables).
// On a look-only screen (the appearance's `lookOnly`, ADR 0052) the bulb says `aria-disabled` and lies flat; a tap on it is still said, for the API client to refuse, and the tile still opens the sheet.
// Must not: run a service call (the pane does), read the store or an entity, hold a string the household reads, open a sheet itself, or style the device tile.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {ifDefined} from 'lit/directives/if-defined.js';
import {styleMap} from 'lit/directives/style-map.js';
import type {TileView} from './model.ts';
import tileOwn from './light-tile.element.css?inline';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {SheetRequestEvent} from '../../ui/events.ts';
import {ico} from '../../ui/icons.ts';
import {button, common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import '../../ui/device-tile.ts'; // defines <hp-device-tile>
import type {LevelDetail} from '../../ui/device-tile.ts';
import {ROOM_SHEET} from './sheets.ts';

/** The tile's bulb was tapped: the pane switches the room (and its partner, which acts as one room) on or off. */
export class AreaToggleEvent extends CustomEvent<{key: string}> {
  constructor(key: string) {
    super('area-toggle', {bubbles: true, composed: true, detail: {key}});
  }
}

/** A slide on the tile ended at `percent` of brightness: the pane dims the room (and its partner) to it. */
export class AreaLevelEvent extends CustomEvent<{key: string; percent: number}> {
  constructor(key: string, percent: number) {
    super('area-level', {bubbles: true, composed: true, detail: {key, percent}});
  }
}

/**
 * How long the level a slide ended on stays drawn while Home Assistant answers, at most; a refused call puts the tile back after it. The kit's tile keeps
 * a slid fill for one second of its own (`level-change` and then a timeout); this is the room's, which outlasts it and ends sooner when the house agrees.
 */
const HELD_MS = 2500;
/** The house agrees with the held level within this much (a percent and a half: Home Assistant's brightness is a byte, the tile's level whole percents). */
const AGREES = 0.015;

export class LightTile extends LitElement {
  static override properties = {
    tile: {attribute: false},
    sheet: {attribute: false},
    editing: {type: Boolean, reflect: true},
  };
  declare tile: TileView | undefined;
  /** The sheet a tap asks for, with what it is asked to show: the room's sheet for the tile's key when left out; a lamp opens its own (the history sheet). */
  declare sheet: {id: string; detail: unknown} | undefined;
  /** Edit mode is on: the bulb is not drawn (the page's controls stand there), the slide is off, and a tap neither switches nor opens. */
  declare editing: boolean;

  // The element's own rules, its `:host` and what only its tree has, are in light-tile.element.css.
  static override styles = [common, button, unsafeCSS(forShadow(tileOwn))];

  // the level a slide ended on, drawn until the room's own brightness reaches it (or `HELD_MS` passes), so the tile does not snap back while the call is out,
  // nor flicker to a level Adaptive Lighting passes through on the way
  private held: {level: number} | undefined;
  private heldTimer: ReturnType<typeof setTimeout> | undefined;
  // a slide from off is under the finger: the tile is lit for it, so the fill shows
  private peeking = false;

  constructor() {
    super();
    this.tile = undefined;
    this.sheet = undefined;
    this.editing = false;
  }

  // `compact`, `glass` and `look-only` come from the shell as host attributes the tile's rules test
  private readonly appearance = new AppearanceConsumer(this);

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.heldTimer);
    this.held = undefined;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    // the house answered: its brightness is the tile's again
    if (changed.has('tile') && this.held && this.tile && Math.abs(this.tile.level - this.held.level) <= AGREES)
      this.release();
  }

  private release(): void {
    clearTimeout(this.heldTimer);
    this.held = undefined;
  }

  // Whitespace between the parts draws nothing: the cell fills the host and the device tile fills the cell.
  protected override render() {
    const tile = this.tile;
    if (!tile) return nothing;
    const level = this.held?.level ?? tile.level;
    // the light's real colour, for the wash and the badge: the device tile reads its tone's tokens, which a tinted cell overrides for its own tree (light-tile.element.css)
    const tint = tile.tint;
    return html`<div
      class="lcell${tile.on ? ' on' : ''}${tint ? ' tinted' : ''}${tile.available ? '' : ' na'}"
      data-lsheet=${tile.key}
      style=${styleMap({'--lc': tint || undefined})}
    >
      <hp-device-tile
        .kind=${tile.kind}
        .name=${tile.name}
        .state=${tile.state}
        .tone=${'light'}
        .active=${tile.on || this.peeking || (this.held?.level ?? 0) > 0}
        .level=${level}
        .object=${tile.object}
        .unavailable=${false}
        .acts=${true}
        .slide=${!this.editing && tile.available}
        @tile-tap=${this.onTap}
        @level-input=${this.onInput}
        @level-change=${this.onChange}
        @pointerup=${this.onLift}
        @pointercancel=${this.onLift}
      >
        ${
          this.editing
            ? nothing
            : html`<button
                type="button"
                slot="aside"
                class="lbulb round ${tile.on ? 'btn-tint' : 'btn-clear'}"
                role="switch"
                aria-checked=${tile.on ? 'true' : 'false'}
                aria-label=${tile.bulbLabel}
                aria-disabled=${ifDefined(this.appearance.value?.lookOnly ? 'true' : undefined)}
                data-a=${tile.key}
                ?disabled=${!tile.available}
                @click=${this.onBulb}
              >
                ${ico('bulb', 22)}
              </button>`
        }
      </hp-device-tile>
    </div>`;
  }

  private readonly onBulb = (e: Event): void => {
    e.stopPropagation();
    if (this.editing || !this.tile) return;
    this.dispatchEvent(new AreaToggleEvent(this.tile.key));
  };

  // a tap on the tile opens the room, except while arranging (Enter and Space on it are taps: it is a button)
  private readonly onTap = (e: Event): void => {
    e.stopPropagation();
    if (this.editing || !this.tile) return;
    this.dispatchEvent(
      this.sheet
        ? new SheetRequestEvent(this.sheet.id, this.sheet.detail)
        : new SheetRequestEvent(ROOM_SHEET, {key: this.tile.key}),
    );
  };

  // the tile draws a slide's level itself while the finger is down: only a slide that starts from off needs the tile lit to show its fill
  private readonly onInput = (e: CustomEvent<LevelDetail>): void => {
    e.stopPropagation();
    const lit = e.detail.level > 0 && !this.tile?.on;
    if (lit !== this.peeking) {
      this.peeking = lit;
      this.requestUpdate();
    }
  };

  // the slide ended: the room (and its partner) is dimmed to it, and the tile keeps the level until the house agrees
  private readonly onChange = (e: CustomEvent<LevelDetail>): void => {
    e.stopPropagation();
    const tile = this.tile;
    if (this.editing || !tile) return;
    const {level} = e.detail;
    // a key ends where it starts: the tile is lit by the held level from here, not by the slide's
    this.peeking = false;
    this.held = {level};
    clearTimeout(this.heldTimer);
    this.heldTimer = setTimeout(() => {
      this.release();
      this.requestUpdate();
    }, HELD_MS);
    this.dispatchEvent(new AreaLevelEvent(tile.key, Math.round(level * 100)));
    this.requestUpdate();
  };

  // the finger is up: the fill no longer needs the tile lit (a level that was set is `held`, which lights it)
  private readonly onLift = (): void => {
    if (!this.peeking) return;
    this.peeking = false;
    this.requestUpdate();
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-light-tile': LightTile;
  }
  interface HTMLElementEventMap {
    'area-toggle': AreaToggleEvent;
    'area-level': AreaLevelEvent;
  }
}

if (!customElements.get('hp-light-tile')) customElements.define('hp-light-tile', LightTile);
