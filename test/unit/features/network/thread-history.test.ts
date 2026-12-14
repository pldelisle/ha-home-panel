// A Thread link's last 24 hours (spec 56): the rows of its two signal sensors in, two series and the chart's options out, at the pure-function seam (ADR 0005); options are plain data and their callbacks take `fmt` from the arguments.
import {describe, expect, test} from 'vitest';
import type {StatisticRow} from '../../../../src/core/ha.ts';
import {RANGES, bucketMiddle} from '../../../../src/ui/ranges.ts';
import {
  THREAD_RANGE,
  hasHistory,
  signalAxis,
  threadChartOptions,
  threadHistory,
} from '../../../../src/features/network/thread/history.ts';
import {depsOf, NOW} from '../media/support.ts';
import {fakeHass} from '../../fake-hass.ts';
import * as threadHouse from '../../../houses/thread.mjs';

const row = (start: number, mean: number | null): StatisticRow => ({
  start,
  end: start + 3e5,
  mean,
  min: null,
  max: null,
  change: null,
  sum: null,
});
const hass = fakeHass.fromHouse(threadHouse);
const {fmt} = depsOf(hass, 'en');
const tokens = {
  heard: 'var(--l-thread)',
  heardBy: 'var(--l-wifi)',
  warn: 'var(--warn)',
  crit: 'var(--crit)',
  muted: 'var(--fg2)',
};

describe('the history', () => {
  test('is a point at the middle of each bucket that has a mean, rounded to the dBm; a bucket with none is a gap', () => {
    const shift = bucketMiddle(THREAD_RANGE);
    const history = threadHistory([row(1000, -70.4), row(2000, null), row(3000, -71.6)], [row(1000, -80)]);
    expect(history.heard).toEqual([
      [1000 + shift, -70],
      [3000 + shift, -72],
    ]);
    expect(history.heardBy).toEqual([[1000 + shift, -80]]);
  });

  test('is drawn only when both directions have a point', () => {
    expect(hasHistory(threadHistory([row(1, -70)], [row(1, -71)]))).toBe(true);
    expect(hasHistory(threadHistory([row(1, -70)], []))).toBe(false);
    expect(hasHistory(threadHistory([], [row(1, -71)]))).toBe(false);
    expect(hasHistory(threadHistory([row(1, null)], [row(1, -71)]))).toBe(false);
  });
});

describe('the axis', () => {
  test('always shows both edges of the bands, in steps of five', () => {
    expect(signalAxis(threadHistory([row(1, -70)], [row(1, -72)]))).toEqual({min: -100, max: -60});
  });

  test('reaches beyond a reading that is outside them', () => {
    expect(signalAxis(threadHistory([row(1, -101)], [row(1, -50)]))).toEqual({min: -105, max: -45});
  });
});

describe('the chart', () => {
  const history = threadHistory([row(1000, -70), row(2000, -74)], [row(1000, -80), row(2000, -84)]);
  const options = threadChartOptions(history, {
    fmt,
    tokens,
    names: {heard: 'Sensor', heardBy: 'Lamp'},
    unit: 'dBm',
    now: NOW,
  });

  test('is two lines, the second dashed so that colour is never alone, in the two tokens it is given', () => {
    expect(options.series.map(series => [series.name, series.data.length])).toEqual([
      ['Sensor', 2],
      ['Lamp', 2],
    ]);
    expect(options.colors).toEqual(['var(--l-thread)', 'var(--l-wifi)']);
    expect(options.stroke.dashArray).toEqual([0, 5]);
  });

  test('shades the fair band between -85 and -75 and the weak one under it', () => {
    expect(options.annotations.yaxis).toEqual([
      expect.objectContaining({y: -85, y2: -75, fillColor: 'var(--warn)'}),
      expect.objectContaining({y: -100, y2: -85, fillColor: 'var(--crit)'}),
    ]);
  });

  test('says its numbers through fmt, with the unit', () => {
    expect(options.yaxis.title.text).toBe('dBm');
    expect(options.yaxis.labels.formatter(-75)).toBe(fmt.integer(-75));
    expect(options.tooltip.y.formatter(-75)).toBe(`${fmt.integer(-75)} dBm`);
    expect(options.xaxis).toBeDefined();
    expect(RANGES[THREAD_RANGE].days).toBe(1);
  });
});
