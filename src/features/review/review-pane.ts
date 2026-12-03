// <hp-review-pane>: the sheets of the Review page (spec 45, Reviews 7 to 10), each its chart first and then every figure in a table:
// - the electricity sheet: the use per day as stacked bars (from the grid, solar used directly, from the battery; returned under the axis), then the month's figures with what each is compared with and the change;
// - the Costs sheet: the cost per day, then bought, sold, the fixed costs, the total, the price of a kWh and the cost per day;
// - the Where it went sheet: the uses as horizontal bars, then every use ranked with its energy, share, cost and change, a device's children indented under it.
// - the Weather sheet: the daily mean in its low-to-high band beside the normal, the precipitation per day, every figure against the normal, and the source line;
// - the Indoors sheet: every room's median, low, high, humidity, CO₂ and hours above 1000 ppm in a table sorted by any column, with its days as small bars (a room with no row "No readings", last);
// - the Heat pump sheet: its electricity per day as bars against the day's degree days as a line, then every figure; the Car sheet: the km of each day, the charging sessions, then every figure;
// - the Solar sheet: the production of each day, then every figure; the Battery sheet: what the batteries took and gave each day, then every figure, a table per battery when there are several;
// - a household's own figure: its value each day, then the figure against last year and its highest day;
// - the Water sheet: the water of each day, then every figure; the Gas sheet: each day's gas against its degree days with the fitted line, then every figure, the split and whether it could be made;
// - the Rhythm sheet: the month's average power by hour of day beside the month before's, dashed (the hours in a table for a screen reader), then the busiest hour and the highest hours of import and export.
// The page itself is the shell's (a header bar and the page grid of `<hp-review-item>`s); a card asks for a sheet, which this element, drawn after the grid by the descriptor's `dashboard.sheets`, answers (ADR 0021).
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the month's document and its words; a chart's options are data (charts.ts) built in `willUpdate` once per sheet, month, theme and language, the colours resolved from the
// tokens here; the month is the page hub's (`ReviewLoader`), read while a sheet is open. A sheet exists only while open, so a closed sheet holds no chart.
// Must not: draw the page or a card, compute a figure, hold a string the household reads, call the API (the hub reads), or open a sheet (it asks).
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import '../../ui/chart.ts'; // defines <hp-chart>
import type {MessageKey} from '../../core/i18n/en.ts';
import {power} from '../../core/i18n/format.ts';
import type {ChartOptions} from '../../ui/chart-options.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import {ICONS, type IconName} from '../../ui/icons.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {costOptions, dailyOptions, usesOptions, type ReviewChartDeps, type ReviewTokens} from './charts.ts';
import {costsHeadline, costsSheetFigures} from './costs.ts';
import {monthName, periodWords, REVIEW_COLOR} from './dashboard.ts';
import {ReviewLoader} from './loader.ts';
import type {ReviewMonth} from './model.ts';
import paneOwn from './review-pane.element.css?inline';
import {rhythmFigures, rhythmHeadline, rhythmOptions} from './rhythm.ts';
import {precipOptions, temperatureOptions, weatherHeadline, weatherSheetFigures, weatherSource} from './outside.ts';
import {
  ABOUT_SHEET,
  BATTERY_SHEET,
  CAR_SHEET,
  COSTS_SHEET,
  DEVICES_SHEET,
  FIGURE_SHEET,
  SUMMARY_SHEET,
  GAS_SHEET,
  HEAT_PUMP_SHEET,
  INDOOR_SHEET,
  POWER_SHEET,
  RHYTHM_SHEET,
  SOLAR_SHEET,
  WATER_SHEET,
  WEATHER_SHEET,
} from './sheets.ts';
import {
  gasHeadline,
  gasOptions,
  gasSheetFigures,
  gasSplitNote,
  splitOf,
  waterFigures,
  waterHeadline,
  waterOptions,
} from './utility-words.ts';
import {
  batteryHeadline,
  batteryName,
  batteryOptions,
  batterySheetFigures,
  oneBatteryFigures,
  solarFigures,
  solarHeadline,
  solarOptions,
} from './storage-words.ts';
import {
  carFigures,
  carHeadline,
  chargingCost,
  heatPumpFigures,
  heatPumpHeadline,
  heatPumpOptions,
  kmOptions,
  sessionRows,
} from './appliance-words.ts';
import type {CarPeriod, ReviewAppliances} from './appliances.ts';
import {roomRows, type InsideDeps, type RoomColumn, indoorHeadline} from './inside.ts';
import type {ReviewIndoor} from './indoor.ts';
import {roomName} from '../../core/i18n/room-name.ts';
import type {MonthWeather} from './weather.ts';
import {figureHeadline, figureOptions, figureSheetFigures} from './figure-words.ts';
import type {ReviewFigure} from './figures.ts';
import {aboutView} from './about.ts';
import {observations} from './observations.ts';
import {useRows, whereView} from './uses.ts';
import {powerHeadline, powerSheetFigures, type FigureView, type WordDeps} from './words.ts';

