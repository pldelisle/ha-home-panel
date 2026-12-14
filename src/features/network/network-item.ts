// <hp-network-item>: one item of the Network dashboard (spec 44): an area's health tile, a Wi-Fi network's tile or an access point's tile, as the page grid's cell.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model: the words and tones are `networkModel`'s, drawn with the kit's `<hp-stat-tile>`. A store controller on the ids of what it shows, `wifiIds` or `healthTileIds` (ADR 0012), only while the page is on screen.
// A health tile is the area's name over its state's word in the state's colour (the attention pill's tokens), the top issue's line under it, and the area and the state for a screen reader.
// Under its words a health tile draws the area's last 24 hours (`<hp-health-strip>`, Network 14): the one loader of the panel's store (`historyFor`) reads the four scope sensors' history through the statistics cache once for the four tiles, while the page is on screen, and again when
// a scope's state changes (ids.ts's `healthTileIds` already wakes the tile); a tile with no strip (not read yet, or the read failed) draws none.
// An online access point the bridge has an airtime for draws it as a ring around its icon (the kit's `<hp-ring>` through the stat tile's `ring`), in the subject's colour whatever the value; its figure is in the line under the name, for a screen reader.
// A Wi-Fi network's tile opens its history (`TILE_SHEET`, `{key: <the entity id of its count>}`) and an access point's its sheet (`AP_SHEET`, `{key: <its device id>}`), both over the screen (ADR 0021): the kit's tile is a button and says `tile-open`, which this cell
// turns into the request. The Thread tile (`sel` `thread`, spec 56) is the one health tile that opens something, the Thread sheet; every other health tile opens nothing, so it is the kit's `still` tile, a `<div>` and not a button: no Tab stop, no pointer, read as its text.
// Must not: read an entity but through `inputs.ts` (`networkOf`), send a command, draw a sheet (`<hp-ap-sheet>` and `<hp-network-tile-history>` do), or word a string the model does not.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import type {ScopeKey} from '../../providers/home-health.ts';
import {statisticsCacheContext} from '../../ui/contexts.ts';
import type {IconName} from '../../ui/icons.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetRequestEvent} from '../../ui/events.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import '../../ui/stat-tile.ts'; // defines <hp-stat-tile>
import {forShadow} from '../../ui/styles/host.ts';
import {common} from '../../ui/styles/index.ts';
import './health-strip.ts'; // defines <hp-health-strip>
import {stripSentence, type StripView} from './history.ts';
import {healthTileIds, threadIds, wifiIds} from './ids.ts';
import {networkOf} from './inputs.ts';
import {historyFor, stripAsk, type NetworkHistory} from './loader.ts';
import {networkModel, type NetworkViewModel} from './model.ts';
import itemOwn from './network-item.element.css?inline';
import {AP_SHEET, THREAD_SHEET, TILE_SHEET} from './sheets.ts';
import {THREAD_AREA} from './dashboard.ts';
import {meterStrip, threadTile} from './thread/model.ts';

/** Which part of Network an element is: an area's health tile, a Wi-Fi network's tile or an access point's. */
export type ItemPart = 'health' | 'wifi' | 'ap';

/** The icon of each area: the kit's own, as Network draws no icon of its own yet. */
const HEALTH_ICONS: Record<ScopeKey, IconName> = {internet: 'wifi', dns: 'link', unifi: 'ap', pihole: 'shield'};

export class NetworkItemElement extends LitElement {
  static override properties = {
    which: {},
    sel: {},
    active: {type: Boolean},
  };
  /** Which part of Network this cell is. */
  declare which: ItemPart;
  /** The area's scope (`internet`, `dns`, `unifi` or `pihole`), the Wi-Fi network's entity id, or the access point's device id. */
  declare sel: string;
  /** The page is on screen: a hidden one listens to no entity and keeps what it drew. */
  declare active: boolean;

  // The element's own rules, its `:host` and the tile that fills the cell, are in network-item.element.css.
  static override styles = [common, unsafeCSS(forShadow(itemOwn))];

  private readonly storeController = new StoreController(this, {
    ids: store =>
      this.which === 'health' ? (this.sel === THREAD_AREA ? threadIds(store) : healthTileIds(store)) : wifiIds(store),
  });
  // reflects the design, the theme and the glass onto the host, which the kit's tile reads
  private readonly appearance = new AppearanceConsumer(this);
  private view: NetworkViewModel | undefined;
  // the panel's one cache is the shell's (ADR 0028); the strips' loader is the store's, shared by the four health tiles
  private cache: StatisticsCache | undefined;
  private history: NetworkHistory | undefined;
  private strip: StripView | undefined;

