// <hp-device-tile>: the one tile that draws a device (ADR 0044), in its own shadow root: a badge, the kind over the name, the state large, a drawn object
// and a wash that shows the state or the level, with the slots `controls` and `aside`. It is a button when a tap acts and a slider when a slide sets a level.
// Pattern: humble object (Meszaros, xUnit Test Patterns; Feathers, The Humble Dialog Box) over the pure `tileView` and `tile-slide`: it draws what they
// return, forwards pointer positions and keys to them, and tells its owner by `tile-tap`, `level-input` and `level-change` (Lit docs, Events); the owner holds
// the model and the level (a controlled component). The object set is one lazy chunk (ADR 0041, object-set.ts), asked for the first time a tile has an object to draw.
// It feels like glass (spec 43, Controls 11): a press dips the tile to `--press-scale-tile` (not once a slide has begun, and not in edit mode, where the wobble is spec 40's: a hold that enters it lets the tile up), the slide ticks once when it arms
// and at each tenth of the level and both ends (`slideDetent`, `haptic`), the fill follows the finger with no transition and eases `--motion-morph-ms` when the level changes from outside.
// While a hand sets the level, and for `PREVIEW_MS` after it lets go, the large state is the value being set (the view's `preview`: the owner's setpoint words, else the percent), then the state again.
// On a look-only screen (the appearance's `lookOnly`, ADR 0052) there is no slide and the fill stays as the level is; a tap still says `tile-tap`, so a tile that opens a sheet
// opens it, and one whose tap acts is refused by the API client, which the command runner says in a toast (the tile cannot tell the two apart, its owner can).
// Must not: send a command, hold the level past a slide, know what a device is (a subject's provider and model do), or be styled by a feature (it passes a model).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {ifDefined} from 'lit/directives/if-defined.js';
import {keyed} from 'lit/directives/keyed.js';
import {styleMap} from 'lit/directives/style-map.js';
import {unsafeSVG} from 'lit/directives/unsafe-svg.js';
import {en} from '../core/i18n/en.ts';
import type {Translate} from '../core/i18n/messages.ts';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {storeContext} from './contexts.ts';
import {tileView, type TileMark, type Tone} from './device-tile-view.ts';
import {haptic} from './haptics.ts';
import {ico, type IconName} from './icons.ts';
import type {ObjectKey} from './object-keys.ts';
import {loadDrawings, loadedDrawings} from './object-set.ts';
import {common, glass} from './styles/index.ts';
import {forShadow} from './styles/host.ts';
import {levelByKey, move, press, release, slideDetent, snapLevel, type Gesture} from './tile-slide.ts';
import tileOwn from './device-tile.element.css?inline';

/** How long the large state keeps showing the value a hand set after it lets go, before it is the state again (spec 43, Controls 13: the setpoint, then the room). */
export const PREVIEW_MS = 1500;

/** What the tile says when its level moves: the level now, 0 to 1. `level-input` is every step of a slide or a key; `level-change` is the one a hand ends on. */
export interface LevelDetail {
  level: number;
}

const IDLE: Gesture = {phase: 'idle'};

// the words a tile says before the store's catalog reaches it: the English catalog's own, which has no placeholder
const english: Translate = key => en[key];

