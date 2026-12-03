// <hp-review-item>: one card of the Review page (spec 45, Reviews 7 to 11): the cover (the month's name large, "How the house did" and its key figures), the electricity card (its sentence, the 13-month strip and three figures with
// their comparisons), the costs (its sentence, the total, the price of a kWh, the cost per day and where the prices come from) or where it went (the top uses as bars and everything else), as the page grid's cell. A tap asks
// the sheet host for the card's sheet (ADR 0021), which `<hp-review-pane>` draws.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the words (words.ts) of the month's document, which the page's hub reads (`ReviewLoader`, only while the page is on screen); the cover is the kit's `<hp-hero-card>`, the
// electricity card a glass card of the feature's own (a sentence, a strip of bars and figure cells, which the kit's chart card has no place for), drawn on the glass recipe as Energy's flow card is.
// Must not: compute a figure (the document holds them), word a string the words do not, read the recorder (the hub does), or open a sheet itself (it asks).
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {classMap} from 'lit/directives/class-map.js';
import {styleMap} from 'lit/directives/style-map.js';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetRequestEvent} from '../../ui/events.ts';
import '../../ui/chart-card.ts'; // defines <hp-chart-card>
import '../../ui/hero-card.ts'; // defines <hp-hero-card>
import {ico, ICONS, type IconName} from '../../ui/icons.ts';
import {common, glass} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import type {MonthState} from './hub.ts';
import {monthName} from './dashboard.ts';
import {ReviewLoader} from './loader.ts';
import type {ReviewMonth} from './model.ts';
import itemOwn from './review-item.element.css?inline';
import {costsFigures, costsHeadline, costsSource} from './costs.ts';
import {meanPower, RHYTHM_DAY, rhythmHeadline, rhythmPoints, rhythmSummary} from './rhythm.ts';
import {outsideChip, tempWords, weatherFigures, weatherHeadline, weatherSource} from './outside.ts';
import {indoorFigures, indoorHeadline, insideChip, type InsideDeps} from './inside.ts';
import {
  BATTERY_SHEET,
  CAR_SHEET,
  COSTS_SHEET,
  DEVICES_SHEET,
  FIGURE_SHEET,
  GAS_SHEET,
  HEAT_PUMP_SHEET,
  SUMMARY_SHEET,
  INDOOR_SHEET,
  POWER_SHEET,
  RHYTHM_SHEET,
  SOLAR_SHEET,
  WATER_SHEET,
  WEATHER_SHEET,
} from './sheets.ts';
import {carFigures, carHeadline, chargingCost, heatPumpFigures, heatPumpHeadline} from './appliance-words.ts';
import {figureHeadline, valueWords} from './figure-words.ts';
import {batteryFigures, batteryHeadline, batteryTotals, solarFigures, solarHeadline} from './storage-words.ts';
import {
  amountOf,
  gasFigures,
  gasHeadline,
  gasSplitNote,
  splitOf,
  waterFigures,
  waterHeadline,
} from './utility-words.ts';
import {whole} from '../../core/i18n/format.ts';
import {roomName} from '../../core/i18n/room-name.ts';
import {whereView, type UseBar} from './uses.ts';
import type {SummaryAsk} from './hub.ts';
import {englishWords, observations} from './observations.ts';
import {observationsHash} from './summary.ts';
import {
  cash,
  coverFigures,
  kwhFigure,
  monthParts,
  powerFigures,
  powerHeadline,
  stripView,
  type FigureView,
  type WordDeps,
} from './words.ts';

/** Which card of the Review an element is. */
export type ReviewPart =
  | 'cover'
  | 'power'
  | 'costs'
  | 'devices'
  | 'rhythm'
  | 'weather'
  | 'indoor'
  | 'heatPump'
  | 'car'
  | 'solar'
  | 'battery'
  | 'water'
  | 'gas'
  | 'figure'
  | 'summary';

