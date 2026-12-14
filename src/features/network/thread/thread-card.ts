// <hp-thread-card>: the Thread item of the Network dashboard (spec 56): how the Thread devices and their routers hear each other, and what needs attention.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model's `ThreadCardView`: the words and figures are `threadCard`'s, drawn on the glass recipe's card as the Internet and DNS cards are: a head (the badge, the title, "24 devices · 3 border routers · read 4 min ago", the On the map button and the Issues chip),
// four figures, "Needs attention" with at most four rows, worst first, and See all. Its own `StoreController` listens to `threadIds` (ADR 0012), only while the page is on screen, and a minute's tick keeps "read 4 min ago" true.
// A row, the Issues chip and See all open the Thread sheet or the device sheet (`THREAD_SHEET`, `THREAD_DEVICE_SHEET`); On the map opens the connection map with the Thread filter on (`CONNECTIONS_SHEET`, `{links: ['thread']}`).
// Must not: read an entity but through `inputs.ts` (`networkOf`), send a command, draw a sheet, word a string the model does not, or rate a link.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {MINUTE_MS} from '../../../core/figures.ts';
import {AppearanceConsumer} from '../../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../../ui/controllers/store-controller.ts';
import {TickController} from '../../../ui/controllers/tick.ts';
import {SheetRequestEvent} from '../../../ui/events.ts';
import {ico} from '../../../ui/icons.ts';
import {forShadow} from '../../../ui/styles/host.ts';
import {button, common, glass} from '../../../ui/styles/index.ts';
import {threadIds} from '../ids.ts';
import {networkOf} from '../inputs.ts';
import {CONNECTIONS_SHEET, THREAD_DEVICE_SHEET, THREAD_SHEET} from '../sheets.ts';
import {threadCard, type ThreadCardView} from './model.ts';
import {threadRow} from './rows.ts';
import rowsCss from './rows.css?inline';
import cardOwn from './thread-card.element.css?inline';

export class ThreadCardElement extends LitElement {
  static override properties = {
    active: {type: Boolean},
  };
  /** The page is on screen: a hidden one listens to no entity and keeps what it drew. */
  declare active: boolean;

  // The kit's common rules, its pill button and the glass recipe; the rows' rules are rows.css, the card's own (its box, head, figures and list) thread-card.element.css.
  static override styles = [common, button, glass, unsafeCSS(forShadow(rowsCss)), unsafeCSS(forShadow(cardOwn))];

  private readonly storeController = new StoreController(this, {ids: store => threadIds(store)});
  // reflects the design, the theme and the glass onto the host, which the rules read
  private readonly appearance = new AppearanceConsumer(this);
  private readonly tick = new TickController(this, MINUTE_MS, () => this.active);
  private view: ThreadCardView | null | undefined;

  constructor() {
    super();
    this.active = false;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const inputs = networkOf(store);
    this.view = inputs ? threadCard(inputs.thread, {t: store.t, fmt: store.fmt, now: Date.now()}) : undefined;
  }

  protected override render() {
    const {view} = this;
    if (!view) return nothing;
    const {t} = this.storeController.store;
    const words = {
      parent: t('network.thread.parent'),
      silent: t('network.thread.silent'),
      lan: t('network.thread.signal.lan'),
    };
    return html`<section class="thread-card hp-glass" role="group" aria-labelledby="title">
      <div class="th-head">
        <span class="th-badge" aria-hidden="true">${ico('thread', 22)}</span>
        <div class="th-title">
          <h2 id="title" class="th-name">${view.title}</h2>
          <p class="th-sub">${view.sub}</p>
        </div>
        <button type="button" class="abtn th-map" @click=${this.onMap}>
          ${ico('map', 18)}${t('network.thread.onMap')}
        </button>
        <button
          type="button"
          class="abtn th-issues"
          aria-label=${t('network.thread.issuesLabel', {n: view.issues})}
          @click=${this.onIssues}
        >
          ${t('network.thread.issues')}<span class="th-count num">${view.issues}</span>
        </button>
      </div>
      <dl class="th-figures">
        ${repeat(
          view.figures,
          figure => figure.id,
          figure =>
            html`<div class="th-figure" data-figure=${figure.id}>
              <dt class="num">${figure.n}</dt>
              <dd>${figure.label}</dd>
            </div>`,
        )}
      </dl>
      <div class="th-list-head">
        <h3>${t('network.thread.attention')}</h3>
        <span>${t('network.thread.heardBoth')}</span>
      </div>
      ${
        view.rows.length
          ? html`<ul class="th-list">
              ${repeat(
                view.rows,
                row => row.key,
                row => html`<li>${threadRow(row, {via: true, words, open: () => this.openDevice(row.key)})}</li>`,
              )}
            </ul>`
          : html`<p class="th-clear">${view.allGood}</p>`
      }
      <div class="th-more">
        <button type="button" class="abtn" @click=${this.onSeeAll}>${view.seeAll}</button>
      </div>
    </section>`;
  }

  // arrow fields, so the template hands the same function at every render

  private readonly onMap = (): void => {
    this.dispatchEvent(new SheetRequestEvent(CONNECTIONS_SHEET, {links: ['thread']}));
  };

  private readonly onIssues = (): void => {
    this.dispatchEvent(new SheetRequestEvent(THREAD_SHEET, {issues: true}));
  };

  private readonly onSeeAll = (): void => {
    this.dispatchEvent(new SheetRequestEvent(THREAD_SHEET));
  };

  private openDevice(key: string): void {
    this.dispatchEvent(new SheetRequestEvent(THREAD_DEVICE_SHEET, {key}));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-thread-card': ThreadCardElement;
  }
}

if (!customElements.get('hp-thread-card')) customElements.define('hp-thread-card', ThreadCardElement);
