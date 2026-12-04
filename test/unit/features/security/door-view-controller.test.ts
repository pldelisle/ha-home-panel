// DoorViewController (spec 32): a paired door's opening starts one view and one timer, the timer's end gives rest, and a hidden browser tab, an offline
// camera or the first reading start nothing. The host, the store and the timers are fakes; no element is mounted.
import {describe, expect, test, vi} from 'vitest';
import {DoorViewController} from '../../../../src/features/security/door-view-controller.ts';

const DOOR = 'binary_sensor.front_door';
const CAMERA = 'camera.porch';
type Entity = {state: string; last_changed: string};
type Change = {ids: ReadonlySet<string>; registries: boolean; locale: boolean; user: boolean};

function setup({hidden = false, pairings = [{door: DOOR, camera: CAMERA, ms: 60_000}]} = {}) {
  const clock = {now: Date.parse('2026-11-10T12:00:00Z')};
  const at = (ms = 0) => new Date(clock.now + ms).toISOString();
  const states = new Map<string, Entity>([
    [DOOR, {state: 'off', last_changed: at(-60_000)}],
    [CAMERA, {state: 'idle', last_changed: at(-60_000)}],
  ]);
  const house = {pairings, generation: 0, hidden};
  let listener: ((change: Change) => void) | undefined;
  const subscribed: string[][] = [];
  const unsubscribed: number[] = [];
  const store = {
    get config() {
      return {doorCameras: house.pairings};
    },
    get generation() {
      return house.generation;
    },
    state: (id: string) => states.get(id),
    subscribe: (ids: readonly string[], cb: (change: Change) => void) => {
      subscribed.push([...ids]);
      listener = cb;
      const n = subscribed.length;
      return () => unsubscribed.push(n);
    },
  };
  const pending = new Map<number, {run: () => void; ms: number}>();
  let next = 0;
  const timers = {
    set: (run: () => void, ms: number) => {
      pending.set(++next, {run, ms});
      return next;
    },
    clear: (id: unknown) => pending.delete(id as number),
  };
  const host = {addController: vi.fn(), requestUpdate: vi.fn()};
  const onChange = vi.fn();
  const onStart = vi.fn();
  const controller = new DoorViewController(host as never, {
    store: store as never,
    onChange,
    onStart,
    hidden: () => house.hidden,
    now: () => clock.now,
    timers,
  });
  /** Home Assistant changes an entity: the store holds the new state and tells the subscriber. */
  const set = (id: string, state: string, agoMs = 0) => {
    states.set(id, {state, last_changed: at(-agoMs)});
    listener?.({ids: new Set([id]), registries: false, locale: false, user: false});
  };
  /** The one timer that is waiting runs, the clock moved to its end. */
  const runTimer = () => {
    const [[id, timer]] = [...pending];
    pending.delete(id);
    clock.now += timer.ms;
    timer.run();
  };
  return {controller, host, onChange, onStart, set, runTimer, pending, clock, house, states, subscribed, unsubscribed};
}

