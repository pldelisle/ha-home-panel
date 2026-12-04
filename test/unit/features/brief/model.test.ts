// briefModel: the Morning brief's two parts at the wake, for the full test house at 7:00.
import {describe, expect, test} from 'vitest';
import {briefModel} from '../../../../src/features/brief/model.ts';
import {deps, house} from './support.ts';

describe('briefModel', () => {
  test('Today is the chain’s lines; While you slept is not drawn yet', () => {
    const model = briefModel(house, deps);
    expect(model.today.map(line => line.key)).toEqual(['temperatures', 'car', 'sunset']);
    expect(model.slept).toBeNull();
    expect(model.quiet).toBe(false);
  });
});
