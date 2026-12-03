// This screen's Kiosk (src/shell/kiosk.ts): the sidebar event it dispatches and its restore, and the wake lock it takes, lets go and takes again
// when the page is visible, driven through a stub host, a fake wake lock and a fake document, so no element is mounted (the globals are parameters).
import {describe, expect, test} from 'vitest';
import type {ReactiveController} from 'lit';
import {KioskController, type WakeLockApi, type WakeLockHold} from '../../src/shell/kiosk.ts';
import type {DockedSidebar} from '../../src/core/hass.ts';
import type {Kiosk, KioskSidebar} from '../../src/core/sleep.ts';

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

class FakeLock implements WakeLockApi {
  requests = 0;
  released = 0;
  refuse = false;
  /** a release that fails, as one of a lock the browser already let go may */
  failRelease = false;
  private holds: (() => void)[] = [];
  request(): Promise<WakeLockHold> {
    this.requests++;
    if (this.refuse) return Promise.reject(new DOMException('refused', 'NotAllowedError'));
    const listeners: (() => void)[] = [];
    const hold: WakeLockHold = {
      release: () => {
        this.released++;
        for (const listener of listeners) listener();
        return this.failRelease
          ? Promise.reject(new DOMException('already released', 'InvalidStateError'))
          : Promise.resolve();
      },
      addEventListener: (_type, listener) => void listeners.push(listener),
    };
    this.holds.push(() => listeners.forEach(listener => listener()));
    return Promise.resolve(hold);
  }
  /** the browser lets every lock go, as when the page is hidden */
  dropAll(): void {
    for (const drop of this.holds.splice(0)) drop();
  }
}

function setup(opts: {kiosk?: Kiosk; docked?: DockedSidebar | undefined | null; lock?: FakeLock | null} = {}) {
  const settings: {kiosk: Kiosk; kioskSidebar: KioskSidebar} = {kiosk: opts.kiosk ?? 'off', kioskSidebar: ''};
  let docked: DockedSidebar | undefined | null = 'docked' in opts ? opts.docked : 'docked';
  const lock = opts.lock === null ? undefined : (opts.lock ?? new FakeLock());
  const controllers: ReactiveController[] = [];
  let updates = 0;
  const host = {
    addController: (c: ReactiveController) => void controllers.push(c),
    requestUpdate: () => void updates++,
  } as never;
  const target = new EventTarget();
  const asked: string[] = [];
  target.addEventListener('hass-dock-sidebar', e => {
    const event = e as CustomEvent<{dock: string}>;
    expect(event.bubbles && event.composed).toBe(true);
    asked.push(event.detail.dock);
    // Home Assistant stores what it was asked
    docked = event.detail.dock as DockedSidebar;
  });
  let visibilityState: DocumentVisibilityState = 'visible';
  const visibilityListeners = new Set<() => void>();
  const kiosk = new KioskController(host, {
    kiosk: () => settings.kiosk,
    remembered: () => settings.kioskSidebar,
    remember: sidebar => void (settings.kioskSidebar = sidebar),
    docked: () => docked,
    target,
    wakeLock: lock,
    visibility: {
      get visibilityState() {
        return visibilityState;
      },
      addEventListener: (_type, listener) => void visibilityListeners.add(listener),
      removeEventListener: (_type, listener) => void visibilityListeners.delete(listener),
    },
  });
  controllers.forEach(c => c.hostConnected?.());
  return {
    kiosk,
    settings,
    asked,
    lock: lock as FakeLock,
    controllers,
    updates: () => updates,
    /** a setting written, then the host's update, as the shell's subscription asks for */
    turn(on: Kiosk) {
      settings.kiosk = on;
      controllers.forEach(c => c.hostUpdated?.());
    },
    setVisible(visible: boolean) {
      visibilityState = visible ? 'visible' : 'hidden';
      visibilityListeners.forEach(listener => listener());
    },
    setDocked(value: DockedSidebar | undefined | null) {
      docked = value;
      controllers.forEach(c => c.hostUpdated?.());
    },
  };
}

