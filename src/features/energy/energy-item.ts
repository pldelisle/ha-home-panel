// <hp-energy-item>: one item of the Energy dashboard (spec 44): the "Right now" hero, Hilo's tile, the Today tile of the energy rings (spec 38), today's chart card, the card that draws where the power goes, the figure tile of a load, Always on or Bill estimate, as the page grid's cell.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model and the pure views: the words and shapes are `energyModel`'s (Hilo's tile), `loadTile`'s (a load), `energyCurve`'s (the chart card), and `cost-view.ts`'s over `price.ts`
// (today's bars and their tier line, a load's cost, Always on, Bill estimate; priced with `review.tariff`, none without it), drawn with the kit's cards and tiles
// (`<hp-hero-card>`, `<hp-device-tile>`, `<hp-chart-card>`), the page's own power flow (`<hp-power-flow>`) and the rings (`<hp-energy-rings>`, over `ringsView`). A store controller on `energyIds` (ADR 0012), only while the page is on screen; the chart card loads the history through the panel's cache
// (`EnergyHistory`, ADR 0028) and keeps no range of its own: the page's one range is `SharedRange`'s, which the card's chips choose and the sheets follow. A tap on a tile or a card asks the sheet host for its sheet (ADR 0021): the hero, the chart card
// and the flow the history (`DETAIL_SHEET`, which opens on a range that draws a chart), the water heater its card, Hilo its card, the Today tile the rings' sheet (`RINGS_SHEET`), and a load its own history (`LOAD_SHEET`); the sheets are `<hp-energy-pane>`'s. Nothing on a tile acts: this page only reads.
// Must not: read an entity but through `inputs.ts` (`energyOf`), build a command (there is none), open a sheet itself (it asks), word a string the model does not, or hold the range (`SharedRange` does).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {power, powerParts, whole} from '../../core/i18n/format.ts';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import '../../ui/chart-card.ts'; // defines <hp-chart-card>
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {statisticsCacheContext} from '../../ui/contexts.ts';
import '../../ui/device-tile.ts'; // defines <hp-device-tile>
import {SheetRequestEvent} from '../../ui/events.ts';
import '../../ui/hero-card.ts'; // defines <hp-hero-card>
import type {RangeChangeDetail, RangeTab} from '../../ui/range-tabs.ts';
import {ico} from '../../ui/icons.ts';
import {RANGES} from '../../ui/ranges.ts';
import {common, glass} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {hoursOfToday, isEnergyRange, type EnergyRange} from './charts.ts';
import {energyCurve} from './curve.ts';
import {FLOW_KEY, PERIOD_WORDS, RINGS_KEY, loadOf, type LoadId} from './dashboard.ts';
import itemOwn from './energy-item.element.css?inline';
import {flowLayout} from './flow-layout.ts';
import {HOUSE_DRAWING} from './house-drawing.ts';
import {energyIds} from './ids.ts';
import {energyOf, type EnergyInputs} from './inputs.ts';
import {EnergyHistory, type EnergyHistoryHost} from './loader.ts';
import {loadTile} from './loads.ts';
import {LOAD_NOTES} from './load-view.ts';
import {energyModel, legendOf, noteOf, ringsView, type EnergyViewModel, type RingsView} from './model.ts';
import './power-flow.ts'; // defines <hp-power-flow>
import './energy-rings.ts'; // defines <hp-energy-rings>
import {SharedRange} from './range.ts';
import {
  DAY_SLOTS,
  TODAY_BAR_COLORS,
  alwaysOnTile,
  billTile,
  cents,
  hourAxis,
  kwhToday,
  loadCostLine,
  tierMeter,
  todayBars,
  type FigureTile,
} from './cost-view.ts';
import {alwaysOn, pricedToday, type PricedToday} from './price.ts';
import {DETAIL_SHEET, HILO_SHEET, LOAD_SHEET, RINGS_SHEET, WATER_SHEET} from './sheets.ts';

/** Which part of Energy an element is: the hero, Hilo's tile, the rings' Today tile, today's chart card, the flow's card, a load's figure tile, Always on or Bill estimate. */
export type ItemPart = 'now' | 'grid' | 'rings' | 'today' | 'flow' | 'load' | 'alwaysOn' | 'bill';

/** The parts that draw from the history: the rings, the chart card, a load's cost today and the overnight draw. */
const HISTORY_PARTS: ReadonlySet<ItemPart> = new Set(['rings', 'today', 'load', 'alwaysOn']);

