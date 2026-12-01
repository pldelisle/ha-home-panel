// The arithmetic of <hp-slider>: a value from a position, the nearest knob, two knobs a step apart, the fill's ends, the axis of a first move, the tones of a `tone`.
import {describe, expect, test} from 'vitest';
import {
  axisOf,
  fillSpan,
  fractionAt,
  fractionOf,
  knobsOf,
  moveKnob,
  nearestKnob,
  snap,
  tonesOf,
  valueAt,
  type SliderRange,
} from '../../../src/ui/slider-math.ts';

const percent: SliderRange = {min: 0, max: 100, step: 1};
const tens: SliderRange = {min: 0, max: 100, step: 10};
const half: SliderRange = {min: 5, max: 30, step: 0.5};
const odd: SliderRange = {min: 0, max: 10, step: 4};

describe('snap', () => {
  test.each<[string, number, SliderRange, number]>([
    ['on the scale', 40, percent, 40],
    ['rounds to the nearest step', 42.6, percent, 43],
    ['rounds to a step of ten', 44, tens, 40],
    ['half a step goes up', 45, tens, 50],
    ['below the minimum', -5, percent, 0],
    ['above the maximum', 130, percent, 100],
    ['steps count from the minimum', 7.2, half, 7],
    ['a step of a half keeps its decimals', 12.26, half, 12.5],
    ['a float error does not reach the value', 0.30000000000000004, {min: 0, max: 1, step: 0.1}, 0.3],
    ['never past the maximum when the last step stops short', 10, odd, 8],
    ['not a number is the minimum', Number.NaN, percent, 0],
    ['no step leaves the value unsnapped', 33.3, {min: 0, max: 100, step: 0}, 33.3],
  ])('%s', (_name, value, range, expected) => expect(snap(value, range)).toBe(expected));
});

describe('fractionOf and valueAt', () => {
  test.each<[number, number]>([
    [0, 0],
    [0.35, 35],
    [0.356, 36],
    [1, 100],
    [-1, 0],
    [2, 100],
  ])('a fraction of %s is %s on 0 to 100 by 1', (fraction, value) => expect(valueAt(fraction, percent)).toBe(value));
  test.each<[number, number]>([
    [0.34, 30],
    [0.36, 40],
    [0.04, 0],
    [0.96, 100],
  ])('by tens, a fraction of %s lands on %s', (fraction, value) => expect(valueAt(fraction, tens)).toBe(value));
  test('where a value sits', () => {
    expect(fractionOf(35, percent)).toBe(0.35);
    expect(fractionOf(17.5, half)).toBe(0.5);
    expect(fractionOf(500, percent)).toBe(1);
    expect(fractionOf(3, {min: 4, max: 4, step: 1})).toBe(0);
  });
  test('a fraction that is not a number is the minimum', () => expect(valueAt(Number.NaN, half)).toBe(5));
});

describe('fractionAt', () => {
  // a rail 300 wide that starts at x = 100, with a 14 px inset: the knob's centre runs from 114 to 386
  test.each<[number, number]>([
    [114, 0],
    [386, 1],
    [250, 0.5],
    [50, 0],
    [999, 1],
  ])('a pointer at %s is at %s of the track', (x, fraction) =>
    expect(fractionAt(x, 100, 300, 14)).toBeCloseTo(fraction),
  );
  test('a rail with no room is at the start', () => expect(fractionAt(5, 0, 20, 14)).toBe(0));
});

describe('nearestKnob', () => {
  test.each<[string, number[], number, number]>([
    ['one knob', [40], 90, 0],
    ['the low one is nearer', [20, 80], 30, 0],
    ['the high one is nearer', [20, 80], 70, 1],
    ['below both', [20, 80], 0, 0],
    ['above both', [20, 80], 100, 1],
    ['halfway: the first', [20, 80], 50, 0],
    ['on one value, a press above takes the high knob', [50, 50], 70, 1],
    ['on one value, a press below takes the low knob', [50, 50], 30, 0],
  ])('%s', (_name, values, target, index) => expect(nearestKnob(values, target)).toBe(index));
});

