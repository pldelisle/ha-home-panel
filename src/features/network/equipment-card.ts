// <hp-equipment-card>: one item of the Network dashboard (spec 44): the gateway's or a switch's card, its state, how long it has been up, its CPU and memory as rings and its temperature.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model: the words, the rings' values and the tone are `networkModel`'s, drawn on the kit's glass card with the kit's `<hp-ring>` (no threshold: the rings are in the
// subject's colour whatever the value, the health rules own what is too high). Its own store controller reads `equipmentIds` (ADR 0012), only while the page is on screen; the uptime is a span from a timestamp, so a `TickController`
// redraws it every minute, no faster, while the page is on screen. A card whose device has ports to show (or whose reader is an admin, who is told what to turn on) is a tap laid over it: a button named "Ports of Switch" that asks for the
// switch sheet (`SWITCH_SHEET`, ADR 0021) with the device's id; any other card is a `<div>`, no Tab stop and no pointer, read as its text.
// Must not: read an entity but through `inputs.ts` (`networkOf`), send a command, draw the sheet (`<hp-switch-sheet>` does), word a string the model does not, or colour a ring by its value.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {MINUTE_MS} from '../../core/figures.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {TickController} from '../../ui/controllers/tick.ts';
import {SheetRequestEvent} from '../../ui/events.ts';
import {ico} from '../../ui/icons.ts';
import '../../ui/ring.ts'; // defines <hp-ring>
import {forShadow} from '../../ui/styles/host.ts';
import {common, glass} from '../../ui/styles/index.ts';
import {equipmentIds} from './ids.ts';
import {networkOf} from './inputs.ts';
import {networkModel, type EquipmentTile, type GaugeView, type NetworkViewModel} from './model.ts';
import {SWITCH_SHEET} from './sheets.ts';
import cardOwn from './equipment-card.element.css?inline';

/** The rings' colour: the subject's, whatever the value. */
const RING_COLOR = 'var(--m-teal)';
/** The rings' side, in pixels. */
const RING_SIZE = 46;

export class EquipmentCardElement extends LitElement {
  static override properties = {
    sel: {},
    active: {type: Boolean},
  };
  /** The device registry id of the gateway or the switch. */
  declare sel: string;
  /** The page is on screen: a hidden card listens to no entity, counts no minute and keeps what it drew. */
  declare active: boolean;

  // The element's own rules, its `:host` and the card's layout, are in equipment-card.element.css.
  static override styles = [common, glass, unsafeCSS(forShadow(cardOwn))];

  private readonly storeController = new StoreController(this, {ids: store => equipmentIds(store)});
  // reflects the design, the theme and the glass onto the host, which the card's rules read
  private readonly appearance = new AppearanceConsumer(this);
  // the uptime counts from a timestamp: a minute is the finest it says, so the card redraws once a minute, not faster
  private readonly tick = new TickController(this, MINUTE_MS, () => this.active);
  private view: NetworkViewModel | undefined;

  constructor() {
    super();
    this.sel = '';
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
      ? networkModel(inputs, {t: store.t, fmt: store.fmt, now: Date.now(), isAdmin: store.isAdmin})
      : undefined;
  }

  private gauge(gauge: GaugeView | null) {
    if (!gauge) return nothing;
    return html`<div class="gauge">
      <hp-ring .value=${gauge.value} .color=${RING_COLOR} .size=${RING_SIZE}></hp-ring>
      <span class="fig">${gauge.text}</span>
      <span class="lab">${gauge.label}</span>
    </div>`;
  }

  private line(tile: EquipmentTile) {
    return html`${tile.uptime ? html`<span class="line">${tile.uptime}</span>` : nothing}${
      tile.temperature
        ? html`<span class="line"
            ><span class="ti" aria-hidden="true">${ico('therm', 14)}</span>${tile.temperature}</span
          >`
        : nothing
    }`;
  }

  protected override render() {
    const tile = this.view?.equipment?.devices.find(candidate => candidate.id === this.sel);
    if (!tile) return nothing;
    const rings = tile.cpu || tile.memory;
    return html`<div class="eq hp-glass ${tile.tone}${tile.opens ? ' opens' : ''}">
      <div class="id">
        <div class="eq-head">
          <span class="badge" aria-hidden="true">${ico(tile.kind === 'gateway' ? 'router' : 'switch', 22)}</span>
          <span class="words"><b class="name">${tile.name}</b><span class="state">${tile.state}</span></span>
        </div>
        ${this.line(tile)}
      </div>
      ${rings ? html`<div class="rings">${this.gauge(tile.cpu)}${this.gauge(tile.memory)}</div>` : nothing}
      ${
        tile.opens
          ? html`<button
              type="button"
              class="tap"
              aria-label=${this.storeController.store.t('network.ports.label', {name: tile.name})}
              @click=${this.open}
            ></button>`
          : nothing
      }
    </div>`;
  }

  // arrow fields, so the template hands the same functions at every render

  // the card asks for its device's sheet of ports
  private readonly open = (): void => {
    this.dispatchEvent(new SheetRequestEvent(SWITCH_SHEET, {key: this.sel}));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-equipment-card': EquipmentCardElement;
  }
}

if (!customElements.get('hp-equipment-card')) customElements.define('hp-equipment-card', EquipmentCardElement);