// the sheet each card asks for; the cover opens the electricity sheet until the About sheet (Review 18)
const SHEET: Record<ReviewPart, string> = {
  cover: POWER_SHEET,
  power: POWER_SHEET,
  costs: COSTS_SHEET,
  devices: DEVICES_SHEET,
  rhythm: RHYTHM_SHEET,
  weather: WEATHER_SHEET,
  indoor: INDOOR_SHEET,
  heatPump: HEAT_PUMP_SHEET,
  car: CAR_SHEET,
  solar: SOLAR_SHEET,
  battery: BATTERY_SHEET,
  water: WATER_SHEET,
  gas: GAS_SHEET,
  figure: FIGURE_SHEET,
  summary: SUMMARY_SHEET,
};

export class ReviewItemElement extends LitElement {
  static override properties = {
    which: {},
    index: {type: Number},
    active: {type: Boolean},
  };
  /** Which card this cell is. */
  declare which: ReviewPart;
  /** A household's own figure: its place in `review.figures`. */
  declare index: number;
  /** The page is on screen: a hidden one asks for no month. */
  declare active: boolean;

  static override styles = [common, glass, unsafeCSS(forShadow(itemOwn))];

  private readonly storeController = new StoreController(this, {ids: () => []});
  // reflects the design, the theme and the glass onto the host, which the element's rules read
  private readonly appearance = new AppearanceConsumer(this);
  private readonly loader = new ReviewLoader(this, () => this.storeController.store);

  constructor() {
    super();
    this.which = 'cover';
    this.index = 0;
    this.active = false;
  }

  /** The loader reads the month while the page is on screen. */
  get shown(): boolean {
    return this.active;
  }

  /** The Weather card, the cover, the heat pump and the gas (their degree days) and the panels (the sunshine) draw the month's weather, so the loader reads it. */
  get withWeather(): boolean {
    return (
      this.which === 'weather' ||
      this.which === 'cover' ||
      this.which === 'heatPump' ||
      this.which === 'solar' ||
      this.which === 'gas' ||
      this.which === 'summary'
    );
  }

  /** The heat pump's and the car's cards draw them, so the loader reads them. */
  get withAppliances(): boolean {
    return this.which === 'heatPump' || this.which === 'car' || this.which === 'summary';
  }

  /** A household's own figure draws them, so the loader reads them. */
  get withFigures(): boolean {
    return this.which === 'figure';
  }

  /** The Indoor card and the cover draw the month's rooms, so the loader reads them. */
  get withIndoor(): boolean {
    return this.which === 'indoor' || this.which === 'cover' || this.which === 'summary';
  }

  // the indoor words' needs: the catalog, the formatters and the panel's room-name rule over the thermostat's name
  private get insideDeps(): InsideDeps {
    const {names, t, language, hass} = this.storeController.store;
    return {
      ...this.deps,
      name: room =>
        roomName(
          {
            key: room.key,
            configuredName: room.configuredName,
            thermostatName: String(hass?.states[room.climate]?.attributes.friendly_name ?? ''),
          },
          {names, t, language},
        ),
    };
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
  }

  private get size(): string {
    return this.dataset['size'] ?? 'l';
  }

  private open(): void {
    this.dispatchEvent(new SheetRequestEvent(SHEET[this.which], {sel: this.which, index: this.index}));
  }

  protected override render() {
    const state = this.loader.state;
    const month = state.status === 'ready' ? state.month : null;
    if (this.which === 'cover') return this.renderCover(month);
    if (this.which === 'costs') return this.renderCosts(state);
    if (this.which === 'devices') return this.renderDevices(state);
    if (this.which === 'rhythm') return this.renderRhythm(state);
    if (this.which === 'weather') return this.renderWeather(state);
    if (this.which === 'indoor') return this.renderIndoor(state);
    if (this.which === 'heatPump') return this.renderHeatPump(state);
    if (this.which === 'car') return this.renderCar(state);
    if (this.which === 'solar') return this.renderSolar(state);
    if (this.which === 'battery') return this.renderBattery(state);
    if (this.which === 'water') return this.renderWater(state);
    if (this.which === 'gas') return this.renderGas(state);
    if (this.which === 'figure') return this.renderFigure(state);
    if (this.which === 'summary') return this.renderSummary(state);
    return this.renderPower(state);
  }

  private get deps(): WordDeps {
    const {t, fmt, hass} = this.storeController.store;
    return {t, fmt, currency: hass?.config.currency ?? null};
  }

