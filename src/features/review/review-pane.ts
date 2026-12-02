// <hp-review-pane>: the sheets of the Review page (spec 45, Reviews 7 to 9), each its chart first and then every figure in a table:
// - the electricity sheet: the use per day as stacked bars (from the grid, solar used directly, from the battery; returned under the axis), then the month's figures with what each is compared with and the change;
// - the Costs sheet: the cost per day, then bought, sold, the fixed costs, the total, the price of a kWh and the cost per day;
// - the Where it went sheet: the uses as horizontal bars, then every use ranked with its energy, share, cost and change, a device's children indented under it.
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
import type {IconName} from '../../ui/icons.ts';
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
import {COSTS_SHEET, DEVICES_SHEET, POWER_SHEET, RHYTHM_SHEET} from './sheets.ts';
import {useRows, whereView} from './uses.ts';
import {powerHeadline, powerSheetFigures, type FigureView, type WordDeps} from './words.ts';

/** A sheet the pane draws. */
type ReviewSheet = typeof POWER_SHEET | typeof COSTS_SHEET | typeof DEVICES_SHEET | typeof RHYTHM_SHEET;

// each sheet's badge, title, chart and the chart's heading
const SHEETS: Record<
  ReviewSheet,
  {
    icon: IconName;
    title: MessageKey;
    chart: MessageKey;
    options: (month: ReviewMonth, deps: ReviewChartDeps, before: ReviewMonth | null) => ChartOptions;
  }
> = {
  [POWER_SHEET]: {icon: 'bolt', title: 'review.power.name', chart: 'review.perDay', options: dailyOptions},
  [COSTS_SHEET]: {icon: 'coin', title: 'review.costs.name', chart: 'review.costs.perDay', options: costOptions},
  [DEVICES_SHEET]: {icon: 'flow', title: 'review.devices.name', chart: 'review.devices.byUse', options: usesOptions},
  [RHYTHM_SHEET]: {
    icon: 'clock',
    title: 'review.rhythm.name',
    chart: 'review.rhythm.chart',
    options: (month, deps, before) => rhythmOptions(month, before, deps),
  },
};

export class ReviewPane extends LitElement {
  static override properties = {
    sheet: {},
  };
  /** Bound by the descriptor to the sheet host: the Review sheet on screen, or null. */
  declare sheet: ReviewSheet | null;

  static override styles = [common, unsafeCSS(forShadow(paneOwn))];

  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly appearance = new AppearanceConsumer(this);
  private readonly loader = new ReviewLoader(this, () => this.storeController.store);
  // the open sheet's chart options, built once for a sheet, a month, a theme and a language
  private built: {month: ReviewMonth; before: ReviewMonth | null; base: string; options: ChartOptions} | undefined;

  constructor() {
    super();
    this.sheet = null;
  }

  /** The loader reads the month while a sheet is open. */
  get shown(): boolean {
    return this.sheet !== null;
  }

  /** The Rhythm sheet draws the month before beside the month on screen, so the loader reads it too. */
  get withPrevious(): boolean {
    return this.sheet === RHYTHM_SHEET;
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
    if (this.built?.month === month && this.built.before === before && this.built.base === base) return;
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
    this.built = {
      month,
      before,
      base,
      options: SHEETS[this.sheet].options(month, {fmt: store.fmt, t: store.t, tokens, compact, currency}, before),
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
    return html`<hp-sheet
      .open=${true}
      .icon=${own.icon}
      .color=${REVIEW_COLOR}
      .heading=${t(own.title)}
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
    const label = t(SHEETS[sheet].chart);
    const chart = html`<section class="block" aria-label=${label}>
      <h3>${label}</h3>
      ${this.built ? html`<hp-chart .options=${this.built.options} .height=${240} .label=${label}></hp-chart>` : nothing}
    </section>`;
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

  // the figures' table: each figure, and what it is compared with and the change unless the sheet compares nothing (`compared` false: the Rhythm's hours)
  private figureTable(figures: readonly FigureView[], compared = true) {
    const {t} = this.storeController.store;
    return html`<section class="block" aria-label=${t('review.details')}>
      <h3>${t('review.details')}</h3>
      <table class="figures">
        <thead>
          <tr>
            <th scope="col">${t('review.col.figure')}</th>
            <th scope="col">${t('review.col.month')}</th>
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
