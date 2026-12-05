// <hp-now-playing-backdrop>: behind the Now Playing scene, the cover blurred, scaled past the edges and darkened, from edge to edge; the flat
// veil when there is no cover or it does not load. A new track cross-fades.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the same `SceneController` as `<hp-now-playing>` (the store on `sceneIds`
// only while `active`, ADR 0012, and the hold's deadline). It is its own element because the idle screen's block drifts by a transform, and a fixed child
// of a transformed block is placed by that block: the backdrop sits outside it (spec 47).
// Must not: read a setting or StandBy (`active` says both), fetch the cover (the browser's cache serves the address the words already asked),
// say `hp-empty` (the words do, for both), or have a control or a tap handler.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {keyed} from 'lit/directives/keyed.js';
import ownStyles from './backdrop.element.css?inline';
import {SceneController} from './scene-controller.ts';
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

  // the store on the media players while active, the read at each update and the hold's one redraw, shared with the other element of the scene
  private readonly scene = new SceneController(this);

  constructor() {
    super();
    this.active = false;
    this.broken = null;
  }

  protected override render() {
    const view = this.scene.view;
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
