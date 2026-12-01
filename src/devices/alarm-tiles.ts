// <hp-alarm-tiles>: the house's alarm panels, or one room's, as a row of `<hp-device-tile>`s under a heading: a tap opens the alarm's sheet.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `alarmTile`, the pure view; the device layer's `DeviceAsker` holds the overlay, so a
// command sent from the sheet shows on the tile at once (ADR 0023). Its owner (the Security pane or a room's part) reads the alarms and hands them down.
// Must not: read an entity itself, send a command, or draw the sheet (the Security pane does, over the screen).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {alarmTile, type AlarmInputs} from './alarms.ts';
import {DeviceAsker} from './ask.ts';
import {ALARM_SHEET} from './sheets.ts';
import tilesCss from './tiles.css?inline';
import own from './alarm-tiles.element.css?inline';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetRequestEvent} from '../ui/events.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import '../ui/device-tile.ts'; // defines <hp-device-tile>

export class AlarmTiles extends LitElement {
  static override properties = {alarms: {attribute: false}};
  /** The alarms to draw, read by the owner. */
  declare alarms: readonly AlarmInputs[];

  static override styles = [common, unsafeCSS(forShadow(tilesCss)), unsafeCSS(forShadow(own))];

  // the catalog only: the owner hands the alarms down on every change it hears
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly runner = new DeviceAsker(this, () => this.storeController.store.t, 'alarm');

  constructor() {
    super();
    this.alarms = [];
    new AppearanceConsumer(this);
  }

  protected override render() {
    if (!this.alarms.length) return nothing;
    const {t} = this.storeController.store;
    return html`<h3 class="heading">${t('devices.alarm.heading')}</h3>
      <div class="devrow">
        ${repeat(
          this.alarms,
          alarm => alarm.id,
          alarm => {
            const {model} = alarmTile(alarm, this.runner.overlay, t);
            return html`<hp-device-tile
              data-entity=${alarm.id}
              .name=${model.name}
              .state=${model.state}
              .tone=${model.tone ?? 'neutral'}
              .active=${model.active === true}
              .attention=${model.attention === true}
              .object=${model.object}
              .unavailable=${model.unavailable === true}
              .acts=${model.acts === true}
              .hint=${model.hint}
              @tile-tap=${() => {
                if (alarm.available) this.dispatchEvent(new SheetRequestEvent(ALARM_SHEET, {id: alarm.id}));
              }}
            ></hp-device-tile>`;
          },
        )}
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-alarm-tiles': AlarmTiles;
  }
}

if (!customElements.get('hp-alarm-tiles')) customElements.define('hp-alarm-tiles', AlarmTiles);
