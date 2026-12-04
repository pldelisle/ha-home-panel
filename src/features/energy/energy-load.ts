// <hp-energy-load>: the body of a load's sheet (the charger's, the room heating's, the rest of the home's): the chart of that one use over the range, under its title and how much it used.
// Pattern: humble object (Meszaros, xUnit Test Patterns) placing the view model the pane hands down (`loadView`), the chart through <hp-chart> (ADR 0022, 0027) from the pure `loadChartOptions` over the rows the history loaded; the options are
// made for one history, range, theme, language and shape and from nothing else, so a power reading draws no chart again, and a range tab reads no statistics: every range is in the history the pane loaded.
// A range whose rows are none (`notice`) says the kit's one sentence in place of the chart. Yesterday's anomaly note of the load (spec 37), when there is one, is the sheet's first line, above the card, through <hp-note>.
// Must not: read an entity or the clock for a figure (the model did), call the API client, open a sheet, or keep the range (the sheet's tabs and the page's one range are the pane's).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {loadChartOptions, mainRows, mainShape, type ChartDeps, type EnergyTokens} from './charts.ts';
import {GROUPS, type EnergyHistoryData} from './history.ts';
import type {LoadId} from './dashboard.ts';
import loadOwn from './energy-load.element.css?inline';
import type {LoadView} from './load-view.ts';
import '../../ui/chart.ts'; // defines <hp-chart>
import '../../ui/note.ts'; // defines <hp-note>
import type {ChartOptions} from '../../ui/chart-options.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {chart, common, inner} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

/** The chart's options, made for one history, range, load, theme, language and shape. */
interface Built {
  history: EnergyHistoryData;
  range: LoadView['range'];
  load: LoadId;
  base: string;
  options: ChartOptions;
}

export class EnergyLoad extends LitElement {
  static override properties = {
    view: {attribute: false},
    history: {attribute: false},
    load: {},
  };
  /** The pane's view model of the sheet: its title, the sum of the range and the sentence of a range with no rows. */
  declare view: LoadView | undefined;
  /** The history the pane loaded; null before it arrives. */
  declare history: EnergyHistoryData | null;
  /** The load the sheet is for. */
  declare load: LoadId;

  // The kit's inner card and chart wells, and the element's own rules last (energy-load.element.css).
  static override styles = [common, inner, chart, unsafeCSS(forShadow(loadOwn))];

  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly appearance = new AppearanceConsumer(this);
  private built: Built | undefined;

  constructor() {
    super();
    this.view = undefined;
    this.history = null;
    this.load = 'rest';
  }

  protected override willUpdate(): void {
    const {view, history, load} = this;
    if (!view || !history || view.notice !== null) return;
    const {store} = this.storeController;
    const compact = this.appearance.value?.compact === true;
    const base = `${this.appearance.value?.theme ?? 'light'}/${store.language}/${compact}`;
    if (
      this.built?.history === history &&
      this.built.range === view.range &&
      this.built.load === load &&
      this.built.base === base
    )
      return;
    const style = getComputedStyle(this);
    const token = (name: string) => style.getPropertyValue(name).trim();
    const tokens: EnergyTokens = {
      heat: token('--c-heat'),
      wh: token('--c-wh'),
      ev: token('--c-ev'),
      rest: token('--c-rest'),
      card: token('--card'),
      fg: token('--fg'),
      fg2: token('--fg2'),
      numberFont: token('--f-num'),
    };
    const deps: ChartDeps = {fmt: store.fmt, t: store.t, tokens, compact};
    const rows = mainRows(view.range, history, {fmt: store.fmt, now: Date.now()});
    this.built = {
      history,
      range: view.range,
      load,
      base,
      // the one series is named for the load: the use's words are the other cards' legend
      options: loadChartOptions(
        rows,
        load,
        GROUPS.map(() => view.name),
        deps,
      ),
    };
  }

  protected override render() {
    const {view} = this;
    if (!view) return nothing;
    const built = this.history && view.notice === null ? this.built : undefined;
    return html`${view.note ? html`<hp-note class="lnote" .text=${view.note}></hp-note>` : nothing}
      <div class="inner">
        <h3>${view.title}</h3>
        ${
          view.notice !== null
            ? html`<p class="loading">${view.notice}</p>`
            : html`<p>${view.loaded ? view.caption : view.sub}</p>`
        }
        ${
          built
            ? html`<hp-chart
                .height=${320}
                .shape=${mainShape(built.range)}
                .label=${`${view.title}. ${view.caption}`}
                .options=${built.options}
              ></hp-chart>`
            : nothing
        }
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-energy-load': EnergyLoad;
  }
}

if (!customElements.get('hp-energy-load')) customElements.define('hp-energy-load', EnergyLoad);
