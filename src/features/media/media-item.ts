// <hp-media-item>: one item of the Media dashboard (spec 44): a speaker's card, the television's card or the Scenes row card, as the page grid's cell.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model: the words and flags are `mediaModel`'s and `sceneTiles`', drawn with the kit's tiles and cards (`<hp-media-tile>` over `<hp-device-tile>` for a small one, `<hp-media-card>` and the
// television's `<hp-tv-box>` in a glass card for a larger one, `<hp-row-card>` for the scenes) and spec 43's controls. A store controller on `mediaIds` (ADR 0012), only while the page is on screen. A tap on a speaker's or the television's tile or card
// asks the sheet host for its sheet (ADR 0021), `CONTROLS_SHEET`, which the dashboard's sheets draw (`media-pane.ts`) with the history first and the controls under it; a tile's or a card's quick action (the power or play button, the slide, the keys) stays on
// the tile and is its own element's. A tap on a scene's pill runs the scene and a mode's turns it on or off, as the Home scenes row does.
// Must not: read an entity but through `inputs.ts` and `scenes.ts`, build a command a control builds (the scenes' are the pills'), open a sheet itself (it asks), save a layout, or word a string the model does not.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {registriesOf} from '../../core/registry.ts';
import {CommandRunner} from '../../ui/commands.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetRequestEvent} from '../../ui/events.ts';
import type {Overlay} from '../../ui/overlay-store.ts';
import '../../ui/row-card.ts'; // defines <hp-row-card>
import type {PillTapDetail, RowPill} from '../../ui/row-card.ts';
import {common, glass} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {K, SCENE_RAN_MS, runScene, setMode} from './commands.ts';
import {mediaIds} from './ids.ts';
import {mediaOf} from './inputs.ts';
import './media-card.ts'; // defines <hp-media-card>
import './media-tile.ts'; // defines <hp-media-tile>
import itemOwn from './media-item.element.css?inline';
import {mediaModel, type MediaViewModel} from './model.ts';
import {sceneTiles, type SceneTileView} from './scenes.ts';
import {CONTROLS_SHEET} from './sheets.ts';
import './tv-box.ts'; // defines <hp-tv-box>

/** Which part of Media an element is: a speaker's card, the television's, or the Scenes row. */
export type ItemPart = 'speaker' | 'tv' | 'scenes';

/** How often the Scenes row reads the clock again: a scene's "Last … ago" line counts minutes (the Home row's own rate). */
const REDRAW_MS = 60_000;

export class MediaItem extends LitElement {
  static override properties = {
    which: {},
    sel: {},
    size: {},
    active: {type: Boolean},
  };
  /** Which part of Media this cell is. */
  declare which: ItemPart;
  /** The speaker's entity id; empty for the television and the scenes. */
  declare sel: string;
  /** The cell's size as the grid gave it: a small one is a tile, a larger one a card. */
  declare size: string;
  /** The page is on screen: a hidden one listens to no entity and keeps what it drew. */
  declare active: boolean;

  // The element's own rules, its `:host` and the television's glass card, are in media-item.element.css.
  static override styles = [common, glass, unsafeCSS(forShadow(itemOwn))];

  private readonly storeController = new StoreController(this, {ids: store => mediaIds(store)});
  // reflects the design, the theme and the glass onto the host, which media-item.element.css reads (`:host([design='material'])`)
  private readonly appearance = new AppearanceConsumer(this);
  private readonly optimistic = new OptimisticController(this);
  private readonly overlay: Overlay = (key, current) => this.optimistic.read(key, current);
  private readonly commands = new CommandRunner(this, {
    overlay: this.optimistic,
    t: () => this.storeController.store.t,
  });
  private view: MediaViewModel | undefined;
  private scenes: SceneTileView[] = [];
  private redraw: ReturnType<typeof setInterval> | undefined;

