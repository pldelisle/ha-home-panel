// BriefHistory at the controller seam (ADR 0005): a fake cache, a fake store and a fake host, as the live pill's loader is tested. The kit's timing (the reuse, a hidden host,
// a late reply) is proven once in windowed-history's tests; here, the windows the brief asks, the one state-history read, and what derives them.
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {DEFAULT_ENTITIES} from '../../../../src/core/entities.ts';
import type {HistoryPoint, StatisticRow} from '../../../../src/core/ha.ts';
import {createFormatters} from '../../../../src/core/i18n/format.ts';
import {panelLocale} from '../../../../src/core/i18n/locale.ts';
import {BriefHistory, briefWindows, type BriefHistoryDeps} from '../../../../src/features/brief/loader.ts';
import {powerWindows, sessionsWindow} from '../../../../src/providers/power-history.ts';
import {fakeHass} from '../../fake-hass.ts';

const fmt = createFormatters(
  panelLocale(fakeHass({locale: {language: 'en'}}), {timeZone: 'America/Toronto', browserLocale: 'en'}),
);
const NOW = Date.parse('2026-11-07T07:10:00-05:00');
const HOUR = 36e5;
const FIVE = 3e5;
const row = (start: number, fields: Partial<StatisticRow>): StatisticRow => ({start, end: start + FIVE, ...fields});
const entities = {...DEFAULT_ENTITIES, whT: 'sensor.wh_t', whP: 'sensor.wh_p', evP: 'sensor.ev', outT: 'sensor.out'};
const config = {entities, rooms: [], brief: {on: true, sleepFrom: 22}};
const point: HistoryPoint = {state: 'on', lastChanged: NOW - HOUR, lastUpdated: NOW - HOUR};

function setup({failHistory = false, states = {'binary_sensor.patio': {}, 'person.alex': {}}} = {}) {
  const statistics = vi.fn((_ids: readonly (string | null)[], period: string) => {
    if (period === 'hour')
      return Promise.resolve({'sensor.ev': [row(NOW - 5 * HOUR, {mean: 7}), row(NOW - 4 * HOUR, {mean: 7})]});
    return Promise.resolve({
      'sensor.wh_p': [row(NOW - 2 * FIVE, {mean: 4.5})],
      'sensor.out': [row(NOW - 3 * HOUR, {min: -6})],
    });
  });
  const history = vi.fn(() =>
    failHistory ? Promise.reject(new Error('recorder')) : Promise.resolve({'binary_sensor.patio': [point]}),
  );
  const host = {
    active: true,
    addController: vi.fn(),
    removeController: () => undefined,
    requestUpdate: vi.fn(),
    updateComplete: Promise.resolve(true),
  };
  const deps = {
    cache: {statistics, history},
    store: {generation: 1, config, hass: {states}},
    fmt,
  } as unknown as BriefHistoryDeps;
  const loader = new BriefHistory(
    host,
    () => deps,
    () => ['binary_sensor.patio', 'person.alex', 'binary_sensor.gone'],
  );
  return {loader, host, statistics, history};
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('briefWindows', () => {
  test('the charger’s and the water heater’s windows are the ones Car and Energy ask; the outside’s starts on the sleep window’s hour', () => {
    const windows = briefWindows(NOW, config as never, fmt);
    expect(windows.hours).toEqual(sessionsWindow(NOW, 'sensor.ev'));
    expect(windows.fiveMin25h).toEqual(powerWindows(NOW, config as never, fmt).fiveMin25h);
    expect(windows.outside).toEqual({
      start: new Date('2026-11-06T22:00:00-05:00'),
      period: '5minute',
      ids: ['sensor.out'],
      types: ['min'],
    });
  });
});

describe('BriefHistory', () => {
  test('registers with its host and, while the brief is open, asks the three windows and one state history of the subjects the house has', async () => {
    const {loader, host, statistics, history} = setup();
    expect(host.addController).toHaveBeenCalledWith(loader);
    loader.hostConnected();
    await vi.runAllTimersAsync();
    expect(statistics).toHaveBeenCalledTimes(3);
    expect(history).toHaveBeenCalledTimes(1);
    expect(history).toHaveBeenCalledWith(
      ['binary_sensor.patio', 'person.alex'],
      new Date('2026-11-06T22:00:00-05:00'),
      {
        minimal: true,
        attributes: false,
      },
    );
    expect(loader.data).toMatchObject({
      at: NOW,
      states: {'binary_sensor.patio': [point]},
      failed: false,
      sessions: [{kwh: 14}],
      water: [[NOW - 2 * FIVE, 4.5]],
      outside: [{min: -6}],
    });
    expect(loader.failed).toBe(false);
    loader.hostUpdate();
    await vi.runAllTimersAsync();
    expect(statistics).toHaveBeenCalledTimes(3);
    loader.hostDisconnected();
  });

  test('a state history the recorder did not give is the part’s failure, not the load’s', async () => {
    const {loader} = setup({failHistory: true});
    loader.hostUpdate();
    await vi.runAllTimersAsync();
    expect(loader.data).toMatchObject({failed: true, states: {}});
    expect(loader.failed).toBe(false);
  });

  test('a load that fails says so', async () => {
    const {loader, statistics} = setup();
    statistics.mockImplementation(() => Promise.reject(new Error('recorder')));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    loader.hostConnected();
    await vi.runAllTimersAsync();
    expect(loader.data).toBeNull();
    expect(loader.failed).toBe(true);
  });
});
