// <hp-air-item>: one item of the Air dashboard (spec 44): a purifier's room card, one of its readings, the outside air's card or one of the station's pollen reports, as the page grid's cell.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model: the words and shapes are `airModel`'s and `item-models.ts`', drawn with the kit's tiles and cards (`<hp-device-tile>`, `<hp-chart-card>`) and the purifier's own
// controls (`<hp-air-controls>`, in the room card's `controls` slot, which the tile gives up when it is small). A store controller on `airIds` (ADR 0012), only while the page is on screen; the outside card's curve is loaded through the
// panel's cache (`OutsideCurve`, ADR 0028). A tap on a tile or a card asks the sheet host for its sheet (ADR 0021): a room card's the room's history and controls, a reading's its history, the outside card's and a pollen tile's the outside air's
// (`sheets.ts`), which `<hp-air-pane>` draws; a tile's quick action (the room card's mode and fan) stays on the tile.
// Must not: read an entity but through `inputs.ts` (`airOf`), build a command (the controls do), open a sheet itself (it asks), word a string the model does not, or keep a range (a sheet's tabs do).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {whole} from '../../core/i18n/format.ts';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import {POLLEN_KINDS} from '../../providers/mila.ts';
import '../../ui/chart-card.ts'; // defines <hp-chart-card>
import {statisticsCacheContext} from '../../ui/contexts.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import '../../ui/device-tile.ts'; // defines <hp-device-tile>
import {SheetRequestEvent} from '../../ui/events.ts';
import type {Overlay} from '../../ui/overlay-store.ts';
import {common, glass} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import './air-controls.ts'; // defines <hp-air-controls>
import itemOwn from './air-item.element.css?inline';
import type {HistoryRequest, Metric} from './history.ts';
import {airIds} from './ids.ts';
import {airOf} from './inputs.ts';
import {metricTileModel, outsideCardModel, pollenTileModel} from './item-models.ts';
import {airModel, type AirViewModel} from './model.ts';
import {OutsideCurve} from './outside-curve.ts';
import {purifierTileModel} from './purifier-tile.ts';
import {HISTORY_SHEET, OUTSIDE_SHEET} from './sheets.ts';
import type {TileModel} from '../../ui/device-tile-view.ts';

/** Which part of Air an element is: a purifier's room card, one of its readings, the outside air's card, or one of the pollen reports. */
export type ItemPart = 'room' | 'metric' | 'outside' | 'pollen';

export class AirItemElement extends LitElement {
  static override properties = {
    which: {},
    sel: {},
    active: {type: Boolean},
    // the cell's size, as the grid writes it on the host: a change draws again (a room card drops its controls at `s`)
    cellSize: {attribute: 'data-size'},
  };
  /** Which part of Air this cell is. */
  declare which: ItemPart;
  /** The purifier's fan for a room card; the fan and the reading (`<fan>:<reading>`) for a reading; the kind for a pollen tile. */
  declare sel: string;
  /** The page is on screen: a hidden one listens to no entity, asks for no history and keeps what it drew. */
  declare active: boolean;
  /** The `data-size` the grid gave the cell. */
  declare cellSize: string | undefined;

  // The element's own rules, its `:host`, the kit's tile and card filling the cell and what the room card's controls sit in, are in air-item.element.css.
  static override styles = [common, glass, unsafeCSS(forShadow(itemOwn))];

  private readonly storeController = new StoreController(this, {ids: store => airIds(store)});
  // reflects the design, the theme and the glass onto the host, which air-item.element.css reads (`:host([design='material'])`, `:host([glass])`)
  private readonly appearance = new AppearanceConsumer(this);
  // what the household asked for and Home Assistant has not confirmed: the room card's mode and fan show it at once
  private readonly optimistic = new OptimisticController(this);
  private readonly overlay: Overlay = (key, current) => this.optimistic.read(key, current);
  private cache: StatisticsCache | undefined;
  private readonly curve: OutsideCurve;
  private view: AirViewModel | undefined;

  constructor() {
    super();
    this.which = 'room';
    this.sel = '';
    this.active = false;
    this.cellSize = undefined;
    // the panel's one cache is the shell's (ADR 0028); the consumer is made before the controller, so the cache is there when the controller's first update asks
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
    this.curve = new OutsideCurve(this, () => {
      const inputs = this.active && this.which === 'outside' ? airOf(this.storeController.store) : null;
      return inputs
        ? {
            cache: this.cache,
            generation: this.storeController.store.generation,
            ids: {aqi: inputs.outside?.aqi ?? null, aqhi: inputs.aqhiId},
          }
        : null;
    });
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const inputs = airOf(store);
    this.view = inputs
      ? airModel(inputs, {now: Date.now(), t: store.t, fmt: store.fmt, overlay: this.overlay})
      : undefined;
  }

