// briefModel: the Morning brief's two parts at the wake, for the full test house at 7:00: loading, unavailable, a quiet night, and the night's lines.
import {describe, expect, test} from 'vitest';
import {briefModel} from '../../../../src/features/brief/model.ts';
import type {SleptHistory} from '../../../../src/features/brief/slept.ts';
import {at, deps, house, WAKE} from './support.ts';

const EMPTY: SleptHistory = {at: WAKE, states: {}, failed: false, sessions: [], water: [], outside: []};
const read = (history: SleptHistory | null, failed = false) =>
  briefModel(house, {history, failed, sleepFrom: 22}, deps);

describe('briefModel', () => {
  test('Today is the chain’s lines; the night is loading until its history is read', () => {
    const model = read(null);
    expect(model.today.map(line => line.key)).toEqual(['temperatures', 'car', 'sunset']);
    expect(model.slept).toEqual({loading: true});
    expect(model.quiet).toBe(false);
  });

  test('a load that failed, or a state history that did not come back, is unavailable, with Today still there', () => {
    expect(read(null, true)).toMatchObject({slept: {unavailable: true}, quiet: false});
    expect(read({...EMPTY, failed: true})).toMatchObject({slept: {unavailable: true}, quiet: false});
    expect(read({...EMPTY, failed: true}).today).toHaveLength(3);
  });

  test('a history with nothing to say is a quiet night', () => {
    expect(read(EMPTY)).toMatchObject({slept: {lines: []}, quiet: true});
  });

  test('the night’s lines over the window from 22:00 to the load, cut to it', () => {
    const door = house.doors[0].id;
    const model = read({
      ...EMPTY,
      states: {
        [door]: [
          {state: 'on', lastChanged: at(-3), lastUpdated: at(-3)},
          {state: 'off', lastChanged: at(-1), lastUpdated: at(-1)},
        ],
      },
    });
    expect(model.quiet).toBe(false);
    expect('lines' in model.slept && model.slept.lines.map(line => line.value)).toEqual([
      'Opened 10:00 pm to 11:00 pm',
    ]);
  });
});