  // what a card says while its month is not there: being read, failed, or nothing read
  private waiting(state: MonthState): string {
    const {t} = this.storeController.store;
    if (state.status === 'loading') return t('review.loading');
    if (state.status === 'failed') return t('review.failed', {reason: state.reason});
    return t('review.nothing');
  }

  // a Review glass card: its title row (badge, name, the month's figure), its sentence, its body, and the tap over it
  private card(icon: IconName, title: string, figure: unknown, said: string, body: unknown) {
    const {t} = this.storeController.store;
    return html`<section class="rv-card hp-glass" aria-label=${title}>
      <div class="rv-head" aria-hidden="true">
        <span class="badge">${ico(icon, 22)}</span>
        <span class="name">${title}</span>
        ${figure ?? nothing}
      </div>
      <p class="headline">${said}</p>
      ${body}
      <button
        type="button"
        class="tap"
        aria-label=${[title, said].join(', ')}
        aria-description=${t('review.hint')}
        @click=${() => this.open()}
      ></button>
    </section>`;
  }

  // the costs: the sentence, the total, the price of a kWh and the cost per day, then where the prices come from
  private renderCosts(state: MonthState) {
    const {t} = this.storeController.store;
    const deps = this.deps;
    const month = state.status === 'ready' ? state.month : null;
    const total = month?.energy.cost.total ?? null;
    const figures = month ? costsFigures(month, deps) : [];
    const source = month ? costsSource(month, deps) : '';
    return this.card(
      'coin',
      t('review.costs.name'),
      total === null ? null : html`<span class="fig num">${cash(Math.abs(total), 'headline', deps)}</span>`,
      month ? costsHeadline(month, deps) : this.waiting(state),
      html`${
        figures.length
          ? html`<ul class="cells">
              ${figures.map(figure => this.cell(figure))}
            </ul>`
          : nothing
      }
      ${source ? html`<p class="rv-source">${source}</p>` : nothing}`,
    );
  }

  // where it went: the top uses as bars with their kWh and share, then everything else, or the one note when the devices report more than the meter
  private renderDevices(state: MonthState) {
    const {t} = this.storeController.store;
    const month = state.status === 'ready' ? state.month : null;
    const view = month ? whereView(month, this.deps) : null;
    return this.card(
      'flow',
      t('review.devices.name'),
      null,
      view ? view.headline : this.waiting(state),
      view
        ? html`<ul class="uses">
              ${view.bars.map(bar => this.useBar(bar, false))} ${view.rest ? this.useBar(view.rest, true) : nothing}
            </ul>
            ${view.overMeter ? html`<p class="rv-source">${t('review.devices.overMeter')}</p>` : nothing}`
        : nothing,
    );
  }

  // the day's rhythm: the kit's chart card over the month's 24 hours, the busiest hour marked on the curve and worded as its sub-line, in a region named by its title
  private renderRhythm(state: MonthState) {
    const {t, fmt} = this.storeController.store;
    const deps = this.deps;
    const month = state.status === 'ready' ? state.month : null;
    const title = t('review.rhythm.name');
    const mean = month ? meanPower(month) : null;
    const busiest = month?.energy.busiestHour ?? null;
    const said = month ? rhythmHeadline(month, deps) : this.waiting(state);
    return html`<section class="rv-wrap" aria-label=${title}>
      <hp-chart-card
        data-size=${this.size}
        .icon=${'clock'}
        .tone=${'energy'}
        .name=${title}
        .sub=${said}
        .figure=${mean === null ? '' : fmt.fixed(mean, 1)}
        .unit=${mean === null ? undefined : 'kW'}
        .points=${month ? rhythmPoints(month) : []}
        .now=${busiest === null ? undefined : RHYTHM_DAY + busiest * 3_600_000}
        .maxLabels=${3}
        .formatValue=${this.kwValue}
        .summary=${month ? rhythmSummary(month, deps) : undefined}
        .hint=${t('review.hint')}
        @card-open=${() => this.open()}
      ></hp-chart-card>
    </section>`;
  }

  private readonly kwValue = (v: number): string => this.storeController.store.fmt.fixed(v, 1);