  protected override render() {
    switch (this.which) {
      case 'room':
        return this.renderRoom();
      case 'metric':
        return this.renderMetric();
      case 'outside':
        return this.renderOutside();
      case 'pollen':
        return this.renderPollen();
    }
  }

  // the cell's size as the grid gave it, for the kit's cards that name a height of their own for a `row`
  private get size(): string {
    return this.cellSize ?? this.dataset['size'] ?? 's';
  }

  // the kit's tile over a model: a tap opens the sheet that `open` names
  private tile(model: TileModel, open: () => void, controls?: unknown) {
    return html`<hp-device-tile
      .kind=${model.kind}
      .name=${model.name}
      .state=${model.state}
      .tone=${model.tone ?? 'neutral'}
      .active=${model.active ?? false}
      .attention=${model.attention ?? false}
      .object=${model.object}
      .icon=${model.icon}
      .acts=${model.acts ?? false}
      .hint=${model.hint}
      @tile-tap=${(e: Event) => {
        e.stopPropagation();
        open();
      }}
      >${controls ?? nothing}</hp-device-tile
    >`;
  }

  // a purifier's card: the level large, the picture and, while the tile is big enough to keep them, the Automagic or Manual choice and the fan. A tap opens the room's history, with the controls under it.
  private renderRoom() {
    const room = this.view?.detail.rooms.find(candidate => candidate.id === this.sel);
    if (!room) return nothing;
    const {t} = this.storeController.store;
    const model = {...purifierTileModel(room), acts: true, hint: t('air.tile.opens')};
    const request: HistoryRequest = {metric: room.lead, room: room.id, controls: true};
    // the small square tile (#1112) is the room and its level only: its mode and fan are its sheet's, a tap away
    return this.tile(
      model,
      () => this.dispatchEvent(new SheetRequestEvent(HISTORY_SHEET, request)),
      this.size === 's'
        ? undefined
        : html`<div slot="controls" class="ctl"><hp-air-controls in-tile .room=${room}></hp-air-controls></div>`,
    );
  }

  // one reading of the room, as a small tile that opens its history
  private renderMetric() {
    const at = this.sel.lastIndexOf(':');
    const fan = this.sel.slice(0, at);
    const metric = this.sel.slice(at + 1) as Metric;
    const room = this.view?.detail.rooms.find(candidate => candidate.id === fan);
    const tile = room?.tiles.find(candidate => candidate.metric === metric);
    if (!room || !tile) return nothing;
    const request: HistoryRequest = {metric, room: room.id};
    return this.tile(metricTileModel(tile, room), () =>
      this.dispatchEvent(new SheetRequestEvent(HISTORY_SHEET, request)),
    );
  }

  // one of the station's pollen reports, as a small tile that opens the outside air's sheet
  private renderPollen() {
    const {store} = this.storeController;
    const inputs = airOf(store);
    const at = POLLEN_KINDS.findIndex(kind => kind === this.sel);
    const tile = this.view?.detail.outside?.pollen?.[at];
    if (!inputs?.outside || !tile) return nothing;
    const status = inputs.outside.readings.pollen[POLLEN_KINDS[at]] ?? null;
    return this.tile(pollenTileModel(tile, status, store), () =>
      this.dispatchEvent(new SheetRequestEvent(OUTSIDE_SHEET)),
    );
  }

  // the outside air: the station's index, its level and the AQHI, and the day's curve under them; a tap opens the charts
  private renderOutside() {
    const {store} = this.storeController;
    const inputs = airOf(store);
    if (!inputs || !this.view) return nothing;
    const card = outsideCardModel(inputs, this.view.detail.outside, store);
    return html`<hp-chart-card
      data-size=${this.size}
      .icon=${'wind'}
      .tone=${card.tone}
      .name=${card.name}
      .figure=${card.figure}
      .unit=${card.unit}
      .sub=${card.sub}
      .points=${this.curve.points}
      .formatValue=${this.format}
      .hint=${card.hint}
      @card-open=${() => this.dispatchEvent(new SheetRequestEvent(OUTSIDE_SHEET))}
    ></hp-chart-card>`;
  }

  private readonly format = (value: number): string => whole(this.storeController.store.fmt, value);
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-air-item': AirItemElement;
  }
}

if (!customElements.get('hp-air-item')) customElements.define('hp-air-item', AirItemElement);
