// <hp-internet-card>: the Internet item of the Network dashboard (spec 27, Network 11): whether the internet works ("Online", "Slow", "On the backup line", "Down for 4 min", "Can't check right now"), how fast it answers now, and under them the line in use,
// the download and upload now, the last speed test against the plan and the drops this month, each shown only while the house has its sensor.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model's `InternetView`: the words, the figures and the tone are `networkModel`'s, drawn on the glass recipe's card with the kit's status text (a dot and a word, never a capsule); the state is
// `internetState`'s, read through the provider, never the card's own copy. A card of its own and not the kit's `<hp-hero-card>`: the hero draws one figure and chips, and this card has up to five lines of facts to read side by side.
// Its own `StoreController` listens to `internetIds` (the bridge's sensors of the internet and the line latency, ADR 0012), only while the page is on screen; "down for 4 min" and "2 h ago" count from a timestamp, so a `TickController`
// redraws it once a minute, no faster; when the minute changes the down headline, it asks the page's bar again (`BarChangeEvent`), whose "Internet down for 4 min" counts the same minutes. The detail sheet opens from a later ticket, so the card is no button for now: no Tab stop, no pointer, read as its text, a group named by its title and its state.
// Must not: read an entity but through `inputs.ts` (`networkOf`), send a command, open a sheet, or word a string the model does not.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {MINUTE_MS} from '../../core/figures.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {TickController} from '../../ui/controllers/tick.ts';
import {BarChangeEvent} from '../../ui/events.ts';
import {ico} from '../../ui/icons.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {common, glass, status} from '../../ui/styles/index.ts';
import {internetIds} from './ids.ts';
import {networkOf} from './inputs.ts';
import {networkModel, type InternetView} from './model.ts';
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
  /** The down headline last drawn ("Down for 4 min"), so a minute that changes it asks the bar again, and no other draw does. */
  private downHeadline: string | null = null;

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
    this.view = inputs
      ? networkModel(inputs, {t: store.t, fmt: store.fmt, now: Date.now(), isAdmin: store.isAdmin}).internet
      : undefined;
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
    return html`<section class="in-card hp-glass" role="group" aria-label=${view.aria}>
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
    </section>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-internet-card': InternetCardElement;
  }
}

if (!customElements.get('hp-internet-card')) customElements.define('hp-internet-card', InternetCardElement);
