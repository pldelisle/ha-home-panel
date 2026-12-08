// <hp-scene-tiles>: the Home tab's scenes row, one tile per scene and per mode, which the Home pane composes (#268).
// Pattern: humble object (Meszaros) over `sceneTiles`, run in `willUpdate` with the panel's held values (ADR 0023); a tap holds what
// it asks for and runs `runScene` or `setMode` through its `CommandRunner`; the row says `hp-empty` when it has nothing to show.
// A store controller on `mediaIds` (ADR 0012), and a redraw each minute while connected, so a "Last 5 min ago" line keeps time. It reads the recorder, through the panel's cache (`SceneLooks`, ADR 0028), for each scene's look: a dot per light, as the light was when the scene last ran (spec 51); it sends nothing new.
// Given `scene`, it is the tile of that one scene and nothing else (an item of an arrangeable page, spec 40: a square cell, the icon over the name), and it does not say `hp-empty`. Given `area`, it is the row of the scenes of that room (spec 44).
// Must not: read an entity itself (`sceneTiles` does), hold a string the household reads, or tell its container more than `hp-empty`.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {classMap} from 'lit/directives/class-map.js';
import {ifDefined} from 'lit/directives/if-defined.js';
import {repeat} from 'lit/directives/repeat.js';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import type {Overlay} from '../../ui/overlay-store.ts';
import {K, SCENE_RAN_MS, runScene, setMode} from './commands.ts';
import {mediaIds} from './ids.ts';
import {sceneLights} from './scene-look.ts';
import {SceneLooks} from './scene-look-loader.ts';
import {sceneTiles, type SceneTileView} from './scenes.ts';
import tilesOwn from './scene-tiles.element.css?inline';
import {areaOf, registriesOf} from '../../core/registry.ts';
import {CommandRunner} from '../../ui/commands.ts';
import {statisticsCacheContext} from '../../ui/contexts.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {EmptyEvent} from '../../ui/events.ts';
import {ico} from '../../ui/icons.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

/** How often the row reads the clock again: its "Last … ago" lines count minutes. */
const REDRAW_MS = 60_000;

export class SceneTiles extends LitElement {
  static override properties = {scene: {}, area: {}};
  /** The entity id of the one scene to draw, as an item of a page; empty for the whole row. */
  declare scene: string;
  /** The area whose scenes the row runs, as a room's Scenes row (spec 44); empty for every scene and mode of the house. */
  declare area: string;

  // The element's own rules, its `:host` and what only its tree has, are in scene-tiles.element.css.
  static override styles = [common, unsafeCSS(forShadow(tilesOwn))];

  private readonly storeController = new StoreController(this, {ids: store => mediaIds(store)});
  private readonly optimistic = new OptimisticController(this);
  private readonly overlay: Overlay = (key, current) => this.optimistic.read(key, current);
  private readonly commands = new CommandRunner(this, {
    overlay: this.optimistic,
    t: () => this.storeController.store.t,
  });
  private cache: StatisticsCache | undefined;
  private readonly looks: SceneLooks;
  private tiles: SceneTileView[] = [];
  /** What the row last told its container; undefined until the first draw, which always tells it. */
  private empty: boolean | undefined;
  private redraw: ReturnType<typeof setInterval> | undefined;

  constructor() {
    super();
    this.scene = '';
    this.area = '';
    // `compact` and `glass` come from the shell as host attributes the tiles' rules test
    new AppearanceConsumer(this);
    // the panel's one cache is the shell's (ADR 0028); the consumer is made before the controller, so the cache is there when the controller's first update asks
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
    this.looks = new SceneLooks(this, () => {
      const {hass, generation} = this.storeController.store;
      if (!hass) return null;
      const scenes = this.tiles
        .filter(tile => tile.kind === 'scene')
        .map(tile => ({
          id: tile.id,
          at: Date.parse(hass.states[tile.id]?.state),
          lights: sceneLights(hass.states, tile.id),
        }))
        .filter(ask => !isNaN(ask.at));
      return {cache: this.cache, store: {generation}, scenes};
    });
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.redraw = setInterval(() => this.requestUpdate(), REDRAW_MS);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearInterval(this.redraw);
  }

  protected override willUpdate(): void {
    // the stylesheet tells the one tile of a page from the row by this attribute, which an empty `scene` must not set
    this.toggleAttribute('single', this.scene !== '');
    const {hass, config, t, fmt, names} = this.storeController.store;
    if (!hass) return;
    const tiles = sceneTiles(hass.states, registriesOf(hass), config, this.overlay, {
      t,
      fmt,
      names,
      now: Date.now(),
      looks: this.looks.looks(),
    });
    const registries = registriesOf(hass);
    this.tiles = this.scene
      ? tiles.filter(tile => tile.kind === 'scene' && tile.id === this.scene)
      : this.area
        ? tiles.filter(tile => tile.kind === 'scene' && areaOf(tile.id, registries) === this.area)
        : tiles;
  }

  protected override render() {
    return repeat(
      this.tiles,
      tile => tile.id,
      tile =>
        html`<button
          type="button"
          class=${classMap({scenetile: true, [tile.kind]: true, active: tile.active, last: tile.last})}
          data-id=${tile.id}
          aria-pressed=${ifDefined(tile.pressed)}
          ?disabled=${tile.disabled}
          @click=${this.onTap}
        >
          <span class="pic">${ico(tile.icon, 22)}</span><b>${tile.name}</b><small>${tile.subLine}</small>${
            tile.swatches.length
              ? html`<span class="look" aria-hidden="true"
                  >${tile.swatches.map(
                    s => html`<i class=${s.on ? 'on' : 'off'} style="--sw:${s.color};--lv:${s.level}"></i>`,
                  )}</span
                >`
              : nothing
          }
        </button>`,
    );
  }

  // the container hides the row while it has nothing, as the legacy panel hid it; told once per change
  protected override updated(): void {
    const empty = this.tiles.length === 0;
    if (this.scene || this.area) return;
    if (empty === this.empty) return;
    this.empty = empty;
    this.dispatchEvent(new EmptyEvent(empty));
  }

  // A scene holds "Done" for its four seconds, a mode the state it asks for, so the tile shows it at once; a failure releases that alone.
  private readonly onTap = (e: Event): void => {
    const tile = this.tiles.find(tile => tile.id === (e.currentTarget as HTMLElement).dataset.id);
    if (!tile) return;
    if (tile.kind === 'scene') {
      this.optimistic.hold(K.ran(tile.id), true, SCENE_RAN_MS);
      void this.commands.run(runScene(tile.id, tile.name));
      return;
    }
    const on = !tile.active;
    this.optimistic.hold(K.on(tile.id), on);
    void this.commands.run(setMode(tile.id, on, tile.name));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-scene-tiles': SceneTiles;
  }
}

if (!customElements.get('hp-scene-tiles')) customElements.define('hp-scene-tiles', SceneTiles);