describe('DoorViewController', () => {
  test('adds itself to its host and listens to the paired doors and cameras only', () => {
    const {controller, host, subscribed} = setup();
    expect(host.addController).toHaveBeenCalledWith(controller);
    controller.hostConnected();
    expect(subscribed).toEqual([[DOOR, CAMERA]]);
  });

  test("a paired door's opening starts one view, calls onStart once and waits the pairing's duration", () => {
    const {controller, host, onChange, onStart, set, pending, clock} = setup();
    controller.hostConnected();
    set(DOOR, 'on');
    const view = {door: DOOR, camera: CAMERA, until: clock.now + 60_000};
    expect(controller.view).toEqual(view);
    expect(onChange).toHaveBeenCalledExactlyOnceWith(view);
    expect(onStart).toHaveBeenCalledExactlyOnceWith(view);
    expect(host.requestUpdate).toHaveBeenCalledTimes(1);
    expect([...pending.values()].map(t => t.ms)).toEqual([60_000]);
  });

  test("the timer's end gives rest, and the door closing before it changes nothing", () => {
    const {controller, onChange, set, runTimer, pending} = setup();
    controller.hostConnected();
    set(DOOR, 'on');
    set(DOOR, 'off');
    expect(controller.view).not.toBeNull();
    runTimer();
    expect(controller.view).toBeNull();
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(pending.size).toBe(0);
  });

  test('the door opening again starts the time again, with one timer', () => {
    const {controller, onStart, set, pending, clock} = setup();
    controller.hostConnected();
    set(DOOR, 'on');
    set(DOOR, 'off');
    clock.now += 30_000;
    set(DOOR, 'on');
    expect(controller.view?.until).toBe(clock.now + 60_000);
    expect(onStart).toHaveBeenCalledTimes(2);
    expect(pending.size).toBe(1);
  });

  test('a timer that runs early waits again for the rest', () => {
    const {controller, set, pending, clock} = setup();
    controller.hostConnected();
    set(DOOR, 'on');
    const [[id, timer]] = [...pending];
    pending.delete(id);
    clock.now += 59_000;
    timer.run();
    expect(controller.view).not.toBeNull();
    expect([...pending.values()].map(t => t.ms)).toEqual([1_000]);
  });

  test('an opening while the browser tab is hidden is dropped, not kept for later', () => {
    const {controller, onChange, set, house} = setup({hidden: true});
    controller.hostConnected();
    set(DOOR, 'on');
    expect(controller.view).toBeNull();
    house.hidden = false;
    set(CAMERA, 'idle');
    expect(controller.view).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  test('a camera that is offline or missing starts nothing: the card only glows', () => {
    const {controller, set, states} = setup();
    controller.hostConnected();
    set(CAMERA, 'unavailable');
    set(DOOR, 'on');
    expect(controller.view).toBeNull();
    states.delete(CAMERA);
    set(DOOR, 'off');
    set(DOOR, 'on');
    expect(controller.view).toBeNull();
  });

  test('a camera going offline during a view ends it', () => {
    const {controller, set, pending} = setup();
    controller.hostConnected();
    set(DOOR, 'on');
    set(CAMERA, 'unavailable');
    expect(controller.view).toBeNull();
    expect(pending.size).toBe(0);
  });

  test('a door already open at the first reading, or one Home Assistant did not have, starts nothing', () => {
    const {controller, set, states, onChange} = setup();
    states.set(DOOR, {state: 'on', last_changed: new Date().toISOString()});
    controller.hostConnected();
    set(CAMERA, 'idle');
    expect(controller.view).toBeNull();
    states.delete(DOOR);
    set(CAMERA, 'idle');
    set(DOOR, 'on');
    expect(onChange).not.toHaveBeenCalled();
  });

  test('an opening Home Assistant delivers late, older than its duration, starts nothing', () => {
    const {controller, set} = setup();
    controller.hostConnected();
    set(DOOR, 'on', 90_000);
    expect(controller.view).toBeNull();
  });

  test('dismiss ends the view and its timer', () => {
    const {controller, set, pending, onChange} = setup();
    controller.hostConnected();
    controller.dismiss();
    expect(onChange).not.toHaveBeenCalled();
    set(DOOR, 'on');
    controller.dismiss();
    expect(controller.view).toBeNull();
    expect(pending.size).toBe(0);
  });

  test('a change of the config listens again, and a pairing that left it ends its view', () => {
    const {controller, set, house, subscribed, unsubscribed} = setup();
    controller.hostConnected();
    controller.hostUpdate();
    expect(subscribed).toHaveLength(1);
    set(DOOR, 'on');
    house.generation = 1;
    house.pairings = [{door: 'binary_sensor.garage', camera: 'camera.drive', ms: 30_000}];
    controller.hostUpdate();
    expect(subscribed).toEqual([
      [DOOR, CAMERA],
      ['binary_sensor.garage', 'camera.drive'],
    ]);
    expect(unsubscribed).toEqual([1]);
    expect(controller.view).toBeNull();
  });

  test('a change of the config that keeps the pairing keeps its view', () => {
    const {controller, set, house} = setup();
    controller.hostConnected();
    set(DOOR, 'on');
    house.generation = 1;
    controller.hostUpdate();
    expect(controller.view).not.toBeNull();
  });

  test('without a pairing it listens to nothing', () => {
    const {controller, subscribed} = setup({pairings: []});
    controller.hostConnected();
    expect(subscribed).toEqual([]);
  });

  test('leaving lets the subscription and the timer go', () => {
    const {controller, set, pending, unsubscribed} = setup();
    controller.hostConnected();
    set(DOOR, 'on');
    controller.hostDisconnected();
    expect(unsubscribed).toEqual([1]);
    expect(pending.size).toBe(0);
    controller.hostUpdate();
    expect(unsubscribed).toEqual([1]);
  });

  test('the defaults are the document, the clock and the platform timers; a state with no time of change counts from now', () => {
    vi.useFakeTimers({now: Date.parse('2026-11-10T12:00:00Z')});
    vi.stubGlobal('document', {hidden: false});
    try {
      const states = new Map<string, {state: string; last_changed?: string}>([
        [DOOR, {state: 'off'}],
        [CAMERA, {state: 'idle'}],
      ]);
      let listener = () => {};
      const store = {
        config: {doorCameras: [{door: DOOR, camera: CAMERA, ms: 10_000}]},
        generation: 0,
        state: (id: string) => states.get(id),
        subscribe: (_ids: readonly string[], cb: () => void) => {
          listener = cb;
          return () => {};
        },
      };
      const host = {addController: vi.fn(), requestUpdate: vi.fn()};
      const controller = new DoorViewController(host as never, {store: store as never, onChange: () => {}});
      controller.hostConnected();
      states.set(DOOR, {state: 'on'});
      listener();
      expect(controller.view?.until).toBe(Date.now() + 10_000);
      vi.advanceTimersByTime(10_000);
      expect(controller.view).toBeNull();
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});
