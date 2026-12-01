// <hp-devices-pane>: the Devices tab (spec 31, B16): every counted entity grouped by room, then by kind, with a last group for the devices with no area; it is drawn only while it is the tab on screen.
// It also holds the device sheets drawn over the screen: the cover's, asked for by a tile in a room or in Security, the fan's, the vacuum's, the agenda's (asked for by Home's calendar tile), the humidifier's, the water heater's, the valve's, the timer's, the to-do list's (a tile on Home) and the batteries' list (asked for by Home's battery tile); the pane stays hidden behind them, so the tab does not change.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `overview`, the pure grouping, and the device layer's readers (ADR 0025's shared reads); the descriptor binds the open sheet's device to it (ADR 0021), and it mounts that sheet.
// Paused with `active`, as Security's pane is: a hidden pane listens to no entity and draws nothing but an open sheet.
// Must not: read an entity but through the device layer, word a tile (the kinds' models do), or open or close a sheet itself.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues, type TemplateResult} from 'lit';
import {devicesCounted, devicesPaneIds} from './inputs.ts';
import {readAlarms, type AlarmInputs} from '../../devices/alarms.ts';
import {readBatteries, type BatteryInputs} from '../../devices/batteries.ts';
import {readCalendars, type CalendarInputs} from '../../devices/calendars.ts';
import {familyOf, readCovers, type CoverInputs} from '../../devices/covers.ts';
import {readFans, type FanInputs} from '../../devices/fans.ts';
import {readHumidifiers, type HumidifierInputs} from '../../devices/humidifiers.ts';
import {readLeaks, type LeakInputs} from '../../devices/leaks.ts';
import {readLocks, type LockInputs} from '../../devices/locks.ts';
import {only, overview, type OverviewGroup, type OverviewKind} from '../../devices/overview.ts';
import {readSwitches, type SwitchInputs} from '../../devices/switches.ts';
import {readTimers, type TimerInputs} from '../../devices/timers.ts';
import {readTodos, type TodoInputs} from '../../devices/todos.ts';
import {readVacuums, type VacuumInputs} from '../../devices/vacuums.ts';
import {readValves, type ValveInputs} from '../../devices/valves.ts';
import {readWaterHeaters, type WaterHeaterInputs} from '../../devices/water-heaters.ts';
import '../../devices/alarm-tiles.ts'; // defines <hp-alarm-tiles>
import '../../devices/battery-sheet.ts'; // defines <hp-battery-sheet>
import '../../devices/calendar-sheet.ts'; // defines <hp-calendar-sheet>
import '../../devices/cover-sheet.ts'; // defines <hp-cover-sheet>
import '../../devices/cover-tiles.ts'; // defines <hp-cover-tiles>
import '../../devices/fan-sheet.ts'; // defines <hp-fan-sheet>
import '../../devices/fan-tiles.ts'; // defines <hp-fan-tiles>
import '../../devices/humidifier-sheet.ts'; // defines <hp-humidifier-sheet>
import '../../devices/humidifier-tiles.ts'; // defines <hp-humidifier-tiles>
import '../../devices/leak-tiles.ts'; // defines <hp-leak-tiles>
import '../../devices/listed-tiles.ts'; // defines <hp-listed-tiles>
import '../../devices/lock-tiles.ts'; // defines <hp-lock-tiles>
import '../../devices/switch-tiles.ts'; // defines <hp-switch-tiles>
import '../../devices/timer-sheet.ts'; // defines <hp-timer-sheet>
import '../../devices/timer-tiles.ts'; // defines <hp-timer-tiles>
import '../../devices/todo-sheet.ts'; // defines <hp-todo-sheet>
import '../../devices/vacuum-sheet.ts'; // defines <hp-vacuum-sheet>
import '../../devices/vacuum-tiles.ts'; // defines <hp-vacuum-tiles>
import '../../devices/valve-sheet.ts'; // defines <hp-valve-sheet>
import '../../devices/valve-tiles.ts'; // defines <hp-valve-tiles>
import '../../devices/water-heater-sheet.ts'; // defines <hp-water-heater-sheet>
import '../../devices/water-heater-tiles.ts'; // defines <hp-water-heater-tiles>
import paneOwn from './devices-pane.element.css?inline';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import '../../ui/pane-header.ts'; // defines <hp-pane-header>

