// <hp-devices-card>: the Devices item of the Network dashboard (spec 27, Network 7): how many devices are connected, and the devices the config watches, each online or offline with its wired link speed when known. With the bridge (Network 13) it also says how many devices have a weak signal and how many people are on the VPN, and, for a DHCP pool at 80 percent or more, which network is running out of addresses.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model's `DevicesView`: the words and tones are `networkModel`'s, drawn on the glass recipe's card with the kit's status text (a dot and a word, never a capsule). Its own
// `StoreController` listens to `deviceIds`, the trackers and the watched ids only, so about sixty trackers that change often wake this card and no other (ADR 0012), and only while the page is on screen.
// The card opens nothing yet, so it is no button: no Tab stop, no pointer, read as its text, a group named by its title.
// Must not: read an entity but through `inputs.ts` (`networkOf`), send a command, open a sheet, or word a string the model does not.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {ico} from '../../ui/icons.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {common, glass, status} from '../../ui/styles/index.ts';
import devicesOwn from './devices-card.element.css?inline';
import {deviceIds} from './ids.ts';
import {networkOf} from './inputs.ts';
import {networkModel, type DevicesView} from './model.ts';

export class DevicesCardElement extends LitElement {
  static override properties = {
    active: {type: Boolean},
  };
  /** The page is on screen: a hidden one listens to no entity and keeps what it drew. */
  declare active: boolean;

  // The kit's common rules, the glass recipe and the status text; the card's own rules (its box, its head and its rows) are in devices-card.element.css.
  static override styles = [common, glass, status, unsafeCSS(forShadow(devicesOwn))];

  private readonly storeController = new StoreController(this, {ids: store => deviceIds(store)});
  // reflects the design, the theme and the glass onto the host, which the rules read
  private readonly appearance = new AppearanceConsumer(this);
  private view: DevicesView | null | undefined;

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
      ? networkModel(inputs, {t: store.t, fmt: store.fmt, now: Date.now(), isAdmin: store.isAdmin}).devices
      : undefined;
  }

  protected override render() {
    const {view} = this;
    if (!view) return nothing;
    const {store} = this.storeController;
    return html`<section class="dv-card hp-glass" role="group" aria-labelledby="title">
      <div class="dv-head">
        <span class="badge" aria-hidden="true">${ico('tv', 22)}</span>
        <h2 id="title" class="name">${view.title}</h2>
        ${
          view.figure === undefined
            ? nothing
            : html`<span class="count"
                ><b class="num">${view.figure}</b><span class="unit">&nbsp;${view.unit}</span></span
              >`
        }
      </div>
      ${
        view.counts.length
          ? html`<ul class="facts">
              ${repeat(
                view.counts,
                count => count.id,
                count => html`<li class="fact" data-id=${count.id}>${count.text}</li>`,
              )}
            </ul>`
          : nothing
      }
      ${
        view.dhcp.length
          ? html`<ul class="pools">
              ${repeat(
                view.dhcp,
                pool => pool.network,
                pool =>
                  html`<li class="status warn" data-network=${pool.network}>
                    <i aria-hidden="true"></i>${pool.text}
                  </li>`,
              )}
            </ul>`
          : nothing
      }
      ${
        view.rows.length
          ? html`<ul class="rows" aria-label=${store.t('network.watched')}>
              ${repeat(
                view.rows,
                row => row.id,
                row =>
                  html`<li class="row" data-id=${row.id}>
                    <span class="who">${row.name}</span>
                    ${row.speed ? html`<span class="speed num">${row.speed}</span>` : nothing}
                    <span class=${`status ${row.tone === 'neutral' ? '' : row.tone}`}
                      ><i aria-hidden="true"></i>${row.word}</span
                    >
                  </li>`,
              )}
            </ul>`
          : nothing
      }
    </section>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-devices-card': DevicesCardElement;
  }
}

if (!customElements.get('hp-devices-card')) customElements.define('hp-devices-card', DevicesCardElement);
