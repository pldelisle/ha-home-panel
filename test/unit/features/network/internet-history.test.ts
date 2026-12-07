// The Internet detail's history at the pure-function seam (spec 27, Network 15; ADR 0005): literal rows in, the sources, the series, the chart words, the options and the sparkline out. Options are plain data, and their callbacks take `fmt` from the arguments.
import {describe, expect, test} from 'vitest';
import {DEFAULT_ENTITIES} from '../../../../src/core/entities.ts';
import {DASH} from '../../../../src/core/figures.ts';
import type {HistoryPoint, StatisticRow} from '../../../../src/core/ha.ts';
import {
  chartText,
  hasSources,
  internetSeries,
  internetSources,
  internetSparkline,
  internetTokensFrom,
  rangeTabs,
  responseOnly,
  responseOptions,
  speedOptions,
  statisticsStart,
  testPoints,
  testsOptions,
  type InternetChartDeps,
  type InternetSources,
} from '../../../../src/features/network/internet-history.ts';
import type {HealthInputs} from '../../../../src/providers/home-health.ts';
import type {UnifiInputs} from '../../../../src/providers/unifi-network.ts';
import {depsOf, fullHouse} from '../media/support.ts';

const deps = (language: 'en' | 'fr') => {
  const {t, fmt} = depsOf(fullHouse, language);
  return {t, fmt};
};
const row = (start: number, mean: number | null | undefined): StatisticRow => ({start, end: start + 1, mean});
const point = (state: string, lastChanged: number): HistoryPoint => ({state, lastChanged, lastUpdated: lastChanged});

const DEFAULTS = DEFAULT_ENTITIES;
const config = {entities: DEFAULTS};
const internet = (over: Partial<NonNullable<HealthInputs['internet']>> = {}): HealthInputs => ({
  scopes: {},
  issues: [],
  issueCount: 0,
  dns: null,
  wifi: null,
  vpnUsers: null,
  dhcp: null,
  internet: {
    web: {v4: true, v6: true},
    rtt: [
      {target: 'cloudflare', ms: 12},
      {target: 'google', ms: 14},
    ],
    bps: {down: 1, up: 1},
    lines: [],
    speedtest: null,
    plan: {downMbps: 1000, upMbps: 100},
    dropsMonth: null,
    since: {web: null, lines: null},
    ...over,
  },
});
const unifi = (latency: UnifiInputs['latency']): UnifiInputs => ({
  devices: [],
  wlans: [],
  latency,
  clients: {connected: 0, total: 0},
  wired: [],
  updates: [],
});
const all = () => true;

