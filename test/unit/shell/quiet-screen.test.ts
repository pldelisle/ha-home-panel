// The quiet screen check: a sheet, a dialog, edit mode, a popup or the idle screen each make the screen not quiet.
import {describe, expect, test} from 'vitest';
import {isQuietScreen, type ScreenActivity} from '../../../src/shell/quiet-screen.ts';

const calm: ScreenActivity = {sheet: false, dialog: false, editing: false, idle: false, popup: false};

describe('isQuietScreen', () => {
  test('a screen with nothing open is quiet', () => {
    expect(isQuietScreen(calm)).toBe(true);
  });

  test.each(['sheet', 'dialog', 'editing', 'idle', 'popup'] as const)('a screen with %s is not quiet', what => {
    expect(isQuietScreen({...calm, [what]: true})).toBe(false);
  });
});