describe("Home Assistant's sidebar", () => {
  test('Kiosk on hides it and remembers how it was; off gives it back and forgets', () => {
    const k = setup({docked: 'auto'});
    expect(k.asked).toEqual([]);
    k.turn('on');
    expect(k.asked).toEqual(['always_hidden']);
    expect(k.settings.kioskSidebar).toBe('auto');
    // another update asks nothing more
    k.turn('on');
    expect(k.asked).toEqual(['always_hidden']);
    k.turn('off');
    expect(k.asked).toEqual(['always_hidden', 'auto']);
    expect(k.settings.kioskSidebar).toBe('');
    k.turn('off');
    expect(k.asked).toEqual(['always_hidden', 'auto']);
  });

  test('a hass that does not say how its sidebar is: hidden, and given back docked (its default)', () => {
    const k = setup({docked: undefined});
    k.turn('on');
    k.turn('off');
    expect(k.asked).toEqual(['always_hidden', 'docked']);
  });

  test('nothing is asked before hass has arrived; once it has, a panel loaded with Kiosk on hides the sidebar', () => {
    const k = setup({kiosk: 'on', docked: null});
    expect(k.asked).toEqual([]);
    k.setDocked('docked');
    expect(k.asked).toEqual(['always_hidden']);
  });

  test('a reload with Kiosk on, the sidebar already hidden: nothing is asked, and off still gives back what was remembered', () => {
    const k = setup({kiosk: 'on', docked: 'always_hidden'});
    k.settings.kioskSidebar = 'auto';
    k.turn('on');
    expect(k.asked).toEqual([]);
    k.turn('off');
    expect(k.asked).toEqual(['auto']);
  });

  test('a sidebar the person hid themselves stays hidden when Kiosk goes off', () => {
    const k = setup({docked: 'always_hidden'});
    k.turn('on');
    k.turn('off');
    expect(k.asked).toEqual([]);
  });
});

describe('the wake lock', () => {
  test('Kiosk on asks for it, and it is held; off lets it go', async () => {
    const k = setup();
    expect(k.kiosk.state).toEqual({on: false, awake: 'off'});
    k.turn('on');
    expect(k.kiosk.state.awake).toBe('asking');
    await settle();
    expect(k.lock.requests).toBe(1);
    expect(k.kiosk.state).toEqual({on: true, awake: 'held'});
    k.turn('on');
    expect(k.lock.requests).toBe(1);
    k.turn('off');
    expect(k.lock.released).toBe(1);
    expect(k.kiosk.state).toEqual({on: false, awake: 'off'});
  });

  test('let go by the browser when the page is hidden, it is asked again when the page is visible, and still reads as held', async () => {
    const k = setup();
    k.turn('on');
    await settle();
    k.setVisible(false);
    k.lock.dropAll();
    expect(k.kiosk.state.awake).toBe('held');
    k.setVisible(true);
    await settle();
    expect(k.lock.requests).toBe(2);
    expect(k.kiosk.state.awake).toBe('held');
  });

  test('a page shown again with Kiosk off asks nothing', async () => {
    const k = setup();
    k.setVisible(false);
    k.setVisible(true);
    await settle();
    expect(k.lock.requests).toBe(0);
  });

  test('no API (a plain http address): the screen cannot be kept awake here, and nothing is asked', () => {
    const k = setup({lock: null});
    k.turn('on');
    expect(k.kiosk.state).toEqual({on: true, awake: 'unavailable'});
  });

  test('a refused request: the screen cannot be kept awake here; a page visible again asks once more', async () => {
    const lock = new FakeLock();
    lock.refuse = true;
    const k = setup({lock});
    k.turn('on');
    await settle();
    expect(k.kiosk.state.awake).toBe('unavailable');
    // an update of the host does not ask again
    k.turn('on');
    expect(lock.requests).toBe(1);
    lock.refuse = false;
    k.setVisible(true);
    await settle();
    expect(lock.requests).toBe(2);
    expect(k.kiosk.state.awake).toBe('held');
  });

  test('a lock granted after Kiosk went off is let go at once', async () => {
    const k = setup();
    k.turn('on');
    k.turn('off');
    await settle();
    expect(k.lock.released).toBe(1);
    expect(k.kiosk.state.awake).toBe('off');
  });

  test('a page hidden when Kiosk turns on asks when it is visible', async () => {
    const k = setup();
    k.setVisible(false);
    k.turn('on');
    await settle();
    expect(k.lock.requests).toBe(0);
    k.setVisible(true);
    await settle();
    expect(k.lock.requests).toBe(1);
    expect(k.kiosk.state.awake).toBe('held');
  });

  test('a request refused after Kiosk went off changes nothing', async () => {
    const lock = new FakeLock();
    lock.refuse = true;
    const k = setup({lock});
    k.turn('on');
    k.turn('off');
    await settle();
    expect(k.kiosk.state.awake).toBe('off');
  });

  test('a release that fails is no error, whether the lock was held or granted too late', async () => {
    const lock = new FakeLock();
    lock.failRelease = true;
    const k = setup({lock});
    k.turn('on');
    await settle();
    k.turn('off');
    k.turn('on');
    k.turn('off');
    await settle();
    expect(lock.released).toBe(2);
    expect(k.kiosk.state.awake).toBe('off');
  });

  test('the panel taken off the page lets the lock go', async () => {
    const k = setup();
    k.turn('on');
    await settle();
    k.controllers.forEach(c => c.hostDisconnected?.());
    expect(k.lock.released).toBe(1);
  });
});
