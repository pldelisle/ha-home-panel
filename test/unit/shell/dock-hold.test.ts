// The dock's hold (src/shell/dock-hold.ts): the controller over a stub host, stand-in dock buttons and events, a fake clock; no element mounted. Expected values are the spec's (50): half a second, the actions of
// the button's page, nothing prevented on a button with none, the tap after a hold swallowed once, the menu key at once.
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import type {ReactiveController} from 'lit';
import {DOCK_HOLD_MS, DockHold} from '../../../src/shell/dock-hold.ts';
import {HOLD_SLOP} from '../../../src/ui/controllers/press-hold.ts';
import type {DockAction} from '../../../src/ui/feature.ts';

const OFF: DockAction = {id: 'lights.allOff', label: 'All off', icon: 'lpow', commands: []};

/** The dock's buttons: only what the controller reads (`instanceof HTMLElement`, `matches`, `dataset`). */
class StubElement {
  constructor(readonly dataset: Record<string, string>) {}
  matches = (selector: string) => selector === '.rtab[data-tab]';
}

class StubHost extends EventTarget {
  readonly controllers: ReactiveController[] = [];
  readonly updateComplete = Promise.resolve(true);
  addController(c: ReactiveController) {
    this.controllers.push(c);
  }
  removeController() {}
  requestUpdate() {}
}

const lights = new StubElement({tab: 'lights'});
const climate = new StubElement({tab: 'climate'});

/** A stand-in event with the fields the handlers read; `on` is the button it is on. */
function event<E extends Event>(type: string, on: StubElement | null, init: Record<string, unknown> = {}): E {
  const e = new Event(type, {cancelable: true, bubbles: true});
  return Object.assign(e, {
    pointerId: 1,
    pointerType: 'touch',
    button: 0,
    clientX: 100,
    clientY: 100,
    composedPath: () => (on ? [on] : []),
    ...init,
  }) as E;
}

function setup(allowed = true) {
  const state = {allowed};
  const held = vi.fn<(button: unknown, actions: readonly DockAction[]) => void>();
  const host = new StubHost();
  vi.stubGlobal('window', {addEventListener: () => {}, removeEventListener: () => {}});
  vi.stubGlobal('HTMLElement', StubElement);
  const hold = new DockHold(host, {
    actionsOf: key => (key === 'lights' ? [OFF] : []),
    allowed: () => state.allowed,
    onHold: held,
  });
  return {hold, held, state};
}

describe('DockHold', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test('a press held 500 ms fires once with the button and its actions', () => {
    const {hold, held} = setup();
    expect(DOCK_HOLD_MS).toBe(500);
    hold.onPointerDown(event('pointerdown', lights));
    vi.advanceTimersByTime(499);
    expect(held).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(held).toHaveBeenCalledExactlyOnceWith(lights, [OFF]);
    vi.advanceTimersByTime(2000);
    expect(held).toHaveBeenCalledTimes(1);
  });

  test('a move past the slop cancels the hold', () => {
    const {hold, held} = setup();
    hold.onPointerDown(event('pointerdown', lights));
    hold.onPointerMove(event('pointermove', lights, {clientX: 100 + HOLD_SLOP + 1}));
    vi.advanceTimersByTime(600);
    expect(held).not.toHaveBeenCalled();
  });

  test('a row with no actions never fires and never prevents the right click', () => {
    const {hold, held} = setup();
    hold.onPointerDown(event('pointerdown', climate));
    vi.advanceTimersByTime(600);
    expect(held).not.toHaveBeenCalled();
    const menu = event<MouseEvent>('contextmenu', climate);
    hold.onContextMenu(menu);
    expect(menu.defaultPrevented).toBe(false);
    expect(held).not.toHaveBeenCalled();
  });

  test('nothing fires while the shell does not allow a hold', () => {
    const {hold, held} = setup(false);
    hold.onPointerDown(event('pointerdown', lights));
    vi.advanceTimersByTime(600);
    const menu = event<MouseEvent>('contextmenu', lights);
    hold.onContextMenu(menu);
    expect(held).not.toHaveBeenCalled();
    expect(menu.defaultPrevented).toBe(false);
    expect(hold.onKeyDown(event<KeyboardEvent>('keydown', lights, {key: 'ContextMenu'}))).toBe(false);
  });

  test('the click after a hold is swallowed once', () => {
    const {hold, held} = setup();
    hold.onPointerDown(event('pointerdown', lights));
    vi.advanceTimersByTime(500);
    hold.onPointerUp(event('pointerup', lights));
    const first = event('click', lights);
    hold.onClickCapture.handleEvent(first);
    expect(first.defaultPrevented).toBe(true);
    const second = event('click', lights);
    hold.onClickCapture.handleEvent(second);
    expect(second.defaultPrevented).toBe(false);
    expect(held).toHaveBeenCalledTimes(1);
  });

  test('a tap shorter than the hold is a tap', () => {
    const {hold, held} = setup();
    hold.onPointerDown(event('pointerdown', lights));
    vi.advanceTimersByTime(100);
    hold.onPointerUp(event('pointerup', lights));
    const click = event('click', lights);
    hold.onClickCapture.handleEvent(click);
    expect(click.defaultPrevented).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(held).not.toHaveBeenCalled();
  });

  test('a right click fires at once and is the dock menu, not the browser one', () => {
    const {hold, held} = setup();
    const menu = event<MouseEvent>('contextmenu', lights);
    hold.onContextMenu(menu);
    expect(menu.defaultPrevented).toBe(true);
    expect(held).toHaveBeenCalledExactlyOnceWith(lights, [OFF]);
  });

  test('Shift+F10 and the menu key fire at once on a row with actions, and say so', () => {
    const {hold, held} = setup();
    const key = event<KeyboardEvent>('keydown', lights, {key: 'F10', shiftKey: true});
    expect(hold.onKeyDown(key)).toBe(true);
    expect(key.defaultPrevented).toBe(true);
    expect(held).toHaveBeenCalledTimes(1);
    expect(hold.onKeyDown(event<KeyboardEvent>('keydown', climate, {key: 'ContextMenu'}))).toBe(false);
    expect(hold.onKeyDown(event<KeyboardEvent>('keydown', lights, {key: 'ArrowRight'}))).toBe(false);
    expect(held).toHaveBeenCalledTimes(1);
  });
});