  constructor() {
    super();
    this.which = 'speaker';
    this.sel = '';
    this.size = 'w';
    this.active = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.which === 'scenes') this.redraw = setInterval(() => this.requestUpdate(), REDRAW_MS);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearInterval(this.redraw);
    this.redraw = undefined;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const inputs = mediaOf(store);
    if (!inputs) {
      this.view = undefined;
      this.scenes = [];
      return;
    }
    const {hass, config, t, fmt, names} = store;
    if (this.which === 'scenes') {
      this.scenes = hass
        ? sceneTiles(hass.states, registriesOf(hass), config, this.overlay, {t, fmt, names, now: Date.now()})
        : [];
      return;
    }
    this.view = mediaModel(inputs, {t, names, overlay: this.overlay});
  }

  protected override render() {
    switch (this.which) {
      case 'speaker':
        return this.renderSpeaker();
      case 'tv':
        return this.renderTv();
      case 'scenes':
        return this.renderScenes();
    }
  }

  // a small cell is the player's device tile, the one the room views draw; a larger one is the card
  private get small(): boolean {
    return this.size === 's';
  }

  private renderSpeaker() {
    const speaker = this.view?.speakers.find(candidate => candidate.id === this.sel);
    if (!speaker) return nothing;
    const {t} = this.storeController.store;
    if (this.small) {
      const tile = this.view?.tiles.find(candidate => candidate.key === speaker.id);
      return tile ? html`<hp-media-tile fill .tile=${tile}></hp-media-tile>` : nothing;
    }
    return html`<hp-media-card .speaker=${speaker} .hint=${t('media.history.hint')}></hp-media-card>`;
  }

  private renderTv() {
    const tv = this.view?.tv;
    if (!tv) return nothing;
    if (this.small) {
      const tile = this.view?.tiles.find(candidate => candidate.key === 'tv');
      return tile ? html`<hp-media-tile fill .tile=${tile}></hp-media-tile>` : nothing;
    }
    const {t} = this.storeController.store;
    return html`<section class="tvc hp-glass" aria-label=${tv.name}>
      <button
        type="button"
        class="tap"
        aria-label=${`${tv.name}, ${tv.status}`}
        aria-description=${t('media.history.hint')}
        @click=${this.openTv}
      ></button>
      <hp-tv-box fill .tv=${tv}></hp-tv-box>
    </section>`;
  }

  private renderScenes() {
    if (!this.scenes.length) return nothing;
    const {t} = this.storeController.store;
    const pills: RowPill[] = this.scenes.map(scene => ({
      label: scene.name,
      icon: scene.kind === 'scene' && scene.active ? 'check' : scene.icon,
      ...(scene.kind === 'mode' ? {active: scene.active} : {}),
    }));
    return html`<hp-row-card .heading=${t('media.scenes')} .pills=${pills} @pill-tap=${this.onPill}></hp-row-card>`;
  }

  // arrow fields, so the template hands the same functions at every render

  // the television's card asks for its sheet: the history of when it was on, then the box
  private readonly openTv = (): void => {
    this.dispatchEvent(new SheetRequestEvent(CONTROLS_SHEET, {key: 'tv'}));
  };

  // A scene holds "Done" for its four seconds, a mode the state it asks for, so the pill shows it at once; a failure releases that alone.
  private readonly onPill = (e: CustomEvent<PillTapDetail>): void => {
    e.stopPropagation();
    const scene = this.scenes[e.detail.index];
    if (!scene) return;
    if (scene.kind === 'scene') {
      this.optimistic.hold(K.ran(scene.id), true, SCENE_RAN_MS);
      void this.commands.run(runScene(scene.id, scene.name));
      return;
    }
    const on = !scene.active;
    this.optimistic.hold(K.on(scene.id), on);
    void this.commands.run(setMode(scene.id, on, scene.name));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-media-item': MediaItem;
  }
}

if (!customElements.get('hp-media-item')) customElements.define('hp-media-item', MediaItem);
