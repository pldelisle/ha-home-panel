// <hp-climate-room>: the Climate part of a room view: the room's thermostat as the Climate tab's phone tile (a device tile) draws it.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `climateItemsIn`, the tab's own `climateItems` cut to one area (ADR 0039): the same tile
// (`climateTile`), worded by the same function, in the same grid. A tap asks for the tab's detail sheet on that room (`DETAIL_SHEET`), which the Climate
// pane draws over the screen and stays in the page behind (`over`), so the room view stays. The heater the tile draws is the house's choice, read through `SystemDataController`; the room's anomaly note (spec 37) through `ClimateNotes`, the panel's one cache answering it.
// Must not: draw a sheet, send a command or save a choice (a room view only shows), read an entity itself (`readClimate` does), or import the shell or another feature.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import roomOwn from './climate-room.element.css?inline';
import tilesOwn from './climate-tiles.css?inline';
import {climateTile, tileKey} from './climate-tiles.ts';
import {climateIds} from './ids.ts';
import {readClimate} from './inputs.ts';
import {ClimateNotes} from './notes-loader.ts';
import type {ClimateItem} from './items.ts';
import {climateItemsIn} from './room-items.ts';
import {DETAIL_SHEET} from './sheets.ts';
import type {PanelApi} from '../../core/api.ts';
import {registriesOf} from '../../core/registry.ts';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import {SYSTEM_DATA_KEY} from '../../core/system-data.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {apiContext, statisticsCacheContext} from '../../ui/contexts.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SystemDataController} from '../../ui/controllers/system-data.ts';
import {SheetRequestEvent} from '../../ui/events.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class ClimateRoom extends LitElement {
  static override properties = {
    areaId: {},
  };
  /** The area of the room shown, set by the room view. */
  declare areaId: string;

  // The element's own rules, its `:host`, are in climate-room.element.css; the grid is the tab's.
  static override styles = [common, unsafeCSS(forShadow(tilesOwn)), unsafeCSS(forShadow(roomOwn))];

  private readonly storeController = new StoreController(this, {ids: store => climateIds(store)});
  // `large-text` comes from the shell as a host attribute the grid's rules test
  private readonly appearance = new AppearanceConsumer(this);
  /** The element exists only while its room is shown, so it is always the one on screen (what the system data's host asks). */
  readonly active = true;
  private api: PanelApi | undefined;
  // the api arrives with the connection; the pictures the house chose are read once the element has both
  private readonly apiConsumer = new ContextConsumer(this, {
    context: apiContext,
    subscribe: false,
    callback: api => {
      this.api = api;
    },
  });
  private readonly systemData = new SystemDataController(
    this,
    () => (this.api ? {api: this.api, store: this.storeController.store} : null),
    SYSTEM_DATA_KEY,
  );
  private items: ClimateItem[] = [];
  private cache: StatisticsCache | undefined;
  // the room's anomaly note (spec 37) on its tile, through the panel's one cache, as the Climate page reads it
  private readonly notes: ClimateNotes;

  constructor() {
    super();
    this.areaId = '';
    // the consumer is made before the controller, so the cache is there when the controller's first update asks
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
    this.notes = new ClimateNotes(this, () => {
      const {store} = this.storeController;
      if (!this.cache) throw new Error('ClimateRoom: the cache arrives when the room connects.');
      return {cache: this.cache, store, fmt: store.fmt};
    });
  }

  protected override willUpdate(): void {
    const {store} = this.storeController;
    const {hass} = store;
    if (!hass) return;
    const registries = registriesOf(hass);
    this.items = climateItemsIn(readClimate(hass.states, registries, store.config), this.areaId, registries, {
      t: store.t,
      fmt: store.fmt,
      names: store.names,
      language: store.language,
      notes: this.notes.notes,
    });
  }

  protected override render() {
    if (!this.items.length) return nothing;
    return html`<div class="ctiles2" @tile-tap=${this.onTile}>
      ${repeat(
        this.items,
        ({id}) => id,
        item => climateTile(item, false, this.systemData.parsed.pictures),
      )}
    </div>`;
  }

  // a tile's tap: the tab's detail opens on that room, over the room view
  private readonly onTile = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetRequestEvent(DETAIL_SHEET, {sel: tileKey(e)}));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-climate-room': ClimateRoom;
  }
}

if (!customElements.get('hp-climate-room')) customElements.define('hp-climate-room', ClimateRoom);
