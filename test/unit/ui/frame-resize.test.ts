// FrameResizeObserver: a ResizeObserver that tells in the next animation frame, once, and not at all after it is disconnected (#988), over a stub observer and a stub frame clock.
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {FrameResizeObserver} from '../../../src/ui/controllers/frame-resize.ts';

let notify: ((entries: unknown[]) => void) | undefined;
let observed: unknown[] = [];
let disconnected = 0;
let frames = new Map<number, () => void>();
let next = 1;
const flush = () => {
  const due = [...frames.values()];
  frames = new Map();
  for (const run of due) run();
};
beforeEach(() => {
  notify = undefined;
  observed = [];
  disconnected = 0;
  frames = new Map();
  next = 1;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: (entries: unknown[]) => void) {
        notify = callback;
      }
      observe(target: unknown) {
        observed.push(target);
      }
      unobserve(target: unknown) {
        observed = observed.filter(t => t !== target);
      }
      disconnect() {
        disconnected++;
      }
    },
  );
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => {
    frames.set(next, run);
    return next++;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
});
afterEach(() => vi.unstubAllGlobals());

describe('FrameResizeObserver', () => {
  test('does not call back in the delivery, but in the next frame', () => {
    const calls: unknown[][] = [];
    new FrameResizeObserver(entries => calls.push(entries));
    notify?.(['a']);
    expect(calls).toEqual([]);
    flush();
    expect(calls).toEqual([['a']]);
  });

  test('tells once for the deliveries of one frame, with all their entries in order', () => {
    const calls: unknown[][] = [];
    new FrameResizeObserver(entries => calls.push(entries));
    notify?.(['a']);
    notify?.(['b', 'c']);
    flush();
    flush();
    expect(calls).toEqual([['a', 'b', 'c']]);
  });

  test('a delivery after a frame schedules the next one', () => {
    const calls: unknown[][] = [];
    new FrameResizeObserver(entries => calls.push(entries));
    notify?.(['a']);
    flush();
    notify?.(['b']);
    flush();
    expect(calls).toEqual([['a'], ['b']]);
  });

  test('a write in the callback is not a delivery of the same frame: it is told in the one after', () => {
    const calls: unknown[][] = [];
    new FrameResizeObserver(entries => {
      calls.push(entries);
      if (calls.length === 1) notify?.(['again']); // what the browser reports after the write is laid out
    });
    notify?.(['a']);
    flush();
    expect(calls).toEqual([['a']]);
    flush();
    expect(calls).toEqual([['a'], ['again']]);
  });

  test('observes and unobserves what it is given', () => {
    const observer = new FrameResizeObserver(() => {});
    const one = {};
    const two = {};
    observer.observe(one as Element);
    observer.observe(two as Element);
    observer.unobserve(one as Element);
    expect(observed).toEqual([two]);
  });

  test('disconnect lets the observer go and drops what was waiting for the frame', () => {
    const calls: unknown[][] = [];
    const observer = new FrameResizeObserver(entries => calls.push(entries));
    notify?.(['a']);
    observer.disconnect();
    flush();
    expect(disconnected).toBe(1);
    expect(calls).toEqual([]);
    notify?.(['b']); // observed again afterwards: it tells again
    flush();
    expect(calls).toEqual([['b']]);
  });
});