export class HpDeviceTile extends LitElement {
  static override properties = {
    kind: {},
    name: {},
    state: {},
    tone: {reflect: true},
    active: {type: Boolean, reflect: true},
    attention: {type: Boolean, reflect: true},
    washed: {type: Boolean, reflect: true},
    level: {type: Number},
    object: {reflect: true},
    unavailable: {type: Boolean, reflect: true},
    icon: {},
    acts: {type: Boolean, reflect: true},
    slide: {type: Boolean, reflect: true},
    slideLabel: {},
    slideText: {},
    spoken: {},
    hint: {},
    summary: {type: Boolean},
    line: {},
    note: {},
    marks: {attribute: false},
    chevron: {type: Boolean},
    counting: {type: Boolean},
    target: {type: Boolean},
    glow: {type: Boolean},
    slideStep: {type: Number},
    slideMin: {type: Number},
    slideMax: {type: Number},
  };
  /** The small line over the name ("Door", "Lights · 4 bulbs"), already in the panel's language; the object's own word when left out. */
  declare kind: string | undefined;
  declare name: string;
  /** The state or the value, shown large and always. */
  declare state: string;
  /** The colour the tile takes when it is active or needs a look. */
  declare tone: Tone;
  /** On, open or running. */
  declare active: boolean;
  /** Needs a look. */
  declare attention: boolean;
  /** The wash shows though the tile is not on: a calm state with a colour of its own (a closed door). */
  declare washed: boolean;
  /** 0 to 1, or undefined for a tile with none: the wash is a fill from the left, and a slide sets it. */
  declare level: number | undefined;
  /** A drawing of the thing itself: a key of the object set. */
  declare object: ObjectKey | undefined;
  /** The device cannot be reached: the tile says so, refuses the tap and the slide. */
  declare unavailable: boolean;
  /** The badge's icon; the object's when left out. */
  declare icon: IconName | undefined;
  /** A tap acts: the tile is a `<button>`, and says `tile-tap`. */
  declare acts: boolean;
  /** A sideways slide sets `level`: the tile is also a `slider`, with the arrow keys. */
  declare slide: boolean;
  /** The slider's name for a screen reader ("Kitchen volume"); the tile's name when left out. */
  declare slideLabel: string | undefined;
  /** What the slider's value says when it is not the large state (see `TileModel.slideText`). */
  declare slideText: string | undefined;
  /** Said after the state in the tile's accessible name (see `TileModel.spoken`). */
  declare spoken: string | undefined;
  /** What a tap does, read after the kind line ("Opens the controls"). */
  declare hint: string | undefined;
  /** A summary tile (Home's status view): the name sits beside the badge and the figure is larger. */
  declare summary: boolean;
  /** A summary tile's grey status line under the figure. */
  declare line: string | undefined;
  /** An observation under the line, after a small marker (an anomaly note, spec 37); said last. */
  declare note: string | undefined;
  /** Small words at the top right that compare this tile with its neighbours (spec 48); said after the state. */
  declare marks: readonly TileMark[] | undefined;
  /** A plain `›` at the top right, for a tile that leads to a tab. */
  declare chevron: boolean;
  /** The state is a count that changes by itself each second (a timer's): a new one replaces the old with no fade, so the digits do not flicker. */
  declare counting: boolean;
  /** The level is a target (a thermostat's setpoint): the fill is the tone's gradient and the figure wears its ink while the tile is on. */
  declare target: boolean;
  /** The drawing dims while the tile is not on and glows in the tone while it is lit. */
  declare glow: boolean;
  /** The level is on a grid of this fraction of the whole: a slide and the keys snap to it, and the slide ticks at each step. */
  declare slideStep: number | undefined;
  /** The lowest and highest level a slide and the keys may reach (a setpoint drawn on a scale wider than the unit's own ends); 0 and 1 when left out. */
  declare slideMin: number | undefined;
  declare slideMax: number | undefined;

  // The host is a size container, a square when its layout gives it no height (device-tile.element.css); the shell's appearance reaches it as host attributes.
  static override styles = [common, glass, unsafeCSS(forShadow(tileOwn))];

