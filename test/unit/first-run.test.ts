// The first-run sheets' order and the quiet screen (spec 42): Welcome, What's new, Tour; none over another sheet, a popup, a dialog, edit mode or the idle screen; one a visit.
import {describe, expect, test} from 'vitest';
import {FIRST_RUN_ORDER, firstRunDue, quietScreen, type Quiet} from '../../src/shell/first-run.ts';

const QUIET: Quiet = {sheet: false, popup: false, dialog: false, editing: false, idle: false};

describe('quietScreen', () => {
  test('nothing else has the screen', () => {
    expect(quietScreen(QUIET)).toBe(true);
  });

  test.each(['sheet', 'popup', 'dialog', 'editing', 'idle'] as const)('%s takes the quiet away', key => {
    expect(quietScreen({...QUIET, [key]: true})).toBe(false);
  });
});

describe('firstRunDue', () => {
  test('the order is Welcome, What’s new, Tour', () => {
    expect(FIRST_RUN_ORDER).toEqual(['welcome', 'whats-new', 'tour']);
  });

  test('the first due sheet, in that order', () => {
    expect(firstRunDue({'whats-new': true, tour: true}, true, false)).toBe('whats-new');
    expect(firstRunDue({welcome: true, 'whats-new': true, tour: true}, true, false)).toBe('welcome');
    expect(firstRunDue({tour: true}, true, false)).toBe('tour');
  });

  test('nothing when none is due', () => {
    expect(firstRunDue({}, true, false)).toBeNull();
    expect(firstRunDue({welcome: false, 'whats-new': false, tour: false}, true, false)).toBeNull();
  });

  test('nothing while the screen is not quiet, and nothing after one has shown this visit', () => {
    expect(firstRunDue({'whats-new': true}, false, false)).toBeNull();
    expect(firstRunDue({'whats-new': true, tour: true}, true, true)).toBeNull();
  });
});
