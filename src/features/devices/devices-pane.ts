// <hp-devices-pane>: the Devices subject's pane. Until its tab comes (spec 31, B16) it holds only the device sheets it draws over the screen:
// the cover's, asked for by a tile in a room or in Security, the fan's, the vacuum's and the agenda's (asked for by Home's calendar tile); the pane stays hidden behind it, so the tab does not change.
// Pattern: humble object (Meszaros, xUnit Test Patterns): the descriptor binds the open sheet's device to it (ADR 0021), and it mounts that sheet.
// Must not: read an entity (the sheet does), or open or close a sheet itself.
import {LitElement, html, nothing} from 'lit';
import '../../devices/calendar-sheet.ts'; // defines <hp-calendar-sheet>
import '../../devices/cover-sheet.ts'; // defines <hp-cover-sheet>
import '../../devices/fan-sheet.ts'; // defines <hp-fan-sheet>
import '../../devices/vacuum-sheet.ts'; // defines <hp-vacuum-sheet>

export class DevicesPane extends LitElement {
  static override properties = {coverId: {}, fanId: {}, vacuumId: {}, calendarOpen: {type: Boolean}};
  /** Bound by the registry's template to the cover whose sheet the sheet host has open, or undefined. */
  declare coverId: string | undefined;
  /** The fan whose sheet is open, or undefined. */
  declare fanId: string | undefined;
  /** The vacuum whose sheet is open, or undefined. */
  declare vacuumId: string | undefined;
  /** Whether the sheet host has the agenda open: it names no device, so there is no id to bind. */
  declare calendarOpen: boolean;

  constructor() {
    super();
    this.coverId = undefined;
    this.fanId = undefined;
    this.vacuumId = undefined;
    this.calendarOpen = false;
  }

  // a sheet exists only while the sheet host has it open, so a closed one listens to nothing
  protected override render() {
    if (this.coverId) return html`<hp-cover-sheet .coverId=${this.coverId}></hp-cover-sheet>`;
    if (this.fanId) return html`<hp-fan-sheet .fanId=${this.fanId}></hp-fan-sheet>`;
    if (this.vacuumId) return html`<hp-vacuum-sheet .vacuumId=${this.vacuumId}></hp-vacuum-sheet>`;
    if (this.calendarOpen) return html`<hp-calendar-sheet></hp-calendar-sheet>`;
    return nothing;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-devices-pane': DevicesPane;
  }
}

if (!customElements.get('hp-devices-pane')) customElements.define('hp-devices-pane', DevicesPane);
