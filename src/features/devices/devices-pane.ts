// <hp-devices-pane>: the Devices tab (spec 31, B16): every counted entity grouped by room, then by kind, with a last group for the devices with no area; it is drawn only while it is the tab on screen.
// It also holds the device sheets drawn over the screen: the cover's, asked for by a tile in a room or in Security, the fan's, the vacuum's, the agenda's (asked for by Home's calendar tile), the humidifier's, the water heater's, the valve's, the timer's, the to-do list's (a tile on Home) and the batteries' list (asked for by Home's battery tile); the pane stays hidden behind them, so the tab does not change.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `overview`, the pure grouping, and the device layer's readers (ADR 0025's shared reads); the descriptor binds the open sheet's device to it (ADR 0021), and it mounts that sheet.
// Its body is the arranged page's to say once the shell slots one as `grid` (spec 40, C12: `page-layout`): the rooms and kinds below as they always were while nothing is saved, the page's grid once an admin arranged it or while it is edited, nothing while the house's layout is awaited.
// Paused with `active`, as Security's pane is: a hidden pane listens to no entity and draws nothing but an open sheet.
// Must not: read an entity but through the device layer, word a tile (the kinds' models do), or open or close a sheet itself.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {devicesCounted, devicesPaneIds, houseDevices} from './inputs.ts';
import {overview, type OverviewGroup} from '../../devices/overview.ts';
import type {PageLayoutEvent, PageLayoutState} from '../../ui/edit-events.ts';
import type {DeviceReads} from '../../devices/reads.ts';
import {renderKind} from './kind-tiles.ts';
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
import paneOwn from './devices-pane.element.css?inline';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import '../../ui/pane-header.ts'; // defines <hp-pane-header>

export class DevicesPane extends LitElement {
  static override properties = {
    active: {type: Boolean, reflect: true},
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
    layout: {state: true},
  };
  /** Set by the shell: this pane is the tab on screen. A hidden pane listens to no entity and draws nothing but an open sheet. */
  declare active: boolean;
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
  /** What the slotted page says is below the header (`page-layout`). */
  declare private layout: PageLayoutState;

  // The element's own rules, its `:host` and the rooms' spacing, are in devices-pane.element.css.
  static override styles = [common, unsafeCSS(forShadow(paneOwn))];

  private readonly storeController = new StoreController(this, {ids: store => devicesPaneIds(store)});
  private groups: OverviewGroup[] = [];
  private total = 0;
  private read: DeviceReads | undefined;

  constructor() {
    super();
    this.active = false;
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
    this.layout = 'pending';
    this.addEventListener('page-layout', (e: PageLayoutEvent) => {
      this.layout = e.detail.state;
    });
    new AppearanceConsumer(this);
  }

  // The pause and the resume sit in willUpdate: a resume asks for an update, and one asked for here is this one.
  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const {hass, names, t, language} = store;
    if (!this.active || !hass) return;
    const counted = devicesCounted(store);
    this.total = counted.length;
    this.groups = overview(counted, id => names.name(id), t('devices.noRoom'), new Intl.Collator(language).compare);
    this.read = houseDevices(store);
  }

  // a sheet exists only while the sheet host has it open, so a closed one listens to nothing
  private renderSheets() {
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

  protected override render() {
    // not the tab on screen (a sheet is over another tab or a room): the pane is behind it and draws nothing but it, so the tab stays
    if (!this.active || !this.read) return this.renderSheets();
    const {t} = this.storeController.store;
    const read = this.read;
    return html`<hp-pane-header .icon=${'gear'} .color=${'var(--m-blue)'} .heading=${t('devices.title')}>
        <div slot="sub">${t('devices.count', {n: this.total})}</div>
      </hp-pane-header>
      ${
        this.layout === 'sections'
          ? this.groups.map(
              (group, i) =>
                html`<section class="room" aria-labelledby="room-${i}" data-room=${group.areaId ?? ''}>
                  <h2 class="roomhead" id="room-${i}">${group.name}</h2>
                  ${group.kinds.map(({kind, ids}) => renderKind(kind, ids, read, t))}
                </section>`,
            )
          : nothing
      }<slot name="grid"></slot>${this.renderSheets()}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-devices-pane': DevicesPane;
  }
}

if (!customElements.get('hp-devices-pane')) customElements.define('hp-devices-pane', DevicesPane);
