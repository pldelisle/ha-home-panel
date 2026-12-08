// The Climate list's trends (trends.ts): the window over the five-minute means, and a reading now against the mean an hour before.
import {describe, expect, test} from 'vitest';
import {roomTrends, trendOf, trendWindow, TREND_MS} from '../../../../src/features/climate/trends.ts';

const AT = Date.UTC(2026, 11, 8, 3, 12, 30);
const row = (minutesBefore: number, mean: number | null) => ({
  start: AT - minutesBefore * 60_000,
  end: AT - minutesBefore * 60_000 + 300_000,
  mean,
});

describe('trendWindow', () => {
  test('starts an hour and a quarter before the last five-minute mark, and asks each sensor once', () => {
    const window = trendWindow(AT, [
      {key: 'living', temperature: 'sensor.living_t', humidity: 'sensor.living_h'},
      {key: 'office', temperature: 'sensor.office_t', humidity: 'sensor.living_h'},
      {key: 'bed', temperature: null, humidity: null},
    ]);
    expect(window.start.toISOString()).toBe('2026-12-08T01:55:00.000Z');
    expect(window.period).toBe('5minute');
    expect(window.types).toEqual(['mean']);
    expect(window.ids).toEqual(['sensor.living_t', 'sensor.living_h', 'sensor.office_t', null]);
  });
});

describe('trendOf', () => {
  const rows = [row(70, 20), row(61, 20.4), row(58, 20.5), row(5, 21)];

  test('compares with the mean nearest the hour before', () => {
    expect(trendOf(20.7, rows, AT, 0.3)).toBe('up');
    expect(trendOf(20.1, rows, AT, 0.3)).toBe('down');
    expect(trendOf(20.5, rows, AT, 0.3)).toBeNull();
  });

  test('a change of exactly the step counts', () => {
    expect(trendOf(20.7, [row(60, 20.4)], AT, 0.3)).toBe('up');
    expect(trendOf(20.1, [row(60, 20.4)], AT, 0.3)).toBe('down');
  });

  test('nothing without a reading now, rows, or a mean near enough the hour before', () => {
    expect(trendOf(null, rows, AT, 0.3)).toBeNull();
    expect(trendOf(21, undefined, AT, 0.3)).toBeNull();
    expect(trendOf(21, [], AT, 0.3)).toBeNull();
    expect(trendOf(25, [row(75, 20), row(45, 20)], AT, 0.3)).toBeNull();
    expect(trendOf(25, [row(60, null)], AT, 0.3)).toBeNull();
    expect(TREND_MS).toBe(3_600_000);
  });
});

describe('roomTrends', () => {
  test('each room its temperature and humidity trend, in the house’s unit; a room with no sensor has none', () => {
    const rows = {'sensor.t': [row(60, 20)], 'sensor.h': [row(60, 50)]};
    const trends = roomTrends(
      [
        {source: {key: 'living', temperature: 'sensor.t', humidity: 'sensor.h'}, temperature: 20.4, humidity: 47},
        {source: {key: 'bed', temperature: null, humidity: null}, temperature: 18, humidity: 40},
      ],
      rows,
      AT,
      '°F',
    );
    expect(trends.get('living')).toEqual({temperature: null, humidity: 'down'});
    expect(trends.get('bed')).toEqual({temperature: null, humidity: null});
    expect(
      roomTrends(
        [{source: {key: 'living', temperature: 'sensor.t', humidity: null}, temperature: 20.4, humidity: null}],
        rows,
        AT,
        '°C',
      ).get('living'),
    ).toEqual({
      temperature: 'up',
      humidity: null,
    });
  });
});
