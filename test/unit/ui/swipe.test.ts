// The swipe between sections: what a pointer's path means, and which section it reaches.
import {describe, expect, test} from 'vitest';
import {SWIPE_MAX_Y, SWIPE_MIN_X, swipeBetween, swipeTarget} from '../../../src/ui/swipe.ts';

const from = {x: 200, y: 300};

describe('a swipe is recognised from the pointer’s two positions', () => {
  test('the thresholds are 60 px sideways and 30 px vertical', () => {
    expect([SWIPE_MIN_X, SWIPE_MAX_Y]).toEqual([60, 30]);
  });
  test('a finger moving left asks for the next section, moving right for the previous', () => {
    expect(swipeBetween(from, {x: 120, y: 305})).toBe('next');
    expect(swipeBetween(from, {x: 280, y: 295})).toBe('previous');
  });
  test('60 px exactly is not enough, 61 is', () => {
    expect(swipeBetween(from, {x: 140, y: 300})).toBeNull();
    expect(swipeBetween(from, {x: 139, y: 300})).toBe('next');
    expect(swipeBetween(from, {x: 260, y: 300})).toBeNull();
    expect(swipeBetween(from, {x: 261, y: 300})).toBe('previous');
  });
  test('30 px vertical exactly is too much, 29 is not', () => {
    expect(swipeBetween(from, {x: 100, y: 330})).toBeNull();
    expect(swipeBetween(from, {x: 100, y: 270})).toBeNull();
    expect(swipeBetween(from, {x: 100, y: 329})).toBe('next');
    expect(swipeBetween(from, {x: 100, y: 271})).toBe('next');
  });
  test('a tap, a short move and a vertical scroll are nothing', () => {
    expect(swipeBetween(from, from)).toBeNull();
    expect(swipeBetween(from, {x: 180, y: 300})).toBeNull();
    expect(swipeBetween(from, {x: 200, y: 600})).toBeNull();
  });
});

describe('the next and the previous section walk the rows and stop at the ends', () => {
  const rows = ['home', 'lights', 'climate', 'weather'];
  test('next and previous move one row', () => {
    expect(swipeTarget(rows, 'home', 'next')).toBe('lights');
    expect(swipeTarget(rows, 'climate', 'previous')).toBe('lights');
  });
  test('the ends do not wrap', () => {
    expect(swipeTarget(rows, 'home', 'previous')).toBeNull();
    expect(swipeTarget(rows, 'weather', 'next')).toBeNull();
  });
  test('a view that is not a row (a room) goes nowhere', () => {
    expect(swipeTarget(rows, 'room:kitchen', 'next')).toBeNull();
    expect(swipeTarget([], 'home', 'next')).toBeNull();
  });
});
