// <hp-speaker-pod>: one speaker in the Media pane: the cover or the speaker icon, the room and the track, the volume control, play.
// Pattern: humble object (Meszaros) over the model's `SpeakerView`, composing <hp-volume-control> for the slider with its − and + (a
// continuous value is a slider: Apple's HIG, Sliders); a tap on play holds the value it asks for in the panel's overlay store and runs
// the feature's command (ADR 0023), which names the room the card shows. Play is the kit's `.btn-tint.round` in the Media wash's hue (round-button.css, spec 43, Controls 10).
// Must not: read an entity or the store's state (the pane hands it `speaker`), word a string, or send a level (the volume control does).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {classMap} from 'lit/directives/class-map.js';
import {K, speakerPlayPause} from './commands.ts';
import type {SpeakerView} from './model.ts';
import toneCss from './round-button.css?inline';
import podOwn from './speaker-pod.element.css?inline';
import './volume-control.ts'; // defines <hp-volume-control>
import {CommandRunner} from '../../ui/commands.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {ico} from '../../ui/icons.ts';
import {button, common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class SpeakerPod extends LitElement {
  static override properties = {
    speaker: {attribute: false},
  };
  /** The speaker as the pane's model says it, held values included. */
  declare speaker: SpeakerView | undefined;

  // The element's own rules, its `:host` and what only its tree has, are in speaker-pod.element.css.
  static override styles = [common, button, unsafeCSS(forShadow(toneCss)), unsafeCSS(forShadow(podOwn))];

  // the catalog for the runner's toasts, and no entity: `ids` is empty, so no state change reaches the pod
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly optimistic = new OptimisticController(this);
  private readonly commands = new CommandRunner(this, {
    overlay: this.optimistic,
    t: () => this.storeController.store.t,
  });

  constructor() {
    super();
    // `glass` comes from the shell as a host attribute the pod's rules test
    new AppearanceConsumer(this);
  }

  protected override render() {
    const speaker = this.speaker;
    if (!speaker) return nothing;
    const {volume, playPause} = speaker;
    return html`<div class=${classMap({player: true, on: speaker.playing})}>
      <span class="pic"
        >${speaker.picture ? html`<img src=${speaker.picture} alt="" loading="lazy" />` : ico(speaker.icon, 34)}</span
      >
      <div class="tx">
        <h3>${speaker.room}</h3>
        ${speaker.title ? html`<div class="tr" translate="no">${speaker.title}</div>` : nothing}
        <div class="sb" translate="no">${speaker.subLine}</div>
      </div>
      <hp-volume-control .speaker=${speaker} .volume=${volume}></hp-volume-control>
      <button
        type="button"
        class=${classMap({play: true, 'btn-tint': true, round: true, 'media-tone': true, on: speaker.playing})}
        aria-label=${playPause.label}
        ?disabled=${!playPause.enabled}
        @click=${this.onPlay}
      >
        ${ico(playPause.icon, 26)}
      </button>
    </div>`;
  }

  private readonly onPlay = (): void => {
    if (!this.speaker) return;
    const play = !this.speaker.playing;
    this.optimistic.hold(K.state(this.speaker.id), play ? 'playing' : 'paused');
    void this.commands.run(speakerPlayPause(this.speaker, play));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-speaker-pod': SpeakerPod;
  }
}

if (!customElements.get('hp-speaker-pod')) customElements.define('hp-speaker-pod', SpeakerPod);
