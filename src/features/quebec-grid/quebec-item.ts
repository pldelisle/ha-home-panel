// <hp-quebec-item>: one item of the Québec grid dashboard (spec 55): the demand right now, the demand chart, where the electricity comes from, the neighbours, the exchanges, the shape of the day or the energy used each day, as the page grid's cell.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model: every word and figure is the model's (`quebecCard`, this cell's card alone), the charts are `<hp-quebec-chart>`'s over `timeChartPicture`, and the cards are glass in the recipe of Energy's flow card (the title row, the content, the whole card one button when it opens a sheet). A store
// controller on `quebecIds` (ADR 0012), only while the page is on screen; the recorder's history is loaded through the panel's cache (`QuebecHistory`, ADR 0028) and the weather's temperature through `OutsideTrace` (the demand card, for the two days); the range is the bar's (`dashboardRangeContext`),
// which the sheet's own tabs choose too. A tap on the Demand, Where it comes from, Neighbours or Exchanges card asks the sheet host for the chart sheet (ADR 0021, `<hp-quebec-pane>` answers); the other cards open nothing, so they are no button. Nothing here acts: the page only reads.
// Must not: read an entity but through `inputs.ts` (`gridOf`), send a command (there is none), open a sheet itself (it asks), word a string the model does not, or hold the range (the pane does).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues, type TemplateResult} from 'lit';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {dashboardRangeContext, statisticsCacheContext} from '../../ui/contexts.ts';
import {SheetRequestEvent} from '../../ui/events.ts';
import {ico, type IconName} from '../../ui/icons.ts';
import {common, glass} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import type {Part} from './dashboard.ts';
import {quebecIds} from './ids.ts';
import {gridOf} from './inputs.ts';
import {OutsideTrace, QuebecHistory, hostFor} from './loader.ts';
import {quebecCard, type ChartCardView, type MixView, type NowView, type QuebecView, type TiesView} from './model.ts';
import legendCss from './legend.css?inline';
import itemOwn from './quebec-item.element.css?inline';
import './quebec-chart.ts'; // defines <hp-quebec-chart>
import {CHART_SHEET, type CardSel} from './sheets.ts';

/** The badge of each card: the kit's icons. */
const ICONS: Record<Part, IconName> = {
  now: 'tower',
  demand: 'bolt',
  mix: 'leaf',
  ties: 'swap',
  exchanges: 'swap',
  day: 'clock',
  daily: 'bars',
};

/** The cards that open the chart sheet, and what each asks it to show. */
const OPENS: Partial<Record<Part, CardSel>> = {demand: 'demand', mix: 'mix', ties: 'ties', exchanges: 'exchanges'};

/** The height of a card's chart: the Where it comes from card's is a little taller, as it has the latest hour beside it. */
const CHART_HEIGHT = 190;

export class QuebecItemElement extends LitElement {
  static override properties = {
    which: {},
    active: {type: Boolean},
  };
  /** Which part of the page this cell is. */
  declare which: Part;
  /** The page is on screen: a hidden one listens to no entity, asks for no history and keeps what it drew. */
  declare active: boolean;

  // The element's own rules, its `:host`, the glass card and what is in it, are in quebec-item.element.css; the imports' legend is legend.css's, which the chart adopts too.
  static override styles = [common, glass, unsafeCSS(forShadow(legendCss)), unsafeCSS(forShadow(itemOwn))];

  private readonly storeController = new StoreController(this, {ids: store => quebecIds(store)});
  // reflects the design, the theme and the glass onto the host, which quebec-item.element.css reads (`:host([design='material'])`, `:host([glass])`)
  private readonly appearance = new AppearanceConsumer(this);
  // the bar's range, two days when the pane has none
  private readonly rangeContext = new ContextConsumer(this, {context: dashboardRangeContext, subscribe: true});
  private cache: StatisticsCache | undefined;
  private readonly history: QuebecHistory;
  private readonly outside: OutsideTrace;
  // the one card this cell draws, worked out alone (`quebecCard`): the other six are the other cells'
  private view: Partial<QuebecView> | undefined;

