// <hp-climate-item>: one item of the Climate dashboard (spec 44): the whole house's card, a room's thermostat tile, the heat pump's tile, the card that sets every room, a figure or the history, as the page grid's cell.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model: the words and shapes are `climateItems` and `climateModel`'s, drawn with the kit's tiles and cards (`<hp-climate-tile>` over `<hp-device-tile>`, `<hp-chart-card>`,
// `<hp-device-tile>` for a figure) and spec 43's controls (`<hp-climate-controls>`). A store controller on `climateIds` (ADR 0012), only while the page is on screen; the part that draws a curve or reads a figure off the range loads its
// history through the panel's cache (`ClimateHistory`, ADR 0028), a day for the house's card and the bar's range for the history and the heating figure; a room's tile its anomaly note (`ClimateNotes`, spec 37). A tap on a tile or a card asks the sheet host for its sheet (ADR 0021): a thermostat's
// and the heat pump's the detail, the others the history (`sheets.ts`), which the dashboard's sheets draw (`climate-pane.ts`); a tile's quick action (the slide, the stepper, the modes) stays on the tile and is `<hp-climate-tile>`'s.
// Must not: read an entity but through `inputs.ts`, build a command (the tile and the controls do), open a sheet itself (it asks), save a picture, word a string the model does not, or keep a range (the dashboard pane does).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {temperature, temperatureFigure} from '../../core/i18n/format.ts';
import {registriesOf} from '../../core/registry.ts';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import type {CurvePoint} from '../../ui/curve-layout.ts';
import {dashboardRangeContext, statisticsCacheContext} from '../../ui/contexts.ts';
import '../../ui/chart-card.ts'; // defines <hp-chart-card>
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import '../../ui/device-tile.ts'; // defines <hp-device-tile>
import type {Tone} from '../../ui/device-tile-view.ts';
import {SheetRequestEvent} from '../../ui/events.ts';
import {ico} from '../../ui/icons.ts';
import {RANGES, type Range} from '../../ui/ranges.ts';
import {common, glass} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import './climate-controls.ts'; // defines <hp-climate-controls>
import './climate-tile.ts'; // defines <hp-climate-tile>
import itemOwn from './climate-item.element.css?inline';
import {FIGURES, type FigureId} from './dashboard.ts';
import {climateIds} from './ids.ts';
import {climateOf} from './inputs.ts';
import {averageTemperature, climateItems, heatingCount, runningCount} from './items.ts';
import {climateKeysIn} from './room-items.ts';
import {ClimateHistory} from './loader.ts';
import {ClimateNotes} from './notes-loader.ts';
import {selectedSeries, type ClimateHistoryData} from './history.ts';
import {climateModel, type ClimateViewModel} from './model.ts';
import {DETAIL_SHEET, HISTORY_SHEET} from './sheets.ts';
import type {HeaterPictures} from './tile-model.ts';
import type {ClimateItem as Item} from './items.ts';

/** Which part of Climate an element is: the whole house's card, a room's thermostat, the heat pump, the card that sets every room, one of the four figures, the history, or a room's temperature chart. */
export type ItemPart = 'house' | 'room' | 'hp' | 'all' | 'figure' | 'history' | 'roomchart';

/** What each figure of the house is, by its place in the model's tiles: the icon and the tone the tile wears. */
const FIGURE_LOOK: Record<FigureId, {icon: 'therm' | 'lflame' | 'bolt'; tone: Tone}> = {
  warmest: {icon: 'therm', tone: 'heat'},
  coolest: {icon: 'therm', tone: 'cool'},
  heating: {icon: 'lflame', tone: 'heat'},
  span: {icon: 'bolt', tone: 'energy'},
};

const asFigure = (sel: string): FigureId | undefined => FIGURES.find(id => id === sel);

/** The house's readings in the chart card's own shape: a `[at, value | null]` is a point unless it is a gap. */
const curve = (points: readonly (readonly [number, number | null, ...(number | null)[]])[]): CurvePoint[] =>
  points.flatMap(([t, v]) => (v === null ? [] : [{t, v}]));

export class ClimateItemElement extends LitElement {
  static override properties = {
    which: {},
    sel: {},
    active: {type: Boolean},
    pictures: {attribute: false},
  };
  /** Which part of Climate this cell is. */
  declare which: ItemPart;
  /** The room's key for a thermostat; the unit's for a heat pump; the figure's id for a figure; the area for a room's chart. */
  declare sel: string;
  /** The page is on screen: a hidden one listens to no entity, asks for no history and keeps what it drew. */
  declare active: boolean;
  /** The heaters the house chose for its rooms, as the page has read them. */
  declare pictures: HeaterPictures | undefined;

  // The element's own rules, its `:host`, the kit's elements filling the cell and the card that sets every room, are in climate-item.element.css.
  static override styles = [common, glass, unsafeCSS(forShadow(itemOwn))];

