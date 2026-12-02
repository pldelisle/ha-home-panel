// <hp-light-item>: one tile of the Lights page as an item of an arrangeable page (spec 40, the `light:<key>` kind): the room's lights as `<hp-light-tile>` draws them, filling the grid's cell. The bulb switches the room, a slide dims it
// and a tap on the tile asks for the room's sheet, which the Lights pane draws over the screen (`overSheets`), as on the Lights page and in a room view.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `houseLightTiles` and `tileView`, the Lights model's own functions, switched through the same `LightsCommands` the pane and a room view use (ADR 0023): the tiles are the house's, read once for
// every item (`houseLightTiles`, the library's own read, with the links of the config), since a linked pair acts as one room whichever rooms its tiles sit in. A store controller on the tile's own ids and its partner's (`lightItemIds`, ADR 0012), only while the page is on screen.
// It draws nothing for a tile the house no longer has (the page's `known` has dropped it by then).
// Must not: read an entity but through `inputs.ts`, read the system data (the pane's),  call the API but through its commands, draw a sheet, or hold a string the household reads.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {houseLightTiles, lightItemIds, lightTileOf} from './inputs.ts';
import {LightsCommands, lightServices} from './lights-commands.ts';
import {tileView, type TileView} from './model.ts';
import type {AreaLevelEvent, AreaToggleEvent} from './light-tile.ts';
import './light-tile.ts'; // defines <hp-light-tile>
import own from './light-item.element.css?inline';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import type {LightTile} from './inputs.ts';

export class LightItem extends LitElement {
  static override properties = {tileKey: {}, active: {type: Boolean}};
  /** The key of the Lights tile (an area's, or a split area's group), set by the page. */
  declare tileKey: string;
  /** The page is on screen: a hidden one listens to no entity and keeps what it drew. */
  declare active: boolean;

  // The element's own rules, its `:host` and the tile's fill, are in light-item.element.css.
  static override styles = [common, unsafeCSS(forShadow(own))];

  private readonly storeController = new StoreController(this, {
    ids: store => lightItemIds(store, this.tileKey),
  });
  private readonly appearance = new AppearanceConsumer(this);
  private readonly commands = new LightsCommands(this, () => this.storeController.store.t);
  private tiles: readonly LightTile[] = [];
  private view: TileView | undefined;

  constructor() {
    super();
    this.tileKey = '';
    this.active = false;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const compact = this.appearance.value?.compact === true;
    this.tiles = houseLightTiles(store);
    const tile = lightTileOf(store, this.tileKey);
    // a tile of a pair is drawn alone: the pair's block is the Lights page's, and the item is one of its tiles (the bulb still switches both, as the pair is one room)
    this.view = tile ? {...tileView(tile, this.tiles, {t: store.t, compact}), pair: null, pairTint: ''} : undefined;
  }

  protected override render() {
    if (!this.view) return nothing;
    return html`<hp-light-tile
      .tile=${this.view}
      @area-toggle=${this.onToggle}
      @area-level=${this.onLevel}
    ></hp-light-tile>`;
  }

  // the bulb: the same switch the pane sends, over the tiles of the whole house, since a linked pair may cross rooms
  private readonly onToggle = (e: AreaToggleEvent): void => {
    e.stopPropagation();
    void this.commands.toggleArea(this.tiles, e.detail.key);
  };

  // a slide on the tile: the same dimming the pane sends, for the same reason
  private readonly onLevel = (e: AreaLevelEvent): void => {
    e.stopPropagation();
    const services = lightServices(this.storeController.store.hass?.services);
    void this.commands.dim(this.tiles, e.detail.key, e.detail.percent, services);
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-light-item': LightItem;
  }
}

if (!customElements.get('hp-light-item')) customElements.define('hp-light-item', LightItem);
