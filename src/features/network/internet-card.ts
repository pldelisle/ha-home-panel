// <hp-internet-card>: the Internet item of the Network dashboard (spec 27, Network 11): whether the internet works ("Online", "Slow", "On the backup line", "Down for 4 min", "Can't check right now"), how fast it answers now, and under them the line in use,
// the download and upload now, the last speed test against the plan and the drops this month, each shown only while the house has its sensor, and under the head the response time's last 24 hours as a sparkline (Network 15).
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model's `InternetView`: the words, the figures and the tone are `networkModel`'s, drawn on the glass recipe's card with the kit's status text (a dot and a word, never a capsule); the state is
// `internetState`'s, read through the provider, never the card's own copy. A card of its own and not the kit's `<hp-hero-card>`: the hero draws one figure and chips, and this card has up to five lines of facts to read side by side.
// Its own `StoreController` listens to `internetIds` (the bridge's sensors of the internet and the line latency, ADR 0012), only while the page is on screen; "down for 4 min" and "2 h ago" count from a timestamp, so a `TickController`
// redraws it once a minute, no faster; when the minute changes the down headline, it asks the page's bar again (`BarChangeEvent`), whose "Internet down for 4 min" counts the same minutes. A card whose house has a sensor to chart is a tap laid over it, a button named "Internet history" that asks for the Internet detail (`INTERNET_SHEET`, ADR 0021), as the equipment card's is;
// any other card is no button: no Tab stop, no pointer, read as its text, a group named by its title and its state. The sparkline is the day's statistics of the response time through the shell's one cache (ADR 0028), read through `InternetHistory`
// only while the page is on screen, and drawn only when the house has two points of it; the sheet's own day is another read (it adds the speed), so the sheet's first opening is one request.
// Must not: read an entity but through `inputs.ts` (`networkOf`), send a command, draw the sheet (`<hp-internet-detail>` does), call the API client (only the loader, through the cache), or word a string the model does not.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, svg, unsafeCSS, type PropertyValues} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {DAY_MS, MINUTE_MS} from '../../core/figures.ts';
import {hasState} from '../../core/states.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {TickController} from '../../ui/controllers/tick.ts';
import {statisticsCacheContext} from '../../ui/contexts.ts';
import {BarChangeEvent, SheetRequestEvent} from '../../ui/events.ts';
import {ico} from '../../ui/icons.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {common, glass, status} from '../../ui/styles/index.ts';
import {internetIds} from './ids.ts';
import {networkOf} from './inputs.ts';
import {hasSources, internetSources, internetSparkline, responseOnly, type Sparkline} from './internet-history.ts';
import {InternetHistory} from './internet-loader.ts';
import {networkModel, type InternetView} from './model.ts';
import {INTERNET_SHEET} from './sheets.ts';
import internetOwn from './internet-card.element.css?inline';

export class InternetCardElement extends LitElement {
  static override properties = {
    active: {type: Boolean},
  };
  /** The page is on screen: a hidden one listens to no entity, counts no minute and keeps what it drew. */
  declare active: boolean;

  // The kit's common rules, the glass recipe and the status text; the card's own rules (its box, its head and its lines) are in internet-card.element.css.
  static override styles = [common, glass, status, unsafeCSS(forShadow(internetOwn))];

  private readonly storeController = new StoreController(this, {ids: store => internetIds(store)});
  // reflects the design, the theme and the glass onto the host, which the rules read
  private readonly appearance = new AppearanceConsumer(this);
  // how long it has been down and how long ago the speed test ran count from a timestamp: a minute is the finest they say
  private readonly tick = new TickController(this, MINUTE_MS, () => this.active);
  private view: InternetView | null | undefined;
  /** The loader of the day's response time, made when the panel's cache arrives. */
  private loader: InternetHistory | undefined;
  /** The sparkline last made, for the read and the language it was made from: an update for anything else keeps it. */
  private spark: {key: string; value: Sparkline | null} | undefined;
  /** The house has a sensor the sheet can chart: the card is then a button. */
  private opens = false;
  /** The down headline last drawn ("Down for 4 min"), so a minute that changes it asks the bar again, and no other draw does. */
  private downHeadline: string | null = null;

