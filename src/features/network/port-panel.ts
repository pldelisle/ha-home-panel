// <hp-port-panel>: the ports of a switch or a gateway drawn as on the front of the device: two rows, odd ports on the top and even below, the SFP ports in a group to the right, each coloured by its link speed.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model's `PortPanelView` (placed by `portLayout`, worded by `switchSheetModel`): a CSS grid per group, a `<button>` for each port that a screen reader names ("Port 3, 1 Gb/s")
// and that says `port-pick` when pressed, so the sheet can read the port out under the panel (a named port has no number on it). A port that is down is an outline, one that is up is filled with its colour; the colour is never the only
// word: the name has the speed. It holds nothing but the chosen port's key, which its owner gives it, and listens to no entity: the sheet's controller does, so a flap redraws the sheet and nothing else.
// Must not: read an entity, place a port itself (`portLayout` does), word a string the model does not, or hold a speed or a colour of its own.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {common} from '../../ui/styles/index.ts';
import type {PortPanelView, PortView} from './model.ts';
import panelOwn from './port-panel.element.css?inline';

/** What a press on a port says: which one. */
export interface PortPickDetail {
  key: string;
}

export class PortPanelElement extends LitElement {
  static override properties = {
    panel: {attribute: false},
    label: {},
    selected: {},
  };
  /** The ports, placed and worded by the model. */
  declare panel: PortPanelView | undefined;
  /** The accessible name of the group of ports: "Ports of Switch". */
  declare label: string;
  /** The key of the port the owner has chosen, drawn pressed. */
  declare selected: string | undefined;

  // The element's own rules, its `:host` and the grids, are in port-panel.element.css.
  static override styles = [common, unsafeCSS(forShadow(panelOwn))];

  // reflects the design, the theme and the glass onto the host, which the rules read
  private readonly appearance = new AppearanceConsumer(this);

  constructor() {
    super();
    this.panel = undefined;
    this.label = '';
    this.selected = undefined;
  }

  private port(port: PortView) {
    return html`<button
      type="button"
      class=${`port${port.down ? ' down' : ''}`}
      style=${`grid-row:${port.row + 1};grid-column:${port.col + 1};--pc:${port.color}`}
      aria-label=${port.aria}
      aria-pressed=${this.selected === port.key ? 'true' : 'false'}
      data-key=${port.key}
      @click=${this.pick}
    >
      <span aria-hidden="true">${port.text}</span>
    </button>`;
  }

  private group(ports: readonly PortView[], cols: number, kind: 'copper' | 'sfp') {
    if (!ports.length) return nothing;
    return html`<div class="grid ${kind}" style=${`--cols:${cols}`}>${ports.map(port => this.port(port))}</div>`;
  }

  protected override render() {
    const {panel} = this;
    if (!panel) return nothing;
    return html`<div class="panel" role="group" aria-label=${this.label}>
      ${this.group(
        panel.ports.filter(port => !port.sfp),
        panel.cols,
        'copper',
      )}
      ${this.group(
        panel.ports.filter(port => port.sfp),
        panel.sfpCols,
        'sfp',
      )}
    </div>`;
  }

  // an arrow field, so the template hands the same function to every port at every render; the port's key, all the owner needs, is on the button
  private readonly pick = (e: Event): void => {
    const key = (e.currentTarget as HTMLElement).dataset['key'];
    if (key) this.dispatchEvent(new CustomEvent<PortPickDetail>('port-pick', {detail: {key}}));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-port-panel': PortPanelElement;
  }
}

if (!customElements.get('hp-port-panel')) customElements.define('hp-port-panel', PortPanelElement);
