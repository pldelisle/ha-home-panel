// This screen's Kiosk (spec 41, D14): with it on, the shell asks Home Assistant to hide its sidebar on this browser and holds a screen wake lock where
// the browser offers one; with it off, it gives the sidebar back as it was and lets the lock go. What it reports (`state`) is the popup's two lines.
// The sidebar is asked with Home Assistant's own `hass-dock-sidebar` event, dispatched from the panel element, bubbling and composed, `{dock: 'always_hidden'}`
// (frontend 20250806.0, the version Home Assistant 2025.8.0 pins: `src/state/sidebar-mixin.ts` listens for it on `<home-assistant>` and stores the value).
// The wake lock is asked again whenever the page becomes visible: the browser lets it go when the page is hidden, which is normal and not an error.
// Pattern: Lit reactive controller (Lit docs, Reactive Controllers); the browser's globals (the wake lock, the document's visibility, where the event goes)
// are parameters the shell passes (accept dependencies, don't create them: Ousterhout, A Philosophy of Software Design), so a test fakes them; which
// step the sidebar takes is the core's (`sidebarStep`, `core/sleep.ts`).
// Must not: query Home Assistant's shadow DOM or set its styles, toast a lock the browser let go or refused, read storage, or draw.

import type {ReactiveController, ReactiveControllerHost} from 'lit';
import type {DockedSidebar} from '../core/hass.ts';
import {sidebarStep, type Kiosk, type KioskSidebar} from '../core/sleep.ts';

/** The slice of a `WakeLockSentinel` the shell uses. */
export interface WakeLockHold {
  release(): Promise<void>;
  addEventListener(type: 'release', listener: () => void): void;
}

/** The slice of `navigator.wakeLock` the shell uses; absent where the browser offers none (every plain `http://` address). */
export interface WakeLockApi {
  request(type: 'screen'): Promise<WakeLockHold>;
}

/** The slice of the document the shell uses: whether the page is visible, and when that changes. */
export interface VisibilitySource {
  readonly visibilityState: DocumentVisibilityState;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

/** Whether the screen is kept awake: not asked (Kiosk off), being asked, held, or not possible here (no API, or the request refused). */
export type Awake = 'off' | 'asking' | 'held' | 'unavailable';

export interface KioskState {
  /** Kiosk is on, so Home Assistant has been asked to hide its sidebar. */
  on: boolean;
  awake: Awake;
}

export interface KioskOptions {
  /** This screen's Kiosk and what was remembered of the sidebar (the settings). */
  kiosk: () => Kiosk;
  remembered: () => KioskSidebar;
  remember: (sidebar: KioskSidebar) => void;
  /** Home Assistant's sidebar on this browser now (`hass.dockedSidebar`); null before `hass` has arrived. */
  docked: () => DockedSidebar | undefined | null;
  /** Where `hass-dock-sidebar` is dispatched: the panel element. */
  target: EventTarget;
  /** `navigator.wakeLock` in production; undefined where the browser has none. */
  wakeLock: WakeLockApi | undefined;
  /** `document` in production. */
  visibility: VisibilitySource;
}

export class KioskController implements ReactiveController {
  private hold: WakeLockHold | undefined;
  private awake: Awake = 'off';
  // Kiosk was on at the last look, and the sidebar has been asked to hide since it turned on or the panel loaded
  private hiding = false;
  // counts the requests, so one that answers after Kiosk went off lets its lock go
  private asked = 0;
  private pending = false;

  constructor(
    private readonly host: ReactiveControllerHost,
    private readonly options: KioskOptions,
  ) {
    host.addController(this);
  }

  /** What the popup reports. */
  get state(): KioskState {
    return {on: this.options.kiosk() === 'on', awake: this.awake};
  }

  hostConnected(): void {
    this.options.visibility.addEventListener('visibilitychange', this.onVisibility);
    this.sync();
  }

  hostDisconnected(): void {
    this.options.visibility.removeEventListener('visibilitychange', this.onVisibility);
    this.letGo();
    this.hiding = false;
  }

  // every update of the host looks again, once it is drawn: the settings changed, or `hass` arrived
  hostUpdated(): void {
    this.sync();
  }

  /** Brings the sidebar and the wake lock in line with Kiosk; asking twice changes nothing. */
  sync(): void {
    const {kiosk, docked, remembered, remember, target} = this.options;
    const on = kiosk() === 'on';
    const now = docked();
    // on, the sidebar is asked once (when Kiosk turns on, or the panel loads with it on), so a sidebar shown again by hand is not fought over
    if (now !== null && !(on && this.hiding)) {
      const ask = sidebarStep(kiosk(), now, remembered());
      this.hiding = on;
      if (ask) {
        remember(ask.remember);
        target.dispatchEvent(
          new CustomEvent('hass-dock-sidebar', {detail: {dock: ask.dock}, bubbles: true, composed: true}),
        );
      }
    }
    if (!on) {
      this.hiding = false;
      this.letGo();
    } else if (this.awake === 'off') this.keepAwake();
  }

  // asks for the lock, unless it is held or being asked for, or the page is hidden (it is asked when the page is visible again)
  private keepAwake(): void {
    const {wakeLock, visibility} = this.options;
    if (!wakeLock) return this.set('unavailable');
    if (this.hold || this.pending || visibility.visibilityState !== 'visible') return;
    if (this.awake === 'off') this.set('asking');
    const ask = ++this.asked;
    this.pending = true;
    wakeLock.request('screen').then(
      hold => {
        if (ask !== this.asked) return void hold.release().catch(() => {});
        this.pending = false;
        this.hold = hold;
        // the browser lets the lock go when the page is hidden: normal, and it is asked again when the page is visible
        hold.addEventListener('release', () => {
          if (this.hold === hold) this.hold = undefined;
        });
        this.set('held');
      },
      () => {
        if (ask !== this.asked) return;
        this.pending = false;
        this.set('unavailable');
      },
    );
  }

  private letGo(): void {
    if (this.awake === 'off' && !this.hold && !this.pending) return;
    this.asked++;
    this.pending = false;
    const {hold} = this;
    this.hold = undefined;
    hold?.release().catch(() => {});
    this.set('off');
  }

  private set(awake: Awake): void {
    if (awake === this.awake) return;
    this.awake = awake;
    this.host.requestUpdate();
  }

  private readonly onVisibility = (): void => {
    if (this.options.visibility.visibilityState === 'visible' && this.options.kiosk() === 'on') this.keepAwake();
  };
}
