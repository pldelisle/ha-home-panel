// barLayout: a day's stacked bars as columns, the tallest stack at the top, the slots with no reading yet empty, and no negative part drawn below the floor.
import {describe, expect, test} from 'vitest';
import {barLayout} from '../../../src/ui/bar-layout.ts';

describe('barLayout', () => {
  test('the tallest stack reaches the top, and each part is its share of it', () => {
    const columns = barLayout([{parts: [1, 1]}, {parts: [2, 2]}], 2);
    expect(columns).toEqual([
      {heights: [25, 25], empty: false},
      {heights: [50, 50], empty: false},
    ]);
  });

  test('the slots past the readings are empty columns, so a day reads whole from its first hour', () => {
    const columns = barLayout([{parts: [3]}], 24);
    expect(columns).toHaveLength(24);
    expect(columns[0]).toEqual({heights: [100], empty: false});
    expect(columns.slice(1).every(column => column.empty && column.heights.length === 0)).toBe(true);
  });

  test('more readings than slots are all drawn', () => {
    expect(barLayout([{parts: [1]}, {parts: [1]}, {parts: [1]}], 2)).toHaveLength(3);
  });

  test('a negative part counts as nothing, and a day of zeros draws flat columns', () => {
    expect(barLayout([{parts: [-1, 2]}], 1)).toEqual([{heights: [0, 100], empty: false}]);
    expect(barLayout([{parts: [0, 0]}], 1)).toEqual([{heights: [0, 0], empty: false}]);
  });
});