  constructor() {
    super();
    this.active = false;
    // the panel's one cache is the shell's (ADR 0028): the Internet detail asks it too; the consumer is made before the first update, so the cache is there when the card first loads
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.loader = new InternetHistory(cache, () => this.requestUpdate());
        this.requestUpdate();
      },
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // a reply on its way finds the card gone and is let go
    this.loader?.release();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const inputs = networkOf(store);
    this.view = inputs
      ? networkModel(inputs, {t: store.t, fmt: store.fmt, now: Date.now(), isAdmin: store.isAdmin}).internet
      : undefined;
    this.readHistory(inputs);
  }

  // the day's response time for the sparkline, asked only while the page is on screen; whether the sheet has anything to chart decides whether the card is a button
  private readHistory(inputs: ReturnType<typeof networkOf>): void {
    const {store} = this.storeController;
    const sources = inputs ? internetSources(inputs, store.config, id => hasState(store.hass?.states, id)) : undefined;
    this.opens = !!sources && hasSources(sources);
    const state = this.loader?.state;
    if (this.active && sources?.response.length)
      this.loader?.ask({range: 'day', sources: responseOnly(sources), generation: store.generation});
    if (state?.status !== 'ready') return;
    const key = `${store.language}/${state.load.at}/${state.load.series.response.length}`;
    if (this.spark?.key === key) return;
    this.spark = {
      key,
      value: internetSparkline(state.load.series.response, state.load.at - DAY_MS, store.t, store.fmt),
    };
  }

  protected override updated(): void {
    const down = this.view?.state === 'down' ? this.view.headline : null;
    if (down !== null && down !== this.downHeadline) this.dispatchEvent(new BarChangeEvent());
    this.downHeadline = down;
  }

  protected override render() {
    const {view} = this;
    if (!view) return nothing;
    const {response} = view;
    const spark = this.spark?.value;
    return html`<section class="in-card hp-glass${this.opens ? ' opens' : ''}" role="group" aria-label=${view.aria}>
      <div class="in-head">
        <span class="badge" aria-hidden="true">${ico('globe', 22)}</span>
        <div class="words">
          <h2 class="name">${view.title}</h2>
          <span class=${`status ${view.tone}`} data-state=${view.state}
            ><i aria-hidden="true"></i>${view.headline}</span
          >
        </div>
        ${
          response
            ? html`<span class="response"
                ><span class="figure"
                  ><b class="num">${response.figure}</b>&nbsp;<span class="unit">${response.unit}</span></span
                ><span class="cap">${response.label}</span></span
              >`
            : nothing
        }
      </div>
      ${
        spark
          ? html`<svg class="spark" viewBox="0 0 340 40" preserveAspectRatio="none" role="img" aria-label=${spark.aria}>
              ${svg`<path d=${spark.area} fill="color-mix(in srgb, var(--m-teal) 16%, transparent)"></path><path d=${spark.line} fill="none" stroke="var(--m-teal)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"></path>`}
            </svg>`
          : nothing
      }
      ${
        view.rows.length
          ? html`<dl class="rows">
              ${repeat(
                view.rows,
                row => row.id,
                row =>
                  html`<div class="row" data-id=${row.id}>
                    <dt>${row.label}</dt>
                    <dd class="num">${row.value}</dd>
                  </div>`,
              )}
            </dl>`
          : nothing
      }
      ${
        this.opens
          ? html`<button
              type="button"
              class="tap"
              aria-label=${this.storeController.store.t('network.internet.history')}
              @click=${this.open}
            ></button>`
          : nothing
      }
    </section>`;
  }

  // arrow fields, so the template hands the same functions at every render

  // the card asks for the Internet detail
  private readonly open = (): void => {
    this.dispatchEvent(new SheetRequestEvent(INTERNET_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-internet-card': InternetCardElement;
  }
}

if (!customElements.get('hp-internet-card')) customElements.define('hp-internet-card', InternetCardElement);
