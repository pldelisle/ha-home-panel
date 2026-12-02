// <hp-device-item>: one device as an item of an arrangeable page (spec 40, the `device:<entity_id>` kind): the tile of its kind, as the device layer draws it in the Devices pane, filling the grid's cell.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `renderKind`, which the Devices pane shares: it reads the one kind its entity is (`readDevices`) and hands the subject's own element that device, so a lock still asks before it unlocks
// and a garage door before it opens, a sheet is the Devices pane's (a tile asks for it), and no tile is restyled here (ADR 0044). A store controller on the device and what its tile reads beside it (ADR 0012), paused while the page is not on screen.
// It draws nothing for a device the house no longer counts (the page's `known` has dropped it by then).
// Must not: read an entity but through the device layer, send a command or draw a sheet (the tiles do, and the pane), or style the tile.
import {LitElement, unsafeCSS, nothing, type PropertyValues} from 'lit';
import {readDevices, type DeviceReads} from '../../devices/reads.ts';
import type {DeviceKind} from '../../providers/entity-kinds.ts';
import {countedDevice, devicesItemIds} from './inputs.ts';
import {renderKind} from './kind-tiles.ts';
import own from './device-item.element.css?inline';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class DeviceItem extends LitElement {
  static override properties = {entity: {}, active: {type: Boolean}};
  /** The entity id of the device, set by the page. */
  declare entity: string;
  /** The page is on screen: a hidden one listens to no entity and keeps what it drew. */
  declare active: boolean;

  // The element's own rules, its `:host`, are in device-item.element.css.
  static override styles = [common, unsafeCSS(forShadow(own))];

  private readonly storeController = new StoreController(this, {ids: store => devicesItemIds(store, this.entity)});
  private kind: DeviceKind | undefined;
  private reads: DeviceReads | undefined;

  constructor() {
    super();
    this.entity = '';
    this.active = false;
    new AppearanceConsumer(this);
  }

  // The pause and the resume sit in willUpdate: a resume asks for an update, and one asked for here is this one.
  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const {hass, config, names} = store;
    this.kind = countedDevice(store, this.entity)?.kind;
    this.reads = hass && this.kind ? readDevices(hass, config, names, [this.kind]) : undefined;
  }

  protected override render() {
    if (!this.kind || !this.reads) return nothing;
    return renderKind(this.kind, [this.entity], this.reads, this.storeController.store.t, true);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-device-item': DeviceItem;
  }
}

if (!customElements.get('hp-device-item')) customElements.define('hp-device-item', DeviceItem);
