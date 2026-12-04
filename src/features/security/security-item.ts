// <hp-security-item>: one item of the Security dashboard (spec 44): the alarm, a lock, a garage door or gate, a leak sensor, a door or motion sensor as a small device tile, the Last motion card, or the card of a house with no camera, as the page grid's cell.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the device layer's pure views (`alarmTile`, `lockTile`, `coverTile`, `leakTile`) and Security's own (`sensorTile`, `securityModel`), drawn with the kit's `<hp-device-tile>` (ADR 0044). A store controller on
// `securityIds` (ADR 0012), only while the page is on screen. A tap on a tile asks the sheet host for its sheet (ADR 0021), which leads with the thing's history and then holds its controls (`<hp-security-pane>` draws them); a tile's quick action stays on the tile
// as the button in its corner and is its own: a lock's locks it at once and asks before it unlocks, a garage door's closes it or stops it at once and asks before it opens (the device layer's askers, ADR 0023, ADR 0036), and neither opens the sheet as well.
// A door or motion sensor's tile held half a second, right-clicked or given the menu key asks about that sensor instead (`AskAboutPress`, spec 36), and its history sheet does not open.
// The Last motion card says when a motion sensor last saw someone and redraws each minute; the cameras are `<hp-camera-item>`'s, the household's rule being that nothing in the house is made of camera motion.
// Must not: read an entity but through `inputs.ts`, send a command (the askers do), open a sheet itself (it asks), word a string the models do not, or style the device tile.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues, type TemplateResult} from 'lit';
import {alarmTile, type AlarmInputs} from '../../devices/alarms.ts';
import {CoverAsker} from '../../devices/cover-ask.ts';
import {coverTile, type CoverInputs} from '../../devices/covers.ts';
import {leakTile, type LeakInputs} from '../../devices/leaks.ts';
import {LockAsker} from '../../devices/lock-ask.ts';
import {lockTile, type LockInputs} from '../../devices/locks.ts';
import type {SensorInputs} from '../../providers/door-motion.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {askAboutDetail} from '../../ui/ask-about-view.ts';
import {AskAboutPress} from '../../ui/controllers/ask-about-press.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {TickController} from '../../ui/controllers/tick.ts';
import type {TileModel} from '../../ui/device-tile-view.ts';
import '../../ui/device-tile.ts'; // defines <hp-device-tile>
import {SheetRequestEvent, type AskAboutDetail} from '../../ui/events.ts';
import {ico, type IconName} from '../../ui/icons.ts';
import type {Overlay} from '../../ui/overlay-store.ts';
import {button, common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import './camera-card.ts'; // defines <hp-camera-card>
import {lastMotion} from './dashboard.ts';
import {securityIds} from './ids.ts';
import {securityHouse, type SecurityHouse} from './inputs.ts';
import {securityModel} from './model.ts';
import itemOwn from './security-item.element.css?inline';
import {sensorTile} from './sensor-tile.ts';
import {ALARM_SHEET, GARAGE_SHEET, HISTORY_SHEET, LOCK_SHEET} from './sheets.ts';

/** Which part of Security an element is: a tile of the alarm, a lock, a garage door, a leak sensor, a door sensor or a motion sensor, the Last motion card, or the card of a house with no camera. */
export type ItemPart = 'alarm' | 'lock' | 'garage' | 'leak' | 'door' | 'motion' | 'last' | 'nocam';

/** How often the Last motion card's "5 min ago" is drawn again. */
const MINUTE_MS = 60_000;

export class SecurityItem extends LitElement {
  static override properties = {
    which: {},
    sel: {},
    active: {type: Boolean},
  };
  /** Which part of Security this cell is. */
  declare which: ItemPart;
  /** The entity id of the device or sensor the tile is for; empty for the Last motion card and the card of a house with no camera. */
  declare sel: string;
  /** The page is on screen: a hidden one listens to no entity and keeps what it drew. */
  declare active: boolean;

  // The element's own rules, its `:host`, the tile filling the cell and the quick action's button in the tile's corner, are in security-item.element.css.
  static override styles = [common, button, unsafeCSS(forShadow(itemOwn))];

  private readonly storeController = new StoreController(this, {ids: store => securityIds(store)});
  // reflects the design, the theme and the glass onto the host, which security-item.element.css reads (`:host([design='material'])`)
  private readonly appearance = new AppearanceConsumer(this);
  // what a tile that is not a lock or a cover holds of the panel's optimistic values: an alarm armed from its sheet shows Arming on its tile at once
  private readonly optimistic = new OptimisticController(this);
  private readonly overlay: Overlay = (key, current) => this.optimistic.read(key, current);
  private readonly locks = new LockAsker(this, () => this.storeController.store.t);
  private readonly covers = new CoverAsker(this, () => this.storeController.store.t);
  // a door or a motion sensor asks about itself; the alarm, a lock, a garage door, a leak sensor and the cards ask nothing
  protected readonly askPress = new AskAboutPress(this, () => this.askTarget());
  private lock: LockInputs | undefined;
  private garage: CoverInputs | undefined;

  constructor() {
    super();
    this.which = 'alarm';
    this.sel = '';
    this.active = false;
    // the Last motion card's "5 min ago" is redrawn each minute, while it is on screen
    new TickController(this, MINUTE_MS, () => this.active && this.which === 'last' && !document.hidden);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    // a question that is open about a lock or a door that is gone, or off the air, is forgotten
    const house = securityHouse(this.storeController.store);
    this.lock = house?.locks.find(lock => lock.id === this.sel);
    this.garage = house?.garages.find(garage => garage.id === this.sel);
    this.locks.checkLocks(this.lock ? [this.lock] : []);
    this.covers.checkCovers(this.garage ? [this.garage] : []);
  }

  protected override render() {
    const house = securityHouse(this.storeController.store);
    if (!house) return nothing;
    switch (this.which) {
      case 'alarm': {
        const alarm = house.alarms.find(candidate => candidate.id === this.sel);
        return alarm ? this.renderAlarm(alarm) : nothing;
      }
      case 'lock':
        return this.lock ? this.renderLock(this.lock) : nothing;
      case 'garage':
        return this.garage ? this.renderGarage(this.garage) : nothing;
      case 'leak': {
        const leak = house.leaks.find(candidate => candidate.id === this.sel);
        return leak ? this.renderLeak(leak) : nothing;
      }
      case 'door':
      case 'motion': {
        const sensor = this.sensorIn(house);
        return sensor ? this.renderSensor(sensor) : nothing;
      }
      case 'last':
        return this.renderLast(lastMotion(house.motions));
      case 'nocam':
        return html`<hp-camera-card .view=${this.model([]).cameras}></hp-camera-card>`;
    }
  }

  /** What a long press asks about: the door or motion sensor this tile is, when the house has it. */
  private askTarget(): AskAboutDetail | null {
    if (this.which !== 'door' && this.which !== 'motion') return null;
    const house = securityHouse(this.storeController.store);
    const sensor = house && this.sensorIn(house);
    return sensor ? askAboutDetail(sensor.id, sensor.name, 'binary') : null;
  }

  /** The door or motion sensor this tile is, among the house's. */
  private sensorIn(house: SecurityHouse): SensorInputs | undefined {
    return [...house.doors, ...house.motions, ...house.cameraMotions].find(candidate => candidate.id === this.sel);
  }

  /** The model of some sensors and no camera, at this instant: it words a sensor's row and the empty card. */
  private model(sensors: SensorInputs[]) {
    const {t, fmt, config} = this.storeController.store;
    return securityModel({cameras: [], sensors}, {now: Date.now(), t, fmt, batteryLow: config.devices.batteryLow});
  }

  /** The device tile of a model: the cell's size, the tone and the washes the model says, and what a tap says it does. */
  private tile(model: TileModel, tap: (e: Event) => void, quick?: TemplateResult) {
    const {t} = this.storeController.store;
    return html`<hp-device-tile
      .kind=${model.kind}
      .name=${model.name}
      .state=${model.state}
      .tone=${model.tone ?? 'neutral'}
      .active=${model.active === true}
      .attention=${model.attention === true}
      .washed=${model.washed === true}
      .object=${model.object}
      .icon=${model.icon}
      .unavailable=${model.unavailable === true}
      .line=${model.line}
      .acts=${true}
      .hint=${model.hint ?? t('security.history.hint')}
      @tile-tap=${tap}
      >${quick ?? nothing}</hp-device-tile
    >`;
  }

  private open(sheet: string, id: string): (e: Event) => void {
    return e => {
      e.stopPropagation();
      this.dispatchEvent(new SheetRequestEvent(sheet, {id}));
    };
  }

  // the alarm: its state in words; a tap opens its sheet (its history, then the modes), where arming and disarming ask first
  private renderAlarm(alarm: AlarmInputs) {
    const {t} = this.storeController.store;
    const {model} = alarmTile(alarm, this.overlay, t);
    return this.tile({...model, unavailable: !alarm.available}, this.open(ALARM_SHEET, alarm.id));
  }

  // a lock: a tap opens its sheet; the button in the corner locks it at once and asks before it unlocks
  private renderLock(lock: LockInputs) {
    const {t} = this.storeController.store;
    const {model, tap} = lockTile(lock, this.locks.overlay, t);
    const quick = tap
      ? html`<button
          slot="aside"
          type="button"
          class="quick round btn-clear"
          aria-label=${t(tap === 'lock' ? 'security.quick.lock' : 'security.quick.unlock', {name: lock.name})}
          @click=${this.quick(() => this.locks.act(lock, tap))}
        >
          ${ico(tap === 'lock' ? 'lock' : 'unlock', 20)}
        </button>`
      : undefined;
    return html`${this.tile({...model, unavailable: !lock.available}, this.open(LOCK_SHEET, lock.id), quick)}${this.locks.render()}`;
  }

  // a garage door or a gate: a tap opens its sheet; the button in the corner closes it or stops it at once and asks before it opens
  private renderGarage(garage: CoverInputs) {
    const {t} = this.storeController.store;
    const {model, tap} = coverTile(garage, this.covers.overlay, t);
    const icon: IconName = tap === 'stop' ? 'pause' : 'door';
    const quick = tap
      ? html`<button
          slot="aside"
          type="button"
          class="quick round btn-clear"
          aria-label=${t(`security.quick.${tap}`, {name: garage.name})}
          @click=${this.quick(() => this.covers.act(garage, tap))}
        >
          ${ico(icon, 20)}
        </button>`
      : undefined;
    return html`${this.tile({...model, slide: false}, this.open(GARAGE_SHEET, garage.id), quick)}${this.covers.render()}`;
  }

  // a leak sensor: Dry, or Leak with the attention glow; a tap opens its history
  private renderLeak(leak: LeakInputs) {
    const {t} = this.storeController.store;
    return this.tile(leakTile(leak, t).model, this.open(HISTORY_SHEET, leak.id));
  }

  // a door or a motion sensor: the tile the old card drew, which a tap opens the history of
  private renderSensor(sensor: SensorInputs) {
    const [row] = this.model([sensor]).sensors.rows;
    return this.tile({...sensorTile(row), unavailable: false}, this.open(HISTORY_SHEET, sensor.id));
  }

  // the latest motion a motion sensor saw: "Motion now", or when it ended and which sensor it was; a tap opens that sensor's history
  private renderLast(sensor: SensorInputs | null) {
    if (!sensor) return nothing;
    const {t, fmt} = this.storeController.store;
    return this.tile(
      {
        kind: t('security.motion'),
        name: t('security.lastMotionCard'),
        state: sensor.on ? t('security.motionNow') : t('security.ago', fmt.ago(sensor.since, Date.now())),
        line: sensor.name,
        tone: sensor.on ? 'security' : 'neutral',
        active: sensor.on,
        icon: 'walk',
      },
      this.open(HISTORY_SHEET, sensor.id),
    );
  }

  // a quick action is the button's own: the tile under it does not open its sheet as well
  private quick(act: () => void): (e: Event) => void {
    return e => {
      e.stopPropagation();
      act();
    };
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-security-item': SecurityItem;
  }
}

if (!customElements.get('hp-security-item')) customElements.define('hp-security-item', SecurityItem);
