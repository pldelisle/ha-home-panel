// <hp-security-pane>: the sheets of the Security dashboard (spec 44), the only thing of the old pane that stays: the camera's live view and the sheet of a door, motion or leak sensor, a lock, an alarm and a garage door, each of which leads with its history
// (the strip of when it was open, wet, unlocked or armed, over Day and Week) and then holds its controls. The page itself is the shell's: a header bar and the page grid of `<hp-security-item>`s; an item asks for its sheet and this element, which the
// descriptor's `dashboard.sheets` draws after the grid, answers (ADR 0021). It stays in the page behind a room view's tile too, as the sheets' one owner (`overSheets`).
// Pattern: humble object (Meszaros, xUnit Test Patterns) over what `securityHouse` reads: it finds the subject of each open sheet in `willUpdate`, and the device layer's lock, alarm and cover sheets (src/devices) carry the controls, with the history
// slotted as theirs (`<hp-sensor-history bare>`); a store controller on `securityIds` (ADR 0012), paused while no sheet is open. It owns the history cache and the range the history last showed, kept for the panel's life.
// Must not: draw the page or a tile (the shell and `<hp-security-item>` do), read an entity itself (`securityHouse` does), hold a string the household reads, send a command (the sheets do), or open a sheet.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {HISTORY_TTL_MS, type PeriodKind, type SheetRange} from './history.ts';
import {securityIds} from './ids.ts';
import {securityHouse} from './inputs.ts';
import './camera-sheet.ts'; // defines <hp-camera-sheet>
import '../../devices/alarm-sheet.ts'; // defines <hp-alarm-sheet>
import '../../devices/cover-sheet.ts'; // defines <hp-cover-sheet>
import '../../devices/lock-sheet.ts'; // defines <hp-lock-sheet>
import './sensor-history.ts'; // defines <hp-sensor-history>
import type {PeriodSubject} from './sensor-history.ts';
import {GARAGE_SHEET, HISTORY_SHEET} from './sheets.ts';
import {createStatisticsCache, type StatisticsCache} from '../../core/statistics-cache.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {apiContext} from '../../ui/contexts.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import paneOwn from './security-pane.element.css?inline';

export class SecurityPane extends LitElement {
  static override properties = {
    cameraId: {},
    historyId: {},
    lockId: {},
    alarmId: {},
    garageId: {},
  };
  /** Bound by the descriptor to the camera whose sheet the sheet host has open, or undefined: a sheet over the screen, on any tab. */
  declare cameraId: string | undefined;
  /** Bound by the descriptor to the sensor whose history the sheet host has open, or undefined. */
  declare historyId: string | undefined;
  /** Bound by the descriptor to the lock whose sheet the sheet host has open, or undefined. */
  declare lockId: string | undefined;
  /** Bound by the descriptor to the alarm whose sheet the sheet host has open, or undefined. */
  declare alarmId: string | undefined;
  /** Bound by the descriptor to the garage door or gate whose sheet the sheet host has open, or undefined. */
  declare garageId: string | undefined;

  // The element's own rules, its `:host`, are in security-pane.element.css.
  static override styles = [common, unsafeCSS(forShadow(paneOwn))];

  private readonly storeController = new StoreController(this, {ids: store => securityIds(store)});
  // the design and `glass` as host attributes, which the sheets' own rules test
  private readonly appearance = new AppearanceConsumer(this);
  private historyCache: StatisticsCache | undefined;
  /** The range the history last showed, kept for the panel's life and handed to each opening. */
  private historyRange: SheetRange = 'day';
  private subjects: Partial<Record<'history' | 'lock' | 'alarm' | 'garage', PeriodSubject>> = {};

  constructor() {
    super();
    this.cameraId = undefined;
    this.historyId = undefined;
    this.lockId = undefined;
    this.alarmId = undefined;
    this.garageId = undefined;
    // the cache is the pane's: a sheet is drawn and dropped as it opens and closes, and a client never changes for a given tree
    new ContextConsumer(this, {
      context: apiContext,
      subscribe: false,
      callback: api => {
        this.historyCache = createStatisticsCache(api, {ttlMs: HISTORY_TTL_MS});
      },
    });
  }

