// <hp-dns-card>: the DNS item of the Network dashboard (spec 27, Network 12): the share of lookups the ad blocker stopped in the last 24 hours and how fast DNS answers, a line each, each shown only while its sensor reads a number.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model's `DnsView`: the words and the figures are `networkModel`'s, drawn on the glass recipe's card as the Internet card is (a head, then a list of lines, a label and a value each). A card of its own
// and not the kit's `<hp-row-card>`: that one is a strip of pills to press, and this card has two readings to read side by side. Its own `StoreController` listens to `dnsIds` (the bridge's two DNS sensors, ADR 0012), only while the page is on screen.
// The share is the ad blocker's rolling 24 hours, never "today since midnight". The card opens nothing, so it is no button: no Tab stop, no pointer, read as its text, a group named by its title.
// Must not: read an entity but through `inputs.ts` (`networkOf`), send a command, open a sheet, or word a string the model does not.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {ico} from '../../ui/icons.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {common, glass} from '../../ui/styles/index.ts';
import dnsOwn from './dns-card.element.css?inline';
import {dnsIds} from './ids.ts';
import {networkOf} from './inputs.ts';
import {networkModel, type DnsView} from './model.ts';

export class DnsCardElement extends LitElement {
  static override properties = {
    active: {type: Boolean},
  };
  /** The page is on screen: a hidden one listens to no entity and keeps what it drew. */
  declare active: boolean;

  // The kit's common rules and the glass recipe; the card's own rules (its box, its head and its lines) are in dns-card.element.css.
  static override styles = [common, glass, unsafeCSS(forShadow(dnsOwn))];

  private readonly storeController = new StoreController(this, {ids: store => dnsIds(store)});
  // reflects the design, the theme and the glass onto the host, which the rules read
  private readonly appearance = new AppearanceConsumer(this);
  private view: DnsView | null | undefined;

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
      ? networkModel(inputs, {t: store.t, fmt: store.fmt, now: Date.now(), isAdmin: store.isAdmin}).dns
      : undefined;
  }

  protected override render() {
    const {view} = this;
    if (!view) return nothing;
    return html`<section class="dns-card hp-glass" role="group" aria-labelledby="title">
      <div class="dns-head">
        <span class="badge" aria-hidden="true">${ico('dns', 22)}</span>
        <h2 id="title" class="name">${view.title}</h2>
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
          : html`<p class="empty">${view.note}</p>`
      }
    </section>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-dns-card': DnsCardElement;
  }
}

if (!customElements.get('hp-dns-card')) customElements.define('hp-dns-card', DnsCardElement);
