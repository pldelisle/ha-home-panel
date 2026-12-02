// <hp-lock-sheet>: one lock's sheet: its state, Lock and Unlock, Open the latch when the lock has one (always asked), and its battery. A page that has the lock's history slots it as `history`, which then leads the sheet and the actions follow it.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `lockSheet`, the pure view; `LockAsker` runs the commands and asks first (ADR 0023, ADR 0036).
// It listens to its lock and its battery itself, since it is open over any tab while the pane behind it is paused (as the camera sheet does), and exists only while it is open.
// Must not: read an entity but through `readLocks`, send an unlock or open the latch before the dialog's button, or open or close a sheet itself.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {LockAsker} from './lock-ask.ts';
import {lockIds, lockSheet, readLocks, type LockInputs} from './locks.ts';
import {LOCK_SHEET} from './sheets.ts';
import askCss from './ask.css?inline';
import sheetCss from './sheet.css?inline';
import own from './lock-sheet.element.css?inline';
import type {PanelStore} from '../core/store.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../ui/events.ts';
import '../ui/sheet.ts'; // defines <hp-sheet>
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';

export class LockSheet extends LitElement {
  static override properties = {lockId: {}};
  /** Which lock: the id the tile asked for, bound by the pane from the sheet host's detail. */
  declare lockId: string | undefined;

  static override styles = [
    common,
    button,
    unsafeCSS(forShadow(askCss)),
    unsafeCSS(forShadow(sheetCss)),
    unsafeCSS(forShadow(own)),
  ];

  private readonly storeController = new StoreController(this, {
    ids: store => {
      const lock = this.find(store);
      return lock ? lockIds([lock]) : [];
    },
  });
  private readonly asker = new LockAsker(this, () => this.storeController.store.t);
  private lock: LockInputs | undefined;

  constructor() {
    super();
    // the design and `glass` as host attributes, which the kit's glass buttons and the Material action block test (button.css, sheet.css)
    new AppearanceConsumer(this);
    this.lockId = undefined;
  }

  private find({hass, config, names}: PanelStore): LockInputs | undefined {
    if (!this.lockId || !hass) return undefined;
    return readLocks(hass, config, names).find(lock => lock.id === this.lockId);
  }

  protected override willUpdate(): void {
    this.lock = this.find(this.storeController.store);
    this.asker.checkLocks(this.lock ? [this.lock] : []);
  }

  protected override render() {
    const {lock} = this;
    if (!lock) return nothing;
    const {t} = this.storeController.store;
    const view = lockSheet(lock, this.asker.overlay, t);
    return html`<hp-sheet
        .open=${true}
        .icon=${'lock'}
        .color=${'var(--m-purple)'}
        .heading=${view.heading}
        .closeLabel=${t('devices.close')}
        @sheet-close=${this.dismiss}
      >
        <div slot="sub">${view.state}</div>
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
                @click=${() => this.asker.act(lock, a.action)}
              >
                ${a.label}
              </button>`,
          )}
        </div>
        ${view.battery ? html`<p class="dnote">${view.battery}</p>` : nothing}
      </hp-sheet>
      ${this.asker.render()}`;
  }

  protected override updated(): void {
    // a lock Home Assistant no longer lists has no sheet to show: the host is asked to close it
    if (!this.lock && this.lockId && this.storeController.store.hass) this.dismiss();
  }

  private readonly dismiss = (event?: Event): void => {
    event?.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(LOCK_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-lock-sheet': LockSheet;
  }
}

if (!customElements.get('hp-lock-sheet')) customElements.define('hp-lock-sheet', LockSheet);