/** The chips of the chart card, in the order of its tabs: Year is the sheet's. */
const CARD_RANGES = ['now', 'today', 'week', 'month'] as const satisfies readonly EnergyRange[];

export class EnergyItemElement extends LitElement {
  static override properties = {
    which: {},
    sel: {},
    active: {type: Boolean},
  };
  /** Which part of Energy this cell is. */
  declare which: ItemPart;
  /** The load's id for a figure tile. */
  declare sel: string;
  /** The page is on screen: a hidden one listens to no entity, asks for no history and keeps what it drew. */
  declare active: boolean;

  // The element's own rules, its `:host`, the kit's cards and tiles filling the cell and the flow's card, are in energy-item.element.css.
  static override styles = [common, glass, unsafeCSS(forShadow(itemOwn))];

  private readonly storeController = new StoreController(this, {ids: store => energyIds(store)});
  // reflects the design, the theme and the glass onto the host, which energy-item.element.css reads (`:host([design='material'])`, `:host([glass])`)
  private readonly appearance = new AppearanceConsumer(this);
  // after the store controller: it reads the store the controller resolved
  private readonly range = new SharedRange(this, () => this.storeController.store);
  private cache: StatisticsCache | undefined;
  private readonly history: EnergyHistory;
  private inputs: EnergyInputs | null = null;
  private view: EnergyViewModel | undefined;
  private rings: RingsView | undefined;

  constructor() {
    super();
    this.which = 'now';
    this.sel = '';
    this.active = false;
    // the panel's one cache is the shell's (ADR 0028); the consumer is made before the history, so the cache is there when its first update asks
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
    const wanted = (): boolean => this.active && HISTORY_PARTS.has(this.which);
    const settled = (): Promise<boolean> => this.updateComplete;
    const host: EnergyHistoryHost = {
      addController: controller => this.addController(controller),
      removeController: controller => this.removeController(controller),
      requestUpdate: () => this.requestUpdate(),
      get updateComplete() {
        return settled();
      },
      get active() {
        return wanted();
      },
    };
    this.history = new EnergyHistory(host, () => {
      const {store} = this.storeController;
      if (!this.cache) throw new Error('EnergyItem: the cache arrives when the item connects.');
      return {cache: this.cache, store, fmt: store.fmt};
    });
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    this.inputs = energyOf(store);
    // Hilo's tile reads the model's Hilo section; nothing else of the model is drawn by an item
    this.view =
      this.inputs && this.which === 'grid'
        ? energyModel(this.inputs, null, {
            now: Date.now(),
            t: store.t,
            fmt: store.fmt,
            names: store.names,
            language: store.language,
          })
        : undefined;
    // the Today tile reads the rings of the history once it has loaded, their tracks alone before
    this.rings =
      this.inputs && this.which === 'rings'
        ? ringsView(this.inputs.rings, this.history.data?.rings ?? null, {t: store.t, fmt: store.fmt})
        : undefined;
  }

  protected override render() {
    if (!this.inputs) return nothing;
    switch (this.which) {
      case 'now':
        return this.renderNow(this.inputs);
      case 'grid':
        return this.renderGrid();
      case 'rings':
        return this.renderRings();
      case 'today':
        return this.renderToday();
      case 'flow':
        return this.renderFlow(this.inputs);
      case 'load':
        return this.renderLoad(this.inputs);
      case 'alwaysOn':
        return this.renderFigure(alwaysOnTile(this.alwaysOn, this.storeController.store), 'house');
      case 'bill':
        return this.renderFigure(billTile(this.inputs.hydroQuebec, this.storeController.store), 'bolt');
    }
  }

  // the cell's size as the grid gave it, for the kit's cards that name a height of their own for a `row`
  private get size(): string {
    return this.dataset['size'] ?? 's';
  }

  private open(id: string, sel: string): void {
    this.dispatchEvent(new SheetRequestEvent(id, {sel}));
  }

  // the home's power now, in the big figure, the grid's and the heating's beside it, over the house's picture
  private renderNow({power: now}: EnergyInputs) {
    const {t, fmt} = this.storeController.store;
    const parts = now.grid === null ? null : powerParts(fmt, now.grid * 1000);
    return html`<hp-hero-card
      data-size=${this.size}
      .icon=${'bolt'}
      .tone=${'energy'}
      .name=${t('energy.rightNow')}
      .figure=${parts?.n ?? t('common.noReading')}
      .unit=${parts?.unit}
      .sub=${t('energy.rightNow.sub')}
      .chips=${[
        ...(now.grid === null
          ? []
          : [{icon: 'bolt' as const, text: t('energy.chip.grid', {power: power(fmt, now.grid * 1000)})}]),
        ...(now.rooms.length
          ? [{icon: 'lflame' as const, text: t('energy.chip.heating', {power: power(fmt, now.heat * 1000)})}]
          : []),
      ]}
      .drawing=${HOUSE_DRAWING}
      .hint=${t('energy.history.hint')}
      @card-open=${() => this.open(DETAIL_SHEET, 'now')}
    ></hp-hero-card>`;
  }

