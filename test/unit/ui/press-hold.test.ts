// The kit's press-and-hold (src/ui/controllers/press-hold.ts): its timing as a pure function over a clock the test sets, then the controller around it with a
// stub host and stand-in events, no element mounted. Expected values are the spec's: 800 ms, 10 px, and a hold that completes cancels the tap after it.
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {
  HOLD_MS,
  HOLD_SLOP,
  PressHold,
  nextHold,
  type HoldEvent,
  type HoldState,
} from '../../../src/ui/controllers/press-hold.ts';

const idle: HoldState = {phase: 'idle'};
const down = (at: number, x = 100, y = 100): HoldEvent => ({type: 'down', x, y, at});

/** Runs the events in order from idle and gives the state each one left. */
function run(...events: HoldEvent[]): HoldState[] {
  const states: HoldState[] = [];
  let state = idle;
  for (const event of events) states.push((state = nextHold(state, event)));
  return states;
}

describe('nextHold: a fake clock', () => {
  test('a press that has lasted 799 ms is not a hold yet and 800 ms is', () => {
    expect(run(down(0), {type: 'time', at: 799}).at(-1)?.phase).toBe('pressed');
    expect(run(down(0), {type: 'time', at: 800}).at(-1)?.phase).toBe('held');
    expect(HOLD_MS).toBe(800);
  });

  test('the clock is the press’s own, not zero', () => {
    expect(run(down(5_000), {type: 'time', at: 5_700}).at(-1)?.phase).toBe('pressed');
    expect(run(down(5_000), {type: 'time', at: 5_800}).at(-1)?.phase).toBe('held');
  });

  test('moving 10 px or less keeps the press and 11 px cancels it', () => {
    expect(HOLD_SLOP).toBe(10);
    expect(run(down(0), {type: 'move', x: 110, y: 100}).at(-1)?.phase).toBe('pressed');
    expect(run(down(0), {type: 'move', x: 106, y: 108}).at(-1)?.phase).toBe('pressed'); // 10 px along the diagonal
    expect(run(down(0), {type: 'move', x: 111, y: 100}).at(-1)?.phase).toBe('idle');
    expect(run(down(0), {type: 'move', x: 100, y: 89}).at(-1)?.phase).toBe('idle');
  });

  test('the slop is measured from where the press began, not from the last move', () => {
    const states = run(down(0), {type: 'move', x: 106, y: 100}, {type: 'move', x: 112, y: 100});
    expect(states.map(s => s.phase)).toEqual(['pressed', 'pressed', 'idle']);
  });

  test('a pointer up and a scroll cancel the press', () => {
    expect(run(down(0), {type: 'up'}).at(-1)?.phase).toBe('idle');
    expect(run(down(0), {type: 'scroll'}).at(-1)?.phase).toBe('idle');
  });

  test('a canceled press never becomes a hold, whatever the time', () => {
    expect(run(down(0), {type: 'scroll'}, {type: 'time', at: 900}).at(-1)?.phase).toBe('idle');
    expect(run(down(0), {type: 'move', x: 200, y: 100}, {type: 'time', at: 900}).at(-1)?.phase).toBe('idle');
  });

  test('time with no press is nothing, and a hold ends at the pointer up', () => {
    expect(nextHold(idle, {type: 'time', at: 10_000})).toEqual(idle);
    expect(run(down(0), {type: 'time', at: 800}, {type: 'up'}).at(-1)?.phase).toBe('idle');
  });

  test('an owner may choose the length: at 500 ms a press is a hold at 500 and not at 499', () => {
    expect(nextHold(nextHold(idle, down(0)), {type: 'time', at: 499}, 500).phase).toBe('pressed');
    expect(nextHold(nextHold(idle, down(0)), {type: 'time', at: 500}, 500).phase).toBe('held');
  });

  test('a hold that has completed stays one through a move', () => {
    expect(run(down(0), {type: 'time', at: 800}, {type: 'move', x: 300, y: 300}).at(-1)?.phase).toBe('held');
  });
});

// ---- the controller ----

/** A stand-in event whose two calls the test reads back (a spy is read from a variable, not off the event, which the linter takes for an unbound method). */
function stub<E>(init: Record<string, unknown>) {
  const preventDefault = vi.fn();
  const stopPropagation = vi.fn();
  return {event: {...init, preventDefault, stopPropagation} as unknown as E, preventDefault, stopPropagation};
}

type Listener = (e: never) => void;

function setup(enabled = true, ms?: number) {
  const host = {
    addController: vi.fn(),
    removeController: vi.fn(),
    requestUpdate: vi.fn(),
    updateComplete: Promise.resolve(true),
  };
  const onHold = vi.fn();
  const state = {enabled};
  const windowListeners = new Map<string, Listener>();
  vi.stubGlobal('window', {
    addEventListener: (type: string, fn: Listener) => windowListeners.set(type, fn),
    removeEventListener: (type: string) => windowListeners.delete(type),
  });
  const hold = new PressHold(host, {enabled: () => state.enabled, onHold, ...(ms ? {ms} : {})});
  hold.hostConnected();
  const pointer = (type: string, init: Record<string, unknown> = {}) =>
    ({
      type,
      pointerId: 1,
      pointerType: 'touch',
      button: 0,
      clientX: 100,
      clientY: 100,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
      ...init,
    }) as unknown as PointerEvent;
  return {hold, host, onHold, state, pointer, windowListeners};
}