describe('internetSources', () => {
  test('the bridge’s two web targets, its speeds and its speed tests, where the package puts them, with the plan', () => {
    expect(internetSources({unifi: null, health: internet()}, config, all)).toEqual({
      response: ['sensor.network_rtt_cloudflare', 'sensor.network_rtt_google'],
      down: 'sensor.network_download',
      up: 'sensor.network_upload',
      testDown: 'sensor.network_speedtest_download',
      testUp: 'sensor.network_speedtest_upload',
      plan: {downMbps: 1000, upMbps: 100},
    });
  });

  test('a target the house lacks is left out, and so is a sensor it lacks', () => {
    const health = internet({rtt: [{target: 'google', ms: null}], plan: null});
    const sources = internetSources({unifi: null, health}, config, id => !id.includes('speedtest'));
    expect(sources.response).toEqual(['sensor.network_rtt_google']);
    expect([sources.down, sources.testDown, sources.testUp, sources.plan]).toEqual([
      'sensor.network_download',
      null,
      null,
      null,
    ]);
  });

  test('the config’s `entities` rename the sensors', () => {
    const renamed = {entities: {...DEFAULTS, networkDownload: 'sensor.line_in'}};
    expect(internetSources({unifi: null, health: internet()}, renamed, all).down).toBe('sensor.line_in');
  });

  test('without the bridge’s response time, the integration’s latency on the line in use, else the main line, else any', () => {
    const latency = unifi([
      {line: 'primary', target: 'cloudflare', id: 'sensor.main_cf', ms: 9},
      {line: 'backup', target: 'cloudflare', id: 'sensor.backup_cf', ms: 40},
    ]);
    const lines = (up: boolean[]) =>
      internet({
        rtt: [],
        lines: [
          {group: 'WAN', up: up[0], priority: 1},
          {group: 'WAN2', up: up[1], priority: 2},
        ],
      });
    expect(internetSources({unifi: latency, health: lines([false, true])}, config, all).response).toEqual([
      'sensor.backup_cf',
    ]);
    expect(internetSources({unifi: latency, health: lines([true, false])}, config, all).response).toEqual([
      'sensor.main_cf',
    ]);
    expect(internetSources({unifi: latency, health: null}, config, all).response).toEqual(['sensor.main_cf']);
    const backupOnly = unifi([{line: 'backup', target: 'google', id: 'sensor.backup_g', ms: 40}]);
    expect(internetSources({unifi: backupOnly, health: null}, config, all).response).toEqual(['sensor.backup_g']);
  });

  test('a house with neither has nothing to chart', () => {
    const sources = internetSources({unifi: null, health: null}, config, () => false);
    expect(sources).toEqual({response: [], down: null, up: null, testDown: null, testUp: null, plan: null});
    expect(hasSources(sources)).toBe(false);
  });

  test('hasSources is true for any one sensor, and responseOnly keeps the response time alone', () => {
    const base: InternetSources = {response: [], down: null, up: null, testDown: null, testUp: null, plan: null};
    expect(hasSources({...base, response: ['sensor.a']})).toBe(true);
    for (const key of ['down', 'up', 'testDown', 'testUp'] as const)
      expect(hasSources({...base, [key]: 'sensor.a'})).toBe(true);
    const full = internetSources({unifi: null, health: internet()}, config, all);
    expect(responseOnly(full)).toEqual({...base, response: full.response});
  });
});

describe('statisticsStart', () => {
  test('is the top of the hour a range back, so a second request within the hour is the cache’s hit', () => {
    const at = Date.parse('2026-11-09T09:45:12Z');
    const top = Date.parse('2026-11-09T09:00:00Z');
    expect(statisticsStart(at, 'day').getTime()).toBe(top - 864e5);
    expect(statisticsStart(at + 10 * 6e4, 'day').getTime()).toBe(top - 864e5);
    expect(statisticsStart(at, 'year').getTime()).toBe(top - 365 * 864e5);
  });
});

describe('testPoints', () => {
  test('are the changes of the sensor to a number within the window, at the moment they happened', () => {
    expect(testPoints([point('600', 50), point('612.5', 200), point('580', 300)], 100)).toEqual([
      [200, 612.5],
      [300, 580],
    ]);
  });

  test('the state in force when the window opens is no test of it, even when it is not the first point', () => {
    expect(testPoints([point('600', 100), point('620', 200)], 100)).toEqual([[200, 620]]);
  });

  test('the same number after the sensor was unavailable is no new test, and a state that is no number is skipped', () => {
    const points = [point('612', 150), point('unavailable', 200), point('612', 210), point('', 220), point('640', 230)];
    expect(testPoints(points, 100)).toEqual([
      [150, 612],
      [230, 640],
    ]);
  });

  test('puts the points in time order', () => {
    expect(testPoints([point('2', 300), point('1', 200)], 0)).toEqual([
      [200, 1],
      [300, 2],
    ]);
  });
});

