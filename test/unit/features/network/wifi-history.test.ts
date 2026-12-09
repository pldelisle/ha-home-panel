// A Wi-Fi network's history at the pure-function seam (ADR 0005, Network 16): literal statistics rows in, the device count's series, its low, mean and high, the words and the chart's options out.
// Options are plain data and their callbacks take `fmt` from the arguments, so a French reading is one more call.
import {describe, expect, test} from 'vitest';
import type {StatisticRow} from '../../../../src/core/ha.ts';
import {createFormatters} from '../../../../src/core/i18n/format.ts';
import {panelLocale} from '../../../../src/core/i18n/locale.ts';
import {createMessages} from '../../../../src/core/i18n/messages.ts';
import {
  DEFAULT_RANGE,
  historyText,
  rangeTabs,
  statisticsStart,
  tileHistory,
  wifiChartOptions,
  type WifiChartDeps,
} from '../../../../src/features/network/wifi-history.ts';
import {fakeHass} from '../../fake-hass.ts';

const HOUR = 36e5;
const row = (
  start: number,
  mean: number | null | undefined,
  min?: number | null,
  max?: number | null,
): StatisticRow => ({
  start,
  end: start + HOUR,
  mean,
  min,
  max,
});

describe('tileHistory', () => {
  test('draws the mean of each bucket at the middle of the bucket, a tenth at most', () => {
    const history = tileHistory([row(0, 3.26), row(HOUR, 4)], 'week');
    expect(history.points).toEqual([
      [HOUR / 2, 3.3],
      [HOUR * 1.5, 4],
    ]);
  });

  test('the middle of a bucket follows the range: 2.5 minutes, 30 minutes, 12 hours', () => {
    const rows = [row(0, 2)];
    expect(tileHistory(rows, 'day').points).toEqual([[15e4, 2]]);
    expect(tileHistory(rows, 'month').points).toEqual([[18e5, 2]]);
    expect(tileHistory(rows, 'year').points).toEqual([[432e5, 2]]);
  });

  test('a bucket with no mean is left out, whatever else it says', () => {
    const history = tileHistory([row(0, null, 1, 5), row(HOUR, undefined), row(2 * HOUR, 0)], 'week');
    expect(history.points).toEqual([[2.5 * HOUR, 0]]);
  });

  test('says the fewest, the average and the most: the lowest low and the highest high of the buckets, the mean of the means', () => {
    const history = tileHistory([row(0, 2, 1, 4), row(HOUR, 4, 3, 9), row(2 * HOUR, 3, 0, 5)], 'week');
    expect(history.stats).toEqual({low: 0, mean: 3, high: 9});
  });

  test('a bucket with no low or high stands for its mean in both', () => {
    expect(tileHistory([row(0, 2), row(HOUR, 6)], 'week').stats).toEqual({low: 2, mean: 4, high: 6});
  });

  test('has no figures and no points for no rows', () => {
    expect(tileHistory([], 'week')).toEqual({points: [], stats: null});
    expect(tileHistory([row(0, null)], 'day')).toEqual({points: [], stats: null});
  });
});

describe('statisticsStart', () => {
  const NOW = Date.parse('2026-11-09T12:37:00-05:00');
  const TOP = Date.parse('2026-11-09T12:00:00-05:00');
  test('is the top of the hour, a range back: the same for the whole hour, so the cache can answer a second opening', () => {
    expect(statisticsStart(NOW, 'day').getTime()).toBe(TOP - 864e5);
    expect(statisticsStart(NOW + 20 * 6e4, 'day').getTime()).toBe(TOP - 864e5);
    expect(statisticsStart(NOW, 'week').getTime()).toBe(TOP - 7 * 864e5);
    expect(statisticsStart(NOW, 'month').getTime()).toBe(TOP - 30 * 864e5);
    expect(statisticsStart(NOW, 'year').getTime()).toBe(TOP - 365 * 864e5);
  });
});

const NOW = Date.parse('2026-11-09T12:00:00-05:00');
const depsOf = (language: 'en' | 'fr'): WifiChartDeps => {
  const locale = panelLocale(fakeHass({locale: {language}}), {timeZone: 'America/Toronto', browserLocale: 'en'});
  return {
    fmt: createFormatters(locale),
    t: createMessages(locale).t,
    tokens: {line: '#line', muted: '#muted'},
    now: NOW,
  };
};

describe('the words', () => {
  test('the sheet starts at the day, and offers the four ranges in their order', () => {
    expect(DEFAULT_RANGE).toBe('day');
    expect(rangeTabs(depsOf('en').t).map(tab => [tab.range, tab.label])).toEqual([
      ['day', 'Day'],
      ['week', 'Week'],
      ['month', 'Month'],
      ['year', 'Year'],
    ]);
  });

  test.each([
    ['en', 'day', 'Devices on Family, last 24 hours'],
    ['en', 'year', 'Devices on Family, last 12 months'],
    ['fr', 'week', 'Appareils sur Family, 7 derniers jours'],
  ] as const)('the title in %s over the %s', (language, range, title) => {
    expect(historyText('Family', range, depsOf(language).t)).toBe(title);
  });
});

describe('wifiChartOptions', () => {
  const history = tileHistory([row(NOW - 2 * HOUR, 3), row(NOW - HOUR, 4.5)], 'week');
  type Options = ReturnType<typeof wifiChartOptions> & {
    yaxis: {labels: {formatter: (n: number) => string}; min: number};
    tooltip: {y: {formatter: (n: number) => string}; x: {formatter: (at: number) => string}};
    xaxis: {min: number; max: number};
  };
  const optionsOf = (language: 'en' | 'fr', range = 'week' as const) =>
    wifiChartOptions(history, range, depsOf(language)) as Options;

  test('is one area line in the line colour, named for the count, on the points', () => {
    const options = optionsOf('en');
    expect(options.series).toEqual([{name: 'Devices', type: 'area', data: history.points}]);
    expect(options.colors).toEqual(['#line']);
  });

  test('the axis starts at nothing and says whole devices', () => {
    const options = optionsOf('en');
    expect(options.yaxis.min).toBe(0);
    expect(options.yaxis.labels.formatter(3)).toBe('3');
  });

  test('the time axis ends at the end of the day after now and reaches the range back', () => {
    const {xaxis} = optionsOf('en');
    expect(xaxis.max - xaxis.min).toBe(7 * 864e5);
  });

  test('the tooltip says a whole count plainly and a mean with a tenth, in the language', () => {
    expect(optionsOf('en').tooltip.y.formatter(1)).toBe('1 device');
    expect(optionsOf('en').tooltip.y.formatter(4.5)).toBe('4.5 devices');
    expect(optionsOf('fr').tooltip.y.formatter(4.5)).toBe('4,5 appareils');
    expect(optionsOf('en').tooltip.x.formatter(NOW)).toMatch(/12/);
  });
});
