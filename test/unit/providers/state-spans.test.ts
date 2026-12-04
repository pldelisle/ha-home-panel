// stateSpans and joinSegments: a binary sensor's history as the stretches it was on, the reading the Ask sheet's moments and the Morning brief's doors share.
import {describe, expect, test} from 'vitest';
import type {HistoryPoint} from '../../../src/core/ha.ts';
import {joinSegments, stateSpans} from '../../../src/providers/state-spans.ts';

const MIN = 60_000;
const at = (state: string, minute: number): HistoryPoint => ({
  state,
  lastChanged: minute * MIN,
  lastUpdated: minute * MIN,
});
const WINDOW = {start: 0, end: 600 * MIN};
const minutes = (spans: [number, number][] | undefined) => spans?.map(([from, to]) => [from / MIN, to / MIN]);

describe('stateSpans', () => {
  test('each point holds to the next: on, off, on and still on at the end', () => {
    const read = stateSpans([at('off', 0), at('on', 130), at('off', 132), at('on', 580)], WINDOW);
    expect(minutes(read?.spans)).toEqual([
      [130, 132],
      [580, 600],
    ]);
    expect(read?.from).toBe(0);
  });

  test('the first point, before the window, holds from its start; the points arrive in any order', () => {
    const read = stateSpans([at('off', 30), at('on', -60)], WINDOW);
    expect(minutes(read?.spans)).toEqual([[0, 30]]);
  });

  test('a gap ends a span and is neither side; a person at home is on, away is off', () => {
    expect(minutes(stateSpans([at('on', 0), at('unavailable', 10), at('on', 20)], WINDOW)?.spans)).toEqual([
      [0, 10],
      [20, 600],
    ]);
    expect(minutes(stateSpans([at('not_home', 0), at('home', 300)], WINDOW)?.spans)).toEqual([[300, 600]]);
    expect(minutes(stateSpans([at('not_home', 0), at('home', 300)], WINDOW, false)?.spans)).toEqual([[0, 300]]);
  });

  test('a history that starts in the window covers it from its first point; none before its end is null', () => {
    expect(stateSpans([at('off', 120)], WINDOW)).toEqual({spans: [], from: 120 * MIN});
    expect(stateSpans([at('on', 600)], WINDOW)).toBeNull();
    expect(stateSpans([], WINDOW)).toBeNull();
  });
});

describe('joinSegments', () => {
  test('touching segments that hold are one span; one that does not, or a gap, ends it', () => {
    expect(
      joinSegments([
        {from: 0, to: 1, holds: true},
        {from: 1, to: 2, holds: true},
        {from: 2, to: 3, holds: false},
        {from: 3, to: 4, holds: true},
        {from: 4, to: 5, holds: null},
        {from: 5, to: 6, holds: true},
      ]),
    ).toEqual([
      [0, 2],
      [3, 4],
      [5, 6],
    ]);
  });
});
