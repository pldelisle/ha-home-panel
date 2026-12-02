// <hp-media-tile>: one player on the phone's Media tab and in a room view: the kit's `<hp-device-tile>` (ADR 0044, spec 30 A12) over `mediaTileModel`, with the television's power
// button (<hp-tv-power>, the box's own) or a speaker's play button in the tile's `aside` slot, at the top right, where the kit keeps it above the tile's tap at every size.
// Pattern: humble object (Meszaros) over the model's `MediaTileView`; a tap on the tile asks the shell for its controls' sheet by a `SheetRequestEvent` (ADR 0021), a slide of the
// finger or an arrow key sets a speaker's volume (the level the pod's slider sets: one overlay key, one `volume_set` once the hand rests, `debounce(450)`, ADR 0023), and a tap on
// its control, a sibling of the tile's own tap and never inside it, holds the value it asks for and runs the feature's command (ADR 0023).
// Both controls are the kit's `.btn-tint.round` in the Media wash's hue (round-button.css, spec 43, Controls 10).
// The tile keeps a press on a slotted node out of its slide, a custom element's (<hp-tv-power>) included, so neither control starts one.
// Must not: read an entity or the store's state (the pane hands it `tile`), word a string, style the tile, send a level per step, or open the sheet from its control.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {classMap} from 'lit/directives/class-map.js';
import {K, speakerPlayPause, speakerVolume} from './commands.ts';
import type {MediaControlView, MediaTileView} from './model.ts';
import {CONTROLS_SHEET} from './sheets.ts';
import {mediaTileModel} from './tile-model.ts';
import tileOwn from './media-tile.element.css?inline';
import toneCss from './round-button.css?inline';
import './tv-power.ts'; // defines <hp-tv-power>
import {debounce} from '../../core/timing.ts';
import {CommandRunner} from '../../ui/commands.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import '../../ui/device-tile.ts'; // defines <hp-device-tile>
import type {LevelDetail} from '../../ui/device-tile.ts';
import {SheetRequestEvent} from '../../ui/events.ts';
import {ico} from '../../ui/icons.ts';
import {button, common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

/** How long the tile waits for the slide or the keys to stop before it sends the volume: the pod's own wait. */
const VOLUME_DEBOUNCE_MS = 450;

export class MediaTile extends LitElement {
  static override properties = {
    tile: {attribute: false},
    fill: {type: Boolean, reflect: true},
  };
  /** The player as the pane's model says it, held values included. */
  declare tile: MediaTileView | undefined;
  /** The tile is an item of a dashboard's grid (spec 44): it fills its cell, whatever the cell's shape, where in a list or a room it is a square of its own. */
  declare fill: boolean;

  // The element's own rules, its `:host`, the tile's place and its play button, are in media-tile.element.css.
  static override styles = [common, button, unsafeCSS(forShadow(toneCss)), unsafeCSS(forShadow(tileOwn))];

  // the catalog for the runner's toasts, and no entity: `ids` is empty, so no state change reaches the tile
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly optimistic = new OptimisticController(this);
  private readonly commands = new CommandRunner(this, {
    overlay: this.optimistic,
    t: () => this.storeController.store.t,
  });
  // one wait per tile: the last level of a slide or a burst of keys is the one sent
  private readonly sendVolume = debounce((speaker: {id: string; room: string}, level: number) => {
    this.waiting = undefined;
    void this.commands.run(speakerVolume(speaker, level));
  }, VOLUME_DEBOUNCE_MS);
  /** The speaker whose level waits to be sent; its hold is released if the tile leaves the document first. */
  private waiting: string | undefined;

  constructor() {
    super();
    this.fill = false;
    // `glass` and `compact` come from the shell as host attributes the tile's rules test
    new AppearanceConsumer(this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.sendVolume.cancel();
    if (this.waiting) this.optimistic.release(K.volume(this.waiting));
    this.waiting = undefined;
  }

  protected override render() {
    const tile = this.tile;
    if (!tile) return nothing;
    const model = mediaTileModel(tile);
    return html`<hp-device-tile
      .kind=${model.kind}
      .name=${model.name}
      .state=${model.state}
      .tone=${model.tone ?? 'neutral'}
      .active=${model.active ?? false}
      .object=${model.object}
      .level=${model.level}
      .slide=${model.slide ?? false}
      .slideLabel=${model.slideLabel}
      .hint=${model.hint}
      .washed=${model.washed ?? false}
      acts
      @tile-tap=${this.open}
      @level-input=${this.onInput}
      @level-change=${this.onChange}
    >
      ${this.renderControl(tile.control)}
    </hp-device-tile>`;
  }

  private renderControl(control: MediaControlView) {
    return control.kind === 'power'
      ? html`<hp-tv-power
          slot="aside"
          .tv=${{...control.tv, on: control.on, available: !control.disabled, powerLabel: control.label}}
        ></hp-tv-power>`
      : html`<button
          slot="aside"
          type="button"
          class=${classMap({play: true, 'btn-tint': true, round: true, 'media-tone': true, on: control.playing})}
          aria-label=${control.label}
          ?disabled=${control.disabled}
          @click=${this.onPlay}
        >
          ${ico(control.icon, 20)}
        </button>`;
  }

  // arrow fields, so the template hands the same functions at every render

  // the tile asks for its controls; the shell's sheet host opens them over the tab, which stays (ADR 0021)
  private readonly open = (): void => {
    if (this.tile) this.dispatchEvent(new SheetRequestEvent(CONTROLS_SHEET, {key: this.tile.key}));
  };

  private readonly onPlay = (e: Event): void => {
    e.stopPropagation();
    const control = this.tile?.control;
    if (control?.kind !== 'play') return;
    const play = !control.playing;
    this.optimistic.hold(K.state(control.speaker.id), play ? 'playing' : 'paused');
    void this.commands.run(speakerPlayPause(control.speaker, play));
  };

  // the level shows at once (the hold draws the pane again) and is sent once the hand or the keys stop
  private readonly onInput = (e: CustomEvent<LevelDetail>): void => {
    e.stopPropagation();
    const control = this.tile?.control;
    if (control?.kind !== 'play') return;
    this.optimistic.hold(K.volume(control.speaker.id), e.detail.level);
    this.waiting = control.speaker.id;
  };

  private readonly onChange = (e: CustomEvent<LevelDetail>): void => {
    e.stopPropagation();
    const control = this.tile?.control;
    if (control?.kind !== 'play') return;
    this.optimistic.hold(K.volume(control.speaker.id), e.detail.level);
    this.waiting = control.speaker.id;
    this.sendVolume(control.speaker, e.detail.level);
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-media-tile': MediaTile;
  }
}

if (!customElements.get('hp-media-tile')) customElements.define('hp-media-tile', MediaTile);
