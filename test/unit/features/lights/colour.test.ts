// The colour row's table and arithmetic: the colour modes, the eight swatches, and the wheel's geometry.
import {describe, expect, test} from 'vitest';
import {
  hasColourMode,
  hsAt,
  hsOfRgb,
  pointAt,
  rgbOfHs,
  sameColour,
  SWATCHES,
  WARM_WHITE_K,
} from '../../../../src/features/lights/colour.ts';

describe('hasColourMode', () => {
  test.each([
    [['hs'], true],
    [['xy'], true],
    [['rgb'], true],
    [['rgbw'], true],
    [['color_temp', 'rgbww'], true],
    [['color_temp'], false],
    [['brightness'], false],
    [['onoff'], false],
    [['white'], false],
    [[], false],
    [undefined, false],
    ['hs', false],
  ])('%j is %s', (modes, expected) => {
    expect(hasColourMode(modes)).toBe(expected);
  });
});

describe('the swatches', () => {
  test('eight, the warm white first, each with the colour it sends and the colour it is painted in', () => {
    expect(WARM_WHITE_K).toBe(2700);
    expect(SWATCHES.filter(s => s.kelvin !== undefined).map(s => [s.key, s.kelvin])).toEqual([['warmWhite', 2700]]);
    expect(SWATCHES.map(s => [s.key, s.hs, s.paint])).toEqual([
      ['warmWhite', [29, 66], 'rgb(255,167,87)'],
      ['red', [0, 100], 'rgb(255,0,0)'],
      ['yellow', [50, 100], 'rgb(255,213,0)'],
      ['green', [120, 100], 'rgb(0,255,0)'],
      ['cyan', [180, 100], 'rgb(0,255,255)'],
      ['blue', [240, 100], 'rgb(0,0,255)'],
      ['purple', [280, 100], 'rgb(170,0,255)'],
      ['pink', [330, 100], 'rgb(255,0,128)'],
    ]);
  });
});

describe('hsOfRgb and rgbOfHs', () => {
  test.each([
    ['rgb(255,0,0)', [0, 100]],
    ['rgb(0,255,0)', [120, 100]],
    ['rgb(0,0,255)', [240, 100]],
    ['rgb(255,0,128)', [330, 100]],
    ['rgb(255,255,255)', [0, 0]],
    ['rgb(128,128,128)', [0, 0]],
    ['rgb(255,0,1)', [0, 100]],
  ])('%s is %j', (rgb, hs) => {
    expect(hsOfRgb(rgb)).toEqual(hs);
  });

  test('a colour is painted at full value; no saturation is white', () => {
    expect(rgbOfHs([60, 100])).toBe('rgb(255,255,0)');
    expect(rgbOfHs([0, 0])).toBe('rgb(255,255,255)');
    expect(rgbOfHs([200, 50])).toBe('rgb(128,212,255)');
  });
});

describe('sameColour', () => {
  test.each([
    [[240, 100], [240, 100], true],
    [[240, 100], [243, 98], true],
    [[358, 100], [2, 100], true],
    [[240, 100], [250, 100], false],
    [[240, 100], [240, 90], false],
    [[0, 2], [200, 0], true],
    [[0, 50], [200, 50], false],
  ] as const)('%j and %j: %s', (a, b, same) => {
    expect(sameColour(a, b)).toBe(same);
  });
});

describe('the wheel', () => {
  test('hue runs clockwise from the top and saturation from the centre out, to the rim', () => {
    expect(hsAt(0, -50, 50)).toEqual([0, 100]);
    expect(hsAt(50, 0, 50)).toEqual([90, 100]);
    expect(hsAt(0, 25, 50)).toEqual([180, 50]);
    expect(hsAt(-50, 0, 50)).toEqual([270, 100]);
    expect(hsAt(0, 0, 50)).toEqual([0, 0]);
  });

  test('a point past the rim is at the rim; a hue that rounds to 360 is 0', () => {
    expect(hsAt(0, -200, 50)).toEqual([0, 100]);
    expect(hsAt(-0.2, -50, 50)).toEqual([0, 100]);
  });

  test('a colour sits where the pointer would have put it', () => {
    expect(pointAt([0, 100])).toEqual({x: 0.5, y: 0});
    expect(pointAt([0, 0])).toEqual({x: 0.5, y: 0.5});
    const {x, y} = pointAt([90, 100]);
    expect(x).toBeCloseTo(1);
    expect(y).toBeCloseTo(0.5);
  });
});
