// Ask about's long press (src/ui/controllers/ask-about-press.ts): the controller over a stub host that is an event target, the shell's context answered by hand, and stand-in events, no
// element mounted. Expected values are the spec's: 500 ms, a hold that asks cancels the tap after it, the events it answers stop at the tile, and without Ask nothing is prevented.
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {ASK_HOLD_MS, AskAboutPress, KEY_MENU_MS} from '../../../src/ui/controllers/ask-about-press.ts';
import type {ReactiveController} from 'lit';
import type {AskAvailability} from '../../../src/ui/contexts.ts';
import type {AskAboutDetail, AskAboutEvent} from '../../../src/ui/events.ts';

const OFFICE: AskAboutDetail = {entity: 'sensor.office_temperature', name: 'Office', kind: 'measure'};
const ON: AskAvailability = {enabled: true, excluded: new Set()};

/** A stand-in for the tile: an event target that keeps its controllers and its attributes. */
class StubHost extends EventTarget {
  readonly controllers: ReactiveController[] = [];
  readonly attributes = new Set<string>();
  readonly updateComplete = Promise.resolve(true);
  addController(c: ReactiveController) {
    this.controllers.push(c);
  }
  removeController() {}
  requestUpdate() {}
  toggleAttribute(name: string, force: boolean) {
    if (force) this.attributes.add(name);
    else this.attributes.delete(name);
    return force;
  }
  connect() {
    for (const c of this.controllers) c.hostConnected?.();
  }
  disconnect() {
    for (const c of this.controllers) c.hostDisconnected?.();
  }
  updated() {
    for (const c of this.controllers) c.hostUpdated?.();
  }
}

/** Whether an event would go on to the tile's ancestors (the shell's hold): the host has one target, so its stop is read off the event. */
const reachesAncestor = (e: Event) => !e.cancelBubble;

/** A stand-in event the host can dispatch: a real Event, with the fields the handlers read. */
function event<E extends Event>(type: string, init: Record<string, unknown> = {}): E {
  const e = new Event(type, {cancelable: true, bubbles: true});
  return Object.assign(e, {pointerId: 1, pointerType: 'touch', button: 0, clientX: 100, clientY: 100, ...init}) as E;
}

/** The Context Protocol's request, as the controller's consumer sends it: the provider answers through its callback. */
type ContextRequest = Event & {callback: (value: AskAvailability, unsubscribe: () => void) => void};

function setup(availability: AskAvailability | null = ON, target: AskAboutDetail | null = OFFICE) {
  const host = new StubHost();
  // the shell's provider: answers the request with the availability, and keeps the callback to change it later
  let provide: ((value: AskAvailability) => void) | undefined;
  host.addEventListener('context-request', e => {
    const {callback} = e as ContextRequest;
    provide = value => callback(value, () => {});
    if (availability) provide(availability);
  });
  const asked = vi.fn<(detail: AskAboutDetail) => void>();
  host.addEventListener('ask-about', e => asked((e as AskAboutEvent).detail));
  const state = {target};
  vi.stubGlobal('window', {addEventListener: () => {}, removeEventListener: () => {}});
  new AskAboutPress(host as unknown as HTMLElement & StubHost, () => state.target);
  host.connect();
  host.updated();
  return {host, asked, state, provide: (value: AskAvailability) => provide?.(value)};
}

