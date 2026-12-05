// <hp-security-card>: the Home tab's compact security card: the shield header that opens the Security tab, up to four camera
// thumbnails, and a row per door and motion sensor (or the hint); its box glows for 2.8 seconds when a door opens or motion starts, and keeps a red glow
// with the wet sensors' names in place of its line for as long as a leak sensor is wet (spec 31). While the shell's door view (spec 32) names one of its cameras,
// that camera plays live above the thumbnails, the width of the card, under the line that says why: a tap on it opens the camera's sheet, Hide ends it (the focus going
// to the camera's thumbnail), a polite line announces it once, and its stream plays only while Home is shown (`active`) and the browser tab is visible.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model's `home` view; the glow is element state: it keeps the last
// reading and asks `newlyActive`, a pure rule, what turned on since. The door view is the shell's, read by context (ADR 0018); the stream is
// `mountCameraStream`'s, in a box Lit binds nothing in (ADR 0016). The Home pane's item registry places it (#268, spec 40).
// Must not: read an entity itself (`readSecurity` does), glow on its first draw, keep a timer or a stream past its disconnection, decide when a door view
// starts or ends (the shell's controller does), or open a sheet (it asks).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, svg, unsafeCSS} from 'lit';
import {classMap} from 'lit/directives/class-map.js';
import {ifDefined} from 'lit/directives/if-defined.js';
import {repeat} from 'lit/directives/repeat.js';
import {newlyActive, type ActiveSnapshot} from './activity.ts';
import {securityIds} from './ids.ts';
import {readSecurity, securityOptions} from './inputs.ts';
import {mountCameraStream, type CameraStreamMount} from './camera-stream.ts';
import {
  SNAPSHOT_MS,
  doorViewWords,
  securityModel,
  type CameraTile,
  type DoorViewWords,
  type SecurityViewModel,
  type SensorRow,
} from './model.ts';
import {sensorStatus} from './sensor-status.ts';
import {sensorTile} from './sensor-tile.ts';
import {CAMERA_SHEET, HISTORY_SHEET} from './sheets.ts';
import cardOwn from './security-card.element.css?inline';
import {registriesOf} from '../../core/registry.ts';
import {readLeaks, wetLeaks} from '../../devices/leaks.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {TickController} from '../../ui/controllers/tick.ts';
import {doorViewContext} from '../../ui/contexts.ts';
import {DoorViewDismissEvent, SheetRequestEvent, TabSelectEvent} from '../../ui/events.ts';
import {ico} from '../../ui/icons.ts';
import {lens} from '../../ui/lens.ts';
import {button, common, status} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

/** How long the card glows: the legacy panel's 2.8 seconds, a little past the 2.6 the animation runs. */
const GLOW_MS = 2800;