describe('PressHold', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test('a press held 700 ms does nothing and at 800 ms fires once', () => {
    const {hold, onHold, pointer} = setup();
    hold.onPointerDown(pointer('pointerdown'));
    vi.advanceTimersByTime(700);
    expect(onHold).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(onHold).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5_000);
    expect(onHold).toHaveBeenCalledTimes(1);
  });

  test('a chosen length of 500 ms fires at 500 ms', () => {
    const {hold, onHold, pointer} = setup(true, 500);
    hold.onPointerDown(pointer('pointerdown'));
    vi.advanceTimersByTime(499);
    expect(onHold).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onHold).toHaveBeenCalledTimes(1);
  });

  test('11 px of movement, a pointer up and a scroll each cancel it', () => {
    const {hold, onHold, pointer, windowListeners} = setup();
    hold.onPointerDown(pointer('pointerdown'));
    hold.onPointerMove(pointer('pointermove', {clientX: 111}));
    vi.advanceTimersByTime(1_000);
    hold.onPointerDown(pointer('pointerdown'));
    hold.onPointerUp(pointer('pointerup'));
    vi.advanceTimersByTime(1_000);
    hold.onPointerDown(pointer('pointerdown'));
    (windowListeners.get('scroll') as unknown as () => void)();
    vi.advanceTimersByTime(1_000);
    expect(onHold).not.toHaveBeenCalled();
  });

  test('a second finger cancels the press', () => {
    const {hold, onHold, pointer} = setup();
    hold.onPointerDown(pointer('pointerdown'));
    hold.onPointerDown(pointer('pointerdown', {pointerId: 2}));
    vi.advanceTimersByTime(1_000);
    expect(onHold).not.toHaveBeenCalled();
  });

  test('nothing starts while it is not enabled, and a secondary mouse button is no press', () => {
    const {hold, onHold, pointer, state} = setup(false);
    hold.onPointerDown(pointer('pointerdown'));
    vi.advanceTimersByTime(1_000);
    state.enabled = true;
    hold.onPointerDown(pointer('pointerdown', {pointerType: 'mouse', button: 2}));
    vi.advanceTimersByTime(1_000);
    expect(onHold).not.toHaveBeenCalled();
  });

  test('a press that is no longer enabled when the 800 ms is up does not fire', () => {
    const {hold, onHold, pointer, state} = setup();
    hold.onPointerDown(pointer('pointerdown'));
    state.enabled = false;
    vi.advanceTimersByTime(1_000);
    expect(onHold).not.toHaveBeenCalled();
  });

  test('a right click and the menu key hold at once and keep the browser’s menu away', () => {
    const {hold, onHold} = setup();
    const menu = stub<MouseEvent>({type: 'contextmenu', pointerType: 'mouse'});
    hold.onContextMenu(menu.event);
    expect(onHold).toHaveBeenCalledTimes(1);
    expect(menu.preventDefault).toHaveBeenCalled();
    const key = stub<KeyboardEvent>({key: 'ContextMenu', shiftKey: false});
    hold.onKeyDown(key.event);
    expect(onHold).toHaveBeenCalledTimes(2);
    expect(key.preventDefault).toHaveBeenCalled();
    hold.onKeyDown(stub<KeyboardEvent>({key: 'F10', shiftKey: true}).event);
    expect(onHold).toHaveBeenCalledTimes(3);
    const other = stub<KeyboardEvent>({key: 'a', shiftKey: false});
    hold.onKeyDown(other.event);
    expect(onHold).toHaveBeenCalledTimes(3);
    expect(other.preventDefault).not.toHaveBeenCalled();
  });

  test('when it is not enabled the browser’s own menu stays', () => {
    const {hold, onHold} = setup(false);
    const menu = stub<MouseEvent>({type: 'contextmenu', pointerType: 'mouse'});
    hold.onContextMenu(menu.event);
    expect(onHold).not.toHaveBeenCalled();
    expect(menu.preventDefault).not.toHaveBeenCalled();
  });

  test('a touch’s own long-press menu is kept away and does not hold early: the 800 ms does', () => {
    const {hold, onHold, pointer} = setup();
    hold.onPointerDown(pointer('pointerdown'));
    vi.advanceTimersByTime(500);
    const menu = stub<MouseEvent>({type: 'contextmenu'});
    hold.onContextMenu(menu.event);
    expect(menu.preventDefault).toHaveBeenCalled();
    expect(onHold).not.toHaveBeenCalled();
    vi.advanceTimersByTime(300);
    expect(onHold).toHaveBeenCalledTimes(1);
  });

  test('the tap that follows a completed hold is swallowed once, and a press afterwards is a tap again', () => {
    const {hold, pointer} = setup();
    hold.onPointerDown(pointer('pointerdown'));
    vi.advanceTimersByTime(800);
    hold.onPointerUp(pointer('pointerup'));
    const click = stub<Event>({type: 'click'});
    hold.onClickCapture.handleEvent(click.event);
    expect(click.stopPropagation).toHaveBeenCalledTimes(1);
    const next = stub<Event>({type: 'click'});
    hold.onClickCapture.handleEvent(next.event);
    expect(next.stopPropagation).not.toHaveBeenCalled();
  });

  test('a click with no hold before it is left alone', () => {
    const {hold, pointer} = setup();
    hold.onPointerDown(pointer('pointerdown'));
    hold.onPointerUp(pointer('pointerup'));
    const click = stub<Event>({type: 'click'});
    hold.onClickCapture.handleEvent(click.event);
    expect(click.stopPropagation).not.toHaveBeenCalled();
  });
});