describe('AskAboutPress', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test('a press held 500 ms asks about the tile once, and the tap after it is swallowed', () => {
    const {host, asked} = setup();
    expect(ASK_HOLD_MS).toBe(500);
    host.dispatchEvent(event('pointerdown'));
    vi.advanceTimersByTime(499);
    expect(asked).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(asked).toHaveBeenCalledExactlyOnceWith(OFFICE);
    host.dispatchEvent(event('pointerup'));
    const click = event('click');
    host.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
  });

  test('a press released early, or moved away, asks nothing and its tap is a tap', () => {
    const {host, asked} = setup();
    host.dispatchEvent(event('pointerdown'));
    vi.advanceTimersByTime(100);
    host.dispatchEvent(event('pointerup'));
    const click = event('click');
    host.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(false);
    host.dispatchEvent(event('pointerdown'));
    host.dispatchEvent(event('pointermove', {clientX: 140}));
    vi.advanceTimersByTime(1_000);
    host.dispatchEvent(event('pointerdown'));
    host.dispatchEvent(event('pointercancel'));
    vi.advanceTimersByTime(1_000);
    expect(asked).not.toHaveBeenCalled();
  });

  test('a right click asks at once, keeps the browser’s menu away and stops at the tile', () => {
    const {host, asked} = setup();
    const menu = event<MouseEvent>('contextmenu', {pointerType: 'mouse'});
    host.dispatchEvent(menu);
    expect(asked).toHaveBeenCalledExactlyOnceWith(OFFICE);
    expect(menu.defaultPrevented).toBe(true);
    expect(reachesAncestor(menu)).toBe(false);
  });

  test('the menu key and Shift+F10 ask once each, and the menu that follows a key asks nothing more', () => {
    const {host, asked} = setup();
    const key = event<KeyboardEvent>('keydown', {key: 'ContextMenu'});
    host.dispatchEvent(key);
    expect(key.defaultPrevented).toBe(true);
    const menu = event<MouseEvent>('contextmenu');
    host.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
    expect([key, menu].map(reachesAncestor)).toEqual([false, false]);
    expect(asked).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(KEY_MENU_MS);
    host.dispatchEvent(event('keydown', {key: 'F10', shiftKey: true}));
    expect(asked).toHaveBeenCalledTimes(2);
    const enter = event<KeyboardEvent>('keydown', {key: 'Enter'});
    host.dispatchEvent(enter);
    expect(asked).toHaveBeenCalledTimes(2);
    expect(reachesAncestor(enter)).toBe(true);
  });

  test('a touch’s own menu during the press is kept away and the 500 ms asks', () => {
    const {host, asked} = setup();
    host.dispatchEvent(event('pointerdown'));
    vi.advanceTimersByTime(300);
    const menu = event<MouseEvent>('contextmenu');
    host.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
    expect(asked).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(asked).toHaveBeenCalledTimes(1);
  });

  test('the tile is marked while Ask is on, and the mark follows the context', () => {
    const {host, provide} = setup();
    expect(host.attributes.has('ask-press')).toBe(true);
    provide({enabled: false, excluded: new Set()});
    host.updated();
    expect(host.attributes.has('ask-press')).toBe(false);
  });

  test('without Ask nothing is asked, marked or prevented, and every event reaches the ancestor', () => {
    const {host, asked} = setup(null);
    expect(host.attributes.has('ask-press')).toBe(false);
    host.dispatchEvent(event('pointerdown'));
    vi.advanceTimersByTime(1_000);
    host.dispatchEvent(event('pointerup'));
    const menu = event<MouseEvent>('contextmenu', {pointerType: 'mouse'});
    const key = event<KeyboardEvent>('keydown', {key: 'ContextMenu'});
    const click = event('click');
    for (const e of [menu, key, click]) host.dispatchEvent(e);
    expect(asked).not.toHaveBeenCalled();
    expect([menu, key, click].map(e => e.defaultPrevented)).toEqual([false, false, false]);
    expect([menu, key, click].map(reachesAncestor)).toEqual([true, true, true]);
  });

  test('an excluded sensor, a tile with nothing to ask about, or a page being arranged mid-press asks nothing', () => {
    const excluded = setup({enabled: true, excluded: new Set([OFFICE.entity])});
    const menu = event<MouseEvent>('contextmenu');
    excluded.host.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(false);
    expect(reachesAncestor(menu)).toBe(true);
    expect(excluded.asked).not.toHaveBeenCalled();
    const none = setup(ON, null);
    none.host.dispatchEvent(event('keydown', {key: 'ContextMenu'}));
    expect(none.asked).not.toHaveBeenCalled();
    const arranged = setup();
    arranged.host.dispatchEvent(event('pointerdown'));
    arranged.provide({enabled: false, excluded: new Set()});
    vi.advanceTimersByTime(1_000);
    expect(arranged.asked).not.toHaveBeenCalled();
  });

  test('a disconnected tile hears nothing', () => {
    const {host, asked} = setup();
    host.disconnect();
    host.dispatchEvent(event('contextmenu'));
    host.dispatchEvent(event('keydown', {key: 'ContextMenu'}));
    host.dispatchEvent(event('pointerdown'));
    vi.advanceTimersByTime(1_000);
    expect(asked).not.toHaveBeenCalled();
  });
});