/** Everything the pane lists, read once by kind and cut to a group's ids when it is drawn. */
interface Read {
  locks: LockInputs[];
  covers: CoverInputs[];
  switches: SwitchInputs[];
  fans: FanInputs[];
  vacuums: VacuumInputs[];
  alarms: AlarmInputs[];
  humidifiers: HumidifierInputs[];
  waterHeaters: WaterHeaterInputs[];
  valves: ValveInputs[];
  timers: TimerInputs[];
  batteries: BatteryInputs[];
  leaks: LeakInputs[];
  calendars: CalendarInputs[];
  todos: TodoInputs[];
}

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

  // The element's own rules, its `:host` and the rooms' spacing, are in devices-pane.element.css.
  static override styles = [common, unsafeCSS(forShadow(paneOwn))];

  private readonly storeController = new StoreController(this, {ids: store => devicesPaneIds(store)});
  private groups: OverviewGroup[] = [];
  private total = 0;
  private read: Read | undefined;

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
    new AppearanceConsumer(this);
  }

  // The pause and the resume sit in willUpdate: a resume asks for an update, and one asked for here is this one.
  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const {hass, config, names, t, language} = store;
    if (!this.active || !hass) return;
    const counted = devicesCounted(store);
    this.total = counted.length;
    this.groups = overview(counted, id => names.name(id), t('devices.noRoom'), new Intl.Collator(language).compare);
    this.read = {
      locks: readLocks(hass, config, names),
      covers: readCovers(hass, config, names),
      switches: readSwitches(hass, config, names),
      fans: readFans(hass, config, names),
      vacuums: readVacuums(hass, config, names),
      alarms: readAlarms(hass, config, names),
      humidifiers: readHumidifiers(hass, config, names),
      waterHeaters: readWaterHeaters(hass, config, names),
      valves: readValves(hass, config, names),
      timers: readTimers(hass, config, names),
      batteries: readBatteries(hass, config, names),
      leaks: readLeaks(hass, config, names),
      calendars: readCalendars(hass, config, names),
      todos: readTodos(hass, config, names),
    };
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

  /** One kind's tiles in one group: the element of the kind, handed the entities the group names. */
  private renderKind({kind, ids}: OverviewKind, read: Read): TemplateResult {
    const {t} = this.storeController.store;
    switch (kind) {
      case 'lock':
        return html`<hp-lock-tiles .locks=${only(read.locks, ids)}></hp-lock-tiles>`;
      case 'cover': {
        const covers = only(read.covers, ids);
        const gated = covers.filter(cover => familyOf(cover.deviceClass) === 'gated');
        return html`<hp-cover-tiles
            .covers=${covers.filter(cover => !gated.includes(cover))}
            .heading=${t('devices.cover.heading')}
          ></hp-cover-tiles>
          <hp-cover-tiles .covers=${gated} .heading=${t('devices.cover.garageHeading')}></hp-cover-tiles>`;
      }
      case 'switch':
        return html`<hp-switch-tiles .switches=${only(read.switches, ids)}></hp-switch-tiles>`;
      case 'fan':
        return html`<hp-fan-tiles .fans=${only(read.fans, ids)}></hp-fan-tiles>`;
      case 'vacuum':
        return html`<hp-vacuum-tiles .vacuums=${only(read.vacuums, ids)}></hp-vacuum-tiles>`;
      case 'alarm':
        return html`<hp-alarm-tiles .alarms=${only(read.alarms, ids)}></hp-alarm-tiles>`;
      case 'humidifier':
        return html`<hp-humidifier-tiles .humidifiers=${only(read.humidifiers, ids)}></hp-humidifier-tiles>`;
      case 'waterHeater':
        return html`<hp-water-heater-tiles .heaters=${only(read.waterHeaters, ids)}></hp-water-heater-tiles>`;
      case 'valve':
        return html`<hp-valve-tiles .valves=${only(read.valves, ids)}></hp-valve-tiles>`;
      case 'timer':
        return html`<hp-timer-tiles .timers=${only(read.timers, ids)}></hp-timer-tiles>`;
      case 'leak':
        return html`<hp-leak-tiles .leaks=${only(read.leaks, ids)}></hp-leak-tiles>`;
      case 'calendar':
        return html`<hp-listed-tiles .calendars=${only(read.calendars, ids)}></hp-listed-tiles>`;
      case 'todo':
        return html`<hp-listed-tiles .todos=${only(read.todos, ids)}></hp-listed-tiles>`;
      case 'battery':
        return html`<hp-listed-tiles .batteries=${only(read.batteries, ids)}></hp-listed-tiles>`;
    }
  }

  protected override render() {
    // not the tab on screen (a sheet is over another tab or a room): the pane is behind it and draws nothing but it, so the tab stays
    if (!this.active || !this.read) return this.renderSheets();
    const {t} = this.storeController.store;
    const read = this.read;
    return html`<hp-pane-header .icon=${'gear'} .color=${'var(--m-blue)'} .heading=${t('devices.title')}>
        <div slot="sub">${t('devices.count', {n: this.total})}</div>
      </hp-pane-header>
      ${this.groups.map(
        (group, i) =>
          html`<section class="room" aria-labelledby="room-${i}" data-room=${group.areaId ?? ''}>
            <h2 class="roomhead" id="room-${i}">${group.name}</h2>
            ${group.kinds.map(kind => this.renderKind(kind, read))}
          </section>`,
      )}${this.renderSheets()}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-devices-pane': DevicesPane;
  }
}

if (!customElements.get('hp-devices-pane')) customElements.define('hp-devices-pane', DevicesPane);