/** A sheet the pane draws. */
type ReviewSheet =
  | typeof POWER_SHEET
  | typeof COSTS_SHEET
  | typeof DEVICES_SHEET
  | typeof RHYTHM_SHEET
  | typeof WEATHER_SHEET
  | typeof INDOOR_SHEET
  | typeof HEAT_PUMP_SHEET
  | typeof CAR_SHEET
  | typeof SOLAR_SHEET
  | typeof BATTERY_SHEET
  | typeof WATER_SHEET
  | typeof GAS_SHEET
  | typeof FIGURE_SHEET
  | typeof SUMMARY_SHEET
  | typeof ABOUT_SHEET;

/** What a sheet's chart may read beside the month: the month before (Rhythm), the month's weather (Weather, Heat pump, Gas), the heat pump and the car, and `review.gas_use`. */
interface Beside {
  before: ReviewMonth | null;
  weather: MonthWeather | null;
  appliances: ReviewAppliances | null;
  hotWaterOnly: boolean;
  /** The household's figure the sheet shows. */
  figure: ReviewFigure | null;
}

// each sheet's badge, title, chart and the chart's heading
const SHEETS: Record<
  ReviewSheet,
  {
    icon: IconName;
    title: MessageKey;
    chart: MessageKey;
    options: (month: ReviewMonth, deps: ReviewChartDeps, beside: Beside) => ChartOptions | null;
    /** A second chart under the first (the Weather's precipitation). */
    second?: {chart: MessageKey; options: (deps: ReviewChartDeps, beside: Beside) => ChartOptions | null};
  }