  constructor() {
    super();
    this.which = 'now';
    this.active = false;
    // the panel's one cache is the shell's (ADR 0028); the consumer is made before the controllers, so the cache is there when their first update asks
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
    this.history = new QuebecHistory(
      hostFor(this, () => this.active && this.which !== 'ties'),
      () => {
        const {store} = this.storeController;
        if (!this.cache) throw new Error('QuebecItem: the cache arrives when the item connects.');
        return {cache: this.cache, store, fmt: store.fmt};
      },
    );
    // the temperature is only drawn on the demand card's two days
    this.outside = new OutsideTrace(
      hostFor(this, () => this.active && this.which === 'demand' && this.range === 'day'),
      () => {
        const {store} = this.storeController;
        if (!this.cache) throw new Error('QuebecItem: the cache arrives when the item connects.');
        return {cache: this.cache, store, weather: gridOf(store)?.weather ?? null};
      },
    );
  }

  private get range() {
    return this.rangeContext.value?.value ?? 'day';
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const inputs = gridOf(store);
    this.view = inputs
      ? {
          [this.which]: quebecCard(this.which, inputs, this.history.state, this.outside.trace, this.range, {
            t: store.t,
            fmt: store.fmt,
            now: Date.now(),
          }),
        }
      : undefined;
  }

  protected override render() {
    const view = this.view;
    if (!view) return nothing;
    switch (this.which) {
      case 'now':
        return view.now ? this.renderNow(view.now) : nothing;
      case 'mix':
        return view.mix ? this.renderMix(view.mix) : nothing;
      case 'ties':
        return view.ties ? this.renderTies(view.ties) : nothing;
      case 'demand':
      case 'exchanges':
      case 'day':
      case 'daily': {
        const card = view[this.which];
        return card ? this.renderChart(card) : nothing;
      }
    }
  }

  private open(sel: CardSel): void {
    this.dispatchEvent(new SheetRequestEvent(CHART_SHEET, {sel}));
  }

  // the card's frame: a glass section with the title row, whatever it holds, and, when it opens a sheet, the whole card as one button
  private card(title: string, sub: string, body: TemplateResult, name = title) {
    const {t} = this.storeController.store;
    const sel = OPENS[this.which];
    return html`<section class="qg-card hp-glass" aria-label=${name} data-key=${`quebec:${this.which}`}>
      <div class="qg-head">
        <span class="qg-badge" aria-hidden="true">${ico(ICONS[this.which], 22)}</span>
        <span class="qg-titles">
          <span class="qg-name">${title}</span>
          <span class="qg-sub">${sub}</span>
        </span>
        ${sel ? html`<span class="qg-chev" aria-hidden="true">${ico('chev', 18)}</span>` : nothing}
      </div>
      ${body}
      ${
        sel
          ? html`<button
              type="button"
              class="qg-tap"
              aria-label=${title}
              aria-description=${t('quebec.hint')}
              @click=${() => this.open(sel)}
            ></button>`
          : nothing
      }
    </section>`;
  }

  // the chart of a card, with its legend and the sentence that stands in for it
  private chart(view: ChartCardView, legend = view.legend) {
    const {t, fmt} = this.storeController.store;
    return html`<hp-quebec-chart
      .chart=${view.chart}
      .deps=${{t, fmt}}
      .label=${view.label}
      .legend=${legend}
      .notice=${view.notice}
      .height=${CHART_HEIGHT}
    ></hp-quebec-chart>`;
  }

  private renderChart(view: ChartCardView) {
    return this.card(view.title, view.sub, this.chart(view));
  }

