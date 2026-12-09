// <hp-media-card>: one speaker's card on the Media dashboard (spec 44): its artwork as a disc, the room and the track, the transport (previous, play or pause, next) and the volume, on the kit's glass.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model's `SpeakerView`, composing <hp-volume-control> for the slider with its − and +; a tap on the card asks the sheet host for the speaker's sheet (`SheetRequestEvent`, ADR 0021), which
// leads with its history and then holds its controls; a tap on a control, a sibling of the card's own tap and never inside it, holds the value it asks for in the overlay store and runs the feature's command (ADR 0023).
// It is a size container and gives up what does not fit as it shrinks: the skip keys under 420 px of width or 200 px of height, the volume under 120 px of height, the track's lines one by one; a tall one (an `l`) stacks the disc over the text and the keys.
// The disc turns while the speaker plays, and not under Reduce Motion. Play is the kit's `.btn-tint.round` in the Media wash's hue (round-button.css); Material keeps its own icon button.
// Must not: read an entity or the store's state (the item hands it `speaker`), word a string, send a level (the volume control does), or open the sheet from a control.
import {LitElement, html, nothing, svg, unsafeCSS} from 'lit';
import {classMap} from 'lit/directives/class-map.js';
import {K, speakerPlayPause, speakerSkip} from './commands.ts';
import type {SpeakerView} from './model.ts';
import cardOwn from './media-card.element.css?inline';
import toneCss from './round-button.css?inline';
import {CONTROLS_SHEET} from './sheets.ts';
import './volume-control.ts'; // defines <hp-volume-control>
import {CommandRunner} from '../../ui/commands.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetRequestEvent} from '../../ui/events.ts';
import {ico} from '../../ui/icons.ts';
import {button, common, glass} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

// the skip keys' glyphs: a triangle against a bar, which the icon set has no word for
const skipIcon = (direction: 'previous' | 'next') =>
  html`<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true">
    ${
      direction === 'previous'
        ? svg`<path d="M6 5.5h2.5v13H6zM19 5.7v12.6a.7.7 0 0 1-1.1.6l-8.7-6.3a.7.7 0 0 1 0-1.1l8.7-6.3a.7.7 0 0 1 1.1.5z"/>`
        : svg`<path d="M15.5 5.5H18v13h-2.5zM5 5.7v12.6a.7.7 0 0 0 1.1.6l8.7-6.3a.7.7 0 0 0 0-1.1L6.1 5.1A.7.7 0 0 0 5 5.7z"/>`
    }
  </svg>`;

export class MediaCard extends LitElement {
  static override properties = {
    speaker: {attribute: false},
    hint: {},
  };
  /** The speaker as the model says it, held values included. */
  declare speaker: SpeakerView | undefined;
  /** What a tap does, said after the card's name ("Opens the history"). */
  declare hint: string | undefined;

  // The host is a size container (media-card.element.css); the grid gives it its height.
  static override styles = [common, glass, button, unsafeCSS(forShadow(toneCss)), unsafeCSS(forShadow(cardOwn))];

  // the catalog for the runner's toasts, and no entity: `ids` is empty, so no state change reaches the card
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly optimistic = new OptimisticController(this);
  private readonly commands = new CommandRunner(this, {
    overlay: this.optimistic,
    t: () => this.storeController.store.t,
  });

  constructor() {
    super();
    // data-theme, design, compact and glass come from the shell as host attributes the rules test
    new AppearanceConsumer(this);
  }

  protected override render() {
    const speaker = this.speaker;
    if (!speaker) return nothing;
    const {playPause, skip} = speaker;
    // the track and its artist, or the speaker's state and why nothing plays
    const title = speaker.title ?? speaker.stateLabel;
    return html`<section
      class=${classMap({mc: true, 'hp-glass': true, on: speaker.playing})}
      aria-label=${speaker.room}
    >
      <button
        type="button"
        class="tap"
        aria-label=${`${speaker.room}, ${speaker.stateLabel}`}
        aria-description=${this.hint ?? nothing}
        @click=${this.open}
      ></button>
      <span class=${classMap({disc: true, art: !!speaker.picture})} aria-hidden="true"
        >${speaker.picture ? html`<img src=${speaker.picture} alt="" loading="lazy" />` : ico(speaker.icon, 34)}</span
      >
      <div class="txt">
        <span class="room">${speaker.room}</span>
        <b class="title" translate=${speaker.title ? 'no' : nothing}>${title}</b>
        ${speaker.title ? html`<span class="sub" translate="no">${speaker.subLine}</span>` : nothing}
      </div>
      <div class="transport">
        ${
          skip.previous
            ? html`<button
                type="button"
                class="skip btn-clear round"
                aria-label=${skip.previousLabel}
                @click=${this.onPrevious}
              >
                ${skipIcon('previous')}
              </button>`
            : nothing
        }
        <button
          type="button"
          class=${classMap({play: true, 'btn-tint': true, round: true, 'media-tone': true, on: speaker.playing})}
          aria-label=${playPause.label}
          ?disabled=${!playPause.enabled}
          @click=${this.onPlay}
        >
          ${ico(playPause.icon, 26)}
        </button>
        ${
          skip.next
            ? html`<button
                type="button"
                class="skip btn-clear round"
                aria-label=${skip.nextLabel}
                @click=${this.onNext}
              >
                ${skipIcon('next')}
              </button>`
            : nothing
        }
      </div>
      ${
        speaker.volume
          ? html`<div class="volwrap">
              <hp-volume-control .speaker=${speaker} .volume=${speaker.volume}></hp-volume-control>
            </div>`
          : nothing
      }
    </section>`;
  }

  // arrow fields, so the template hands the same functions at every render

  // the card asks for its sheet, history first; the shell's sheet host opens it over the page, which stays (ADR 0021)
  private readonly open = (): void => {
    if (this.speaker) this.dispatchEvent(new SheetRequestEvent(CONTROLS_SHEET, {key: this.speaker.id}));
  };

  private readonly onPlay = (): void => {
    if (!this.speaker) return;
    const play = !this.speaker.playing;
    this.optimistic.hold(K.state(this.speaker.id), play ? 'playing' : 'paused');
    void this.commands.run(speakerPlayPause(this.speaker, play));
  };

  private readonly onPrevious = (): void => {
    if (this.speaker) void this.commands.run(speakerSkip(this.speaker, 'previous'));
  };

  private readonly onNext = (): void => {
    if (this.speaker) void this.commands.run(speakerSkip(this.speaker, 'next'));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-media-card': MediaCard;
  }
}

if (!customElements.get('hp-media-card')) customElements.define('hp-media-card', MediaCard);
