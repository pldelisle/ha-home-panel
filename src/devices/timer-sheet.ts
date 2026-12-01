// <hp-timer-sheet>: one timer's sheet: its state, the time left counting down, and Start, Pause, Cancel and Finish, each enabled only when it would do something.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `timerSheet`, the pure view; the device layer's `DeviceAsker` runs the commands and holds the
// asked-for state (ADR 0023). The kit's `TickController` draws it again every second while the timer runs, from the entity's `finishes_at` with the clock read
// here and handed to the model as `now`; Reduce Motion keeps the count, which is text. The actions are glass buttons, Cancel the destructive one (spec 43).
// It listens to its timer itself, since it is open over any tab while the pane behind it is paused, and exists only while it is open.
// Must not: read an entity but through `readTimers`, or open or close a sheet itself.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {DeviceAsker} from './ask.ts';
import {TIMER_SHEET} from './sheets.ts';
import {COUNT_MS, isCounting, readTimers, timerIds, timerSheet, type TimerAction, type TimerInputs} from './timers.ts';
import sheetCss from './sheet.css?inline';
import own from './timer-sheet.element.css?inline';
import type {PanelStore} from '../core/store.ts';
import {timerCommands} from '../providers/device-commands.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {TickController} from '../ui/controllers/tick.ts';
import {SheetDismissEvent} from '../ui/events.ts';
import '../ui/sheet.ts'; // defines <hp-sheet>
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';

export class TimerSheet extends LitElement {
  static override properties = {timerId: {}};
  /** Which timer: the id the tile asked for, bound by the pane from the sheet host's detail. */
  declare timerId: string | undefined;

  static override styles = [common, button, unsafeCSS(forShadow(sheetCss)), unsafeCSS(forShadow(own))];

  private readonly storeController = new StoreController(this, {
    ids: store => {
      const timer = this.find(store);
      return timer ? timerIds([timer]) : [];
    },
  });
  private readonly runner = new DeviceAsker(this, () => this.storeController.store.t, 'timer');
  private timer: TimerInputs | undefined;

  constructor() {
    super();
    // the design and `glass` as host attributes, which the kit's glass buttons and the Material action block test (button.css, sheet.css)
    new AppearanceConsumer(this);
    this.timerId = undefined;
    // no redraw while the timer does not run, or while the browser tab is hidden
    new TickController(
      this,
      COUNT_MS,
      () => !document.hidden && this.timer !== undefined && isCounting(this.timer, this.runner.overlay, Date.now()),
    );
  }

  private find({hass, config, names}: PanelStore): TimerInputs | undefined {
    if (!this.timerId || !hass) return undefined;
    return readTimers(hass, config, names).find(timer => timer.id === this.timerId);
  }

  protected override willUpdate(): void {
    this.timer = this.find(this.storeController.store);
  }

  protected override render() {
    const {timer} = this;
    if (!timer) return nothing;
    const {t} = this.storeController.store;
    const view = timerSheet(timer, this.runner.overlay, t, Date.now());
    return html`<hp-sheet
      .open=${true}
      .icon=${'clock'}
      .color=${'var(--m-blue)'}
      .heading=${view.heading}
      .closeLabel=${t('devices.close')}
      @sheet-close=${this.dismiss}
    >
      <div slot="sub">${view.state}</div>
      ${
        view.left
          ? html`<p class="dleft" data-timer-left role="timer" aria-label=${t('devices.timer.left')}>${view.left}</p>`
          : nothing
      }
      <div class="dacts">
        ${repeat(
          view.actions,
          a => a.action,
          a =>
            html`<button
              type="button"
              class=${a.destructive ? 'btn-destructive' : 'btn-clear'}
              data-action=${a.action}
              ?disabled=${!a.enabled}
              @click=${() => this.runner.send(COMMAND[a.action](timer.id))}
            >
              ${a.label}
            </button>`,
        )}
      </div>
    </hp-sheet>`;
  }

  protected override updated(): void {
    // a timer Home Assistant no longer lists has no sheet to show: the host is asked to close it
    if (!this.timer && this.timerId && this.storeController.store.hass) this.dismiss();
  }

  private readonly dismiss = (event?: Event): void => {
    event?.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(TIMER_SHEET));
  };
}

const COMMAND: Record<TimerAction, (id: string) => ReturnType<typeof timerCommands.start>> = {
  start: timerCommands.start,
  pause: timerCommands.pause,
  cancel: timerCommands.cancel,
  finish: timerCommands.finish,
};

declare global {
  interface HTMLElementTagNameMap {
    'hp-timer-sheet': TimerSheet;
  }
}

if (!customElements.get('hp-timer-sheet')) customElements.define('hp-timer-sheet', TimerSheet);