  private readonly storeController = new StoreController(this, {ids: store => climateIds(store)});
  // reflects the design, the theme and the glass onto the host, which climate-item.element.css reads (`:host([design='material'])`, `:host([glass])`)
  private readonly appearance = new AppearanceConsumer(this);
  private cache: StatisticsCache | undefined;
  // the bar's range, a day when the pane has none
  private readonly range = new ContextConsumer(this, {context: dashboardRangeContext, subscribe: true});
  private readonly history: ClimateHistory;
  // a room's anomaly note (spec 37), read while its tile is on the page shown
  private readonly notes: ClimateNotes;
  private items: Item[] = [];
  private view: ClimateViewModel | undefined;

  constructor() {
    super();
    this.which = 'room';
    this.sel = '';
    this.active = false;
    this.pictures = undefined;
    // the panel's one cache is the shell's (ADR 0028); the consumer is made before the controller, so the cache is there when the controller's first update asks
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
    this.history = new ClimateHistory(this, () =>
      this.active && this.wantsHistory
        ? {cache: this.cache, store: this.storeController.store, range: this.shownRange}
        : null,
    );
    this.notes = new ClimateNotes(
      this,
      () => {
        const {store} = this.storeController;
        if (!this.cache) throw new Error('ClimateItem: the cache arrives when the item connects.');
        return {cache: this.cache, store, fmt: store.fmt};
      },
      () => this.which === 'room',
    );
  }

  /** The part draws a curve or reads a figure off a range's history. */
  private get wantsHistory(): boolean {
    return (
      this.which === 'house' ||
      this.which === 'history' ||
      this.which === 'roomchart' ||
      (this.which === 'figure' && this.sel === 'span')
    );
  }

  /** The range the part shows: a day for the house's card, the bar's for the history and the heating figure. */
  private get shownRange(): Range {
    return this.which === 'house' || this.which === 'roomchart' ? 'day' : (this.range.value?.value ?? 'day');
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const inputs = climateOf(store);
    if (!inputs) {
      this.items = [];
      this.view = undefined;
      return;
    }
    const {t, fmt, names, language} = store;
    // the marks compare the rooms of the Climate page (spec 48); a room view's grid (`#hroom`) holds the same thermostat tile, which has none
    const marks = this.closest('#hroom') === null;
    this.items = climateItems(inputs, {t, fmt, names, language, notes: this.notes.notes, ...(marks ? {marks} : {})});
    // the figures and the card that sets every room read the house's detail, which has them: the model's tiles and its controls
    this.view =
      this.which === 'figure' || this.which === 'all'
        ? climateModel(inputs, this.history.data(this.shownRange, store.generation), 'house', {
            t,
            fmt,
            names,
            language,
            overlay: (_key, current) => current,
            compact: false,
            range: this.shownRange,
            admin: store.isAdmin,
          })
        : undefined;
  }

  protected override render() {
    switch (this.which) {
      case 'room':
      case 'hp':
        return this.renderTile();
      case 'house':
        return this.renderHouse();
      case 'all':
        return this.renderAll();
      case 'figure':
        return this.renderFigure();
      case 'history':
        return this.renderHistory();
      case 'roomchart':
        return this.renderRoomChart();
    }
  }

  // the cell's size as the grid gave it, for the kit's cards that name a height of their own for a `row`
  private get size(): string {
    return this.dataset['size'] ?? 's';
  }

  private open(id: string, sel: string): void {
    this.dispatchEvent(new SheetRequestEvent(id, {sel}));
  }

  // a thermostat's tile or the heat pump's: `<hp-climate-tile>`, the setpoint's slide and stepper, which a tap opens the detail from
  private renderTile() {
    const item = this.items.find(candidate => candidate.id === this.sel);
    if (!item) return nothing;
    return html`<hp-climate-tile
      data-key=${item.id}
      .item=${item}
      .pictures=${this.pictures}
      @tile-tap=${(e: Event) => {
        e.stopPropagation();
        this.open(DETAIL_SHEET, item.id);
      }}
    ></hp-climate-tile>`;
  }

  // the readings of a range as the chart card draws them: the house's mean, the outside and the heating under them
  private curves(history: ClimateHistoryData | null) {
    const {store} = this.storeController;
    const inputs = climateOf(store);
    if (!history || !inputs) return {points: [], second: [], under: []};
    const {points, heating} = selectedSeries(
      history,
      'house',
      inputs.rooms.map(room => room.key),
    );
    return {
      points: curve(points),
      second: curve(history.out),
      under: heating.steps.map(([t, v]) => ({t, v})),
    };
  }

  private chartFormat = (v: number): string => temperature(this.storeController.store.fmt, v);

