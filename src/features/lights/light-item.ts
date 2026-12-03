// <hp-light-item>: one tile of the Lights page as an item of an arrangeable page (spec 40, the `light:<key>` kind): the room's lights as `<hp-light-tile>` draws them, filling the grid's cell. The bulb switches the room, a slide dims it
// and a tap on the tile asks for the room's sheet, which the Lights pane draws over the screen (`overSheets`), as on the Lights page and in a room view.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `houseLightTiles` and `tileView`, the Lights model's own functions, switched through the same `LightsCommands` the pane and a room view use (ADR 0023): the tiles are the house's, read once for
// every item (`houseLightTiles`, the library's own read, with the links of the config, and those saved in the system data where the page hands it: `systemData`, a dashboard's), since a linked pair acts as one room whichever rooms its tiles sit in. A store controller on the tile's own ids and its partner's (`lightItemIds`, ADR 0012), only while the page is on screen.
// It draws nothing for a tile the house no longer has (the page's `known` has dropped it by then).
// A lamp (`unitId`: one button of a room that has more than one) is the same tile with its own view (`lampView`): its bulb toggles the button, a slide dims its lights (`lampTile`), and a tap opens its history sheet (`lights.history`).
// Must not: read an entity but through `inputs.ts`, read or write the system data itself (the page hands what it read; the Lights pane writes it), call the API but through its commands, draw a sheet, or hold a string the household reads.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {houseLightTiles, lightItemIds, lightTileOf} from './inputs.ts';
import {lampOf, lampTile, lampView} from './lamp.ts';
import {LightsCommands, lightServices} from './lights-commands.ts';
import {tileView, type TileView} from './model.ts';
import {HISTORY_SHEET} from './sheets.ts';
import type {AreaLevelEvent, AreaToggleEvent} from './light-tile.ts';
import './light-tile.ts'; // defines <hp-light-tile>
import own from './light-item.element.css?inline';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import type {PanelSystemData} from '../../core/ha.ts';
import type {LightTile} from './inputs.ts';
import type {LightTypes} from './light-type.ts';

export class LightItem extends LitElement {
  static override properties = {
    tileKey: {},
    unitId: {},
    active: {type: Boolean},
    systemData: {attribute: false},
    lightTypes: {attribute: false},
  };
  /** The key of the Lights tile (an area's, or a split area's group), set by the page; a lamp's is its room's. */
  declare tileKey: string;
  /** The entity id of the button this item is the lamp of, or empty for the room's own tile. */
  declare unitId: string;
  /** The page is on screen: a hidden one listens to no entity and keeps what it drew. */
  declare active: boolean;
  /** The house's system data as the page has read it: the links saved in it make a pair act as one room. A page that has read none gives none. */
  declare systemData: PanelSystemData | null | undefined;
  /** The type an admin chose for each tile, by its key, as the page has read it: what the tile is drawn as. */
  declare lightTypes: LightTypes | undefined;

  // The element's own rules, its `:host` and the tile's fill, are in light-item.element.css.
  static override styles = [common, unsafeCSS(forShadow(own))];

  private readonly storeController = new StoreController(this, {
    ids: store => lightItemIds(store, this.tileKey, this.systemData),
  });
  private readonly appearance = new AppearanceConsumer(this);
  private readonly commands = new LightsCommands(this, () => this.storeController.store.t);
  private tiles: readonly LightTile[] = [];
  private view: TileView | undefined;
  private tile: LightTile | undefined;

  constructor() {
    super();
    this.tileKey = '';
    this.unitId = '';
    this.active = false;
    this.systemData = undefined;
    this.lightTypes = undefined;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const compact = this.appearance.value?.compact === true;
    this.tiles = houseLightTiles(store, this.systemData);
    const tile = (this.tile = lightTileOf(store, this.tileKey, this.systemData));
    const states = store.hass?.states;
    const lamp = tile && states && this.unitId ? lampOf([tile], this.unitId, states)?.lamp : undefined;
    // a tile of a pair is drawn alone: the item is one tile of the page (the bulb still switches both, as the pair is one room)
    if (tile && lamp && states) this.view = lampView(tile, lamp, states, store.t);
    else if (tile && !this.unitId)
      this.view = {
        ...tileView(tile, this.tiles, {t: store.t, compact, types: this.lightTypes}),
        pair: null,
        pairTint: '',
      };
    else this.view = undefined;
  }

  protected override render() {
    if (!this.view) return nothing;
    return html`<hp-light-tile
      .tile=${this.view}
      .sheet=${this.unitId ? {id: HISTORY_SHEET, detail: {unit: this.unitId}} : undefined}
      @area-toggle=${this.onToggle}
      @area-level=${this.onLevel}
    ></hp-light-tile>`;
  }

  // the bulb: the same switch the pane sends, over the tiles of the whole house, since a linked pair may cross rooms
  private readonly onToggle = (e: AreaToggleEvent): void => {
    e.stopPropagation();
    if (this.unitId) void this.commands.toggleLamp(this.unitId);
    else void this.commands.toggleArea(this.tiles, e.detail.key);
  };

  // a slide on the tile: the same dimming the pane sends, for the same reason
  private readonly onLevel = (e: AreaLevelEvent): void => {
    e.stopPropagation();
    const {hass} = this.storeController.store;
    const services = lightServices(hass?.services);
    const lamp = this.tile && hass && this.unitId ? lampOf([this.tile], this.unitId, hass.states) : undefined;
    if (lamp && hass)
      void this.commands.dimLamp(lampTile(lamp.tile, lamp.lamp, hass.states), e.detail.percent, services);
    else void this.commands.dim(this.tiles, e.detail.key, e.detail.percent, services);
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-light-item': LightItem;
  }
}

if (!customElements.get('hp-light-item')) customElements.define('hp-light-item', LightItem);
