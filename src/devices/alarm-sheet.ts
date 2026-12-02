// <hp-alarm-sheet>: one alarm panel's sheet: its state, the modes it arms in and Disarm, and the question with its keypad when a code is wanted. A page that has the alarm's history slots it as `history`, which then leads the sheet and the modes follow it.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `alarmSheet`, the pure view; `AlarmAsker` runs the commands and asks first (ADR 0023, ADR 0036).
// It listens to its alarm itself, since it is open over any tab while the pane behind it is paused, and exists only while it is open.
// Must not: read an entity but through `readAlarms`, disarm before the dialog's button, keep a code, or open or close a sheet itself.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {AlarmAsker} from './alarm-ask.ts';
import {alarmIds, alarmSheet, readAlarms, type AlarmInputs} from './alarms.ts';
import {ALARM_SHEET} from './sheets.ts';
import askCss from './ask.css?inline';
import sheetCss from './sheet.css?inline';
import own from './alarm-sheet.element.css?inline';
import type {PanelStore} from '../core/store.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../ui/events.ts';
import '../ui/sheet.ts'; // defines <hp-sheet>
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';

export class AlarmSheet extends LitElement {
  static override properties = {alarmId: {}};
  /** Which alarm: the id the tile asked for, bound by the pane from the sheet host's detail. */
  declare alarmId: string | undefined;

  static override styles = [
    common,
    button,
    unsafeCSS(forShadow(askCss)),
    unsafeCSS(forShadow(sheetCss)),
    unsafeCSS(forShadow(own)),
  ];

  private readonly storeController = new StoreController(this, {
    ids: store => {
      const alarm = this.find(store);
      return alarm ? alarmIds([alarm]) : [];
    },
  });
  private readonly asker = new AlarmAsker(this, () => this.storeController.store.t);
  private alarm: AlarmInputs | undefined;

  constructor() {
    super();
    // the design and `glass` as host attributes, which the kit's glass buttons and the Material action block test (button.css, sheet.css)
    new AppearanceConsumer(this);
    this.alarmId = undefined;
  }

  private find({hass, config, names}: PanelStore): AlarmInputs | undefined {
    if (!this.alarmId || !hass) return undefined;
    return readAlarms(hass, config, names).find(alarm => alarm.id === this.alarmId);
  }

  protected override willUpdate(): void {
    this.alarm = this.find(this.storeController.store);
    this.asker.checkAlarms(this.alarm ? [this.alarm] : []);
  }

  protected override render() {
    const {alarm} = this;
    if (!alarm) return nothing;
    const {t} = this.storeController.store;
    const view = alarmSheet(alarm, this.asker.overlay, t);
    return html`<hp-sheet
        .open=${true}
        .icon=${'shield'}
        .color=${'var(--m-purple)'}
        .heading=${view.heading}
        .closeLabel=${t('devices.close')}
        @sheet-close=${this.dismiss}
      >
        <div slot="sub" class=${view.triggered ? 'dalert' : ''}>${view.state}</div>
        <slot name="history"></slot>
        <div class="dacts">
          ${repeat(
            view.actions,
            a => a.action,
            a =>
              html`<button
                type="button"
                class="btn-clear"
                data-action=${a.action}
                ?disabled=${!a.enabled}
                @click=${() => this.asker.act(alarm, a.action)}
              >
                ${a.label}
              </button>`,
          )}
        </div>
      </hp-sheet>
      ${this.asker.render()}`;
  }

  protected override updated(): void {
    // an alarm Home Assistant no longer lists has no sheet to show: the host is asked to close it
    if (!this.alarm && this.alarmId && this.storeController.store.hass) this.dismiss();
  }

  private readonly dismiss = (event?: Event): void => {
    event?.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(ALARM_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-alarm-sheet': AlarmSheet;
  }
}

if (!customElements.get('hp-alarm-sheet')) customElements.define('hp-alarm-sheet', AlarmSheet);
