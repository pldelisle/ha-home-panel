// <hp-devices-sheets>: the device sheets the Devices subject draws over the screen: the cover's, asked for by a tile in a room or in Security, the fan's, the vacuum's, the agenda's (asked for by Home's calendar tile), the humidifier's, the water heater's, the valve's,
// the timer's, the to-do list's (a tile on Home) and the batteries' list (asked for by Home's battery tile). The Devices page itself is a dashboard (spec 44): the shell draws its bar and its grid, and this element is what the descriptor's `sheets` adds after them.
// Pattern: humble object (Meszaros, xUnit Test Patterns); the descriptor binds the open sheet's device to it (ADR 0021), and it mounts that sheet. It has no box of its own and listens to nothing: a sheet exists only while the sheet host has it open.
// Must not: draw a tile or a header, read an entity, or open or close a sheet itself.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import '../../devices/battery-sheet.ts'; // defines <hp-battery-sheet>
import '../../devices/calendar-sheet.ts'; // defines <hp-calendar-sheet>
import '../../devices/cover-sheet.ts'; // defines <hp-cover-sheet>
import '../../devices/fan-sheet.ts'; // defines <hp-fan-sheet>
import '../../devices/humidifier-sheet.ts'; // defines <hp-humidifier-sheet>
import '../../devices/timer-sheet.ts'; // defines <hp-timer-sheet>
import '../../devices/todo-sheet.ts'; // defines <hp-todo-sheet>
import '../../devices/vacuum-sheet.ts'; // defines <hp-vacuum-sheet>
import '../../devices/valve-sheet.ts'; // defines <hp-valve-sheet>
import '../../devices/water-heater-sheet.ts'; // defines <hp-water-heater-sheet>
import own from './devices-sheets.element.css?inline';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class DevicesSheets extends LitElement {
  static override properties = {
    coverId: {},
    fanId: {},
    vacuumId: {},
    humidifierId: {},
    heaterId: {},
    valveId: {},
    timerId: {},
    todoId: {},
    batteries: {type: Boolean},
    calendarOpen: {type: Boolean},
  };
  /** Bound by the registry's template to the cover whose sheet the sheet host has open, or undefined. */
  declare coverId: string | undefined;
  /** The fan whose sheet is open, or undefined. */
  declare fanId: string | undefined;
  /** The vacuum whose sheet is open, or undefined. */
  declare vacuumId: string | undefined;
  /** Whether the sheet host has the agenda open: it names no device, so there is no id to bind. */
  declare calendarOpen: boolean;
  /** The humidifier whose sheet is open, or undefined. */
  declare humidifierId: string | undefined;
  /** The water heater whose sheet is open, or undefined. */
  declare heaterId: string | undefined;
  /** The valve whose sheet is open, or undefined. */
  declare valveId: string | undefined;
  /** The timer whose sheet is open, or undefined. */
  declare timerId: string | undefined;
  /** The batteries' list is open. */
  declare batteries: boolean;
  /** The to-do list whose sheet is open (asked for by a tile on Home), or undefined. */
  declare todoId: string | undefined;

  // The element's own rule, its `:host`, is in devices-sheets.element.css.
  static override styles = [common, unsafeCSS(forShadow(own))];

  constructor() {
    super();
    this.coverId = undefined;
    this.fanId = undefined;
    this.vacuumId = undefined;
    this.calendarOpen = false;
    this.humidifierId = undefined;
    this.heaterId = undefined;
    this.valveId = undefined;
    this.timerId = undefined;
    this.batteries = false;
    this.todoId = undefined;
  }

  // a sheet exists only while the sheet host has it open, so a closed one listens to nothing
  protected override render() {
    if (this.coverId) return html`<hp-cover-sheet .coverId=${this.coverId}></hp-cover-sheet>`;
    if (this.fanId) return html`<hp-fan-sheet .fanId=${this.fanId}></hp-fan-sheet>`;
    if (this.vacuumId) return html`<hp-vacuum-sheet .vacuumId=${this.vacuumId}></hp-vacuum-sheet>`;
    if (this.calendarOpen) return html`<hp-calendar-sheet></hp-calendar-sheet>`;
    if (this.humidifierId) return html`<hp-humidifier-sheet .humidifierId=${this.humidifierId}></hp-humidifier-sheet>`;
    if (this.heaterId) return html`<hp-water-heater-sheet .heaterId=${this.heaterId}></hp-water-heater-sheet>`;
    if (this.valveId) return html`<hp-valve-sheet .valveId=${this.valveId}></hp-valve-sheet>`;
    if (this.timerId) return html`<hp-timer-sheet .timerId=${this.timerId}></hp-timer-sheet>`;
    if (this.batteries) return html`<hp-battery-sheet></hp-battery-sheet>`;
    if (this.todoId) return html`<hp-todo-sheet .todoId=${this.todoId}></hp-todo-sheet>`;
    return nothing;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-devices-sheets': DevicesSheets;
  }
}

if (!customElements.get('hp-devices-sheets')) customElements.define('hp-devices-sheets', DevicesSheets);
