// InlineSizeController: whether the host is wide, with the hysteresis of two lines and a room the page gives up on the left (the side dock's), measured over a stub host and a stub observer.
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {InlineSizeController} from '../../../src/ui/controllers/inline-size.ts';

let width = 0;
let notify: ((entries: unknown[]) => void) | undefined;
// the observer tells in the next frame (#988): the frame clock is the test's
let frame: (() => void) | undefined;
beforeEach(() => {
  width = 0;
  notify = undefined;
  frame = undefined;
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => ((frame = run), 1));
  vi.stubGlobal('cancelAnimationFrame', () => (frame = undefined));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: (entries: unknown[]) => void) {
        notify = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

const make = (start = 1600) => {
  const host = {
    updates: 0,
    addController() {},
    requestUpdate: () => void host.updates++,
    getBoundingClientRect: () => ({width}),
  };
  const size = new InlineSizeController(host as never, 1500, 1480);
  width = start;
  size.hostConnected();
  return {host, size};
};
const deliver = (to: number) => notify?.([{borderBoxSize: [{inlineSize: to}], contentRect: {width: to}}]);
const resize = (to: number) => {
  deliver(to);
  frame?.();
};

describe('InlineSizeController', () => {
  test('is wide from the entering width and stays wide until it is under the leaving one', () => {
    const {host, size} = make();
    expect(size.atLeast).toBe(true);
    resize(1490);
    expect(size.atLeast).toBe(true);
    resize(1479);
    expect(size.atLeast).toBe(false);
    resize(1499);
    expect(size.atLeast).toBe(false);
    resize(1500);
    expect(size.atLeast).toBe(true);
    expect(host.updates).toBe(2);
  });

  test('the host is told in the next frame, not in the delivery of the width (#988)', () => {
    const {host, size} = make(1400);
    expect(size.atLeast).toBe(false);
    deliver(1700);
    expect(host.updates).toBe(0);
    frame?.();
    expect(host.updates).toBe(1);
    expect(size.atLeast).toBe(true);
  });

  test('a room the page gives up on the left is taken from the width before it is compared, and the hysteresis still holds', () => {
    const {size} = make(1400);
    expect(size.isAtLeast(108)).toBe(false);
    resize(1600);
    expect(size.isAtLeast(108)).toBe(false); // 1600 - 108 is under the 1500 that enters
    resize(1608);
    expect(size.isAtLeast(108)).toBe(true);
    resize(1590); // 1482 left: still wide, as it is over 1480
    expect(size.isAtLeast(108)).toBe(true);
    resize(1587); // 1479 left
    expect(size.isAtLeast(108)).toBe(false);
  });

  test('the first answer after connecting is about the pane: 1600 px with a room of 108 given up is not wide', () => {
    const {size} = make(1600);
    expect(size.isAtLeast(108)).toBe(false); // 1492 is under the 1500 that enters, though 1480 would have kept it
    resize(1590); // and the answer was never wide, so the leaving line does not apply
    expect(size.isAtLeast(108)).toBe(false);
  });

  test('a resize before anything was asked changes nothing: the first question answers for the width then', () => {
    const {host, size} = make(1400);
    resize(1700);
    expect(host.updates).toBe(0);
    expect(size.isAtLeast(108)).toBe(true);
  });

  test('a connection that finds the host wide, with nothing given up, is wide at once', () => {
    const {size} = make(1600);
    expect(size.atLeast).toBe(true);
  });

  test('taking the dock away or putting it back is heard at once, without a new width', () => {
    const {size} = make(1400);
    resize(1560);
    expect(size.isAtLeast(0)).toBe(true);
    expect(size.isAtLeast(108)).toBe(false); // 1452 left, under the 1480 that leaves
    expect(size.isAtLeast(0)).toBe(true);
  });

  test('a width that moves while the room is given up tells the host only when the answer changes', () => {
    const {host, size} = make(1400);
    expect(size.isAtLeast(108)).toBe(false);
    const before = host.updates;
    resize(1580);
    resize(1590);
    expect(host.updates).toBe(before);
    resize(1608);
    expect(host.updates).toBe(before + 1);
    expect(size.atLeast).toBe(true);
  });
});