  // the cover's chips: what the house used and what it cost, then the month's average outside once its weather is read
  private coverChips(month: ReviewMonth) {
    const weather = this.loader.weather;
    const outside = outsideChip(weather.status === 'ready' ? weather.weather : null, this.deps);
    const rooms = this.loader.indoor;
    const inside = insideChip(rooms.status === 'ready' ? rooms.indoor : null, this.deps);
    return [
      ...coverFigures(month, this.deps),
      ...(outside ? [{icon: 'wx' as const, text: outside}] : []),
      ...(inside ? [{icon: 'house' as const, text: inside}] : []),
    ];
  }

  // the weather: the month outside against its normal, its degree days and precipitation, then where they come from
  private renderWeather(state: MonthState) {
    const {t} = this.storeController.store;
    const deps = this.deps;
    const month = state.status === 'ready' ? state.month : null;
    const read = this.loader.weather;
    const weather = read.status === 'ready' ? read.weather : null;
    const mean = weather?.month?.mean ?? null;
    const figures = month && weather ? weatherFigures(month, weather, deps) : [];
    const source = weather ? weatherSource(weather, deps) : '';
    return this.card(
      'wx',
      t('review.weather.name'),
      mean === null ? null : html`<span class="fig num">${tempWords(mean, deps)}</span>`,
      month && weather ? weatherHeadline(month, weather, deps) : month ? t('review.loading') : this.waiting(state),
      html`${
        figures.length
          ? html`<ul class="cells">
              ${figures.map(figure => this.cell(figure))}
            </ul>`
          : nothing
      }
      ${source ? html`<p class="rv-source">${source}</p>` : nothing}`,
    );
  }

  // the heat pump: its use per degree day against last year, its electricity, heat and COP
  private renderHeatPump(state: MonthState) {
    const {t, fmt} = this.storeController.store;
    const deps = this.deps;
    const month = state.status === 'ready' ? state.month : null;
    const read = this.loader.appliances;
    const appliances = read.status === 'ready' ? read.appliances : null;
    const weatherRead = this.loader.weather;
    const weather = weatherRead.status === 'ready' ? weatherRead.weather : null;
    const hp = appliances?.heatPump ?? null;
    const figures = month && appliances ? heatPumpFigures(month, appliances, weather, deps) : [];
    return this.card(
      'fan',
      t('review.heatPump.name'),
      hp ? html`<span class="fig num">${kwhFigure(fmt, hp.electricity)}<small>kWh</small></span>` : null,
      month && read.status === 'ready' && weatherRead.status === 'ready'
        ? appliances
          ? heatPumpHeadline(month, appliances, weather, deps)
          : t('review.nothing')
        : month
          ? t('review.loading')
          : this.waiting(state),
      figures.length
        ? html`<ul class="cells">
            ${figures.map(figure => this.cell(figure))}
          </ul>`
        : nothing,
    );
  }

  // the car: km driven and kWh charged at home, per 100 km, what charging cost, the month's sessions
  private renderCar(state: MonthState) {
    const {t, fmt} = this.storeController.store;
    const deps = this.deps;
    const month = state.status === 'ready' ? state.month : null;
    const read = this.loader.appliances;
    const appliances = read.status === 'ready' ? read.appliances : null;
    const car = appliances?.car ?? null;
    const hub = this.loader.applianceSources;
    const cost = month && car ? chargingCost(month, car, hub.car?.charger?.stat ?? null, this.loader.uses) : null;
    const figures = month && appliances ? carFigures(month, appliances, cost, deps) : [];
    return this.card(
      'car',
      t('review.car.name'),
      car?.km != null ? html`<span class="fig num">${whole(fmt, car.km)}<small>km</small></span>` : null,
      month && read.status === 'ready'
        ? appliances
          ? carHeadline(appliances, deps)
          : t('review.nothing')
        : month
          ? t('review.loading')
          : this.waiting(state),
      figures.length
        ? html`<ul class="cells">
            ${figures.map(figure => this.cell(figure))}
          </ul>`
        : nothing,
    );
  }