  // the whole house: its average, its curve through the day with the outside's beside it and the heating power under them
  private renderHouse() {
    const {store} = this.storeController;
    const inputs = climateOf(store);
    const house = this.items.find(item => item.id === 'house');
    if (!inputs || !house) return nothing;
    const {t, fmt} = store;
    const {points, second, under} = this.curves(this.history.data('day', store.generation));
    const average = averageTemperature(inputs.rooms);
    return html`<hp-chart-card
      data-size=${this.size}
      .icon=${'house'}
      .tone=${heatingCount(inputs.rooms) > 0 || runningCount(inputs.heatPumps) > 0 ? 'heat' : 'neutral'}
      .name=${house.name}
      .figure=${average === null ? '' : temperatureFigure(fmt, average)}
      .unit=${average === null ? undefined : '°'}
      .sub=${house.sub}
      .points=${points}
      .second=${second}
      .under=${under}
      .formatValue=${this.chartFormat}
      .hint=${t('climate.history.hint')}
      @card-open=${() => this.open(HISTORY_SHEET, 'house')}
    ></hp-chart-card>`;
  }

  // the history: the house's curve over the range the bar chose
  private renderHistory() {
    const {store} = this.storeController;
    const inputs = climateOf(store);
    if (!inputs) return nothing;
    const {t} = store;
    const {shownRange: range} = this;
    const {points, second, under} = this.curves(this.history.data(range, store.generation));
    return html`<hp-chart-card
      data-size=${this.size}
      .icon=${'clock'}
      .tone=${'heat'}
      .name=${t('climate.history')}
      .sub=${t(RANGES[range].labelKey)}
      .points=${points}
      .second=${second}
      .under=${under}
      .formatValue=${this.chartFormat}
      .hint=${t('climate.history.hint')}
      @card-open=${() => this.open(HISTORY_SHEET, 'house')}
    ></hp-chart-card>`;
  }

  // a room's temperature: its figure now, its curve through the last day with the heating under it; a tap opens the history of its thermostat (the first, where the room has several)
  private renderRoomChart() {
    const {store} = this.storeController;
    const inputs = climateOf(store);
    const {hass} = store;
    if (!inputs || !hass) return nothing;
    const keys = climateKeysIn(inputs, this.sel, registriesOf(hass));
    if (!keys.length) return nothing;
    const rooms = inputs.rooms.filter(room => keys.includes(room.key));
    const history = this.history.data('day', store.generation);
    const series = history ? selectedSeries(history, 'house', keys) : undefined;
    const average = averageTemperature(rooms);
    const {t, fmt, names} = store;
    return html`<hp-chart-card
      data-size=${this.size}
      .icon=${'therm'}
      .tone=${heatingCount(rooms) > 0 ? 'heat' : 'neutral'}
      .name=${t('climate.roomChart.title')}
      .figure=${average === null ? '' : temperatureFigure(fmt, average)}
      .unit=${average === null ? undefined : '°'}
      .sub=${names.name(this.sel)}
      .points=${series ? curve(series.points) : []}
      .under=${series ? series.heating.steps.map(([at, v]) => ({t: at, v})) : []}
      .formatValue=${this.chartFormat}
      .hint=${t('climate.history.hint')}
      @card-open=${() => this.open(HISTORY_SHEET, keys[0])}
    ></hp-chart-card>`;
  }

  // one of the four figures of the house, as a small tile that opens the history (of the room, for Warmest and Coolest)
  private renderFigure() {
    const id = asFigure(this.sel);
    const index = id ? FIGURES.indexOf(id) : -1;
    const tile = this.view?.detail.tiles[index];
    if (!id || !tile) return nothing;
    const {t} = this.storeController.store;
    const look = FIGURE_LOOK[id];
    const heating = id === 'heating' && (climateOf(this.storeController.store)?.heat ?? 0) > 0;
    return html`<hp-device-tile
      .kind=${tile.sub ?? ''}
      .name=${tile.label}
      .state=${tile.missing ? tile.value : `${tile.value}${tile.unit === '°' ? '°' : ` ${tile.unit}`}`}
      .icon=${look.icon}
      .tone=${look.tone}
      .active=${heating}
      .acts=${true}
      .hint=${t('climate.history.hint')}
      @tile-tap=${(e: Event) => {
        e.stopPropagation();
        this.open(HISTORY_SHEET, tile.select ?? 'house');
      }}
    ></hp-device-tile>`;
  }

  // the card that sets every room: the stepper, Set all, All off and the frost guard's line, which are `<hp-climate-controls>`'s; the title opens the history
  private renderAll() {
    const controls = this.view?.detail.controls;
    if (!controls) return nothing;
    const {t} = this.storeController.store;
    const title = t('climate.setEveryRoom');
    return html`<section class="all hp-glass" aria-label=${title}>
      <button
        type="button"
        class="all-head"
        aria-description=${t('climate.history.hint')}
        @click=${() => this.open(HISTORY_SHEET, 'house')}
      >
        <span class="badge" aria-hidden="true">${ico('therm', 22)}</span>
        <span class="name">${title}</span>
        <span class="chev" aria-hidden="true">${ico('chev', 18)}</span>
      </button>
      <hp-climate-controls .view=${controls}></hp-climate-controls>
    </section>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-climate-item': ClimateItemElement;
  }
}

if (!customElements.get('hp-climate-item')) customElements.define('hp-climate-item', ClimateItemElement);
