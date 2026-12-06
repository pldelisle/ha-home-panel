// <hp-network-item>: one item of the Network dashboard (spec 44): a Wi-Fi network's tile or an access point's tile, as the page grid's cell.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model: the words and tones are `networkModel`'s, drawn with the kit's `<hp-stat-tile>`. A store controller on `wifiIds` (ADR 0012), only while the page is on screen.
// A tile opens nothing yet (the Wi-Fi history's and the access point's sheets come with their tickets), so it is the kit's `still` tile, a `<div>` and not a button: no Tab stop, no pointer, read as its text.
// Must not: read an entity but through `inputs.ts` (`networkOf`), send a command, open a sheet, or word a string the model does not.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import '../../ui/stat-tile.ts'; // defines <hp-stat-tile>
import {forShadow} from '../../ui/styles/host.ts';
import {common} from '../../ui/styles/index.ts';
import {wifiIds} from './ids.ts';
import {networkOf} from './inputs.ts';
import {networkModel, type NetworkViewModel} from './model.ts';
import itemOwn from './network-item.element.css?inline';

/** Which part of Network an element is: a Wi-Fi network's tile or an access point's. */
export type ItemPart = 'wifi' | 'ap';

export class NetworkItemElement extends LitElement {
  static override properties = {
    which: {},
    sel: {},
    active: {type: Boolean},
  };
  /** Which part of Network this cell is. */
  declare which: ItemPart;
  /** The Wi-Fi network's entity id, or the access point's device id. */
  declare sel: string;
  /** The page is on screen: a hidden one listens to no entity and keeps what it drew. */
  declare active: boolean;

  // The element's own rules, its `:host` and the tile that fills the cell, are in network-item.element.css.
  static override styles = [common, unsafeCSS(forShadow(itemOwn))];

  private readonly storeController = new StoreController(this, {ids: store => wifiIds(store)});
  // reflects the design, the theme and the glass onto the host, which the kit's tile reads
  private readonly appearance = new AppearanceConsumer(this);
  private view: NetworkViewModel | undefined;

  constructor() {
    super();
    this.which = 'wifi';
    this.sel = '';
    this.active = false;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const inputs = networkOf(store);
    this.view = inputs
      ? networkModel(inputs, {t: store.t, fmt: store.fmt, now: Date.now(), isAdmin: store.isAdmin})
      : undefined;
  }

  protected override render() {
    const tiles = this.which === 'wifi' ? this.view?.wifi?.networks : this.view?.wifi?.accessPoints;
    const tile = tiles?.find(candidate => candidate.id === this.sel);
    if (!tile) return nothing;
    return html`<hp-stat-tile
      .icon=${this.which === 'wifi' ? 'wifi' : 'ap'}
      .size=${22}
      .label=${tile.name}
      .sub=${tile.sub}
      .value=${tile.value}
      .unit=${tile.unit}
      .tone=${tile.tone === 'bad' ? 'bad' : ''}
      .color=${'var(--m-teal)'}
      still
    ></hp-stat-tile>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-network-item': NetworkItemElement;
  }
}

if (!customElements.get('hp-network-item')) customElements.define('hp-network-item', NetworkItemElement);
