// <hp-idle-screen>: what the idle overlay shows: one scene, picked by `idleScene` from what its elements announce (ADR 0064). The clock's
// scene is the clock, with the smart stack's card beside it while the stack has one; the Now Playing scene (spec 47) is the cover and the
// words of the speaker that plays, the brief clock beside them with only the stack's attention cards under it, over the same cover blurred
// from edge to edge; the whole block drifts a little on every tick of the clock.
// Pattern: a humble composition (Meszaros, xUnit Test Patterns) at the composition root, as Home's pane is (ADR 0017): the shell
// imports `features/clock`, `features/stack` and `features/now-playing` and lays them out here; none imports another. The drift is
// `drift`'s and the scene `idleScene`'s, two pure rules. Each element is mounted once, in one place, and the scene moves it by CSS.
// Must not: read an entity or a setting (the shell hands `nowPlaying` down), word anything, decide when the panel is idle (the shell's
// `IdleTimer` does), or stop the tap that wakes it.
import {LitElement, html, unsafeCSS, type PropertyValues} from 'lit';
import {classMap} from 'lit/directives/class-map.js';
import {styleMap} from 'lit/directives/style-map.js';
import {drift} from './drift.ts';
import idleOwn from './idle-screen.element.css?inline';
import {idleScene} from './idle-scene.ts';
import type {IdleState} from './idle-timer.ts';
import {CLOCK_TICK_MS} from '../features/clock/index.ts'; // defines <hp-clock>
import '../features/now-playing/index.ts'; // defines <hp-now-playing> and <hp-now-playing-backdrop>
import '../features/stack/index.ts'; // defines <hp-smart-stack>
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {TickController} from '../ui/controllers/tick.ts';
import type {EmptyEvent} from '../ui/events.ts';
import {common, motion} from '../ui/styles/index.ts';

export class IdleScreen extends LitElement {
  static override properties = {
    state: {},
    nowPlaying: {type: Boolean},
    stackShown: {state: true},
    playingShown: {state: true},
  };
  /** The idle timer's state: the clock shows while `idle` and while `waking`, when the overlay fades out. */
  declare state: IdleState;
  /** This screen's "Now Playing on the idle clock" is on: the shell reads the setting and hands it down. */
  declare nowPlaying: boolean;
  /** The stack has a card: the clock and the card sit side by side. */
  declare private stackShown: boolean;
  /** The Now Playing element has a speaker to show. */
  declare private playingShown: boolean;

  // The element's own rules, the drifting block, the side-by-side layout and the Now Playing scene's, are in idle-screen.element.css.
  static override styles = [common, motion, unsafeCSS(idleOwn)];

  // StandBy, from the Appearance: under it the clock's scene always wins
  private readonly appearance = new AppearanceConsumer(this);
  // when the clock last started to show, and this showing's seed: the drift's tick is the clock ticks since then
  private since = 0;
  private seed = 0;

  constructor() {
    super();
    this.state = 'active';
    this.nowPlaying = false;
    this.stackShown = false;
    this.playingShown = false;
    // the drift moves on the clock's tick; the clock redraws itself on its own
    new TickController(this, CLOCK_TICK_MS, () => this.state === 'idle');
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('state') && this.state === 'idle') {
      this.since = Date.now();
      this.seed = Math.floor(Math.random() * 2 ** 32);
    }
  }

  protected override render() {
    const shows = this.state !== 'active';
    const standby = this.appearance.value?.standby === true;
    const np = idleScene({standby, playing: this.playingShown}) === 'now-playing';
    const {x, y} = drift(Math.floor((Date.now() - this.since) / CLOCK_TICK_MS), this.seed);
    // the backdrop is a sibling before the drifting block, never inside it: a fixed child of a transformed block is placed by the block
    return html`<hp-now-playing-backdrop .active=${shows && np}></hp-now-playing-backdrop>
      <div
        class=${classMap({iwrap: true, 'idle-dark': np})}
        id="iwrap"
        style=${styleMap(shows ? {transform: `translate(${x}px,${y}px)`} : {})}
      >
        <div id="iss" class=${classMap({ss: this.stackShown && !np, np, npstk: np && this.stackShown})}>
          <div class="npm" id="inp" ?hidden=${!np} @hp-empty=${this.onPlayingEmpty}>
            <hp-now-playing .active=${shows && !standby && this.nowPlaying}></hp-now-playing>
          </div>
          <div class="ssc" id="iclk">
            <hp-clock .active=${shows} .beside=${this.stackShown && !np} .brief=${np}></hp-clock>
          </div>
          <div class="ssk" id="istk" ?hidden=${!this.stackShown} @hp-empty=${this.onStackEmpty}>
            <hp-smart-stack .mode=${'idle'} .only=${np ? 'attention' : undefined}></hp-smart-stack>
          </div>
        </div>
      </div>`;
  }

  // the stack says when it has a card; the event stops here, the layout is this screen's
  private readonly onStackEmpty = (e: EmptyEvent): void => {
    e.stopPropagation();
    this.stackShown = !e.detail.empty;
  };

  // the Now Playing element says when a speaker plays; the scene is picked from it
  private readonly onPlayingEmpty = (e: EmptyEvent): void => {
    e.stopPropagation();
    this.playingShown = !e.detail.empty;
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-idle-screen': IdleScreen;
  }
}

if (!customElements.get('hp-idle-screen')) customElements.define('hp-idle-screen', IdleScreen);