  private store: {t: Translate} | undefined;
  private gesture: Gesture = IDLE;
  // the level a slide shows while the finger is down, so the fill follows it before the owner answers
  private dragLevel: number | undefined;
  // the press moved past the slop: the click that follows is no tap
  private noTap = false;
  // the level a slide last ticked at, so the next move says whether it crossed a tenth
  private felt = 0;
  // a finger is down on the tile and has not yet become a slide: the tile is dipped
  private pressing = false;
  // while it is dipped: hears the page enter edit mode (`data-arranging` on a grid the tile sits in)
  private arranging: MutationObserver | undefined;
  // lets go of a slide's level when the owner never sends one
  private settling: ReturnType<typeof setTimeout> | undefined;
  // the state a new one replaces, drawn fading out beside it
  private was: string | undefined;
  // a hand is setting the level, or did a moment ago: the large state is the value being set
  private previewing = false;
  private previewEnd: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    super();
    new ContextConsumer(this, {
      context: storeContext,
      subscribe: false,
      callback: store => {
        this.store = store;
        this.requestUpdate();
      },
    });
    this.name = '';
    this.state = '';
    this.tone = 'neutral';
    this.active = false;
    this.attention = false;
    this.washed = false;
    this.unavailable = false;
    this.acts = false;
    this.slide = false;
    this.chevron = false;
    this.summary = false;
    this.counting = false;
    this.target = false;
    this.glow = false;
  }

  // data-theme, design, compact, glass and look-only come from the shell as host attributes the rules test
  private readonly appearance = new AppearanceConsumer(this);

  private get words(): Translate {
    return this.store?.t ?? english;
  }

  private view() {
    return tileView(
      {
        kind: this.kind,
        name: this.name,
        state: this.state,
        tone: this.tone,
        active: this.active,
        attention: this.attention,
        washed: this.washed,
        level: this.dragLevel ?? this.level,
        object: this.object,
        unavailable: this.unavailable,
        icon: this.icon,
        acts: this.acts,
        // a look-only screen slides nothing: the level is only shown
        slide: this.slide && !this.appearance.value?.lookOnly,
        slideLabel: this.slideLabel,
        slideText: this.slideText,
        spoken: this.spoken,
        hint: this.hint,
        summary: this.summary,
        line: this.line,
        note: this.note,
        marks: this.marks,
        chevron: this.chevron,
        target: this.target,
        glow: this.glow,
        slideStep: this.slideStep,
        preview: this.previewing,
      },
      this.words,
    );
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    const v = this.view();
    // the glass recipe's knobs (ADR 0042) and their inheriting mirror: the tone's wash, strong when the tile is lit and absent at rest; a fill is the tile's own
    // (device-tile.element.css sets them from these two attributes, which an owner's `style` binding cannot wipe)
    this.setAttribute('data-hp-tone', v.tone);
    this.setAttribute('data-hp-wash', v.wash.shape);
    // a level the owner has set is the truth again; until then the one a slide ended on stays, so the fill does not snap back
    if (changed.has('level') && this.gesture.phase !== 'sliding') this.settle();
    // a tile whose drawing cannot be fetched stays without its object (the rest of it is complete) and asks again on its next update
    if (this.object && !loadedDrawings())
      loadDrawings().then(
        () => this.requestUpdate(),
        () => undefined,
      );
    // the old state fades out beside the new one, unless the household asked for less motion
    const before = changed.get('state');
    // and the figure a hand moves changes at once, step by step, as the fill does
    if (this.hasUpdated && before && !this.counting && !this.previewing && !this.reduceMotion()) this.was = before;
  }

  // The level a slide showed is let go: the owner's has come, or it never will.
  private settle(): void {
    clearTimeout(this.settling);
    this.dragLevel = undefined;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.settling);
    clearTimeout(this.previewEnd);
    this.previewing = false;
    this.lift();
  }

  // The large state shows the value a hand sets, now and until `PREVIEW_MS` after it lets go (`later`), then the state again.
  private preview(later: boolean): void {
    clearTimeout(this.previewEnd);
    this.previewing = true;
    if (later)
      this.previewEnd = setTimeout(() => {
        this.previewing = false;
        this.requestUpdate();
      }, PREVIEW_MS);
  }

  // the fill stays where the hand left it until the owner's level arrives, or for a second
  private holdLevel(): void {
    clearTimeout(this.settling);
    this.settling = setTimeout(() => {
      this.settle();
      this.requestUpdate();
    }, 1000);
  }

  // a level kept between the ends a slide may reach
  private bounded(level: number): number {
    return Math.min(this.slideMax ?? 1, Math.max(this.slideMin ?? 0, level));
  }

  private reduceMotion(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  protected override render() {
    const v = this.view();
    const group = !this.acts && !v.slidable;
    const percent = v.percent;
    const drawings = loadedDrawings();
    return html`<div
      class="dt hp-glass ${v.note ? 'noted' : ''} ${v.lit ? 'lit' : ''} ${v.washed && !v.lit ? 'washed' : ''} ${v.attention ? 'attn' : ''} ${this.unavailable ? 'na' : ''} ${v.summary ? 'sum' : ''} ${v.target ? 'tgt' : ''} ${v.glow ? 'og' : ''} ${this.object ? 'has-obj' : ''} ${
        this.gesture.phase === 'sliding' ? 'sliding' : ''
      } ${this.pressing ? 'pressing' : ''}"
      role=${ifDefined(group ? ('group' as const) : undefined)}
      aria-label=${group ? v.label : nothing}
      aria-description=${group && v.kind ? v.kind : nothing}
      @pointerdown=${this.onDown}
      @pointermove=${this.onMove}
      @pointerup=${this.onUp}
      @pointercancel=${this.onUp}
    >
      ${
        v.wash.shape === 'fill'
          ? html`<div class="wash fill" style=${styleMap({'--fill': String(v.wash.fraction)})}></div>`
          : nothing
      }
      <div class="dt-head">
        <span class="badge" part="badge" aria-hidden="true">${ico(v.icon, 22)}</span>
        ${v.summary ? html`<span class="who" aria-hidden="true"><span class="name">${v.name}</span></span>` : nothing}
        <span class="aside"
          >${
            v.marks.length
              ? html`<span class="marks" aria-hidden="true"
                  >${v.marks.map(
                    mark =>
                      html`<span class="tmark hp-glass-well ${mark.tone === 'warn' ? 'warn' : ''}">${mark.text}</span>`,
                  )}</span
                >`
              : nothing
          }<slot name="aside"></slot>${v.chevron ? html`<span class="chev" aria-hidden="true">›</span>` : nothing}</span
        >
      </div>
      ${
        v.summary
          ? nothing
          : html`<div class="who" aria-hidden="true">
              ${v.kind ? html`<span class="kind">${v.kind}</span>` : nothing}<span class="name">${v.name}</span>
            </div>`
      }
      <div class="controls"><slot name="controls"></slot></div>
      <div class="dt-foot" aria-hidden="true">
        <span class="state" style="--state-len:${v.state.length}"
          >${keyed(v.state, html`<span class="now ${this.was === undefined ? '' : 'swap'}">${v.state}</span>`)}${
            this.was === undefined
              ? nothing
              : html`<span class="now was" @animationend=${this.endSwap}>${this.was}</span>`
          }</span
        >${v.line ? html`<span class="line">${v.line}</span>` : nothing}${
          v.note ? html`<span class="tnote"><span class="mark">${ico('info', 12)}</span>${v.note}</span>` : nothing
        }
      </div>
      ${
        this.object && drawings
          ? html`<svg class="obj" viewBox="0 0 96 96" aria-hidden="true" focusable="false">
              ${unsafeSVG(drawings[this.object])}
            </svg>`
          : nothing
      }
      ${
        percent !== undefined
          ? html`<div class="track" style=${styleMap({'--fill': String(percent / 100)})} aria-hidden="true"></div>`
          : nothing
      }
      ${
        this.acts
          ? html`<button
              type="button"
              class="tap"
              aria-label=${v.label}
              aria-description=${v.description || nothing}
              aria-disabled=${v.tappable ? 'false' : 'true'}
              @click=${this.onClick}
            ></button>`
          : nothing
      }
      ${
        v.slidable
          ? html`<div
              class="slider"
              role="slider"
              tabindex="0"
              aria-label=${v.sliderLabel}
              aria-orientation="horizontal"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow=${percent ?? 0}
              aria-valuetext=${v.sliderText}
              @keydown=${this.onKey}
            ></div>`
          : nothing
      }
    </div>`;
  }

  private readonly endSwap = (): void => {
    this.was = undefined;
    this.requestUpdate();
  };

  // A press on the owner's controls or the aside is theirs, not the tile's.
  private ownedBySlot(e: Event): boolean {
    // the path runs through a slotted element's own shadow root (an <hp-stepper>'s button), so the slotted child is looked for along it
    return e.composedPath().some(n => n instanceof Element && n.parentElement === this && n.hasAttribute('slot'));
  }

  private readonly onDown = (e: PointerEvent): void => {
    const v = this.view();
    if ((!v.tappable && !v.slidable) || (e.pointerType === 'mouse' && e.button !== 0) || this.ownedBySlot(e)) return;
    this.noTap = false;
    this.settle();
    this.gesture = press(e.clientX, e.clientY, v.level ?? 0);
    // the dip is the press of a tile that acts or slides; a page's items are inert while it is arranged, and this is the guard if one is ever reached (the wobble is spec 40's).
    // The walk up the shadow roots is once a press, a score of nodes.
    this.lift();
    const chain = composedAncestors(this);
    this.pressing = !chain.some(n => n.hasAttribute(ARRANGING));
    if (this.pressing) {
      // the lift is heard on the window as well: a hold that enters edit mode makes the tile inert, and the pointer's end would not reach it
      window.addEventListener('pointerup', this.lift, true);
      window.addEventListener('pointercancel', this.lift, true);
      // and the hold that enters edit mode lets the tile up at once, so the wobble starts from a tile at its size (only while the finger is down: the observer goes with the lift)
      this.arranging = new MutationObserver(this.lift);
      for (const n of chain) this.arranging.observe(n, {attributes: true, attributeFilter: [ARRANGING]});
      this.requestUpdate();
    }
  };

  // the finger is up, wherever, or the press is no press any more: the tile comes back up
  private readonly lift = (): void => {
    window.removeEventListener('pointerup', this.lift, true);
    window.removeEventListener('pointercancel', this.lift, true);
    this.arranging?.disconnect();
    this.arranging = undefined;
    if (!this.pressing) return;
    this.pressing = false;
    this.requestUpdate();
  };

  private readonly onMove = (e: PointerEvent): void => {
    if (this.gesture.phase === 'idle') return;
    const before = this.gesture.phase;
    const m = move(this.gesture, e.clientX, e.clientY, this.clientWidth);
    this.gesture = m.gesture;
    if (m.tapCancelled) {
      this.noTap = true;
      // a press that has moved past the slop is no press any more: the tile comes back up, whether it slides, the page scrolls or nobody may set the level
      this.lift();
    }
    if (m.gesture.phase !== 'sliding') return;
    // a slide that nobody may set is only a cancelled tap
    if (!this.view().slidable) return;
    if (before === 'pressed') {
      // the finger stays on the tile wherever it goes, and the page keeps its vertical scroll (touch-action)
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      // the slide arms: one tick, and the slide's ticks count from where it started
      this.felt = m.level ?? 0;
      haptic('selection');
      this.requestUpdate();
    }
    // a level on a grid (a setpoint) is shown and said on the grid: the finger moves between steps, the tile and its owner do not
    const level = m.level === undefined ? undefined : this.bounded(snapLevel(m.level, this.view().slideStep));
    if (level !== undefined && level !== this.dragLevel) {
      this.preview(false);
      if (slideDetent(this.felt, level, this.view().slideStep)) haptic('selection');
      this.felt = level;
      this.dragLevel = level;
      this.emit('level-input', level);
      this.requestUpdate();
    }
  };

  private readonly onUp = (): void => {
    const done = release(this.gesture);
    this.gesture = IDLE;
    this.lift();
    const level = this.dragLevel;
    if (done.change && level !== undefined) {
      this.preview(true);
      this.emit('level-change', level);
      this.holdLevel();
    } else this.dragLevel = undefined;
    this.requestUpdate();
  };

  // The button turns Enter and Space into a click as well, which no press moved (`detail` is 0): a tap, whatever the last press did. A click after a slide is no tap.
  private readonly onClick = (e: Event): void => {
    e.stopPropagation();
    const fromKeyboard = (e as MouseEvent).detail === 0;
    if ((this.noTap && !fromKeyboard) || !this.view().tappable) return;
    this.dispatchEvent(new CustomEvent('tile-tap', {bubbles: true, composed: true}));
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    const v = this.view();
    if (!v.slidable || e.altKey || e.ctrlKey || e.metaKey) return;
    const key = levelByKey(v.level ?? 0, e.key, v.slideStep);
    if (key === null) return;
    // Home and End are the ends a slide may reach; an arrow stays between them
    const next = e.key === 'Home' ? (this.slideMin ?? 0) : e.key === 'End' ? (this.slideMax ?? 1) : this.bounded(key);
    e.preventDefault();
    // the key's level is drawn, and said in the preview, until the owner's arrives, or for a second, as a slide's is
    this.preview(true);
    this.dragLevel = next;
    this.holdLevel();
    this.requestUpdate();
    this.emit('level-input', next);
    this.emit('level-change', next);
  };

  private emit(name: 'level-input' | 'level-change', level: number): void {
    this.dispatchEvent(new CustomEvent<LevelDetail>(name, {bubbles: true, composed: true, detail: {level}}));
  }
}

/** What an arranged page's grid wears while it is being arranged (Home, a dashboard, the Lights tab; spec 40). */
const ARRANGING = 'data-arranging';

/** The tile and the elements that hold it, up through the shadow roots to the document's: where a grid being arranged would be. */
function composedAncestors(el: Element): Element[] {
  const chain: Element[] = [];
  for (let n: Node | null = el; n; n = n.parentNode instanceof ShadowRoot ? n.parentNode.host : n.parentNode)
    if (n instanceof Element) chain.push(n);
  return chain;
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-device-tile': HpDeviceTile;
  }
  interface HTMLElementEventMap {
    'tile-tap': CustomEvent<void>;
    'level-input': CustomEvent<LevelDetail>;
    'level-change': CustomEvent<LevelDetail>;
  }
}

if (!customElements.get('hp-device-tile')) customElements.define('hp-device-tile', HpDeviceTile);