  // Hilo's tile: the rate now, its tier and the challenge, which opens Hilo's card
  private renderGrid() {
    const hilo = this.view?.hilo;
    if (!hilo) return nothing;
    const {t} = this.storeController.store;
    const {rate, tier} = hilo;
    return html`<hp-device-tile
      .kind=${t('energy.hiloTile', {tier: tier.text, challenge: hilo.challenge})}
      .name=${t('energy.flow.grid')}
      .state=${rate.missing ? rate.value : `${rate.value}${rate.unit}`}
      .icon=${'bolt'}
      .tone=${'energy'}
      .active=${tier.ok}
      .acts=${true}
      .hint=${t('energy.hilo.hint')}
      @tile-tap=${(e: Event) => {
        e.stopPropagation();
        this.open(HILO_SHEET, 'hilo');
      }}
    ></hp-device-tile>`;
  }

  // the Today tile: the rings and their short rows in a glass card in the flow card's recipe, the whole card one button whose name says every figure; it opens the rings' sheet
  private renderRings() {
    const view = this.rings;
    if (!view?.present) return nothing;
    const {t} = this.storeController.store;
    return html`<section class="flow rings hp-glass" aria-label=${view.title} data-key=${RINGS_KEY}>
      <div class="flow-head" aria-hidden="true">
        <span class="badge">${ico('cal', 22)}</span>
        <span class="name">${view.title}</span>
        <span class="chev">${ico('chev', 18)}</span>
      </div>
      <div class="flow-body" aria-hidden="true"><hp-energy-rings .view=${view} .short=${true}></hp-energy-rings></div>
      <button
        type="button"
        class="tap"
        aria-label=${view.label}
        aria-description=${t('energy.rings.hint')}
        @click=${() => this.open(RINGS_SHEET, 'rings')}
      ></button>
    </section>`;
  }

  // the chip the chart card shows chosen, and the chips it offers
  private get chips(): RangeTab<string>[] {
    const {t} = this.storeController.store;
    const word = (range: (typeof CARD_RANGES)[number]) =>
      range === 'now' ? t(RANGES.day.tabKey) : range === 'today' ? t('energy.today') : t(RANGES[range].tabKey);
    return CARD_RANGES.map(range => ({range, label: word(range)}));
  }

  // today's hours as flow rows, once the history has loaded
  private get hours() {
    const data = this.history.data;
    const {fmt} = this.storeController.store;
    return data ? hoursOfToday(data, {fmt, now: Date.now()}) : null;
  }

  // today priced with the settings' tariff; null before the history or without a tariff
  private get priced(): PricedToday | null {
    const hours = this.hours;
    return hours ? pricedToday(hours, this.storeController.store.config.review.tariff) : null;
  }

  // the house's steady overnight draw over the last week; null before the history or with no night read
  private get alwaysOn() {
    const data = this.history.data;
    const {store} = this.storeController;
    return data ? alwaysOn(data.flow, store.config.review.tariff, {fmt: store.fmt, now: Date.now()}) : null;
  }

  // today's chart card: the energy used over the range the chips chose, as today's hours in stacked bars by load (with the loads' colours named in a legend under them, as the rings' rows name theirs, and with the day's lower-price block under them and its cost in the sub-line), or the curve of the other ranges' hours or days; its tap opens the history
  private renderToday() {
    const {store} = this.storeController;
    const {t, fmt} = store;
    const range = this.range.value;
    const {points, kwh} = energyCurve(range, this.history.data, {fmt, now: Date.now()});
    const loaded = this.history.data !== null;
    const today = range === 'today' ? this.hours : null;
    const priced = today ? pricedToday(today, store.config.review.tariff) : null;
    const period = t(PERIOD_WORDS[range]);
    return html`<hp-chart-card
      data-size=${this.size}
      .icon=${'bolt'}
      .tone=${'energy'}
      .name=${t('energy.used')}
      .sub=${priced ? t('energy.used.costSub', {period, cost: cents(priced.total, store)}) : period}
      .figure=${loaded ? (kwh >= 100 ? whole(fmt, kwh) : fmt.fixed(kwh, 1)) : ''}
      .unit=${loaded ? 'kWh' : undefined}
      .points=${points}
      .bars=${today ? todayBars(today) : undefined}
      .barColors=${TODAY_BAR_COLORS}
      .legend=${today ? legendOf(t).map(({key, name}) => ({name, color: `var(--c-${key})`})) : []}
      .slots=${DAY_SLOTS}
      .axis=${today ? hourAxis(fmt) : []}
      .meter=${(priced && tierMeter(priced.tier, store)) ?? undefined}
      .ranges=${this.chips}
      .range=${range}
      .formatValue=${this.format}
      .hint=${t('energy.history.hint')}
      @range-change=${this.onRange}
      @card-open=${() => this.open(DETAIL_SHEET, 'today')}
    ></hp-chart-card>`;
  }

