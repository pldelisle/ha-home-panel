// briefDue at every edge of the morning, the device and the house; briefSubjects counts what the due check can know.
import {describe, expect, test} from 'vitest';
import {BRIEF_HOURS} from '../../../src/core/config.ts';
import {briefDue, briefSubjects, type BriefDueInputs} from '../../../src/shell/brief-due.ts';

const MORNING: BriefDueInputs = {
  enabled: true,
  compact: false,
  hour: 7.25,
  today: '2026-11-08',
  shownDay: null,
  subjects: 3,
};
const due = (over: Partial<BriefDueInputs>) => briefDue({...MORNING, ...over});

describe('briefDue', () => {
  test('a tablet, in the morning, never shown: due', () => {
    expect(due({})).toBe(true);
  });

  test('the morning is from 5:00 to noon: 4:59 and 12:00 are not in it, 5:00 and 11:59 are', () => {
    expect(BRIEF_HOURS).toEqual([5, 12]);
    expect(due({hour: 4 + 59 / 60})).toBe(false);
    expect(due({hour: 5})).toBe(true);
    expect(due({hour: 11 + 59 / 60})).toBe(true);
    expect(due({hour: 12})).toBe(false);
    expect(due({hour: 14})).toBe(false);
  });

  test('a phone, or the brief turned off, is never due', () => {
    expect(due({compact: true})).toBe(false);
    expect(due({enabled: false})).toBe(false);
  });

  test('once a day on this device: the same day is not due, the day after is', () => {
    expect(due({shownDay: '2026-11-08'})).toBe(false);
    expect(due({shownDay: '2026-11-07'})).toBe(true);
    expect(due({shownDay: '2026-11-08', today: '2026-11-09'})).toBe(true);
  });

  test('a house with one subject or none is not interrupted; two are enough', () => {
    expect(due({subjects: 0})).toBe(false);
    expect(due({subjects: 1})).toBe(false);
    expect(due({subjects: 2})).toBe(true);
  });
});

describe('briefSubjects', () => {
  test('counts the weather today, the temperatures and the car', () => {
    expect(briefSubjects({forecastToday: true, temperatures: true, car: true})).toBe(3);
    expect(briefSubjects({forecastToday: false, temperatures: true, car: false})).toBe(1);
    expect(briefSubjects({forecastToday: false, temperatures: false, car: false})).toBe(0);
  });
});
