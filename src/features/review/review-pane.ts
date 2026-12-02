// <hp-review-pane>: the sheets of the Review page (spec 45, Review 7): the electricity sheet, the use per day as stacked bars (from the grid, solar used directly, from the battery; returned under the axis) first, then every figure of
// the month in a table with what it is compared with and the change. The page itself is the shell's (a header bar and the page grid of `<hp-review-item>`s); a card asks for a sheet, which this element, drawn after the grid by the
// descriptor's `dashboard.sheets`, answers (ADR 0021).
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the month's document and its words; the chart's options are data (charts.ts) built in `willUpdate` once per month, theme and language, the colours resolved from the
// tokens here; the month is the page hub's (`ReviewLoader`), read while the sheet is open. A sheet exists only while open, so a closed sheet holds no chart.
// Must not: draw the page or a card, compute a figure, hold a string the household reads, call the API (the hub reads), or open a sheet (it asks).
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import '../../ui/chart.ts'; // defines <hp-chart>
import type {ChartOptions} from '../../ui/chart-options.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {dailyOptions, type ReviewTokens} from './charts.ts';
import {periodWords, REVIEW_COLOR} from './dashboard.ts';
import {ReviewLoader} from './loader.ts';
import type {ReviewMonth} from './model.ts';
import paneOwn from './review-pane.element.css?inline';
import {POWER_SHEET} from './sheets.ts';
import {powerHeadline, powerSheetFigures} from './words.ts';

export class ReviewPane extends LitElement {
  static override properties = {
    powerOpen: {type: Boolean},
  };
  /** Bound by the descriptor to the sheet host's `isOpen('review.power')`: the electricity sheet is on screen. */
  declare powerOpen: boolean;

  static override styles = [common, unsafeCSS(forShadow(paneOwn))];

  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly appearance = new AppearanceConsumer(this);
  private readonly loader = new ReviewLoader(this, () => this.storeController.store);
  // the chart's options, built once for a month, a theme and a language
  private built: {month: ReviewMonth; base: string; options: ChartOptions} | undefined;

  constructor() {
    super();
    this.powerOpen = false;
  }

  /** The loader reads the month while a sheet is open. */
  get shown(): boolean {
    return this.powerOpen;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('powerOpen')) {
      if (this.powerOpen) this.storeController.resume();
      else this.storeController.pause();
    }
    const state = this.loader.state;
    const month = state.status === 'ready' ? state.month : null;
    if (!this.powerOpen || !month) return;
    const {store} = this.storeController;
    const compact = this.appearance.value?.compact === true;
    const base = `${this.appearance.value?.theme ?? 'light'}/${store.language}/${compact}`;
    if (this.built?.month === month && this.built.base === base) return;
    const style = getComputedStyle(this);
    const token = (name: string) => style.getPropertyValue(name).trim();
    const tokens: ReviewTokens = {
      grid: token('--c-grid'),
      solar: token('--c-solar'),
      battery: token('--c-battery'),
      returned: token('--c-return'),
      card: token('--card'),
    };
    this.built = {month, base, options: dailyOptions(month, {fmt: store.fmt, t: store.t, tokens, compact})};
  }

  protected override render() {
    if (!this.powerOpen) return nothing;
    const {t, fmt} = this.storeController.store;
    const state = this.loader.state;
    const month = state.status === 'ready' ? state.month : null;
    const words = periodWords(this.loader.period, {t, fmt, now: Date.now()});
    return html`<hp-sheet
      .open=${true}
      .icon=${'bolt'}
      .color=${REVIEW_COLOR}
      .heading=${t('review.power.name')}
      .closeLabel=${t('review.close')}
      @sheet-close=${this.dismiss}
    >
      <div slot="sub">${words}</div>
      ${month ? this.renderPower(month) : html`<p class="rv-note">${t(state.status === 'loading' ? 'review.loading' : 'review.nothing')}</p>`}
    </hp-sheet>`;
  }

  private renderPower(month: ReviewMonth) {
    const {t, fmt} = this.storeController.store;
    const deps = {t, fmt};
    const figures = powerSheetFigures(month, deps);
    const label = t('review.perDay');
    return html`<p class="headline">${powerHeadline(month, deps)}</p>
      <section class="block" aria-label=${label}>
        <h3>${label}</h3>
        ${this.built ? html`<hp-chart .options=${this.built.options} .height=${240} .label=${label}></hp-chart>` : nothing}
      </section>
      <section class="block" aria-label=${t('review.details')}>
        <h3>${t('review.details')}</h3>
        <table class="figures">
          <thead>
            <tr>
              <th scope="col">${t('review.col.figure')}</th>
              <th scope="col">${t('review.col.month')}</th>
              <th scope="col">${t('review.col.ref')}</th>
              <th scope="col">${t('review.col.change')}</th>
            </tr>
          </thead>
          <tbody>
            ${figures.map(
              figure =>
                html`<tr data-figure=${figure.key}>
                  <th scope="row">${figure.label}</th>
                  <td class="num">${figure.value}</td>
                  <td>${figure.ref ? html`${figure.ref}<br /><span class="num">${figure.refValue}</span>` : '—'}</td>
                  <td class="num" data-direction=${figure.direction ?? ''}>${figure.delta || '—'}</td>
                </tr>`,
            )}
          </tbody>
        </table>
      </section>`;
  }

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the pane only says so
  private readonly dismiss = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(POWER_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-review-pane': ReviewPane;
  }
}

if (!customElements.get('hp-review-pane')) customElements.define('hp-review-pane', ReviewPane);