  // the panels: what they made and the share the house used, the sunshine against normal, their highest power
  private renderSolar(state: MonthState) {
    const {t, fmt} = this.storeController.store;
    const deps = this.deps;
    const month = state.status === 'ready' ? state.month : null;
    const solar = month?.energy.storage?.solar ?? null;
    const weatherRead = this.loader.weather;
    const weather = weatherRead.status === 'ready' ? weatherRead.weather : null;
    const figures = month ? solarFigures(month, weather, deps) : [];
    return this.card(
      'lsun',
      t('review.solar.name'),
      solar ? html`<span class="fig num">${kwhFigure(fmt, solar.produced)}<small>kWh</small></span>` : null,
      month ? (solar ? solarHeadline(month, deps) : t('review.nothing')) : this.waiting(state),
      figures.length
        ? html`<ul class="cells">
            ${figures.map(figure => this.cell(figure))}
          </ul>`
        : nothing,
    );
  }

  // the batteries: what they gave back and its share of what they took, what they were worth
  private renderBattery(state: MonthState) {
    const {t, fmt} = this.storeController.store;
    const deps = this.deps;
    const month = state.status === 'ready' ? state.month : null;
    const batteries = month?.energy.storage?.batteries ?? [];
    const figures = month ? batteryFigures(month, deps) : [];
    return this.card(
      'batt',
      t('review.battery.name'),
      batteries.length
        ? html`<span class="fig num">${kwhFigure(fmt, batteryTotals(batteries).discharged)}<small>kWh</small></span>`
        : null,
      month ? (batteries.length ? batteryHeadline(month, deps) : t('review.nothing')) : this.waiting(state),
      figures.length
        ? html`<ul class="cells">
            ${figures.map(figure => this.cell(figure))}
          </ul>`
        : nothing,
    );
  }

  // a household's own figure: its value as the figure, its sentence against last year (or that the sensor keeps no statistics)
  private renderFigure(state: MonthState) {
    const {t, config} = this.storeController.store;
    const deps = this.deps;
    const spec = config.review.figures[this.index];
    const month = state.status === 'ready' ? state.month : null;
    const read = this.loader.figures;
    const fig = read.status === 'ready' ? (read.figures?.[this.index] ?? null) : null;
    const icon: IconName = spec?.icon && spec.icon in ICONS ? (spec.icon as IconName) : 'calcheck';
    const value = fig?.now?.value ?? null;
    return this.card(
      icon,
      spec?.name ?? '',
      fig && value !== null ? html`<span class="fig num">${valueWords(fig, value, deps)}</span>` : null,
      month && read.status === 'ready'
        ? fig
          ? figureHeadline(month, fig, deps)
          : t('review.figure.nothing', {kind: month.period.kind})
        : month
          ? t('review.loading')
          : this.waiting(state),
      nothing,
    );
  }

  // the water: what the house used against last year, and per day
  private renderWater(state: MonthState) {
    const {t} = this.storeController.store;
    const deps = this.deps;
    const month = state.status === 'ready' ? state.month : null;
    const water = month?.energy.utilities.water ?? null;
    const figures = month ? waterFigures(month, deps) : [];
    const [value, unit] = water ? [amountOf(deps, water.total, null), water.unit] : [];
    return this.card(
      'drop',
      t('review.water.name'),
      water ? html`<span class="fig num">${value}<small>${unit}</small></span>` : null,
      month ? (water ? waterHeadline(month, deps) : t('review.nothing')) : this.waiting(state),
      figures.length
        ? html`<ul class="cells">
            ${figures.map(figure => this.cell(figure))}
          </ul>`
        : nothing,
    );
  }

  // the gas: what the house used against last year, per degree day, and its split into heating and hot water with cooking
  private renderGas(state: MonthState) {
    const {t, config} = this.storeController.store;
    const deps = this.deps;
    const month = state.status === 'ready' ? state.month : null;
    const gas = month?.energy.utilities.gas ?? null;
    const weatherRead = this.loader.weather;
    const weather = weatherRead.status === 'ready' ? weatherRead.weather : null;
    const split =
      month && weatherRead.status === 'ready' ? splitOf(month, weather, config.review.gasHotWaterOnly) : null;
    const figures = month && weatherRead.status === 'ready' ? gasFigures(month, weather, split, deps) : [];
    const note = month && weatherRead.status === 'ready' ? gasSplitNote(month, split, deps) : '';
    return this.card(
      'lflame',
      t('review.gas.name'),
      gas
        ? html`<span class="fig num"
            >${amountOf(deps, gas.total, null)}${gas.unit ? html`<small>${gas.unit}</small>` : nothing}</span
          >`
        : null,
      month ? (gas ? gasHeadline(month, deps) : t('review.nothing')) : this.waiting(state),
      html`${
        figures.length
          ? html`<ul class="cells">
              ${figures.map(figure => this.cell(figure))}
            </ul>`
          : nothing
      }
      ${note ? html`<p class="rv-source">${note}</p>` : nothing}`,
    );
  }

