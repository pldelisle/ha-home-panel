// The device tile's gestures: a press that becomes a tap, a sideways slide that sets a level, or a vertical move the page keeps,
// and the keys of its slider. The element only forwards pointer positions and keys to these.
import {describe, expect, test} from 'vitest';
import {
  levelByKey,
  move,
  press,
  release,
  slideDetent,
  snapLevel,
  TAP_SLOP,
  type Gesture,
} from '../../../src/ui/tile-slide.ts';

const W = 200; // the tile's width in pixels

describe('a press that stays under the slop is a tap', () => {
  test('a small move changes nothing and does not cancel the tap', () => {
    const g = press(100, 50, 0.4);
    const m = move(g, 100 + TAP_SLOP - 1, 50 - (TAP_SLOP - 1), W);
    expect(m).toEqual({gesture: g, level: undefined, tapCancelled: false});
    expect(release(m.gesture)).toEqual({tap: true, change: false});
  });
  test('the slop is 10 px, and the tenth pixel cancels', () => {
    expect(TAP_SLOP).toBe(10);
    expect(move(press(0, 0, 0), 10, 0, W).tapCancelled).toBe(true);
    expect(move(press(0, 0, 0), 0, -10, W).tapCancelled).toBe(true);
  });
});

describe('past the slop, the larger axis decides', () => {
  test('sideways is a slide that starts where it was decided: the level does not jump', () => {
    const m = move(press(100, 50, 0.4), 112, 53, W);
    expect(m.gesture).toEqual({phase: 'sliding', x: 112, level: 0.4});
    expect(m.level).toBe(0.4);
    expect(m.tapCancelled).toBe(true);
  });
  test('vertical is the page’s: no level, the tap cancelled, and the rest of the gesture ignored', () => {
    const m = move(press(100, 50, 0.4), 103, 80, W);
    expect(m).toEqual({gesture: {phase: 'paging'}, level: undefined, tapCancelled: true});
    const later = move(m.gesture, 180, 90, W);
    expect(later).toEqual({gesture: {phase: 'paging'}, level: undefined, tapCancelled: true});
    expect(release(later.gesture)).toEqual({tap: false, change: false});
  });
  test('a diagonal that is as wide as it is tall is left to the page', () => {
    expect(move(press(0, 0, 0), 12, 12, W).gesture).toEqual({phase: 'paging'});
  });
});

describe('a slide', () => {
  const sliding: Gesture = {phase: 'sliding', x: 100, level: 0.4};
  test.each([
    [120, 0.5], // 20 px of 200 is a tenth
    [100, 0.4],
    [60, 0.2],
    [-500, 0], // never below nothing
    [900, 1], // nor above everything
  ])('to x %s sets %s', (x, level) => {
    const m = move(sliding, x, 3, W);
    expect(m.level).toBeCloseTo(level, 5);
    expect(m.gesture).toBe(sliding);
    expect(m.tapCancelled).toBe(true);
  });
  test('a vertical wander mid-slide does not end it', () => {
    expect(move(sliding, 110, 400, W).level).toBeCloseTo(0.45, 5);
  });
  test('a tile with no width keeps its level', () => {
    expect(move(sliding, 150, 0, 0).level).toBe(0.4);
  });
  test('releasing it commits the level and is no tap', () => {
    expect(release(sliding)).toEqual({tap: false, change: true});
  });
});

test('nothing is pressed, nothing moves and nothing is released', () => {
  const idle: Gesture = {phase: 'idle'};
  expect(move(idle, 50, 50, W)).toEqual({gesture: idle, level: undefined, tapCancelled: false});
  expect(release(idle)).toEqual({tap: false, change: false});
});