  constructor() {
    super();
    this.which = 'wifi';
    this.sel = '';
    this.active = false;
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.history?.join(this);
  }

  override disconnectedCallback(): void {
    this.history?.leave(this);
    super.disconnectedCallback();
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
    this.strip = this.which === 'health' && this.sel !== THREAD_AREA ? this.readStrip() : undefined;
  }

  // the area's last 24 hours: the tile on screen asks the loader (a no-op while the strips are fresh for the scopes' states), whichever tile it is, and draws what the loader holds of its own area
  private readStrip(): StripView | undefined {
    const {store} = this.storeController;
    if (!this.history) {
      this.history = historyFor(store);
      if (this.isConnected) this.history.join(this);
    }
    if (this.active && this.cache) {
      const ask = stripAsk(networkOf(store)?.health ?? null, store.config, store.generation, this.cache);
      if (ask) this.history.ensure(ask);
    }
    return this.history.strips(store.generation)[this.sel as ScopeKey];
  }

  // the Thread tile (spec 56): its state's word in the state's colour, "Thread" with the worst problem, and a meter of how the links are (the strip's element, one stretch for each share of the devices); a tap opens the Thread sheet
  private renderThread() {
    const {store} = this.storeController;
    const inputs = networkOf(store);
    const tile = threadTile(inputs?.thread ?? null, {t: store.t, fmt: store.fmt, now: Date.now()});
    if (!tile) {
      this.removeAttribute('role');
      this.removeAttribute('aria-label');
      return nothing;
    }
    this.setAttribute('role', 'group');
    this.setAttribute('aria-label', tile.aria);
    return html`<hp-stat-tile
      .icon=${'thread'}
      .size=${22}
      .label=${tile.line}
      .value=${tile.word}
      .tone=${'tint'}
      .color=${tile.color}
      @tile-open=${this.openThread}
    >
      ${
        tile.meter.length
          ? html`<hp-health-strip
              slot="foot"
              .strip=${meterStrip(tile.meter)}
              .label=${tile.meterWords}
            ></hp-health-strip>`
          : nothing
      }
    </hp-stat-tile>`;
  }

  // a health tile: the area, its state's word in the state's colour and the top issue's line, which names its area and state to a screen reader through the cell (a group with a name)
  private renderHealth() {
    if (this.sel === THREAD_AREA) return this.renderThread();
    const tile = this.view?.health.find(candidate => candidate.scope === this.sel);
    if (!tile) {
      this.removeAttribute('role');
      this.removeAttribute('aria-label');
      return nothing;
    }
    this.setAttribute('role', 'group');
    this.setAttribute('aria-label', tile.aria);
    return html`<hp-stat-tile
      .icon=${HEALTH_ICONS[tile.scope]}
      .size=${22}
      .label=${tile.area}
      .sub=${tile.line}
      .value=${tile.word}
      .tone=${'tint'}
      .color=${tile.color}
      still
    >
      ${this.renderStrip(tile.area)}
    </hp-stat-tile>`;
  }

  // the strip in the tile's foot, with the sentence a screen reader hears; none until the loader has read the day
  private renderStrip(area: string) {
    if (!this.strip) return nothing;
    const {t, fmt} = this.storeController.store;
    return html`<hp-health-strip
      slot="foot"
      .strip=${this.strip}
      .label=${stripSentence(this.strip, {t, fmt, area})}
    ></hp-health-strip>`;
  }

  protected override render() {
    if (this.which === 'health') return this.renderHealth();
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
      .ring=${tile.airtime}
      @tile-open=${this.open}
    ></hp-stat-tile>`;
  }

  // arrow fields, so the template hands the same function at every render

  // a tap on the Thread tile: the Thread sheet, over the screen
  private readonly openThread = (event: Event): void => {
    event.stopPropagation();
    this.dispatchEvent(new SheetRequestEvent(THREAD_SHEET));
  };

  // a tap on the tile: the Wi-Fi network's history or the access point's sheet, over the screen
  private readonly open = (event: Event): void => {
    event.stopPropagation();
    this.dispatchEvent(new SheetRequestEvent(this.which === 'wifi' ? TILE_SHEET : AP_SHEET, {key: this.sel}));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-network-item': NetworkItemElement;
  }
}

if (!customElements.get('hp-network-item')) customElements.define('hp-network-item', NetworkItemElement);
