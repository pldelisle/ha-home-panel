// Climate's anomaly notes at the pure-function seam (spec 37, ADR 0059): literal daily means in, each room's note or nothing out, keyed by the room.
import {describe, expect, test} from 'vitest';
import type {StatisticRow} from '../../../../src/core/ha.ts';
import {roomNotes, TEMPERATURE_LIMITS} from '../../../../src/features/climate/notes.ts';

const DAY = 864e5;
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
const keys = {yesterday: '2026-11-20'};
/** The midnight (UTC) of the day `daysBefore` days before 2026-11-21, today. */
const dayOf = (daysBefore: number) => Date.UTC(2026, 10, 21) - daysBefore * DAY;
/** Thirty-one days of a room's daily means: thirty around 20° (19.8, 20, 20.2 in turn: a median of 20 and a MAD of 0.2), then yesterday's. */
const month = (yesterday: number | null, days = 30): StatisticRow[] =>
  Array.from({length: days + 1}, (_, i) => {
    const start = dayOf(days + 1 - i);
    return {start, end: start + DAY, mean: i === days ? yesterday : [19.8, 20, 20.2][i % 3]};
  });
const config = (...rooms: {k: string; temp: string | null}[]) => ({rooms}) as never;
const den = config({k: 'den', temp: 'sensor.den_t'});

describe('roomNotes', () => {
  test('the limits: 1.5° at least, no share of the typical day, a MAD never under 0.2°', () => {
    expect(TEMPERATURE_LIMITS).toEqual({floor: 1.5, share: 0, madFloor: 0.2});
  });

  test('colder and warmer than usual, keyed by the room', () => {
    expect(roomNotes({'sensor.den_t': month(18.2)}, den, keys, isoDay).get('den')?.difference).toBeCloseTo(-1.8, 9);
    const warmer = roomNotes({'sensor.den_t': month(21.6)}, den, keys, isoDay).get('den');
    expect(warmer?.difference).toBeCloseTo(1.6, 9);
    // 0.6745 × 1.6 / 0.2
    expect(warmer?.score).toBeCloseTo(5.396, 3);
  });

  test('1.4° is no note, however far it is in the room’s own spread', () => {
    expect(roomNotes({'sensor.den_t': month(18.6)}, den, keys, isoDay).size).toBe(0);
  });

  test('thirteen reference days are too few; fourteen are enough', () => {
    expect(roomNotes({'sensor.den_t': month(18, 13)}, den, keys, isoDay).size).toBe(0);
    expect(roomNotes({'sensor.den_t': month(18, 14)}, den, keys, isoDay).size).toBe(1);
  });

  test('a room with no temperature sensor, or no mean yesterday, has none; the others keep theirs', () => {
    const rooms = config({k: 'den', temp: 'sensor.den_t'}, {k: 'attic', temp: null}, {k: 'cellar', temp: 'sensor.c'});
    const notes = roomNotes({'sensor.den_t': month(17), 'sensor.c': month(null)}, rooms, keys, isoDay);
    expect([...notes.keys()]).toEqual(['den']);
  });

  test('a Hilo challenge yesterday is no note, and a challenge day is no reference day', () => {
    const stats = {'sensor.den_t': month(18)};
    expect(roomNotes(stats, den, keys, isoDay, new Set(['2026-11-20'])).size).toBe(0);
    // seventeen of the thirty reference days were challenges: thirteen are left, too few
    const challenge = new Set(
      month(18)
        .slice(0, 17)
        .map(row => isoDay(row.start)),
    );
    expect(roomNotes(stats, den, keys, isoDay, challenge).size).toBe(0);
    challenge.delete(isoDay(month(18)[0].start));
    expect(roomNotes(stats, den, keys, isoDay, challenge).size).toBe(1);
  });
});