  // indoors: the house's median inside with its warmest and coolest room, the humidity
  private renderIndoor(state: MonthState) {
    const {t} = this.storeController.store;
    const deps = this.insideDeps;
    const month = state.status === 'ready' ? state.month : null;
    const read = this.loader.indoor;
    const indoor = read.status === 'ready' ? read.indoor : null;
    const figures = month && indoor ? indoorFigures(month, indoor, deps) : [];
    const said =
      read.status === 'ready' ? indoorHeadline(indoor, deps) : month ? t('review.loading') : this.waiting(state);
    return this.card(
      'therm',
      t('review.indoor.name'),
      indoor?.median == null ? null : html`<span class="fig num">${tempWords(indoor.median, deps)}</span>`,
      said,
      figures.length
        ? html`<ul class="cells">
            ${figures.map(figure => this.cell(figure))}
          </ul>`
        : nothing,
    );
  }

  private useBar(bar: UseBar, rest: boolean) {
    return html`<li class=${classMap({use: true, rest})}>
      <span class="use-name" aria-hidden="true">${bar.name}</span>
      <span class="use-fig num" aria-hidden="true">${bar.kwh} · ${bar.share}</span>
      <span class="use-bar" aria-hidden="true"
        ><i style=${styleMap({width: `${Math.max(2, bar.width * 100)}%`})}></i
      ></span>
      <span class="sr">${bar.spoken}</span>
    </li>`;
  }

  // the cover: the month's name in the display size, "How the house did", the month's key figures as the hero's chips
  private renderCover(month: ReviewMonth | null) {
    const {t, fmt} = this.storeController.store;
    const period = this.loader.period;
    // the month's name large, its year small beside it, as a figure and its unit; a year's name alone, "so far" beside it while it runs
    const [name, year] =
      period.kind === 'month'
        ? monthParts(period, fmt)
        : [monthName(period, {t, fmt}), month?.window.sofar ? t('review.cover.sofar') : ''];
    return html`<hp-hero-card
      data-size=${this.size}
      .icon=${'calcheck'}
      .tone=${'energy'}
      .name=${t('review.title')}
      .figure=${name}
      .unit=${year}
      .sub=${t('review.cover.sub')}
      .chips=${month ? this.coverChips(month) : []}
      .hint=${t(period.kind === 'year' ? 'review.cover.yearHint' : 'review.cover.hint')}
      @card-open=${() => this.open()}
    ></hp-hero-card>`;
  }

  // the electricity card: its sentence first, the strip of thirteen months, then used, from the grid and the base load, each with its comparison
  private renderPower(state: MonthState) {
    const {t, fmt} = this.storeController.store;
    const month = state.status === 'ready' ? state.month : null;
    const deps = {t, fmt};
    const title = t('review.power.name');
    const said =
      month === null
        ? state.status === 'loading'
          ? t('review.loading')
          : state.status === 'failed'
            ? t('review.failed', {reason: state.reason})
            : t('review.nothing')
        : powerHeadline(month, deps);
    const figures = month ? powerFigures(month, deps) : [];
    const strip = month ? stripView(month.strip, deps) : null;
    return html`<section class="rv-card hp-glass" aria-label=${title}>
      <div class="rv-head" aria-hidden="true">
        <span class="badge">${ico('bolt', 22)}</span>
        <span class="name">${title}</span>
        ${month ? html`<span class="fig num">${kwhFigure(fmt, month.energy.used)}<small>kWh</small></span>` : nothing}
      </div>
      <p class="headline">${said}</p>
      ${
        strip
          ? html`<div class="strip" aria-hidden="true" style=${styleMap({'--n': String(strip.bars.length)})}>
                ${strip.bars.map(
                  bar =>
                    html`<span class=${classMap({bar: true, current: bar.current, unknown: !bar.known})}
                      ><span class="pair"
                        >${
                          bar.before === undefined
                            ? nothing
                            : html`<i
                                class="before"
                                style=${styleMap({height: `${bar.before === null ? 0 : Math.max(4, bar.before * 100)}%`})}
                              ></i>`
                        }<i style=${styleMap({height: `${Math.max(bar.known ? 4 : 0, bar.height * 100)}%`})}></i></span
                      ><small>${bar.label}</small></span
                    >`,
                )}
              </div>
              <p class="sr">
                ${t(month?.period.kind === 'year' ? 'review.strip.year' : 'review.strip')}: ${strip.spoken}
              </p>`
          : nothing
      }
      ${
        figures.length
          ? html`<ul class="cells">
              ${figures.map(figure => this.cell(figure))}
            </ul>`
          : nothing
      }
      <button
        type="button"
        class="tap"
        aria-label=${[title, said].join(', ')}
        aria-description=${t('review.hint')}
        @click=${() => this.open()}
      ></button>
    </section>`;
  }

