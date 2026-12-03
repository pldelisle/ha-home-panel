// moonPhase and litPath: the phase of the moon from the mean lunation, at known dates, and the path of its lit part.
import {describe, expect, test} from 'vitest';
import {SYNODIC_DAYS, litPath, moonPhase} from '../../../../src/features/weather/moon.ts';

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
