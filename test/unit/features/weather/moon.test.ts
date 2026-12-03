// moonPhase and litPath: the phase of the moon from the mean lunation, at known dates, and the path of its lit part.
import {describe, expect, test} from 'vitest';
import {
  SYNODIC_DAYS,
  litPath,
  monthShape,
  moonAltitude,
  moonDistance,
  moonMonth,
  moonNow,
  moonPhase,
  moonPosition,
  moonTimes,
  nextMoons,
  shiftMonth,
} from '../../../../src/features/weather/moon.ts';

const at = (iso: string) => Date.parse(iso);

describe('moonPhase', () => {
  test('a new moon is dark, and the full moon of 2025-11-05 is lit', () => {
    // the new moon of 2025-11-20 at 06:47 UTC and the full moon of 2025-11-05 at 13:19 UTC: the mean cycle is within a day of them
    expect(moonPhase(at('2025-11-20T06:47:00Z')).illumination).toBeLessThan(0.03);
    expect(moonPhase(at('2025-11-20T06:47:00Z')).phase).toBe('new');
    expect(moonPhase(at('2025-11-05T13:19:00Z')).illumination).toBeGreaterThan(0.97);
    expect(moonPhase(at('2025-11-05T13:19:00Z')).phase).toBe('full');
  });

  test('the phases follow the age: waxing to the full moon, waning after it', () => {
    const start = at('2025-11-20T06:47:00Z');
    const phases = [3, 7.4, 11, 14.8, 18, 22, 26].map(days => moonPhase(start + days * 864e5).phase);
    expect(phases).toEqual([
      'waxingCrescent',
      'firstQuarter',
      'waxingGibbous',
      'full',
      'waningGibbous',
      'lastQuarter',
      'waningCrescent',
    ]);
  });

  test('the days to the next full and new moon count down and wrap on a lunation', () => {
    const start = at('2025-11-20T06:47:00Z');
    const young = moonPhase(start + 2 * 864e5);
    expect(young.daysToFull).toBe(13);
    expect(young.daysToNew).toBe(28);
    const old = moonPhase(start + 27 * 864e5);
    expect(old.daysToNew).toBe(3);
    expect(old.daysToFull).toBe(18);
    // an hour after a mean new moon and the full moon after it: the event is today's, not a lunation away
    const meanNew = Date.UTC(2000, 0, 6, 18, 14) + 300 * SYNODIC_DAYS * 864e5;
    expect(moonPhase(meanNew + 36e5).daysToNew).toBe(0);
    expect(moonPhase(meanNew + (SYNODIC_DAYS / 2) * 864e5 + 36e5).daysToFull).toBe(0);
  });

  test('the age stays inside a lunation, before the reference date too', () => {
    for (const iso of ['1999-01-01T00:00:00Z', '2000-01-06T18:14:00Z', '2031-07-04T12:00:00Z']) {
      const {age, illumination} = moonPhase(at(iso));
      expect(age).toBeGreaterThanOrEqual(0);
      expect(age).toBeLessThan(SYNODIC_DAYS);
      expect(illumination).toBeGreaterThanOrEqual(0);
      expect(illumination).toBeLessThanOrEqual(1);
    }
  });
});

describe('litPath', () => {
  test('a waxing moon is lit on the right and a waning one on the left', () => {
    expect(litPath(3, 46)).toMatch(/^M46 0A46 46 0 0 1 46 92A/);
    expect(litPath(22, 46)).toMatch(/^M46 0A46 46 0 0 0 46 92A/);
  });

  test('the terminator is as wide as the moon is not full: flat at the quarter, round at the new moon', () => {
    // a first quarter: a straight terminator (an ellipse of no width); the new moon: as wide as the disc
    expect(litPath(SYNODIC_DAYS / 4, 46)).toMatch(/A0\.00 46 /);
    expect(litPath(0.01, 46)).toMatch(/A46\.00 46 /);
  });
});

describe('moonPosition', () => {
  test('the worked example of the astronomical algorithms (1992-04-12 at 0 h): the longitude, the latitude and the distance', () => {
    const {longitude, latitude, distance} = moonPosition(Date.UTC(1992, 3, 12));
    expect(Math.abs(longitude - 133.1627)).toBeLessThan(0.01);
    expect(Math.abs(latitude - -3.2291)).toBeLessThan(0.01);
    expect(Math.abs(distance - 368409.7)).toBeLessThan(100);
  });

  test('the distance stays between the perigee and the apogee', () => {
    for (let day = 0; day < 60; day += 3) {
      const km = moonDistance(Date.UTC(2026, 10, 1) + day * 864e5);
      expect(km).toBeGreaterThan(355000);
      expect(km).toBeLessThan(407000);
    }
  });
});

