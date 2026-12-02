// <hp-devices-heading>: a room's name over its devices on the Devices page, an item of the page grid of one row (the `devices.room:` kind).
// Pattern: humble object (Meszaros, xUnit Test Patterns): a heading the page lists in front of each room's tiles, so the page reads by room as the pane's sections did before it was a dashboard (spec 44); an admin moves or removes it like any item.
// Must not: read an entity, word the name (the page hands it the room's), or take a tap.
import {LitElement, html, unsafeCSS} from 'lit';
import own from './devices-heading.element.css?inline';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class DevicesHeading extends LitElement {
  static override properties = {name: {}};
  /** The room's name, already in the panel's language ("No room" for the devices with none). */
  declare name: string;

  static override styles = [common, unsafeCSS(forShadow(own))];

  constructor() {
    super();
    this.name = '';
  }

  protected override render() {
    return html`<h2>${this.name}</h2>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-devices-heading': DevicesHeading;
  }
}

if (!customElements.get('hp-devices-heading')) customElements.define('hp-devices-heading', DevicesHeading);
