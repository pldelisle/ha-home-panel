// <hp-devices-room>: the Devices part of a room view (ADR 0039): the room's covers that no other subject places (a blind, a shade, a curtain),
// its plugs, switches and helpers, its fans, its robot vacuums and its timers, as the device layer's tiles. The kinds of spec 31 join it ticket by ticket; a garage door is Security's (spec 31, "Where a tile shows").
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the device layer's readers, with a store controller on the ids they read (ADR 0012).
// It exists only while its room is shown, so it listens to nothing otherwise. A tile's sheet is the Devices pane's, over the room.
// Must not: read an entity itself, draw a sheet, or draw a device another subject places in the room.
import {LitElement, html, unsafeCSS} from 'lit';
import {coverIds, type CoverInputs} from '../../devices/covers.ts';
import {fanIds, type FanInputs} from '../../devices/fans.ts';
import {switchIds, type SwitchInputs} from '../../devices/switches.ts';
import {timerIds, type TimerInputs} from '../../devices/timers.ts';
import {vacuumIds, type VacuumInputs} from '../../devices/vacuums.ts';
import '../../devices/cover-tiles.ts'; // defines <hp-cover-tiles>
import '../../devices/fan-tiles.ts'; // defines <hp-fan-tiles>
import '../../devices/switch-tiles.ts'; // defines <hp-switch-tiles>
import '../../devices/timer-tiles.ts'; // defines <hp-timer-tiles>
import '../../devices/vacuum-tiles.ts'; // defines <hp-vacuum-tiles>
import {roomCovers, roomFans, roomSwitches, roomTimers, roomVacuums} from './inputs.ts';
import roomOwn from './devices-room.element.css?inline';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class DevicesRoom extends LitElement {
  static override properties = {areaId: {}};
  /** The area of the room shown, set by the room view. */
  declare areaId: string;

  static override styles = [common, unsafeCSS(forShadow(roomOwn))];

  private readonly storeController = new StoreController(this, {
    ids: store => [
      ...coverIds(roomCovers(store, this.areaId)),
      ...switchIds(roomSwitches(store, this.areaId)),
      ...fanIds(roomFans(store, this.areaId)),
      ...vacuumIds(roomVacuums(store, this.areaId)),
      ...timerIds(roomTimers(store, this.areaId)),
    ],
  });
  private covers: CoverInputs[] = [];
  private switches: SwitchInputs[] = [];
  private fans: FanInputs[] = [];
  private vacuums: VacuumInputs[] = [];
  private timers: TimerInputs[] = [];

  constructor() {
    super();
    this.areaId = '';
    new AppearanceConsumer(this);
  }

  protected override willUpdate(): void {
    const {store} = this.storeController;
    this.covers = roomCovers(store, this.areaId);
    this.switches = roomSwitches(store, this.areaId);
    this.fans = roomFans(store, this.areaId);
    this.vacuums = roomVacuums(store, this.areaId);
    this.timers = roomTimers(store, this.areaId);
  }

  protected override render() {
    const {t} = this.storeController.store;
    return html`<hp-cover-tiles .covers=${this.covers} .heading=${t('devices.cover.heading')}></hp-cover-tiles>
      <hp-switch-tiles .switches=${this.switches}></hp-switch-tiles>
      <hp-fan-tiles .fans=${this.fans}></hp-fan-tiles>
      <hp-vacuum-tiles .vacuums=${this.vacuums}></hp-vacuum-tiles>
      <hp-timer-tiles .timers=${this.timers}></hp-timer-tiles>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-devices-room': DevicesRoom;
  }
}

if (!customElements.get('hp-devices-room')) customElements.define('hp-devices-room', DevicesRoom);
