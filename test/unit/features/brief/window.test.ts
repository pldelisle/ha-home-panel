// sleepWindow at a few wakes of the test house's Saturday (Toronto): the evening before at 22:00 by default, a later start, a start after midnight, and the request's hour.
import {describe, expect, test} from 'vitest';
import {HOUR_MS, MINUTE_MS} from '../../../../src/core/figures.ts';
import {sleepWindow} from '../../../../src/features/brief/window.ts';
import {at, store} from './support.ts';

const fmt = store.fmt;

describe('sleepWindow', () => {
  test('a wake at 6:10 covers from 22:00 the evening before, and asks from that hour', () => {
    const wake = at(6, 10);
    expect(sleepWindow(wake, 22, fmt)).toEqual({start: at(-2), end: wake, requestStart: new Date(at(-2))});
  });

  test('a start of 23:30 is the evening before at 23:30, and its request starts at 23:00', () => {
    const window = sleepWindow(at(6, 10), 23.5, fmt);
    expect(window.start).toBe(at(-1, 30));
    expect(window.requestStart.getTime()).toBe(at(-1));
    expect(window.requestStart.getTime() % HOUR_MS).toBe(0);
  });

  test('a start after midnight that the wake has passed is today’s; one still ahead is yesterday’s', () => {
    expect(sleepWindow(at(6, 10), 0.75, fmt).start).toBe(at(0, 45));
    expect(sleepWindow(at(6, 10), 6.5, fmt).start).toBe(at(6, 30) - 24 * HOUR_MS);
    expect(sleepWindow(at(6, 10), 6.5, fmt).start % MINUTE_MS).toBe(0);
  });
});
