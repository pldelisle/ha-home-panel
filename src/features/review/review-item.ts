// <hp-review-item>: one card of the Review page (spec 45, Review 7): the cover (the month's name large, "How the house did" and its key figures) or the electricity card (its sentence, the 13-month strip and three figures with
// their comparisons), as the page grid's cell. A tap asks the sheet host for the electricity sheet (ADR 0021), which `<hp-review-pane>` draws.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the words (words.ts) of the month's document, which the page's hub reads (`ReviewLoader`, only while the page is on screen); the cover is the kit's `<hp-hero-card>`, the
// electricity card a glass card of the feature's own (a sentence, a strip of bars and figure cells, which the kit's chart card has no place for), drawn on the glass recipe as Energy's flow card is.
// Must not: compute a figure (the document holds them), word a string the words do not, read the recorder (the hub does), or open a sheet itself (it asks).
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {classMap} from 'lit/directives/class-map.js';
import {styleMap} from 'lit/directives/style-map.js';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetRequestEvent} from '../../ui/events.ts';
import '../../ui/hero-card.ts'; // defines <hp-hero-card>
import {ico} from '../../ui/icons.ts';
import {common, glass} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import type {MonthState} from './hub.ts';
import {ReviewLoader} from './loader.ts';
import type {ReviewMonth} from './model.ts';
import itemOwn from './review-item.element.css?inline';
import {POWER_SHEET} from './sheets.ts';
import {coverFigures, kwhFigure, monthParts, powerFigures, powerHeadline, stripView, type FigureView} from './words.ts';

/** Which card of the Review an element is. */
export type ReviewPart = 'cover' | 'power';

export class ReviewItemElement extends LitElement {
  static override properties = {
    which: {},
    active: {type: Boolean},
  };
  /** Which card this cell is. */
  declare which: ReviewPart;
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
    this.active = false;
  }

  /** The loader reads the month while the page is on screen. */
  get shown(): boolean {
    return this.active;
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
    this.dispatchEvent(new SheetRequestEvent(POWER_SHEET, {sel: this.which}));
  }

  protected override render() {
    const state = this.loader.state;
    const month = state.status === 'ready' ? state.month : null;
    return this.which === 'cover' ? this.renderCover(month) : this.renderPower(state);
  }

  // the cover: the month's name in the display size, "How the house did", the month's key figures as the hero's chips
  private renderCover(month: ReviewMonth | null) {
    const {t, fmt} = this.storeController.store;
    const period = this.loader.period;
    // the month's name large, its year small beside it, as a figure and its unit
    const [name, year] = monthParts(period, fmt);
    return html`<hp-hero-card
      data-size=${this.size}
      .icon=${'calcheck'}
      .tone=${'energy'}
      .name=${t('review.title')}
      .figure=${name}
      .unit=${year}
      .sub=${t('review.cover.sub')}
      .chips=${month ? coverFigures(month, {t, fmt}) : []}
      .hint=${t('review.cover.hint')}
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
          ? html`<div class="strip" aria-hidden="true">
                ${strip.bars.map(
                  bar =>
                    html`<span class=${classMap({bar: true, current: bar.current, unknown: !bar.known})}
                      ><i style=${styleMap({height: `${Math.max(bar.known ? 4 : 0, bar.height * 100)}%`})}></i
                      ><small>${bar.label}</small></span
                    >`,
                )}
              </div>
              <p class="sr">${t('review.strip')}: ${strip.spoken}</p>`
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