  /** A sheet is open: the pane listens to the house, and to nothing while none is. */
  private get shown(): boolean {
    return !!(this.cameraId || this.historyId || this.lockId || this.alarmId || this.garageId);
  }

  // The pause and the resume sit in willUpdate: a resume asks for an update, and one asked for here is this one.
  protected override willUpdate(changed: PropertyValues<this>): void {
    // the first update too: a pane connected with no sheet open listens to nothing
    if (
      !this.hasUpdated ||
      changed.has('cameraId') ||
      changed.has('historyId') ||
      changed.has('lockId') ||
      changed.has('alarmId') ||
      changed.has('garageId')
    ) {
      if (this.shown) this.storeController.resume();
      else this.storeController.pause();
    }
    this.subjects = {};
    const house = securityHouse(this.storeController.store);
    if (!house || !this.shown) return;
    const subject = (id: string | undefined, kind: PeriodKind, list: readonly {id: string; name: string}[]) => {
      const found = id === undefined ? undefined : list.find(candidate => candidate.id === id);
      return found && {id: found.id, kind, name: found.name};
    };
    // a door and a motion sensor are one list of sensors with a kind; a leak sensor has its own list
    const sensor =
      this.historyId === undefined
        ? undefined
        : [...house.doors, ...house.motions, ...house.cameraMotions].find(s => s.id === this.historyId);
    this.subjects = {
      history: sensor
        ? {id: sensor.id, kind: sensor.kind, name: sensor.name}
        : subject(this.historyId, 'leak', house.leaks),
      lock: subject(this.lockId, 'lock', house.locks),
      alarm: subject(this.alarmId, 'alarm', house.alarms),
      garage: subject(this.garageId, 'garage', house.garages),
    };
  }

  // a sheet exists only while the sheet host has it open, so a closed one holds no stream and asks for nothing
  protected override render() {
    const {history, lock, alarm, garage} = this.subjects;
    return html`${this.cameraId ? html`<hp-camera-sheet .cameraId=${this.cameraId}></hp-camera-sheet>` : nothing}${
      history
        ? html`<hp-sensor-history
            .subject=${history}
            .cache=${this.historyCache}
            .range=${this.historyRange}
            @range-chosen=${this.onHistoryRange}
          ></hp-sensor-history>`
        : nothing
    }${
      // the lock's and the alarm's sheets are drawn while their ids are open, found or not: a lock or an alarm Home Assistant no longer lists closes its own sheet
      this.lockId
        ? html`<hp-lock-sheet .lockId=${this.lockId}>${lock ? this.historyOf(lock) : nothing}</hp-lock-sheet>`
        : nothing
    }${
      this.alarmId
        ? html`<hp-alarm-sheet .alarmId=${this.alarmId}>${alarm ? this.historyOf(alarm) : nothing}</hp-alarm-sheet>`
        : nothing
    }${
      garage
        ? html`<hp-cover-sheet .coverId=${garage.id} .sheetId=${GARAGE_SHEET}
            >${this.historyOf(garage)}</hp-cover-sheet
          >`
        : nothing
    }`;
  }

  // the history of a device, slotted as the lead of its sheet
  private historyOf(subject: PeriodSubject) {
    return html`<hp-sensor-history
      bare
      slot="history"
      .subject=${subject}
      .cache=${this.historyCache}
      .range=${this.historyRange}
      @range-chosen=${this.onHistoryRange}
    ></hp-sensor-history>`;
  }

  // a sensor or a garage door Home Assistant no longer lists (a stale tile) has no sheet to show: the host is asked to close it
  protected override updated(): void {
    if (!this.storeController.store.hass) return;
    if (this.historyId && !this.subjects.history) this.dispatchEvent(new SheetDismissEvent(HISTORY_SHEET));
    if (this.garageId && !this.subjects.garage) this.dispatchEvent(new SheetDismissEvent(GARAGE_SHEET));
  }

  private readonly onHistoryRange = (event: CustomEvent<{range: SheetRange}>): void => {
    this.historyRange = event.detail.range;
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-security-pane': SecurityPane;
  }
}

if (!customElements.get('hp-security-pane')) customElements.define('hp-security-pane', SecurityPane);
