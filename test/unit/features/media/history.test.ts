// The history a Media sheet leads with (src/features/media/history.ts): a player's states as the steps of when it played, how long, and the options of the chart that draws them.
import {describe, expect, test} from 'vitest';
import type {HistoryPoint} from '../../../../src/core/ha.ts';
import {
  ACTIVITY_RANGES,
  activityOf,
  activityOptions,
  speakerActive,
  tvActive,
  windowStart,
} from '../../../../src/features/media/history.ts';
import {depsOf, fullHouse, NOW} from './support.ts';

const HOUR = 36e5;
const at = (hoursAgo: number, state: string): HistoryPoint => ({
  state,
  lastUpdated: NOW - hoursAgo * HOUR,
  lastChanged: NOW - hoursAgo * HOUR,
});
const START = NOW - 24 * HOUR;

describe('activityOf', () => {
  test('a speaker that played twice: a step up and down for each, and the last step ends at now', () => {
    const rows = [at(30, 'idle'), at(10, 'playing'), at(8, 'paused'), at(3, 'playing')];
    const {steps, activeMs, sessions} = activityOf(rows, speakerActive, START, NOW);
    expect(steps).toEqual([
      [START, 0],
      [NOW - 10 * HOUR, 1],
      [NOW - 8 * HOUR, 0],
      [NOW - 3 * HOUR, 1],
      [NOW, 1],
    ]);
    expect(activeMs).toBe(5 * HOUR);
    expect(sessions).toBe(2);
  });

  test('the state sent at the start of the window begins at the start, and a state that repeats the one before makes no step', () => {
    const {steps} = activityOf([at(40, 'playing'), at(5, 'playing'), at(2, 'paused')], speakerActive, START, NOW);
    expect(steps).toEqual([
      [START, 1],
      [NOW - 2 * HOUR, 0],
      [NOW, 0],
    ]);
  });

  test('a player with no recorded state has no step, and nothing came after now', () => {
    expect(activityOf([], speakerActive, START, NOW)).toEqual({steps: [], activeMs: 0, sessions: 0});
    expect(activityOf([at(-1, 'playing')], speakerActive, START, NOW).steps).toEqual([]);
  });

  test('rows out of order are read in time order', () => {
    const {steps} = activityOf([at(2, 'playing'), at(6, 'idle')], speakerActive, START, NOW);
    expect(steps.map(([, value]) => value)).toEqual([0, 1, 1]);
  });

  test('the television is active while it is on, and a speaker while it plays', () => {
    expect(['on', 'off', 'unavailable', 'standby'].map(tvActive)).toEqual([true, false, false, false]);
    expect(['playing', 'paused', 'idle', 'off'].map(speakerActive)).toEqual([true, false, false, false]);
  });
});

describe('windowStart', () => {
  test('is the range back from now, on the hour, so asking again within the hour is a cache hit', () => {
    const start = windowStart('day', NOW + 17 * 60_000);
    expect(start % HOUR).toBe(0);
    expect(NOW + 17 * 60_000 - start).toBeGreaterThanOrEqual(24 * HOUR);
    expect(NOW + 17 * 60_000 - start).toBeLessThan(25 * HOUR);
    expect(windowStart('week', NOW)).toBeLessThan(windowStart('day', NOW));
  });

  test('the sheet offers a day, a week and a month, and no year', () => {
    expect(ACTIVITY_RANGES).toEqual(['day', 'week', 'month']);
  });
});

describe('activityOptions', () => {
  const {fmt} = depsOf(fullHouse, 'en');
  const options = (range: 'day' | 'week' = 'day') =>
    activityOptions(
      {
        steps: [
          [START, 0],
          [NOW, 0],
        ],
        activeMs: 0,
        sessions: 0,
      },
      range,
      {fmt, name: 'Playing', off: 'Not playing', color: '#fa0', now: NOW},
    ) as {
      series: {name: string; data: unknown[]}[];
      stroke: {curve: string};
      yaxis: {min: number; max: number; labels: {formatter(v: number): string}};
      tooltip: {y: {formatter(v: number | null): string}};
      xaxis: {type: string; min: number; max: number};
    };

  test('a step area of the steps, on a time axis of the range ending after now, from nothing to one', () => {
    const o = options();
    expect(o.series).toEqual([
      {
        name: 'Playing',
        data: [
          [START, 0],
          [NOW, 0],
        ],
      },
    ]);
    expect(o.stroke.curve).toBe('stepline');
    expect([o.yaxis.min, o.yaxis.max]).toEqual([0, 1]);
    expect(o.xaxis.type).toBe('datetime');
    expect(o.xaxis.max).toBeGreaterThanOrEqual(NOW);
    expect(o.xaxis.max - o.xaxis.min).toBe(24 * HOUR);
    expect(options('week').xaxis.max - options('week').xaxis.min).toBe(7 * 24 * HOUR);
  });

  test('the axis and the tooltip say the two levels in words', () => {
    const o = options();
    expect([1, 0].map(level => o.yaxis.labels.formatter(level))).toEqual(['Playing', 'Not playing']);
    expect(o.tooltip.y.formatter(1)).toBe('Playing');
    expect(o.tooltip.y.formatter(null)).toBe('');
  });
});