describe('internetSeries', () => {
  const sources = internetSources({unifi: null, health: internet()}, config, all);
  const stats = {
    'sensor.network_rtt_cloudflare': [row(1_000_000, 12.34), row(1_300_000, null), row(1_600_000, 9)],
    'sensor.network_rtt_google': [row(1_000_000, 11.04), row(1_300_000, 30), row(1_600_000, undefined)],
    'sensor.network_download': [row(1_000_000, 38_000_000.4), row(1_300_000, null)],
    'sensor.network_upload': [row(1_000_000, 4_000_000)],
  };
  const states = {
    'sensor.network_speedtest_download': [point('612', 1_000_050), point('640', 1_500_000)],
    'sensor.network_speedtest_upload': [point('41', 1_500_000)],
  };

  test('the response time is the quickest mean of the sensors in each bucket, at the middle of the bucket', () => {
    expect(internetSeries(stats, states, sources, 'day', 1_000_000).response).toEqual([
      [1_150_000, 11],
      [1_450_000, 30],
      [1_750_000, 9],
    ]);
    // an hour's rows for a week: the middle is half an hour on
    expect(internetSeries(stats, states, sources, 'week', 0).response[0]).toEqual([2_800_000, 11]);
  });

  test('the speed is the mean in whole bits a second, and the tests are the state history’s changes', () => {
    const series = internetSeries(stats, states, sources, 'day', 1_000_000);
    expect(series.down).toEqual([[1_150_000, 38_000_000]]);
    expect(series.up).toEqual([[1_150_000, 4_000_000]]);
    expect(series.testsDown).toEqual([
      [1_000_050, 612],
      [1_500_000, 640],
    ]);
    expect(series.testsUp).toEqual([[1_500_000, 41]]);
  });

  test('a sensor with no id or no row has no points', () => {
    const none = internetSeries({}, {}, {...sources, down: null, testDown: null}, 'day', 0);
    expect(none).toEqual({response: [], down: [], up: [], testsDown: [], testsUp: []});
  });
});

describe('chartText', () => {
  test('names each chart for its range, with the line under it', () => {
    const {t} = deps('en');
    expect(chartText('response', 'day', null, t)).toEqual({
      title: 'Response time, last 24 hours',
      caption: 'The quickest answer of the internet checks. Lower is better.',
      label: 'Response time, last 24 hours. The quickest answer of the internet checks. Lower is better.',
    });
    expect(chartText('speed', 'week', null, t).title).toBe('Speed, last 7 days');
    expect(chartText('tests', 'year', null, t).title).toBe('Speed tests, last 12 months');
  });

  test('the speed tests’ caption speaks of the dashed lines only when the house has a plan', () => {
    const {t} = deps('en');
    expect(chartText('tests', 'day', null, t).caption).toBe('One point for each speed test.');
    expect(chartText('tests', 'day', {downMbps: 1, upMbps: 1}, t).caption).toContain('dashed');
    expect(chartText('speed', 'day', null, deps('fr').t).title).toBe('Vitesse, dernières 24 heures');
  });
});

describe('rangeTabs', () => {
  test('are the four ranges, worded in the profile’s language', () => {
    expect(rangeTabs(deps('en').t).map(tab => [tab.range, tab.label])).toEqual([
      ['day', 'Day'],
      ['week', 'Week'],
      ['month', 'Month'],
      ['year', 'Year'],
    ]);
    expect(rangeTabs(deps('fr').t).map(tab => tab.label)).toEqual(['Jour', 'Semaine', 'Mois', 'Année']);
  });
});

