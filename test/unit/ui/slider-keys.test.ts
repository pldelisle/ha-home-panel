// The keys of <hp-slider>: an arrow is a step, a page key ten steps, Home and End the ends.
import {describe, expect, test} from 'vitest';
import {PAGE_STEPS, valueByKey} from '../../../src/ui/slider-keys.ts';
import type {SliderRange} from '../../../src/ui/slider-math.ts';

const percent: SliderRange = {min: 0, max: 100, step: 1};
const setpoint: SliderRange = {min: 5, max: 30, step: 0.5};
const unit: SliderRange = {min: 0, max: 1, step: 0.1};

describe('valueByKey', () => {
  test.each<[string, number, string, SliderRange, number | null]>([
    ['Right adds a step', 35, 'ArrowRight', percent, 36],
    ['Up adds a step', 35, 'ArrowUp', percent, 36],
    ['Left takes a step', 35, 'ArrowLeft', percent, 34],
    ['Down takes a step', 35, 'ArrowDown', percent, 34],
    ['Page Up is ten steps', 35, 'PageUp', percent, 45],
    ['Page Down is ten steps', 35, 'PageDown', percent, 25],
    ['Home is the minimum', 35, 'Home', percent, 0],
    ['End is the maximum', 35, 'End', percent, 100],
    ['stops at the maximum', 99, 'PageUp', percent, 100],
    ['stops at the minimum', 4, 'PageDown', percent, 0],
    ['a step of a half', 20, 'ArrowRight', setpoint, 20.5],
    ['ten steps of a half', 20, 'PageUp', setpoint, 25],
    ['Home on a scale that starts above zero', 20, 'Home', setpoint, 5],
    ['a step of a tenth has no float error', 0.2, 'ArrowRight', unit, 0.3],
    ['ten steps of a tenth', 0.3, 'PageUp', unit, 1],
    ['a key that is not the slider’s', 35, 'a', percent, null],
    ['Tab is left to the page', 35, 'Tab', percent, null],
  ])('%s', (_name, value, key, range, expected) => expect(valueByKey(value, key, range)).toBe(expected));
  test('a page is ten steps', () => expect(PAGE_STEPS).toBe(10));
  test('no step counts as one', () => expect(valueByKey(10, 'ArrowRight', {min: 0, max: 100, step: 0})).toBe(11));
});