  // the demand now in big figures, how it compares with this time yesterday, and the three pills
  private renderNow(now: NowView) {
    const {t} = this.storeController.store;
    return this.card(
      now.title,
      now.sub,
      html`<div class="qg-figure">
          <span class="qg-big">${now.figure ?? t('common.noReading')}</span>${
            now.figure === null ? nothing : html`<span class="qg-unit">${now.unit}</span>`
          }
        </div>
        ${now.line ? html`<p class="qg-line">${now.line}</p>` : nothing}
        <ul class="qg-pills">
          ${now.pills.map(
            pill =>
              html`<li class="qg-pill">
                <span class="qg-pill-label">${pill.label}</span><span class="qg-pill-value">${pill.value}</span>
              </li>`,
          )}
        </ul>`,
    );
  }

  // the stack by source over the range, and the latest published hour beside it (under it on a phone): the total and a row for each source
  private renderMix(mix: MixView) {
    return this.card(
      mix.title,
      mix.sub,
      html`<div class="qg-mix">
        <div class="qg-mix-chart">${this.chart(mix, [])}</div>
        <div class="qg-mix-side">
          <div class="qg-figure">
            <span class="qg-big">${mix.figure ?? this.storeController.store.t('common.noReading')}</span>
          </div>
          <p class="qg-line">${mix.caption}</p>
          <ul class="qg-rows">
            ${mix.rows.map(
              row =>
                html`<li class="qg-row" style="--k:${row.color}">
                  <span class="qg-row-icon" aria-hidden="true">${ico(row.icon, 16)}</span>
                  <span class="qg-row-name">${row.label}</span>
                  <span class="qg-row-mw">${row.mw}</span>
                  <span class="qg-row-share">${row.share}</span>
                  <span class="qg-track" aria-hidden="true"
                    ><i class="qg-fill" style="width:${(row.fraction * 100).toFixed(1)}%"></i
                  ></span>
                </li>`,
            )}
          </ul>
        </div>
      </div>`,
    );
  }

  // the net exchange, a diverging bar for each neighbour around a centre line (left into Québec, right out of it), and what comes in
  private renderTies(ties: TiesView) {
    const {t} = this.storeController.store;
    return this.card(
      ties.title,
      ties.sub,
      html`<div class="qg-figure">
          <span class="qg-big">${ties.figure ?? t('common.noReading')}</span>${
            ties.figure === null ? nothing : html`<span class="qg-line">${ties.caption}</span>`
          }
        </div>
        <div class="qg-axis-words" aria-hidden="true"><span>${ties.axisIn}</span><span>${ties.axisOut}</span></div>
        <ul class="qg-ties">
          ${ties.rows.map(
            row =>
              html`<li class="qg-tie" style="--k:${row.color}">
                <span class="qg-tie-name">${row.label}</span>
                <span class="qg-diverge" aria-hidden="true">
                  <i class="qg-centre"></i>
                  ${
                    row.fraction === null
                      ? nothing
                      : html`<i
                          class="qg-fill"
                          style=${
                            row.fraction < 0
                              ? `right:50%;width:${(-row.fraction * 50).toFixed(1)}%`
                              : `left:50%;width:${(row.fraction * 50).toFixed(1)}%`
                          }
                        ></i>`
                  }
                </span>
                <span class="qg-tie-text">${row.text}</span>
              </li>`,
          )}
        </ul>
        <div class="qg-imports">
          <span class="qg-imports-title">${ties.importsTitle}</span>
          ${
            ties.imports
              ? html`<div class="qg-stack" aria-hidden="true">
                    ${ties.imports.map(
                      part => html`<i style="flex:${part.fraction.toFixed(4)} 1 0;background:${part.color}"></i>`,
                    )}
                  </div>
                  <ul class="qg-legend">
                    ${ties.imports.map(
                      part =>
                        html`<li>
                          <span class="qg-key qg-key-swatch" style="--k:${part.color}"></span>${part.legend}
                        </li>`,
                    )}
                  </ul>`
              : html`<p class="qg-line">${t('quebec.noData')}</p>`
          }
        </div>`,
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-quebec-item': QuebecItemElement;
  }
}

if (!customElements.get('hp-quebec-item')) customElements.define('hp-quebec-item', QuebecItemElement);
