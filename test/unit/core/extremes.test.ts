// extremes: the one ranking rule of the warmest and the coolest room.
import {describe, expect, test} from 'vitest';
import {extremes} from '../../../src/core/extremes.ts';

const read = (item: {v: number | null}) => item.v;

describe('extremes', () => {
  test('an empty list has neither', () => {
    expect(extremes([], read)).toEqual({highest: null, lowest: null});
  });

  test('one that reads is the highest and has no lowest', () => {
    const only = {v: 3};
    expect(extremes([only], read)).toEqual({highest: only, lowest: null});
  });

  test('the highest is the first of equals and the lowest the last', () => {
    const [a, b, c, d] = [{v: 5}, {v: 5}, {v: 1}, {v: 1}];
    const out = extremes([a, b, c, d], read);
    expect(out.highest).toBe(a);
    expect(out.lowest).toBe(d);
  });

  test('items that read nothing are skipped, and one reading left has no lowest', () => {
    const a = {v: 2};
    expect(extremes([{v: null}, a, {v: null}], read)).toEqual({highest: a, lowest: null});
  });

  test('does not sort the list it is given', () => {
    const list = [{v: 1}, {v: 3}, {v: 2}];
    extremes(list, read);
    expect(list.map(read)).toEqual([1, 3, 2]);
  });
});
