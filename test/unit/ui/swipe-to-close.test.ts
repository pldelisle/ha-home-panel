// What a phone sheet's release does, at the pure seam (ADR 0005): the speed it is let go at, where that carries it in 200 ms, and the close point at 40% of its height.
import {describe, expect, test} from 'vitest';
import {canDrag, onRelease, pastClosePoint, releaseSpeed} from '../../../src/ui/controllers/swipe-to-close.ts';

describe('pastClosePoint', () => {
  test.each([
    [0, 500, false],
    [199, 500, false],
    [200, 500, false], // exactly 40% has not passed it
    [201, 500, true],
    [450, 500, true],
    [100, 0, false],
  ])('%d px of %d px: %s', (dy, height, expected) => {
    expect(pastClosePoint(dy, height)).toBe(expected);
  });
});

describe('releaseSpeed', () => {
  test('a steady 1 px per ms is 1', () => {
    const samples = [0, 20, 40, 60, 80, 100].map(t => ({y: t, t}));
    expect(releaseSpeed(samples, 100)).toBeCloseTo(1, 5);
  });

  test('the later stretches count for more: a slow start and a fast finish reads above their plain mean', () => {
    const samples = [
      {y: 0, t: 0},
      {y: 10, t: 50}, // 0.2 px/ms
      {y: 60, t: 100}, // 1 px/ms
    ];
    const speed = releaseSpeed(samples, 100);
    expect(speed).toBeGreaterThan(0.6);
    expect(speed).toBeLessThan(1);
  });

  test('samples older than 100 ms before the last do not count', () => {
    const samples = [
      {y: 0, t: 0},
      {y: 500, t: 10}, // a fast start long ago
      {y: 502, t: 200},
      {y: 504, t: 250},
    ];
    expect(releaseSpeed(samples, 250)).toBeCloseTo(0.04, 5);
  });

  test('a finger that stopped 100 ms before it lifted is going nowhere', () => {
    const samples = [
      {y: 0, t: 0},
      {y: 300, t: 50},
    ];
    expect(releaseSpeed(samples, 150)).toBe(0);
  });

  test('one sample, or none, is no speed', () => {
    expect(releaseSpeed([], 0)).toBe(0);
    expect(releaseSpeed([{y: 5, t: 0}], 10)).toBe(0);
  });

  test('two samples at one instant are skipped', () => {
    expect(
      releaseSpeed(
        [
          {y: 0, t: 5},
          {y: 9, t: 5},
        ],
        6,
      ),
    ).toBe(0);
  });

  test('upward is negative', () => {
    expect(
      releaseSpeed(
        [
          {y: 100, t: 0},
          {y: 50, t: 50},
        ],
        50,
      ),
    ).toBeCloseTo(-1, 5);
  });
});

describe('onRelease', () => {
  const table: [string, number, number, number, 'close' | 'settle'][] = [
    ['45% dragged slowly closes', 225, 500, 0, 'close'],
    ['20% dragged slowly settles', 100, 500, 0, 'settle'],
    ['40% exactly settles', 200, 500, 0, 'settle'],
    ['just past 40% closes', 201, 500, 0, 'close'],
    ['a flick over 0.5 px/ms closes from a short way', 30, 500, 0.6, 'close'],
    ['0.5 px/ms is not over it: 20% plus 100 px projected is 40%, which settles', 100, 500, 0.5, 'settle'],
    ['a little more than that projects past 40% and closes', 105, 500, 0.5, 'close'],
    ['a slow drift projects a little: 30% and 0.3 px/ms is 42%', 150, 500, 0.3, 'close'],
    ['a slow drift that stays under settles: 20% and 0.2 px/ms is 28%', 100, 500, 0.2, 'settle'],
    ['upward speed does not project the panel up', 225, 500, -2, 'close'],
    ['upward speed from a short drag settles', 100, 500, -2, 'settle'],
    ['a panel dragged back above its start settles', -10, 500, 2, 'settle'],
    ['a panel with no height settles', 100, 0, 2, 'settle'],
  ];
  test.each(table)('%s', (_name, dy, height, speed, expected) => {
    expect(onRelease(dy, height, speed)).toBe(expected);
  });
});

describe('canDrag', () => {
  const sheet = {compact: false, fullScreen: false, material: false, inline: false};

  test('a phone’s sheet is dragged, and a tablet’s centred panel is not', () => {
    expect(canDrag({...sheet, compact: true})).toBe(true);
    expect(canDrag(sheet)).toBe(false);
  });

  test('a tablet’s sheet that asks to fill the screen is dragged under Liquid Glass, and under Material it keeps its sheet and is not', () => {
    expect(canDrag({...sheet, fullScreen: true})).toBe(true);
    expect(canDrag({...sheet, fullScreen: true, material: true})).toBe(false);
  });

  test('a sheet placed in its pane is never dragged', () => {
    expect(canDrag({...sheet, compact: true, inline: true})).toBe(false);
    expect(canDrag({...sheet, fullScreen: true, inline: true})).toBe(false);
  });
});