describe('moveKnob', () => {
  test.each<[string, number[], number, number, SliderRange, number[]]>([
    ['one knob follows', [40], 0, 62, percent, [62]],
    ['one knob is snapped and kept in range', [40], 0, 140, tens, [100]],
    ['the low knob moves', [20, 80], 0, 50, percent, [50, 80]],
    ['the low knob stops a step under the high one', [20, 80], 0, 95, percent, [79, 80]],
    ['the high knob stops a step over the low one', [20, 80], 1, 5, percent, [20, 21]],
    ['a step of ten keeps ten apart', [20, 80], 0, 90, tens, [70, 80]],
    ['the high knob goes to the maximum', [20, 80], 1, 400, percent, [20, 100]],
    ['the low knob goes to the minimum', [20, 80], 0, -4, percent, [0, 80]],
    ['two knobs one step apart cannot close', [50, 51], 0, 51, percent, [50, 51]],
    ['a knob that is not there changes nothing', [40], 3, 10, percent, [40]],
  ])('%s', (_name, values, index, proposed, range, expected) =>
    expect(moveKnob(values, index, proposed, range)).toEqual(expected),
  );
  test('the values given are not changed', () => {
    const values = [20, 80];
    moveKnob(values, 0, 50, percent);
    expect(values).toEqual([20, 80]);
  });
});

describe('fillSpan', () => {
  test.each<[string, number[], SliderRange, {start: number; end: number}]>([
    ['one knob fills from the start', [35], percent, {start: 0, end: 35}],
    ['at the minimum there is none', [0], percent, {start: 0, end: 0}],
    ['at the maximum it is whole', [100], percent, {start: 0, end: 100}],
    ['two knobs fill between them', [20, 80], percent, {start: 20, end: 80}],
    ['on another scale', [17.5], half, {start: 0, end: 50}],
    ['a third of the way', [10], {min: 0, max: 30, step: 1}, {start: 0, end: 33.3333}],
  ])('%s', (_name, values, range, span) => expect(fillSpan(values, range)).toEqual(span));
});

describe('axisOf', () => {
  test.each<[number, number, 'undecided' | 'sideways' | 'vertical']>([
    [0, 0, 'undecided'],
    [9, 9, 'undecided'],
    [10, 2, 'sideways'],
    [-12, 3, 'sideways'],
    [2, 10, 'vertical'],
    [3, -14, 'vertical'],
    [10, 10, 'vertical'],
  ])('a move of (%s, %s) is %s', (dx, dy, axis) => expect(axisOf(dx, dy, 10)).toBe(axis));
});

describe('tonesOf', () => {
  test.each<[string | undefined, string[]]>([
    [undefined, []],
    ['', []],
    ['  ', []],
    ['red', ['red']],
    ['#ff8800', ['#ff8800']],
    ['rgb(1, 2, 3)', ['rgb(1, 2, 3)']],
    ['var(--a), var(--b)', ['var(--a)', 'var(--b)']],
    ['rgb(1, 2, 3),hsl(10, 20%, 30%)', ['rgb(1, 2, 3)', 'hsl(10, 20%, 30%)']],
    ['var(--a, red)', ['var(--a, red)']],
  ])('%j is %j', (tone, colours) => expect(tonesOf(tone)).toEqual(colours));
});

describe('knobsOf', () => {
  test.each<[string, number | number[] | undefined, number[]]>([
    ['a number', 35, [35]],
    ['no value', undefined, [0]],
    ['a number off the scale', 35.4, [35]],
    ['a pair', [20, 80], [20, 80]],
    ['a pair in the wrong order', [80, 20], [20, 80]],
    ['a pair to be snapped and kept', [-10, 140], [0, 100]],
    ['a list of one', [30], [30]],
  ])('%s', (_name, value, knobs) => expect(knobsOf(value, percent)).toEqual(knobs));
});
