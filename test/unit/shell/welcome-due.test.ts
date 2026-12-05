// When the welcome is the house's to see: an admin, on an install with no options, whose house has not been welcomed, once the options and the system data have been read.
import {describe, expect, test} from 'vitest';
import {welcomeDue, type WelcomeState} from '../../../src/shell/welcome-due.ts';

const fresh: WelcomeState = {
  admin: true,
  source: 'none',
  sourceKnown: true,
  welcomed: undefined,
  dataKnown: true,
};

describe('welcomeDue', () => {
  test('is due to the first admin of a fresh install', () => {
    expect(welcomeDue(fresh)).toBe(true);
  });

  test.each([
    ['someone who is not an admin', {admin: false}],
    ['a house with a YAML block', {source: 'yaml'}],
    ['a house with saved options', {source: 'saved'}],
    ['a house whose saved options could not be read', {sourceKnown: false}],
    ['a house already welcomed', {welcomed: '3.3.0'}],
    ['a house whose system data has not answered', {dataKnown: false}],
  ] as const)('is not due to %s', (_, patch) => {
    expect(welcomeDue({...fresh, ...patch})).toBe(false);
  });
});
