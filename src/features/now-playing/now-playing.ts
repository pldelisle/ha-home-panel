// <hp-now-playing>: the Now Playing scene's words: the cover (or a speaker symbol), the title, the artist and the room of the speaker that plays.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `readScene`; a store controller on `sceneIds` only while `active` (ADR 0012),
// and the `hp-empty` report the smart stack sends (ADR 0064: the idle screen picks its scene from what its elements announce); while a paused
// speaker is held, a `DeadlineController` redraws it once at the hold's end.
// Must not: read a setting or StandBy (`active` says both, the shell decides), place itself or drift (the idle screen does), fetch the
// cover (it is Home Assistant's address, used as is), or have a control, a link or a tap handler: the scene shows, and nothing else.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {keyed} from 'lit/directives/keyed.js';
import {sceneIds} from './ids.ts';
import type {NowPlayingViewModel} from './model.ts';
import ownStyles from './now-playing.element.css?inline';
import {readScene} from './reading.ts';
import {DeadlineController} from '../../ui/controllers/deadline.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {EmptyEvent} from '../../ui/events.ts';
import {ico} from '../../ui/icons.ts';
import {common, motion} from '../../ui/styles/index.ts';

export class HpNowPlaying extends LitElement {
  static override properties = {
    active: {type: Boolean},
    broken: {state: true},
  };
  /** The idle screen shows, This screen's switch is on and StandBy is off: the element reads only then. */
  declare active: boolean;
  /** The track whose cover failed to load: the symbol is drawn for it, and a new track tries its own cover. */
  declare private broken: string | null;

  // The element's own rules, the cover and the words, are in now-playing.element.css.
  static override styles = [common, motion, unsafeCSS(ownStyles)];

  private readonly storeController = new StoreController(this, {ids: store => (this.active ? sceneIds(store) : [])});
  private view: NowPlayingViewModel | null = null;
  /** What the element last told its container; undefined until the first draw, which always tells it. */
  private empty: boolean | undefined;

  constructor() {
    super();
    this.active = false;
    this.broken = null;
    // a speaker held after a pause: one update when the hold ends, which finds it gone (the deadline is the model's)
    new DeadlineController(this, () => this.view?.until ?? null);
  }

  protected override willUpdate(): void {
    this.view = this.active ? readScene(this.storeController.store, Date.now()) : null;
  }

  protected override render() {
    const view = this.view;
    if (!view) return nothing;
    const cover = view.picture !== null && this.broken !== view.trackKey;
    // keyed by the track: a new one is a new node, which fades in (the cross-fade); the same track paused or with a new cover address stays
    return keyed(
      view.trackKey,
      html`<div class="npin">
        <div class="npart ${cover ? '' : 'none'}">
          ${cover ? html`<img src=${view.picture ?? ''} alt="" @error=${() => (this.broken = view.trackKey)} />` : ico('spk', 96)}
        </div>
        <div class="npwords">
          <div class="nptitle">${view.title}</div>
          ${view.artist ? html`<div class="npartist">${view.artist}</div>` : nothing}
          <div class="npplace">${view.place}</div>
        </div>
      </div>`,
    );
  }

  // the idle screen picks the scene from this: told once per change, and always at the first draw
  protected override updated(): void {
    const empty = this.view === null;
    if (empty === this.empty) return;
    this.empty = empty;
    this.dispatchEvent(new EmptyEvent(empty));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-now-playing': HpNowPlaying;
  }
}

if (!customElements.get('hp-now-playing')) customElements.define('hp-now-playing', HpNowPlaying);
