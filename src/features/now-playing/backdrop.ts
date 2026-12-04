// <hp-now-playing-backdrop>: behind the Now Playing scene, the cover blurred, scaled past the edges and darkened, from edge to edge; the flat
// veil when there is no cover or it does not load. A new track cross-fades.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the same `readScene` as `<hp-now-playing>`, with a store controller on
// `sceneIds` only while `active` (ADR 0012). It is its own element because the idle screen's block drifts by a transform, and a fixed child
// of a transformed block is placed by that block: the backdrop sits outside it (spec 47).
// Must not: read a setting or StandBy (`active` says both), fetch the cover (the browser's cache serves the address the words already asked),
// say `hp-empty` (the words do, for both), or have a control or a tap handler.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {keyed} from 'lit/directives/keyed.js';
import ownStyles from './backdrop.element.css?inline';
import {sceneIds} from './ids.ts';
import type {NowPlayingViewModel} from './model.ts';
import {readScene} from './reading.ts';
import {DeadlineController} from '../../ui/controllers/deadline.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {common, motion} from '../../ui/styles/index.ts';

export class HpNowPlayingBackdrop extends LitElement {
  static override properties = {
    active: {type: Boolean},
    broken: {state: true},
  };
  /** The Now Playing scene shows: the element reads only then. */
  declare active: boolean;
  /** The track whose cover failed to load: the veil is drawn for it. */
  declare private broken: string | null;

  // The element's own rules, the blurred cover and the veil, are in backdrop.element.css.
  static override styles = [common, motion, unsafeCSS(ownStyles)];

  private readonly storeController = new StoreController(this, {ids: store => (this.active ? sceneIds(store) : [])});
  private view: NowPlayingViewModel | null = null;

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
    return html`<div class="npback ${cover ? '' : 'none'}">
      ${
        cover
          ? keyed(
              view.trackKey,
              html`<img src=${view.picture ?? ''} alt="" @error=${() => (this.broken = view.trackKey)} />`,
            )
          : nothing
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-now-playing-backdrop': HpNowPlayingBackdrop;
  }
}

if (!customElements.get('hp-now-playing-backdrop'))
  customElements.define('hp-now-playing-backdrop', HpNowPlayingBackdrop);