> = {
  [POWER_SHEET]: {icon: 'bolt', title: 'review.power.name', chart: 'review.perDay', options: dailyOptions},
  [COSTS_SHEET]: {icon: 'coin', title: 'review.costs.name', chart: 'review.costs.perDay', options: costOptions},
  [DEVICES_SHEET]: {icon: 'flow', title: 'review.devices.name', chart: 'review.devices.byUse', options: usesOptions},
  [RHYTHM_SHEET]: {
    icon: 'clock',
    title: 'review.rhythm.name',
    chart: 'review.rhythm.chart',
    options: (month, deps, {before}) => rhythmOptions(month, before, deps),
  },
  [WEATHER_SHEET]: {
    icon: 'wx',
    title: 'review.weather.name',
    chart: 'review.weather.chart',
    options: (_month, deps, {weather}) => (weather?.month ? temperatureOptions(weather.month, deps) : null),
    second: {
      chart: 'review.weather.precipChart',
      options: (deps, {weather}) =>
        weather?.month && weather.month.precip !== null ? precipOptions(weather.month, deps) : null,
    },
  },
  [INDOOR_SHEET]: {icon: 'therm', title: 'review.indoor.name', chart: 'review.indoor.rooms', options: () => null},
  [HEAT_PUMP_SHEET]: {
    icon: 'fan',
    title: 'review.heatPump.name',
    chart: 'review.heatPump.chart',
    options: (_month, deps, {appliances, weather}) =>
      appliances?.heatPump ? heatPumpOptions(appliances.heatPump, weather, deps) : null,
  },
  [CAR_SHEET]: {
    icon: 'car',
    title: 'review.car.name',
    chart: 'review.car.chart',
    options: (_month, deps, {appliances}) =>
      appliances?.car && appliances.car.km !== null ? kmOptions(appliances.car, deps) : null,
  },
  [SOLAR_SHEET]: {
    icon: 'lsun',
    title: 'review.solar.name',
    chart: 'review.solar.chart',
    options: (month, deps) => (month.energy.storage?.solar ? solarOptions(month.energy, deps) : null),
  },
  [BATTERY_SHEET]: {
    icon: 'batt',
    title: 'review.battery.name',
    chart: 'review.battery.chart',
    options: (month, deps) => (month.energy.storage?.batteries.length ? batteryOptions(month.energy, deps) : null),
  },
  [WATER_SHEET]: {
    icon: 'drop',
    title: 'review.water.name',
    chart: 'review.water.chart',
    options: (month, deps) => (month.energy.utilities.water ? waterOptions(month, deps) : null),
  },
  [GAS_SHEET]: {
    icon: 'lflame',
    title: 'review.gas.name',
    chart: 'review.gas.chart',
    options: (month, deps, {weather, hotWaterOnly}) =>
      month.energy.utilities.gas && weather?.month
        ? gasOptions(month, weather, splitOf(month, weather, hotWaterOnly), deps)
        : null,
  },
  // the badge and the title are the figure's own (`figureHead`)
  [FIGURE_SHEET]: {
    icon: 'calcheck',
    title: 'review.title',
    chart: 'review.figure.chart',
    options: (_month, deps, {figure}) => (figure?.now ? figureOptions(figure, deps) : null),
  },
  // no chart: the observations the summary is written from, as sentences
  [SUMMARY_SHEET]: {icon: 'ask', title: 'review.summary.sheet', chart: 'review.summary.sheet', options: () => null},
  // no chart: where the figures come from, what was left out, what leaves the house
  [ABOUT_SHEET]: {icon: 'calcheck', title: 'review.about.title', chart: 'review.about.title', options: () => null},
};

// the rooms' table's columns, in order; the name sorts up, every figure down at first
const ROOM_COLUMNS: readonly RoomColumn[] = ['name', 'median', 'low', 'high', 'humidity', 'co2', 'co2High'];

export class ReviewPane extends LitElement {
  static override properties = {
    sheet: {},
    figure: {type: Number},
    sortBy: {state: true},
    descending: {state: true},
  };
  /** Bound by the descriptor to the sheet host: the Review sheet on screen, or null. */
  declare sheet: ReviewSheet | null;
  /** Bound by the descriptor: which of the household's figures a figure's sheet shows. */
  declare figure: number;
  // the Indoors table's order: its column and direction
  declare sortBy: RoomColumn;
  declare descending: boolean;

  static override styles = [common, unsafeCSS(forShadow(paneOwn))];

  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly appearance = new AppearanceConsumer(this);
  private readonly loader = new ReviewLoader(this, () => this.storeController.store);
  // the open sheet's chart options, built once for a sheet, a month, a theme and a language
  private built:
    | (Omit<Beside, 'hotWaterOnly' | 'figure'> & {
        figure: ReviewFigure | null;
        month: ReviewMonth;
        base: string;
        options: ChartOptions | null;
        second: ChartOptions | null;
      })
    | undefined;

  constructor() {
    super();
    this.sheet = null;
    this.figure = 0;
    this.sortBy = 'median';
    this.descending = true;
  }

  /** The loader reads the month while a sheet is open. */
  get shown(): boolean {
    return this.sheet !== null;
  }

