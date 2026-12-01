// detent: whether a move crossed a step boundary or reached an end, so a slider asks for one haptic per boundary and never one per pointer event.
import {describe, expect, test} from 'vitest';
import {detent, type DetentRange} from '../../../src/ui/detent.ts';

const percent = {min: 0, max: 100, step: 10};
const setpoint = {min: 5, max: 30, step: 0.5};
const unit = {min: 0, max: 1, step: 0.1};

describe('detent', () => {
  test.each<[string, number, number, DetentRange, boolean]>([
    ['inside one step', 12, 14, percent, false],
    ['still inside the same step', 12, 18, percent, false],
    ['across the boundary at 20', 18, 22, percent, true],
    ['across it going down', 22, 18, percent, true],
    ['no move', 10, 10, percent, false],
    ['landing on a boundary', 19.9, 20, percent, true],
    ['leaving a boundary upward stays in its step', 20, 20.1, percent, false],
    ['leaving a boundary downward stays in its step', 20, 19.9, percent, false],
    ['arriving on a boundary going down', 21, 20, percent, true],
    ['going down from the boundary to the one below stays in the step', 20, 19, percent, false],
    ['going down across the boundary', 20.5, 19.5, percent, true],
    ['a jump over several boundaries is one detent', 12, 38, percent, true],
    ['reaching the top end', 95, 100, percent, true],
    ['reaching the bottom end', 5, 0, percent, true],
    ['staying at the top end', 100, 100, percent, false],
    ['staying at the bottom end', 0, 0, percent, false],
    ['a move past the end is held at the end, which it reaches', 96, 140, percent, true],
    ['a move past the end from the end goes nowhere', 100, 150, percent, false],
    ['both held at the bottom end: no move', -20, -5, percent, false],
    ['a setpoint ticks at each half degree', 20.5, 21, setpoint, true],
    ['and not between', 20.6, 20.9, setpoint, false],
    ['across 20.5', 20.4, 20.6, setpoint, true],
    ["a step's float error is no move", 0.1 + 0.2, 0.3, unit, false],
    ['a tenth up a unit scale', 0.2, 0.3, unit, true],
    ['an end that is not a multiple of the step', 9.5, 10, {min: 0, max: 10, step: 3}, true],
    ['inside the last step before that end', 9.2, 9.8, {min: 0, max: 10, step: 3}, false],
    ['boundaries start at min, not at zero', 1.5, 2.5, {min: 1, max: 9, step: 2}, false],
    ['boundaries start at min: 3 is one of them', 2.5, 3.5, {min: 1, max: 9, step: 2}, true],
  ])('%s (%f to %f)', (_why, from, to, range, crossed) => {
    expect(detent(from, to, range)).toBe(crossed);
  });

  test('a step that is not a positive number leaves only the ends', () => {
    for (const step of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(detent(10, 60, {min: 0, max: 100, step})).toBe(false);
      expect(detent(90, 100, {min: 0, max: 100, step})).toBe(true);
    }
  });

  test('values or ends that are not numbers, or ends the wrong way round, are never a detent', () => {
    expect(detent(Number.NaN, 50, percent)).toBe(false);
    expect(detent(10, Number.NaN, percent)).toBe(false);
    expect(detent(10, 50, {min: 100, max: 0, step: 10})).toBe(false);
    expect(detent(10, 50, {min: 0, max: Number.POSITIVE_INFINITY, step: 10})).toBe(false);
  });
});