  private readonly format = (v: number): string => this.storeController.store.fmt.fixed(v, 1);

  // where the power goes: the live flow of the house in a glass card, which a tap opens the history of
  private renderFlow({power: now, water, wallbox}: EnergyInputs) {
    const {t, fmt} = this.storeController.store;
    const title = t('energy.sankey.title');
    const flow = flowLayout(now, {t, fmt, waterTemperature: water.temperature, chargerStatus: wallbox.status});
    return html`<section class="flow hp-glass" aria-label=${title} data-key=${FLOW_KEY}>
      <div class="flow-head" aria-hidden="true">
        <span class="badge">${ico('flow', 22)}</span>
        <span class="name">${title}</span>
        <span class="chev">${ico('chev', 18)}</span>
      </div>
      <div class="flow-body" aria-hidden="true"><hp-power-flow .geometry=${flow}></hp-power-flow></div>
      <button
        type="button"
        class="tap"
        aria-label=${`${title}, ${flow.label}`}
        aria-description=${t('energy.history.hint')}
        @click=${() => this.open(DETAIL_SHEET, 'flow')}
      ></button>
    </section>`;
  }

  // a load's figure tile: its power now and what it is doing; the water heater opens its card, the others their history
  private renderLoad(inputs: EnergyInputs) {
    const id = loadOf(this.sel) ?? (this.sel as LoadId);
    const {store} = this.storeController;
    const tile = loadTile(id, inputs, {t: store.t, fmt: store.fmt});
    const hours = this.hours;
    const line = hours ? loadCostLine(id, this.priced, kwhToday(hours), store) : null;
    const series = LOAD_NOTES[id];
    const note = series ? noteOf(this.history.data, series, {t: store.t, fmt: store.fmt}) : null;
    return html`<hp-device-tile
      .kind=${tile.kind}
      .name=${tile.name}
      .state=${tile.state}
      .line=${line ?? ''}
      .note=${note ?? ''}
      .icon=${tile.icon}
      .object=${tile.object}
      .tone=${tile.tone}
      .active=${tile.active}
      .glow=${true}
      .acts=${true}
      .hint=${store.t(id === 'wh' ? 'energy.water.hint' : 'energy.history.hint')}
      @tile-tap=${(e: Event) => {
        e.stopPropagation();
        if (id === 'wh') this.open(WATER_SHEET, 'water');
        else this.open(LOAD_SHEET, id);
      }}
    ></hp-device-tile>`;
  }

  // Always on or Bill estimate: a figure tile of Energy's own, which opens the history
  private renderFigure(tile: FigureTile | null, icon: 'house' | 'bolt') {
    if (!tile) return nothing;
    const {t} = this.storeController.store;
    return html`<hp-device-tile
      .kind=${tile.kind}
      .name=${tile.name}
      .state=${tile.state}
      .line=${tile.line}
      .icon=${icon}
      .tone=${'neutral'}
      .acts=${true}
      .hint=${t('energy.history.hint')}
      @tile-tap=${(e: Event) => {
        e.stopPropagation();
        this.open(DETAIL_SHEET, this.which);
      }}
    ></hp-device-tile>`;
  }

  // the chart card's chips: the page's one range, which the sheets follow; the card's event stops here
  private readonly onRange = (e: CustomEvent<RangeChangeDetail<string>>): void => {
    e.stopPropagation();
    if (isEnergyRange(e.detail.range)) this.range.set(e.detail.range);
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-energy-item': EnergyItemElement;
  }
}

if (!customElements.get('hp-energy-item')) customElements.define('hp-energy-item', EnergyItemElement);