  /** The Rhythm sheet draws the month before beside the month on screen, so the loader reads it too. */
  get withPrevious(): boolean {
    return this.sheet === RHYTHM_SHEET;
  }

  /** The Weather, Heat pump, Solar and Gas sheets draw the month's weather, so the loader reads it. */
  get withWeather(): boolean {
    return (
      this.sheet === WEATHER_SHEET ||
      this.sheet === HEAT_PUMP_SHEET ||
      this.sheet === SOLAR_SHEET ||
      this.sheet === GAS_SHEET ||
      this.sheet === SUMMARY_SHEET ||
      this.sheet === ABOUT_SHEET
    );
  }

  /** The Heat pump and Car sheets draw them, so the loader reads them. */
  get withAppliances(): boolean {
    return this.sheet === HEAT_PUMP_SHEET || this.sheet === CAR_SHEET || this.sheet === SUMMARY_SHEET;
  }

  // the period's heat pump and car, once read, for their sheets
  private get appliancesNow(): ReviewAppliances | null {
    if (!this.withAppliances) return null;
    const state = this.loader.appliances;
    return state.status === 'ready' ? state.appliances : null;
  }

  /** A figure's sheet draws the household's figures, so the loader reads them. */
  get withFigures(): boolean {
    return this.sheet === FIGURE_SHEET;
  }

  // the figure on screen, once read, for its sheet
  private get figureNow(): ReviewFigure | null {
    if (!this.withFigures) return null;
    const state = this.loader.figures;
    return state.status === 'ready' ? (state.figures?.[this.figure] ?? null) : null;
  }

  /** The Indoors sheet draws the month's rooms, so the loader reads them. */
  get withIndoor(): boolean {
    return this.sheet === INDOOR_SHEET || this.sheet === SUMMARY_SHEET || this.sheet === ABOUT_SHEET;
  }

  // the month's weather, once read, for the Weather sheet
  private get weatherNow(): MonthWeather | null {
    if (!this.withWeather) return null;
    const state = this.loader.weather;
    return state.status === 'ready' ? state.weather : null;
  }

  // the month before, once read, for the Rhythm sheet; null for any other sheet or before it arrives
  private get monthBefore(): ReviewMonth | null {
    if (!this.withPrevious) return null;
    const state = this.loader.previous;
    return state.status === 'ready' ? state.month : null;
  }

