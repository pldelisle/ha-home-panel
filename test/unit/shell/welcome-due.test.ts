// When the welcome sheet is due: an admin, on an install with no options, whose house has not been welcomed, at a quiet moment, once a visit.
import {describe, expect, test} from 'vitest';
import {welcomeDue, type WelcomeState} from '../../../src/shell/welcome-due.ts';

const fresh: WelcomeState = {
  admin: true,
  source: 'none',
  sourceKnown: true,
  welcomed: undefined,
  dataKnown: true,
  quiet: true,
  offered: false,
};

describe('welcomeDue', () => {
  test('is due to the first admin of a fresh install at a quiet moment', () => {
    expect(welcomeDue(fresh)).toBe(true);
  });

  test.each([
    ['someone who is not an admin', {admin: false}],
    ['a house with a YAML block', {source: 'yaml'}],
    ['a house with saved options', {source: 'saved'}],
    ['a house whose saved options could not be read', {sourceKnown: false}],
    ['a house already welcomed', {welcomed: '3.3.0'}],
    ['a house whose system data has not answered', {dataKnown: false}],
    ['a screen that is not quiet', {quiet: false}],
    ['a visit that was already offered it', {offered: true}],
  ] as const)('is not due to %s', (_, patch) => {
    expect(welcomeDue({...fresh, ...patch})).toBe(false);
  });
});
