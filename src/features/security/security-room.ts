// <hp-security-room>: the Security part of a room view: the room's alarm, its leak sensors, its locks, its garage doors, its cameras, then its door and motion sensors, each a category of the room under a plain heading row
// (title, and the count or the doors' line at the end) on the background, with no card around it (ADR 0074): the part is `headed`, so the room's page draws no Security heading over it.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `securityModel`, run on the inputs cut to one area (ADR 0039): the same
// `<hp-camera-card>` and `<hp-sensor-card>` the Security tab places, read by `readSecurity`. A tap asks for the camera's sheet or the
// sensor's history (`CAMERA_SHEET`, `HISTORY_SHEET`), and a lock's button its sheet (`LOCK_SHEET`), which the Security pane draws and stays in the page behind (`overSheets`), so the room stays.
// It exists only while its room is shown, so it listens to nothing and asks for no snapshot otherwise; the live view is the camera sheet's, mounted only while it is open.
// Must not: draw a sheet, mount a stream, read an entity itself, or draw a card the room has nothing for (the empty cameras card is the tab's).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {securityIds} from './ids.ts';
import {readSecurity, securityOptions, securityInArea} from './inputs.ts';
import {alarmsInArea, readAlarms, type AlarmInputs} from '../../devices/alarms.ts';
import {coversInArea, gatedCovers, readCovers, type CoverInputs} from '../../devices/covers.ts';
import {leaksInArea, readLeaks, type LeakInputs} from '../../devices/leaks.ts';
import {locksInArea, readLocks, type LockInputs} from '../../devices/locks.ts';
import {SNAPSHOT_MS, securityModel, type SecurityViewModel} from './model.ts';
import './camera-card.ts'; // defines <hp-camera-card>
import '../../devices/alarm-tiles.ts'; // defines <hp-alarm-tiles>
import '../../devices/leak-tiles.ts'; // defines <hp-leak-tiles>
import '../../devices/lock-tiles.ts'; // defines <hp-lock-tiles>
import '../../devices/cover-tiles.ts'; // defines <hp-cover-tiles>
import './sensor-card.ts'; // defines <hp-sensor-card>
import roomOwn from './security-room.element.css?inline';
import {registriesOf} from '../../core/registry.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {TickController} from '../../ui/controllers/tick.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class SecurityRoom extends LitElement {
  static override properties = {
    areaId: {},
  };
  /** The area of the room shown, set by the room view. */
  declare areaId: string;

  // The element's own rules, its `:host` and the cards' column, are in security-room.element.css.
  static override styles = [common, unsafeCSS(forShadow(roomOwn))];

  private readonly storeController = new StoreController(this, {ids: store => securityIds(store)});
  private view: SecurityViewModel | undefined;
  private alarms: AlarmInputs[] = [];
  private leaks: LeakInputs[] = [];
  private locks: LockInputs[] = [];
  private garages: CoverInputs[] = [];

  constructor() {
    super();
    this.areaId = '';
    // `compact` comes from the shell as a host attribute the cards' rules test
    new AppearanceConsumer(this);
    // the snapshot's stamp moves every ten seconds, as on the tab; a tick while the browser tab is hidden is skipped
    new TickController(this, SNAPSHOT_MS, () => !document.hidden);
  }

  protected override willUpdate(): void {
    const {store} = this.storeController;
    const {hass} = store;
    if (!hass) return;
    const registries = registriesOf(hass);
    this.alarms = alarmsInArea(readAlarms(hass, store.config, store.names), this.areaId);
    this.leaks = leaksInArea(readLeaks(hass, store.config, store.names), this.areaId);
    this.locks = locksInArea(readLocks(hass, store.config, store.names), this.areaId);
    this.garages = coversInArea(gatedCovers(readCovers(hass, store.config, store.names)), this.areaId);
    this.view = securityModel(
      securityInArea(
        readSecurity(hass.states, registries, store.names, securityOptions(store.config)),
        registries,
        this.areaId,
      ),
      {
        now: Date.now(),
        t: store.t,
        fmt: store.fmt,
        batteryLow: store.config.devices.batteryLow,
      },
    );
  }

  protected override render() {
    const view = this.view;
    if (!view) return nothing;
    const {t} = this.storeController.store;
    // a row the room has nothing for is not drawn at all, so it takes no gap of the column
    return html`${this.alarms.length ? html`<hp-alarm-tiles .alarms=${this.alarms}></hp-alarm-tiles>` : nothing}${
      this.leaks.length ? html`<hp-leak-tiles .leaks=${this.leaks}></hp-leak-tiles>` : nothing
    }${this.locks.length ? html`<hp-lock-tiles .locks=${this.locks}></hp-lock-tiles>` : nothing}${
      this.garages.length
        ? html`<hp-cover-tiles .covers=${this.garages} .heading=${t('devices.cover.garageHeading')}></hp-cover-tiles>`
        : nothing
    }${view.cameras.empty ? nothing : html`<hp-camera-card .plain=${true} .view=${view.cameras}></hp-camera-card>`}${
      view.sensors.hidden ? nothing : html`<hp-sensor-card .plain=${true} .view=${view.sensors}></hp-sensor-card>`
    }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-security-room': SecurityRoom;
  }
}

if (!customElements.get('hp-security-room')) customElements.define('hp-security-room', SecurityRoom);
