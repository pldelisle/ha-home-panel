// The time wheel's arithmetic: the columns of a 12-hour and a 24-hour clock, where a time sits on them, and the time at a set of rows.
import {describe, expect, test} from 'vitest';
import {clampRow, indexesOf, timeAt, wheelColumns} from '../../../src/ui/time-wheel-math.ts';

describe('the time wheel', () => {
  const twelve = wheelColumns(true, 5);
  const day = wheelColumns(false, 5);

  test('a 12-hour clock runs 12, 1, ..., 11; a 24-hour one 00 to 23; the minutes every five', () => {
    expect(twelve.hours.map(h => h.label)).toEqual(['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']);
    expect(day.hours).toHaveLength(24);
    expect(day.hours[13]).toEqual({label: '13', value: 13});
    expect(twelve.minutes.map(m => m.label)).toEqual([
      '00',
      '05',
      '10',
      '15',
      '20',
      '25',
      '30',
      '35',
      '40',
      '45',
      '50',
      '55',
    ]);
  });

  test('a time sits at its rows, and the rows give the time back', () => {
    for (const time of ['00:00', '08:05', '12:00', '13:55', '23:30']) {
      expect(timeAt(indexesOf(time, twelve, 5), twelve)).toBe(time);
      expect(timeAt(indexesOf(time, day, 5), day)).toBe(time);
    }
    expect(indexesOf('12:00', twelve, 5)).toEqual({hour: 0, minute: 0, period: 1});
    expect(indexesOf('00:30', twelve, 5)).toEqual({hour: 0, minute: 6, period: 0});
  });

  test('a minute between steps sits at the nearer one, and never moves the hour; a field with no time is 8:00', () => {
    expect(timeAt(indexesOf('08:03', day, 5), day)).toBe('08:05');
    expect(timeAt(indexesOf('08:58', day, 5), day)).toBe('08:55');
    expect(timeAt(indexesOf('', day, 5), day)).toBe('08:00');
  });

  test('a row stays inside its column', () => {
    expect(clampRow(-2, 12)).toBe(0);
    expect(clampRow(14, 12)).toBe(11);
    expect(clampRow(4, 12)).toBe(4);
  });
});