  private get deps(): WordDeps {
    const {t, fmt, hass} = this.storeController.store;
    return {t, fmt, currency: hass?.config.currency ?? null};
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('sheet')) {
      if (this.sheet) this.storeController.resume();
      else this.storeController.pause();
    }
    const state = this.loader.state;
    const month = state.status === 'ready' ? state.month : null;
    if (!this.sheet || !month) return;
    const {store} = this.storeController;
    const compact = this.appearance.value?.compact === true;
    const base = `${this.sheet}/${this.appearance.value?.theme ?? 'light'}/${store.language}/${compact}`;
    const before = this.monthBefore;
    const weather = this.weatherNow;
    const appliances = this.appliancesNow;
    const figure = this.figureNow;
    const b = this.built;
    if (
      b?.month === month &&
      b.before === before &&
      b.weather === weather &&
      b.appliances === appliances &&
      b.figure === figure &&
      b.base === base
    )
      return;
    const style = getComputedStyle(this);
    const token = (name: string) => style.getPropertyValue(name).trim();
    const tokens: ReviewTokens = {
      grid: token('--c-grid'),
      solar: token('--c-solar'),
      battery: token('--c-battery'),
      returned: token('--c-return'),
      card: token('--card'),
      accent: token('--c-home'),
    };
    const {currency} = this.deps;
    const deps = {fmt: store.fmt, t: store.t, tokens, compact, currency};
    const beside = {before, weather, appliances, hotWaterOnly: store.config.review.gasHotWaterOnly, figure};
    const own = SHEETS[this.sheet];
    this.built = {
      month,
      before,
      weather,
      appliances,
      figure,
      base,
      options: own.options(month, deps, beside),
      second: own.second ? own.second.options(deps, beside) : null,
    };
  }

  protected override render() {
    const sheet = this.sheet;
    if (!sheet) return nothing;
    const {t, fmt} = this.storeController.store;
    const state = this.loader.state;
    const month = state.status === 'ready' ? state.month : null;
    const words = periodWords(this.loader.period, {t, fmt, now: Date.now()});
    const own = SHEETS[sheet];
    const spec = sheet === FIGURE_SHEET ? this.storeController.store.config.review.figures[this.figure] : undefined;
    const icon: IconName = spec?.icon && spec.icon in ICONS ? (spec.icon as IconName) : own.icon;
    return html`<hp-sheet
      .open=${true}
      .icon=${icon}
      .color=${REVIEW_COLOR}
      .heading=${spec ? spec.name : t(own.title)}
      .closeLabel=${t('review.close')}
      @sheet-close=${this.dismiss}
    >
      <div slot="sub">${words}</div>
      ${month ? this.renderSheet(sheet, month) : html`<p class="rv-note">${t(state.status === 'loading' ? 'review.loading' : 'review.nothing')}</p>`}
    </hp-sheet>`;
  }

  private renderSheet(sheet: ReviewSheet, month: ReviewMonth) {
    const deps = this.deps;
    const {t} = deps;
    const block = (key: MessageKey, options: ChartOptions | null | undefined) => {
      const label = t(key);
      return options
        ? html`<section class="block" aria-label=${label}>
            <h3>${label}</h3>
            <hp-chart .options=${options} .height=${240} .label=${label}></hp-chart>
          </section>`
        : nothing;
    };
    const chart = block(SHEETS[sheet].chart, this.built?.options);
    if (sheet === WEATHER_SHEET) {
      const weather = this.weatherNow;
      const second = SHEETS[WEATHER_SHEET].second;
      if (!weather) return html`<p class="rv-note">${t('review.loading')}</p>`;
      return html`<p class="headline">${weatherHeadline(month, weather, deps)}</p>
        ${chart} ${second ? block(second.chart, this.built?.second) : nothing}
        ${this.figureTable(weatherSheetFigures(month, weather, deps))}
        <p class="rv-note">${weatherSource(weather, deps)}</p>`;
    }
    if (sheet === INDOOR_SHEET) {
      const read = this.loader.indoor;
      if (read.status !== 'ready') return html`<p class="rv-note">${t('review.loading')}</p>`;
      const indoor = read.indoor;
      const words = this.insideDeps;
      return html`<p class="headline">${indoorHeadline(indoor, words)}</p>
        ${indoor ? this.roomTable(indoor, words) : nothing}`;
    }
    if (sheet === HEAT_PUMP_SHEET || sheet === CAR_SHEET) {
      const read = this.loader.appliances;
      const weather = this.weatherNow;
      if (read.status !== 'ready' || (sheet === HEAT_PUMP_SHEET && this.loader.weather.status !== 'ready'))
        return html`<p class="rv-note">${t('review.loading')}</p>`;
      const appliances = read.appliances;
      if (!appliances) return html`<p class="rv-note">${t('review.nothing')}</p>`;
      if (sheet === HEAT_PUMP_SHEET)
        return html`<p class="headline">${heatPumpHeadline(month, appliances, weather, deps)}</p>
          ${chart} ${this.figureTable(heatPumpFigures(month, appliances, weather, deps))}`;
      const car = appliances.car;
      const cost = car
        ? chargingCost(month, car, this.loader.applianceSources.car?.charger?.stat ?? null, this.loader.uses)
        : null;
      return html`<p class="headline">${carHeadline(appliances, deps)}</p>
        ${chart} ${car && car.sessions.length ? this.sessionTable(car) : nothing}
        ${this.figureTable(carFigures(month, appliances, cost, deps))}`;
    }
    if (sheet === SOLAR_SHEET)
      return html`<p class="headline">${solarHeadline(month, deps)}</p>
        ${chart} ${this.figureTable(solarFigures(month, this.weatherNow, deps))}`;
    if (sheet === BATTERY_SHEET) {
      const batteries = month.energy.storage?.batteries ?? [];
      // what they did together against last year (one battery's own figures with it); several: a table each after
      return html`<p class="headline">${batteryHeadline(month, deps)}</p>
        ${chart} ${this.figureTable(batterySheetFigures(month, deps))}
        ${
          batteries.length > 1
            ? batteries.map((battery, i) =>
                this.figureTable(oneBatteryFigures(month, battery, deps), false, batteryName(battery, i, deps)),
              )
            : nothing
        }`;
    }
    if (sheet === FIGURE_SHEET) {
      const read = this.loader.figures;
      if (read.status !== 'ready') return html`<p class="rv-note">${t('review.loading')}</p>`;
      const figure = this.figureNow;
      if (!figure) return html`<p class="rv-note">${t('review.figure.nothing', {kind: month.period.kind})}</p>`;
      return html`<p class="headline">${figureHeadline(month, figure, deps)}</p>
        ${chart} ${this.figureTable(figureSheetFigures(month, figure, deps))}`;
    }
    if (sheet === ABOUT_SHEET) {
      const [weather, indoor] = [this.loader.weather, this.loader.indoor];
      if (weather.status !== 'ready' || indoor.status !== 'ready')
        return html`<p class="rv-note">${t('review.loading')}</p>`;
      const {config, hass} = this.storeController.store;
      const placed = hass?.config.latitude != null && hass.config.longitude != null;
      const view = aboutView(
        {
          month,
          sources: this.loader.sources,
          weather: weather.weather,
          indoor: indoor.indoor,
          maxHourKwh: config.review.maxHourKwh,
          openMeteo: config.review.openMeteo && placed,
          summary: this.loader.summaryEntity !== null,
          figures: config.review.figures.length > 0,
        },
        this.insideDeps,
      );
      const list = (key: MessageKey, lines: string[]) => {
        const label = t(key);
        return html`<section class="block" aria-label=${label}>
          <h3>${label}</h3>
          <ul class="observations">
            ${lines.map(line => html`<li>${line}</li>`)}
          </ul>
        </section>`;
      };
      return html`${list('review.about.sources', view.sources)} ${list('review.about.leftOut', view.leftOut)}
      ${list('review.about.privacy', view.privacy)}`;
    }
    if (sheet === SUMMARY_SHEET) {
      const inputs = this.loader.observationInputs;
      if (!inputs) return html`<p class="rv-note">${t('review.loading')}</p>`;
      return html`<p class="rv-note">${t('review.summary.sheetNote')}</p>
        <ul class="observations">
          ${observations(inputs, deps).map(line => html`<li>${line}</li>`)}
        </ul>`;
    }
    if (sheet === WATER_SHEET)
      return html`<p class="headline">${waterHeadline(month, deps)}</p>
        ${chart} ${this.figureTable(waterFigures(month, deps))}`;
    if (sheet === GAS_SHEET) {
      if (this.loader.weather.status !== 'ready') return html`<p class="rv-note">${t('review.loading')}</p>`;
      const weather = this.weatherNow;
      const split = splitOf(month, weather, this.storeController.store.config.review.gasHotWaterOnly);
      const note = gasSplitNote(month, split, deps);
      return html`<p class="headline">${gasHeadline(month, deps)}</p>
        ${chart} ${note ? html`<p class="rv-note">${note}</p>` : nothing}
        ${this.figureTable(gasSheetFigures(month, weather, split, deps))}`;
    }
    if (sheet === RHYTHM_SHEET)
      return html`<p class="headline">${rhythmHeadline(month, deps)}</p>
        ${chart} ${this.hourTable(month)} ${this.figureTable(rhythmFigures(month, deps), false)}`;
    if (sheet === DEVICES_SHEET) {
      const view = whereView(month, deps);
      return html`<p class="headline">${view.headline}</p>
        ${chart} ${view.overMeter ? html`<p class="rv-note">${t('review.devices.overMeter')}</p>` : nothing}
        ${this.useTable(month)}`;
    }
    const headline = sheet === COSTS_SHEET ? costsHeadline(month, deps) : powerHeadline(month, deps);
    const figures = sheet === COSTS_SHEET ? costsSheetFigures(month, deps) : powerSheetFigures(month, deps);
    return html`<p class="headline">${headline}</p>
      ${chart} ${this.figureTable(figures)}`;
  }

  // the figures' table: each figure, and what it is compared with and the change unless the sheet compares nothing (`compared` false: the Rhythm's hours, a battery's own); `title` names it (a battery's)
  private figureTable(figures: readonly FigureView[], compared = true, title?: string) {
    const {t} = this.storeController.store;
    const heading = title ?? t('review.details');
    return html`<section class="block" aria-label=${heading}>
      <h3>${heading}</h3>
      <table class="figures">
        <thead>
          <tr>
            <th scope="col">${t('review.col.figure')}</th>
            <th scope="col">${t(this.loader.period.kind === 'year' ? 'review.col.year' : 'review.col.month')}</th>
            ${
              compared
                ? html`<th scope="col">${t('review.col.ref')}</th>
                    <th scope="col">${t('review.col.change')}</th>`
                : nothing
            }
          </tr>
        </thead>
        <tbody>
          ${figures.map(
            figure =>
              html`<tr data-figure=${figure.key}>
                <th scope="row">${figure.label}</th>
                <td class="num">${figure.value}</td>
                ${
                  compared
                    ? html`<td>
                          ${figure.ref ? html`${figure.ref}<br /><span class="num">${figure.refValue}</span>` : '—'}
                        </td>
                        <td class="num" data-direction=${figure.direction ?? ''}>${figure.delta || '—'}</td>`
                    : nothing
                }
              </tr>`,
          )}
        </tbody>
      </table>
    </section>`;
  }

  // the indoor words' needs: the panel's one room-name rule over the thermostat's name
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

  // a column's header: a button that sorts by it, down first (up for the name), and the other way when pressed again
  private readonly sort = (column: RoomColumn): void => {
    if (this.sortBy === column) this.descending = !this.descending;
    else {
      this.sortBy = column;
      this.descending = column !== 'name';
    }
  };

  // the rooms: one row each, every figure worded, the days as small bars; sortable by any column
  private roomTable(indoor: ReviewIndoor, deps: InsideDeps) {
    const {t} = deps;
    const label = t('review.indoor.rooms');
    const rows = roomRows(indoor, deps, this.sortBy, this.descending);
    return html`<section class="block" aria-label=${label}>
      <h3>${label}</h3>
      <div class="scroll">
        <table class="figures rooms">
          <thead>
            <tr>
              ${ROOM_COLUMNS.map(column => {
                const name = t(column === 'name' ? 'review.col.room' : `review.col.${column}`);
                const sorted = this.sortBy === column ? (this.descending ? 'descending' : 'ascending') : 'none';
                return html`<th scope="col" aria-sort=${sorted}>
                  <button
                    class="sort"
                    type="button"
                    data-column=${column}
                    aria-label=${t('review.indoor.sortBy', {column: name})}
                    @click=${() => this.sort(column)}
                  >
                    ${name}
                  </button>
                </th>`;
              })}
              <th scope="col">${t('review.indoor.daily')}</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(
              row =>
                html`<tr data-room=${row.key} data-known=${row.known}>
                  <th scope="row">${row.cells.name}</th>
                  <td class="num">${row.cells.median}</td>
                  <td class="num">${row.cells.low}</td>
                  <td class="num">${row.cells.high}</td>
                  <td class="num">${row.cells.humidity}</td>
                  <td class="num">${row.cells.co2}</td>
                  <td class="num">${row.cells.co2High}</td>
                  <td aria-hidden="true">
                    <span class="days"
                      >${row.bars.map(
                        bar => html`<i style=${bar === null ? 'height:0' : `height:${Math.round(bar * 100)}%`}></i>`,
                      )}</span
                    >
                  </td>
                </tr>`,
            )}
          </tbody>
        </table>
      </div>
    </section>`;
  }

  // the car's charging sessions: when each began, how long it ran, its energy and its highest power
  private sessionTable(car: CarPeriod) {
    const deps = this.deps;
    const {t} = deps;
    const label = t('review.car.sessions');
    return html`<section class="block" aria-label=${label}>
      <h3>${label}</h3>
      <table class="figures sessions">
        <thead>
          <tr>
            <th scope="col">${t('review.col.start')}</th>
            <th scope="col">${t('review.col.length')}</th>
            <th scope="col">${t('review.col.kwh')}</th>
            <th scope="col">${t('review.col.peak')}</th>
          </tr>
        </thead>
        <tbody>
          ${sessionRows(car, deps).map(
            row =>
              html`<tr data-session=${row.key}>
                <th scope="row">${row.when}</th>
                <td class="num">${row.length}</td>
                <td class="num">${row.kwh}</td>
                <td class="num">${row.peak}</td>
              </tr>`,
          )}
        </tbody>
      </table>
    </section>`;
  }

  // the Rhythm chart in words: each hour's mean power, and the month before's beside it, for a screen reader
  private hourTable(month: ReviewMonth) {
    const {t, fmt} = this.storeController.store;
    const before = this.monthBefore;
    const kw = (value: number | null | undefined) => (value == null ? '—' : power(fmt, value * 1000));
    return html`<table class="sr">
      <caption>
        ${t('review.rhythm.chart')}
      </caption>
      <thead>
        <tr>
          <th scope="col">${t('review.col.hour')}</th>
          <th scope="col">${monthName(month.period, {t, fmt})}</th>
          ${before ? html`<th scope="col">${monthName(before.period, {t, fmt})}</th>` : nothing}
        </tr>
      </thead>
      <tbody>
        ${month.energy.byHourOfDay.map(
          (value, h) =>
            html`<tr>
              <th scope="row">${fmt.hourOfDay(h)}</th>
              <td>${kw(value)}</td>
              ${before ? html`<td>${kw(before.energy.byHourOfDay[h])}</td>` : nothing}
            </tr>`,
        )}
      </tbody>
    </table>`;
  }

  private useTable(month: ReviewMonth) {
    const deps = this.deps;
    const {t} = deps;
    const label = t('review.devices.list');
    return html`<section class="block" aria-label=${label}>
      <h3>${label}</h3>
      <table class="figures uses">
        <thead>
          <tr>
            <th scope="col">${t('review.col.use')}</th>
            <th scope="col">${t('review.col.kwh')}</th>
            <th scope="col">${t('review.col.share')}</th>
            <th scope="col">${t('review.col.cost')}</th>
            <th scope="col">${t('review.col.change')}</th>
          </tr>
        </thead>
        <tbody>
          ${useRows(month, deps).map(
            row =>
              html`<tr data-use=${row.key} data-depth=${row.depth}>
                <th scope="row">${row.name}</th>
                <td class="num">${row.kwh}</td>
                <td class="num">${row.share}</td>
                <td class="num">${row.cost}</td>
                <td class="num" data-direction=${row.direction}>${row.delta || '—'}</td>
              </tr>`,
          )}
        </tbody>
      </table>
    </section>`;
  }

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the pane only says so
  private readonly dismiss = (e: Event): void => {
    e.stopPropagation();
    if (this.sheet) this.dispatchEvent(new SheetDismissEvent(this.sheet));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-review-pane': ReviewPane;
  }
}

if (!customElements.get('hp-review-pane')) customElements.define('hp-review-pane', ReviewPane);