describe('the slider’s keys', () => {
  test.each([
    ['ArrowRight', 0.4, 0.45],
    ['ArrowUp', 0.4, 0.45],
    ['ArrowLeft', 0.4, 0.35],
    ['ArrowDown', 0.4, 0.35],
    ['PageUp', 0.4, 0.5],
    ['PageDown', 0.4, 0.3],
    ['Home', 0.4, 0],
    ['End', 0.4, 1],
    ['ArrowRight', 0.98, 1],
    ['ArrowLeft', 0.02, 0],
    ['ArrowRight', 0.35, 0.4], // a float error never reaches the owner
    ['ArrowLeft', 0.3, 0.25],
  ])('%s from %s gives %s', (key, from, to) => {
    expect(levelByKey(from, key)).toBe(to);
  });
  test('a key that is not the slider’s is left alone', () => {
    expect(levelByKey(0.4, 'Enter')).toBeNull();
    expect(levelByKey(0.4, 'Tab')).toBeNull();
  });
});

describe('the slide ticks at every tenth and at both ends', () => {
  test.each([
    [0.41, 0.49, false], // inside one tenth
    [0.49, 0.51, true], // across 50 %
    [0.51, 0.49, true], // and back
    [0.4, 0.45, false], // arriving at no boundary
    [0.3, 0.6, true], // a fast move is one tick, not three: the element asks once a move
    [0.95, 1, true], // the top end
    [0.05, 0, true], // the bottom end
    [1, 1, false], // held at the end
    [0, 0, false],
    [0.1 + 0.2, 0.3, false], // float error never crosses a boundary
    [0.29, 0.3, true], // arriving on a tenth counts
  ])('from %s to %s: %s', (from, to, ticks) => {
    expect(slideDetent(from, to)).toBe(ticks);
  });
  test('a level slid past an end is held at it first, so a finger beyond the tile ticks once', () => {
    expect(slideDetent(0.98, 1.4)).toBe(true);
    expect(slideDetent(1, 1.4)).toBe(false);
  });
});

describe('a level on a grid: a thermostat’s setpoint between its ends', () => {
  // 5 to 30 degrees by half a degree: fifty steps, a step is 0.02 of the whole
  const step = 0.5 / 25;

  test('a level snaps to the nearest step, kept in 0 to 1, and a step that is no grid only keeps the level in range', () => {
    expect(snapLevel(0.5, step)).toBe(0.5);
    expect(snapLevel(0.511, step)).toBe(0.52);
    expect(snapLevel(0.509, step)).toBe(0.5);
    expect(snapLevel(0.504, step)).toBe(0.5);
    expect(snapLevel(1.3, step)).toBe(1);
    expect(snapLevel(-0.2, step)).toBe(0);
    expect(snapLevel(0.37, undefined)).toBe(0.37);
    expect(snapLevel(0.37, 0)).toBe(0.37);
    expect(snapLevel(1.4)).toBe(1);
  });

  test('the slide ticks at each step, not each tenth', () => {
    expect(slideDetent(0.5, 0.52, step)).toBe(true);
    expect(slideDetent(0.52, 0.5, step)).toBe(true);
    expect(slideDetent(0.5, 0.5, step)).toBe(false);
    // inside one step nothing crosses; a tenth's boundary is no tick for a tile on a grid
    expect(slideDetent(0.501, 0.509, step)).toBe(false);
    expect(slideDetent(0.5, 0.52)).toBe(false);
    expect(slideDetent(0.98, 1, step)).toBe(true);
  });

  test('an arrow moves one step and a page key five, and stays on the grid', () => {
    expect(levelByKey(0.5, 'ArrowRight', step)).toBe(0.52);
    expect(levelByKey(0.5, 'ArrowDown', step)).toBe(0.48);
    expect(levelByKey(0.5, 'PageUp', step)).toBe(0.6);
    expect(levelByKey(0.5, 'PageDown', step)).toBe(0.4);
    expect(levelByKey(0.99, 'ArrowUp', step)).toBe(1);
    expect(levelByKey(0.01, 'ArrowLeft', step)).toBe(0);
    expect(levelByKey(0.5, 'Home', step)).toBe(0);
    expect(levelByKey(0.5, 'End', step)).toBe(1);
    expect(levelByKey(0.5, 'a', step)).toBeNull();
  });
});