// the shield in sage with its tick in the card's colour, which the kit's outline `shield` icon is not
const SHIELD = svg`<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
  <path d="M12 2.5l7.5 3.2v5.3c0 4.8-3.2 9-7.5 10.6-4.3-1.6-7.5-5.8-7.5-10.6V5.7z" fill="var(--m-sage)"/>
  <path d="M8.8 12.2l2.2 2.2 4.4-4.4" fill="none" stroke="var(--card)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export class SecurityCard extends LitElement {
  // The element's own rules, its `:host` and the card's box and rows, are in security-card.element.css.
  static override styles = [common, status, button, unsafeCSS(forShadow(cardOwn))];

  static override properties = {
    active: {type: Boolean},
  };
  /** Whether Home is the tab shown (the Home pane's item sets it): the door view's stream plays only then, and comes back for the time left. */
  declare active: boolean;

  private readonly storeController = new StoreController(this, {ids: store => securityIds(store)});
  private view: SecurityViewModel['home'] | undefined;
  /** The names of the leak sensors that are wet now; empty while all are dry. */
  private wet: string[] = [];
  /** The sensors' last reading, which the next one is compared with; undefined until the first draw, which never glows. */
  private previous: ActiveSnapshot | undefined;
  private glowing = false;
  private glowTimer: ReturnType<typeof setTimeout> | undefined;
  // the shell's door view (spec 32): a change of it draws the card again
  private readonly doorView = new ContextConsumer(this, {context: doorViewContext, subscribe: true});
  /** The door view's words while it names a camera this card lists; null otherwise. */
  private door: DoorViewWords | null = null;
  private stream: CameraStreamMount | undefined;
  /** The camera the stream shows, so a redraw for anything else leaves it alone and another camera mounts again. */
  private streamOf: string | undefined;
  /** The view last announced, and what the polite line says: the announcement on the first draw of a view, nothing after its next change. */
  private announcedFor: unknown = null;
  private announcement = '';
  /** The camera whose thumbnail takes the focus after this draw: the view ended while the focus was in it, so the focus is not lost to the page. */
  private refocus: string | undefined;

  constructor() {
    super();
    this.active = true;
    // `glass` and `compact` come from the shell as host attributes the card's rules test
    new AppearanceConsumer(this);
    // a camera's snapshot is asked for again every ten seconds; a tick while the browser tab is hidden is skipped
    new TickController(this, SNAPSHOT_MS, () => !document.hidden);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener('visibilitychange', this.onVisibility);
    clearTimeout(this.glowTimer);
    this.glowing = false;
    this.endStream();
  }

  // the browser tab hidden ends the stream, and shown again mounts it for the time left
  private readonly onVisibility = (): void => {
    this.requestUpdate();
  };

  protected override willUpdate(): void {
    const {store} = this.storeController;
    const {hass} = store;
    if (!hass) return;
    const inputs = readSecurity(hass.states, registriesOf(hass), store.names, securityOptions(store.config));
    const doorView = this.doorView.value ?? null;
    const shown = this.door;
    this.door = doorViewWords(inputs, doorView, {t: store.t, names: store.names});
    if (
      shown &&
      !this.door &&
      this.renderRoot.querySelector('.dv')?.contains((this.renderRoot as ShadowRoot).activeElement)
    )
      this.refocus = shown.cameraId;
    // one polite announcement when a view starts, and none at the ten-second redraws while it plays
    if (doorView !== this.announcedFor) {
      this.announcedFor = doorView;
      this.announcement = this.door?.announce ?? '';
    }
    const {home} = securityModel(inputs, {
      now: Date.now(),
      t: store.t,
      fmt: store.fmt,
      batteryLow: store.config.devices.batteryLow,
    });
    this.view = home;
    this.wet = wetLeaks(readLeaks(hass, store.config, store.names)).map(leak => leak.name);
    const before = this.previous;
    this.previous = home.active;
    if (before && newlyActive(before, home.active).length) this.glow();
  }

  // one timer: a second sensor turning on inside the 2.8 seconds starts the count again
  private glow(): void {
    this.glowing = true;
    clearTimeout(this.glowTimer);
    this.glowTimer = setTimeout(() => {
      this.glowing = false;
      this.requestUpdate();
    }, GLOW_MS);
  }

  protected override render() {
    const view = this.view;
    if (!view) return nothing;
    const {t} = this.storeController.store;
    const {door} = this;
    // the door view's camera is not drawn twice: the row shows the others
    const cameras = door ? view.cameras.filter(tile => tile.id !== door.cameraId) : view.cameras;
    // the box is an inner element: the glass's lens is looked up from the root the rule's element is in, and a host is in the shell's
    return html`<div class=${classMap({seccard: true, glow: this.glowing, wet: this.wet.length > 0})}>
        <button type="button" class="hh" @click=${this.openTab}>
          <span class="hsecico">${SHIELD}</span><span class="lbl">${t('security.title')}</span
          ><span class="right"
            >${this.wet.length ? t('devices.leak.homeLine', {names: this.wet.join(', ')}) : view.line}</span
          ><span class="chev" aria-hidden="true">›</span>
        </button>
        ${door ? this.renderDoorView(door) : nothing}
        <p class="sr" aria-live="polite">${this.announcement}</p>
        ${
          cameras.length
            ? html`<div class="hcams">
                ${repeat(
                  cameras,
                  tile => tile.id,
                  tile => this.renderCamera(tile),
                )}
              </div>`
            : nothing
        }
        ${
          view.rows.length
            ? html`<div class="hsens">
                ${repeat(
                  view.rows,
                  row => row.id,
                  row => this.renderSensor(row),
                )}
              </div>`
            : html`<p class="nosens">${view.hint}</p>`
        }
      </div>
      ${lens}`;
  }

  // The door view (spec 32): the line that says why with Hide beside it, and the live box, a button named by the line that opens the camera's sheet. Hide is its sibling,
  // never inside it; the box has no binding inside it: Lit never touches what the stream puts there (ADR 0016)
  private renderDoorView(door: DoorViewWords) {
    return html`<div class="dv" data-camera=${door.cameraId}>
      <div class="dvh-row">
        <p class="dvl">${door.line}</p>
        <button type="button" class="dvh btn-clear" @click=${this.hideDoorView}>
          ${this.storeController.store.t('security.doorView.hide')}
        </button>
      </div>
      <button type="button" class="dvb" data-id=${door.cameraId} aria-label=${door.line} @click=${this.openCamera}>
        <div class="dvlive"></div>
      </button>
    </div>`;
  }

  // The stream plays while the door view is drawn, Home is the tab shown and the browser tab is visible; it is destroyed, not hidden, when any of them ends
  protected override updated(): void {
    const {door, refocus} = this;
    this.refocus = undefined;
    if (refocus) this.renderRoot.querySelector<HTMLElement>(`.hcam[data-id="${CSS.escape(refocus)}"]`)?.focus();
    const box = this.renderRoot.querySelector<HTMLElement>('.dvlive');
    if (!door || !box || !this.active || document.hidden) {
      this.endStream();
      return;
    }
    if (this.stream && this.streamOf === door.cameraId) return;
    this.endStream();
    const {hass, t} = this.storeController.store;
    this.streamOf = door.cameraId;
    this.stream = mountCameraStream(box, {
      hass,
      stateObj: hass?.states[door.cameraId],
      alt: door.alt,
      offline: t('security.cameraOffline'),
      controls: false,
    });
  }

  private endStream(): void {
    this.stream?.destroy();
    this.stream = undefined;
    this.streamOf = undefined;
  }

  // The two buttons below carry `aria-description` (a screen reader reads it after the name), which lit-analyzer does not know:
  // the `@ts-ignore` comment inside each template covers that one tag.

  // a camera with no snapshot (it is offline, or has none) draws the camera's icon in its place
  private renderCamera(tile: CameraTile) {
    return html`<!-- @ts-ignore -->
      <button type="button" class="hcam" data-id=${tile.id} aria-description=${tile.label} @click=${this.openCamera}>
        ${
          tile.picture
            ? html`<img src=${tile.picture} alt="" loading="lazy" />`
            : html`<span class="camoff">${ico('cam', 24)}</span>`
        }<span class="hcn">${tile.name}${tile.tag ? html` <b>${tile.tag}</b>` : nothing}</span>${
          tile.live ? html`<span class="live"><i aria-hidden="true"></i>${tile.live}</span>` : nothing
        }
      </button>`;
  }

  // a sensor off the air has the tone `off`, which dims its line; a door that is open is `warn`, a motion sensor that sees it `act`.
  // Under Liquid Glass the row wears the tint the Security tab's tile has (`sensorTile`, one rule): a closed door green, an open one orange, motion the
  // security colour, and a sensor at rest (no motion, offline) is a plain well.
  private renderSensor(row: SensorRow) {
    const look = sensorTile(row);
    const tint = look.washed || look.active ? look.tone : undefined;
    return html`<!-- @ts-ignore -->
      <button
        type="button"
        class="hsen"
        data-id=${row.id}
        data-tint=${ifDefined(tint)}
        aria-description=${row.label}
        @click=${this.openHistory}
      >
        <span class="sic">${ico(row.kind === 'door' ? 'door' : 'walk', 20)}</span>
        <div>
          <b>${row.name}</b
          ><span class=${row.tone}>${sensorStatus(row)}${row.sub ? html` <small>· ${row.sub}</small>` : nothing}</span>
        </div>
      </button>`;
  }

  // arrow fields, so the template hands the same function at every render; the shell hears `TabSelectEvent` on its frame (ADR 0026)
  private readonly openTab = (): void => {
    this.dispatchEvent(new TabSelectEvent('cams'));
  };

  private readonly openCamera = (e: Event): void => {
    const id = (e.currentTarget as HTMLElement).dataset.id;
    if (id) this.dispatchEvent(new SheetRequestEvent(CAMERA_SHEET, {id}));
  };

  // Hide: the shell's controller ends the view; the focus goes to the camera's thumbnail, back in the row once the card has drawn without the view
  private readonly hideDoorView = async (): Promise<void> => {
    const camera = this.door?.cameraId;
    this.dispatchEvent(new DoorViewDismissEvent());
    await this.updateComplete;
    if (camera) this.renderRoot.querySelector<HTMLElement>(`.hcam[data-id="${CSS.escape(camera)}"]`)?.focus();
  };

  private readonly openHistory = (e: Event): void => {
    const id = (e.currentTarget as HTMLElement).dataset.id;
    if (id) this.dispatchEvent(new SheetRequestEvent(HISTORY_SHEET, {id}));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-security-card': SecurityCard;
  }
}

if (!customElements.get('hp-security-card')) customElements.define('hp-security-card', SecurityCard);