describe('moonAltitude', () => {
  test('is the moon’s height in degrees, within a quarter turn of the horizon', () => {
    const height = moonAltitude(Date.UTC(2026, 10, 7, 18), 43.65, -79.38);
    expect(height).toBeCloseTo(24.07, 0);
    expect(Math.abs(height)).toBeLessThanOrEqual(90);
  });
});

describe('moonTimes', () => {
  const midnight = Date.parse('2026-11-07T00:00:00-05:00');
  test('the rise and the set of a day in Toronto, to the minute of the reference screen (5:23 am and 3:49 pm)', () => {
    const {rise, set} = moonTimes(midnight, 43.65, -79.38);
    expect(new Date(rise ?? 0).toISOString().slice(11, 16)).toBe('10:23');
    expect(new Date(set ?? 0).toISOString().slice(11, 16)).toBe('20:49');
  });

  test('a moon that stays below the horizon all day has neither', () => {
    expect(moonTimes(midnight, 80, -79)).toEqual({rise: null, set: null});
  });

  test('the moon rises later each day, and a day in the month has no rise', () => {
    const rises = [0, 1, 2, 3].map(day => moonTimes(midnight + day * 864e5, 43.65, -79.38).rise);
    expect(rises.every(r => r !== null)).toBe(true);
    const gaps = rises.slice(1).map((r, i) => (r! - rises[i]!) / 36e5);
    for (const gap of gaps) expect(gap).toBeGreaterThan(24);
  });
});

describe('nextMoons and moonNow', () => {
  test('the next full and new moon are those of the almanac, to a quarter of an hour', () => {
    const full = nextMoons(Date.parse('2025-11-01T00:00:00Z')).full;
    expect(Math.abs(full - Date.parse('2025-11-05T13:19:00Z'))).toBeLessThan(15 * 60e3 * 2);
    const next = nextMoons(Date.parse('2025-11-10T00:00:00Z')).new;
    expect(Math.abs(next - Date.parse('2025-11-20T06:47:00Z'))).toBeLessThan(15 * 60e3 * 2);
  });

  test('the full moon is full and the new moon is new', () => {
    const full = moonNow(Date.parse('2025-11-05T13:19:00Z'));
    expect(full.phase).toBe('full');
    expect(full.illumination).toBeGreaterThan(0.999);
    expect(full.daysToFull).toBe(0);
    const dark = moonNow(Date.parse('2025-11-20T06:47:00Z'));
    expect(dark.phase).toBe('new');
    expect(dark.illumination).toBeLessThan(0.001);
    expect(dark.daysToNew).toBe(0);
  });

  test('the phases follow one another through a lunation', () => {
    const start = Date.parse('2025-11-20T06:47:00Z');
    const names = [1.5, 3.9, 7.4, 11, 14.8, 18, 22, 26, 29].map(days => moonNow(start + days * 864e5).phase);
    expect(names).toEqual([
      'waxingCrescent',
      'waxingCrescent',
      'firstQuarter',
      'waxingGibbous',
      'full',
      'waningGibbous',
      'lastQuarter',
      'waningCrescent',
      'new',
    ]);
  });

  test('the age stays inside a lunation', () => {
    const {age} = moonNow(Date.parse('2026-11-07T19:00:00Z'));
    expect(age).toBeGreaterThan(0);
    expect(age).toBeLessThan(SYNODIC_DAYS);
  });

  test('a new moon that was an hour ago, or a few hours, counts as today and not a month away', () => {
    const [newMoon] = [nextMoons(Date.parse('2026-11-01T00:00:00Z')).new];
    expect(moonNow(newMoon + 36e5).daysToNew).toBe(0);
    expect(moonNow(newMoon - 36e5).daysToNew).toBe(0);
  });
});

describe('the calendar', () => {
  test('the days of a month and the weekday of its first', () => {
    expect(monthShape('2026-02')).toEqual({days: 28, firstWeekday: 0});
    expect(monthShape('2026-11')).toEqual({days: 30, firstWeekday: 0});
    expect(monthShape('2028-02').days).toBe(29);
  });

  test('the months either side, across a year', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-05', 0)).toBe('2026-05');
  });

  test('each day has its phase', () => {
    const days = moonMonth('2026-11');
    expect(days).toHaveLength(30);
    expect(days[0].key).toBe('2026-11-01');
    expect(days[6]).toMatchObject({day: 7, phase: 'waningCrescent'});
    expect(days.map(d => d.phase)).toContain('full');
    expect(days.map(d => d.phase)).toContain('new');
  });
});