describe('the options', () => {
  const tokens = internetTokensFrom(name => `value of ${name}`);
  const NOW = Date.parse('2026-11-09T09:45:00-05:00');
  const at = (language: 'en' | 'fr'): InternetChartDeps => ({...deps(language), tokens, now: NOW});

  test('the tokens are read by name: the subject’s teal, two blues and purples for the speed, and the quiet text', () => {
    expect(tokens).toEqual({
      response: 'value of --m-teal',
      down: 'value of --m-blue',
      up: 'value of --m-purple',
      muted: 'value of --fg3',
    });
  });

  test('the response time is one line in ms from zero, in the house’s formats', () => {
    const options = responseOptions([[NOW, 12]], 'day', at('en'));
    expect(options.series).toEqual([{name: 'Response time', data: [[NOW, 12]]}]);
    expect(options.colors).toEqual(['value of --m-teal']);
    expect(options.yaxis.min).toBe(0);
    expect(options.yaxis.title.text).toBe('ms');
    expect(options.yaxis.labels.formatter(1234)).toBe('1,234');
    expect(options.yaxis.labels.formatter(null)).toBe('');
    expect(options.tooltip.y.formatter(12.34)).toBe('12.3 ms');
    expect(options.tooltip.y.formatter(null)).toBe(DASH);
    expect(options.xaxis.type).toBe('datetime');
    expect(typeof options.tooltip.x.formatter(NOW)).toBe('string');
    expect(responseOptions([], 'day', at('fr')).tooltip.y.formatter(12)).toBe('12 ms');
  });

  test('the speed is two lines, and the axis and the tooltip say bits a second through fmt.bitRate', () => {
    const options = speedOptions({down: [[NOW, 38_000_000]], up: [[NOW, 4_000_000]]}, 'week', at('en'));
    expect(options.series.map(line => line.name)).toEqual(['Download', 'Upload']);
    expect(options.colors).toEqual(['value of --m-blue', 'value of --m-purple']);
    expect(options.yaxis.labels.formatter(38_000_000)).toBe('38 Mb/s');
    expect(options.yaxis.labels.formatter(null)).toBe('');
    expect(options.tooltip.y.formatter(1_500_000_000)).toBe('1.5 Gb/s');
    expect(options.tooltip.y.formatter(null)).toBe(DASH);
    expect(options.tooltip.shared).toBe(true);
  });

  test('the speed tests are markers in Mb/s, with a dashed line at each of the plan’s speeds, and an axis that reaches the plan', () => {
    const options = testsOptions(
      {testsDown: [[NOW, 612]], testsUp: [[NOW, 41]]},
      {downMbps: 1000, upMbps: 100},
      'month',
      at('en'),
    );
    expect(options.chart.type).toBe('scatter');
    expect(options.annotations.yaxis.map(({y, borderColor}) => [y, borderColor])).toEqual([
      [1000, 'value of --m-blue'],
      [100, 'value of --m-purple'],
    ]);
    expect(options.yaxis.max).toBeCloseTo(1100);
    expect(options.yaxis.labels.formatter(612)).toBe('612 Mb/s');
    expect(options.yaxis.labels.formatter(null)).toBe('');
    expect(options.tooltip.y.formatter(1000)).toBe('1\u00a0Gb/s');
    expect(options.tooltip.y.formatter(null)).toBe(DASH);
    expect(typeof options.tooltip.x.formatter(NOW)).toBe('string');
  });

  test('without a plan there is no dashed line, and with no test and no plan the axis is the library’s own', () => {
    const options = testsOptions({testsDown: [[NOW, 612]], testsUp: []}, null, 'day', at('en'));
    expect(options.annotations.yaxis).toEqual([]);
    expect(options.yaxis.max).toBeCloseTo(673.2);
    expect(testsOptions({testsDown: [], testsUp: []}, null, 'day', at('en')).yaxis.max).toBeUndefined();
  });
});

describe('internetSparkline', () => {
  const {t, fmt} = deps('en');

  test('is the line and the area under it, with what a screen reader hears: the lowest and the highest', () => {
    const points: [number, number][] = [
      [0, 20],
      [3_600_000, 9],
      [7_200_000, 31.4],
      [10_800_000, 12],
    ];
    const spark = internetSparkline(points, 0, t, fmt);
    expect(spark?.line).toMatch(/^M/);
    expect(spark?.area).toMatch(/Z$/);
    expect(spark?.aria).toBe('Response time over the last 24 hours, from 9 ms to 31 ms');
  });

  test('is nothing with fewer than two points: a line needs a span', () => {
    expect(internetSparkline([], 0, t, fmt)).toBeNull();
    expect(internetSparkline([[0, 12]], 0, t, fmt)).toBeNull();
  });

  test('leaves out what the read has before the last 24 hours: the top of the hour a day back is up to an hour more', () => {
    const points: [number, number][] = [
      [0, 90],
      [3_600_000, 9],
      [7_200_000, 31.4],
    ];
    expect(internetSparkline(points, 3_600_000, t, fmt)?.aria).toBe(
      'Response time over the last 24 hours, from 9 ms to 31 ms',
    );
    expect(internetSparkline(points, 7_200_000, t, fmt)).toBeNull();
  });
});