  // what the summary is asked from: the period's observations in English, their hash and the panel's language; null while a read is not in
  private summaryAsk(): SummaryAsk | null {
    const inputs = this.loader.observationInputs;
    if (!inputs) return null;
    const {hass, isFrench} = this.storeController.store;
    const lines = observations(inputs, englishWords(hass?.config.time_zone ?? 'UTC', hass?.config.currency ?? null));
    return {
      key: this.loader.periodKey,
      observations: lines,
      hash: observationsHash(lines),
      lang: isFrench ? 'fr' : 'en',
    };
  }

  // the summary written by AI: "In short", the text (or what is happening), the label that says who wrote it, and Write, Write again or Cancel; the figures it is written from open in its sheet
  private renderSummary(state: MonthState) {
    const {t} = this.storeController.store;
    const title = t('review.summary.name');
    const ask = state.status === 'ready' && state.month ? this.summaryAsk() : null;
    const summary = ask ? this.loader.summary(ask) : null;
    const status = summary?.status ?? null;
    const said =
      summary === null
        ? state.status === 'ready' && state.month
          ? t('review.loading')
          : this.waiting(state)
        : summary.status === 'shown'
          ? summary.text
          : summary.status === 'failed'
            ? t(summary.reason === 'timeout' ? 'review.summary.timeout' : 'review.summary.unavailable')
            : t(`review.summary.${summary.status}`);
    const action =
      status === 'writing'
        ? html`<button type="button" class="abtn" @click=${() => ask && this.loader.cancelSummary(ask.key)}>
            ${t('review.summary.cancel')}
          </button>`
        : html`<button
            type="button"
            class="abtn primary"
            ?disabled=${ask === null}
            @click=${() => ask && this.loader.writeSummary(ask)}
          >
            ${t(status === 'shown' || status === 'rejected' || status === 'failed' ? 'review.summary.again' : 'review.summary.write')}
          </button>`;
    return html`<section
      class="rv-card hp-glass rv-summary"
      aria-label=${title}
      aria-busy=${status === 'writing' ? 'true' : 'false'}
    >
      <div class="rv-head" aria-hidden="true">
        <span class="badge">${ico('ask', 22)}</span>
        <span class="name">${title}</span>
      </div>
      <div class="summary-text" aria-live="polite" data-status=${status ?? 'waiting'}>
        ${said.split(/\n\s*\n/).map(paragraph => html`<p class="headline">${paragraph}</p>`)}
      </div>
      <div class="summary-foot">
        <span class="ai-label">${t('review.summary.label')}</span>
        <button type="button" class="abtn" @click=${() => this.open()}>${t('review.summary.figures')}</button>
        ${action}
      </div>
    </section>`;
  }

  private cell(figure: FigureView) {
    return html`<li class="cell">
      <span class="label" aria-hidden="true">${figure.label}</span>
      <span class="value num" aria-hidden="true">${figure.value}</span>
      ${figure.delta ? html`<span class="rv-delta" data-direction=${figure.direction ?? ''} aria-hidden="true">${figure.delta}</span>` : nothing}
      <span class="sr">${figure.spoken}</span>
    </li>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-review-item': ReviewItemElement;
  }
}

if (!customElements.get('hp-review-item')) customElements.define('hp-review-item', ReviewItemElement);
