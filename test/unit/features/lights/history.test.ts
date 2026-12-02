// litSeries, litStart and the two charts' options (spec 44, Dashboards 5): how much of a range the lights were on, bucket by bucket, and the options the history sheets draw.
import {describe, expect, test} from 'vitest';
import {DAY_MS, HOUR_MS} from '../../../../src/core/figures.ts';
import type {HistoryPoint} from '../../../../src/core/ha.ts';
import {
  LIT_BUCKET_MS,
  alChartOptions,
  litChartOptions,
  litSeries,
  litStart,
} from '../../../../src/features/lights/history.ts';
import {depsOf, fullHouse, NOW} from '../media/support.ts';

const point = (state: string, at: number): HistoryPoint => ({state, lastChanged: at, lastUpdated: at});
// ten past noon: the start of a day's history is the top of the hour a day before
const now = Date.UTC(2026, 10, 7, 17, 10);
const top = Math.floor(now / HOUR_MS) * HOUR_MS;

describe('litStart', () => {
  test('is the top of the hour, one range back, so the same window is one request', () => {
    expect(litStart('day', now).getTime()).toBe(top - DAY_MS);
    expect(litStart('week', now + 20 * 60_000).getTime()).toBe(top - 7 * DAY_MS);
    expect(litStart('year', now).getTime()).toBe(top - 365 * DAY_MS);
  });
});

describe('litSeries', () => {
  test('no reading for any light is no series, so a house that does not record them draws no line', () => {
    expect(litSeries({}, ['light.a'], 'day', now)).toEqual([]);
    expect(litSeries({'light.a': []}, ['light.a'], 'day', now)).toEqual([]);
    expect(litSeries({'light.a': [point('on', now - HOUR_MS)]}, [], 'day', now)).toEqual([]);
  });

  test('a day is a point for each half hour, at the middle of it, from the start to now', () => {
    const series = litSeries({'light.a': [point('off', top - DAY_MS)]}, ['light.a'], 'day', now);
    const start = top - DAY_MS;
    expect(series[0][0]).toBe(start + LIT_BUCKET_MS.day / 2);
    expect(series.length).toBe(Math.ceil((now - start) / LIT_BUCKET_MS.day));
    expect(series.every(([, share]) => share === 0)).toBe(true);
  });

  test('a light that was on for part of a bucket is that share of it, and on for all of one is 100', () => {
    const start = top - DAY_MS;
    // on from a quarter of an hour into the first hour to the end of the second hour
    const rows = [point('off', start), point('on', start + HOUR_MS / 4), point('off', start + 2 * HOUR_MS)];
    const series = litSeries({'light.a': rows}, ['light.a'], 'day', now);
    expect(series.slice(0, 5).map(([, share]) => share)).toEqual([50, 100, 100, 100, 0]);
  });

  test('the share of two lights is the mean, and a light with no reading does not count against it', () => {
    const start = top - DAY_MS;
    const history = {
      'light.a': [point('on', start - HOUR_MS)],
      'light.b': [point('off', start - HOUR_MS)],
      'light.c': [],
    };
    const series = litSeries(history, ['light.a', 'light.b', 'light.c'], 'day', now);
    expect(series[0][1]).toBe(50);
  });

  test('a light still on at the end is on up to now, and the bucket that has not ended is read over the time it has had', () => {
    const rows = [point('on', top)];
    const series = litSeries({'light.a': rows}, ['light.a'], 'day', now);
    expect(series.at(-1)![1]).toBe(100);
    expect(series.at(-2)![1]).toBe(0);
  });

  test('the readings are taken in time order whatever order they come in', () => {
    const start = top - DAY_MS;
    const rows = [point('off', start + HOUR_MS), point('on', start), point('off', start - HOUR_MS)];
    const series = litSeries({'light.a': rows}, ['light.a'], 'day', now);
    expect(series.slice(0, 3).map(([, share]) => share)).toEqual([100, 100, 0]);
  });

  test.each(['week', 'month', 'year'] as const)('a %s is cut into buckets of its own length', range => {
    const rows = [point('on', litStart(range, now).getTime())];
    const series = litSeries({'light.a': rows}, ['light.a'], range, now);
    expect(series[1][0] - series[0][0]).toBe(LIT_BUCKET_MS[range]);
    expect(series.every(([, share]) => share === 100)).toBe(true);
  });
});

describe('the charts’ options', () => {
  const {fmt, t} = depsOf(fullHouse, 'en');
  const tokens = {light: '#fa0', now: '#888'};

  test('the on-time is an area of percents, from nothing to everything, in the light’s colour', () => {
    const options = litChartOptions('Island', [[now, 50]], 'day', {fmt, tokens, now});
    expect(options.series).toEqual([{name: 'Island', data: [[now, 50]]}]);
    expect(options.colors).toEqual(['#fa0']);
    expect(options.yaxis).toMatchObject({min: 0, max: 100});
    const label = (options.yaxis as {labels: {formatter: (v: number | null) => string}}).labels.formatter;
    expect(label(75)).toBe('75 %');
    expect(label(null)).toBe('');
    // the tooltip says the bucket's time and its share, as the axis does
    const tip = options.tooltip as {
      x: {formatter: (v: number) => string};
      y: {formatter: (v: number | null) => string};
    };
    expect(tip.x.formatter(now)).toEqual(expect.any(String));
    expect(tip.x.formatter(now).length).toBeGreaterThan(0);
    expect(tip.y.formatter(75)).toBe(label(75));
    expect(tip.y.formatter(null)).toBe('');
  });

  test('the day’s colour temperature is in kelvin, over the local day, with a line at now', () => {
    const points = [
      {t: NOW - 12 * HOUR_MS, v: 2000},
      {t: NOW, v: 5500},
      {t: NOW + 12 * HOUR_MS, v: 2000},
    ];
    const options = alChartOptions(points, {minK: 2000, maxK: 5500}, {fmt, t, tokens, now: NOW});
    expect(options.series).toEqual([{name: 'Colour temperature', data: points.map(p => [p.t, p.v])}]);
    expect(options.xaxis).toMatchObject({min: points[0].t, max: points[0].t + DAY_MS});
    expect(options.yaxis).toMatchObject({min: 2000, max: 5500});
    const marks = (options.annotations as {xaxis: {x: number; label: {text: string}}[]}).xaxis;
    expect(marks.map(mark => [mark.x, mark.label.text])).toEqual([[NOW, 'Now']]);
    // the axis and the tooltip say kelvin, a missing reading nothing, and the tooltip's time is the clock's
    const kelvin = (options.yaxis as {labels: {formatter: (v: number | null) => string}}).labels.formatter;
    expect(kelvin(3812.4)).toBe('3,812 K');
    expect(kelvin(null)).toBe('');
    const tip = options.tooltip as {
      x: {formatter: (v: number) => string};
      y: {formatter: (v: number | null) => string};
    };
    expect(tip.x.formatter(NOW)).toBe(fmt.time(NOW));
    expect(tip.y.formatter(2000)).toBe('2,000 K');
  });

  test('with no reading the day starts now', () => {
    const options = alChartOptions([], {minK: 2000, maxK: 5500}, {fmt, t, tokens, now: NOW});
    expect(options.xaxis).toMatchObject({min: NOW, max: NOW + DAY_MS});
  });
});
