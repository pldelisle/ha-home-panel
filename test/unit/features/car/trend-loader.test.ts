// CarTrend at the controller seam (ADR 0005): a fake cache, a fake store and a fake host; no Lit element is mounted in Node.
// The clock is Vitest's, so "ten minutes" is a call to advanceTimersByTime and not a wait.
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {StaleReply} from '../../../../src/core/api.ts';
import type {HistoryPoint, StatisticRow} from '../../../../src/core/ha.ts';
import {HISTORY_RETRY_MS} from '../../../../src/core/statistics-cache.ts';
import {CarTrend, TREND_TTL_MS, type CarTrendDeps} from '../../../../src/features/car/trend-loader.ts';
import type {TrendPart} from '../../../../src/features/car/trend.ts';
import {findCar} from '../../../../src/providers/fordpass.ts';
import type {Range} from '../../../../src/ui/ranges.ts';

const NOW = Date.parse('2026-11-09T09:45:00-05:00');
const HOUR = 36e5;
const row = (start: number, mean: number): StatisticRow => ({start, end: start + HOUR, mean});

type Stats = Record<string, StatisticRow[]>;
type States = Record<string, HistoryPoint[]>;

const ref = findCar({'sensor.fordpass_test_soc': {}, 'lock.fordpass_test_doorlock': {}} as never);

function fakeCache() {
  const calls = {statistics: [] as {ids: readonly (string | null)[]; period: string}[], history: [] as string[][]};
  const state = {
    statistics: (): Promise<Stats> => Promise.resolve({'sensor.fordpass_test_soc': [row(NOW - HOUR, 64)]}),
    history: (): Promise<States> =>
      Promise.resolve({
        'lock.fordpass_test_doorlock': [
          {state: 'locked', lastChanged: NOW - HOUR, lastUpdated: NOW - HOUR, attributes: {}},
        ],
      }),
  };
  const cache = {
    statistics: (ids: readonly (string | null)[], period: string) => {
      calls.statistics.push({ids, period});
      return state.statistics();
    },
    history: (ids: readonly string[]) => {
      calls.history.push([...ids]);
      return state.history();
    },
  };
  return {cache, calls, state};
}

function setup(shown = true) {
  const {cache, calls, state} = fakeCache();
  const world = {generation: 1, part: 'hero' as TrendPart, range: 'day' as Range, shown};
  const host = {
    addController: vi.fn(),
    removeController: () => undefined,
    requestUpdate: vi.fn(),
    updateComplete: Promise.resolve(true),
  };
  const trend = new CarTrend(host, () =>
    world.shown
      ? ({
          cache,
          store: {generation: world.generation, config: {}},
          house: {ref, entities: {evP: null, wbAmps: null}},
          part: world.part,
          range: world.range,
        } as unknown as CarTrendDeps)
      : null,
  );
  return {trend, host, calls, state, world};
}

const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('CarTrend', () => {
  test('registers with its host and reads the charge from the statistics when the sheet opens', async () => {
    const {trend, host, calls} = setup();
    expect(host.addController).toHaveBeenCalledWith(trend);
    trend.hostConnected();
    await settle();
    expect(calls.statistics).toHaveLength(1);
    expect(calls.statistics[0].ids).toEqual(['sensor.fordpass_test_soc']);
    expect(calls.history).toEqual([]);
    expect(trend.data('hero', 'day', 1)?.at).toBe(NOW);
    expect(trend.data('hero', 'day', 1)?.lines[0].points).toHaveLength(1);
    expect(trend.failed('hero', 'day', 1)).toBe(false);
    expect(host.requestUpdate).toHaveBeenCalledTimes(1);
  });

  test('reads the lock from the state history', async () => {
    const {trend, calls, world} = setup();
    world.part = 'lock';
    trend.hostConnected();
    await settle();
    expect(calls.history).toEqual([['lock.fordpass_test_doorlock']]);
    expect(calls.statistics).toEqual([]);
    expect(trend.data('lock', 'day', 1)?.lines[0].stepped).toBe(true);
  });

  test('asks nothing while no sheet is open, then asks once, and not twice while the request is on its way', async () => {
    const {trend, calls, world} = setup(false);
    trend.hostConnected();
    trend.hostUpdate();
    await settle();
    expect(calls.statistics).toHaveLength(0);
    world.shown = true;
    trend.hostUpdate();
    trend.hostUpdate();
    await settle();
    expect(calls.statistics).toHaveLength(1);
  });

  test('draws from memory within ten minutes and asks again once the entry is ten minutes old', async () => {
    const {trend, calls} = setup();
    trend.hostConnected();
    await vi.advanceTimersByTimeAsync(TREND_TTL_MS - 1);
    trend.hostUpdate();
    await settle();
    expect(calls.statistics).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    trend.hostUpdate();
    await settle();
    expect(calls.statistics).toHaveLength(2);
  });

  test('keeps an entry for each part and range', async () => {
    const {trend, calls, world} = setup();
    trend.hostConnected();
    await settle();
    world.range = 'week';
    trend.hostUpdate();
    await settle();
    expect(calls.statistics).toHaveLength(2);
    expect(trend.data('hero', 'day', 1)).not.toBeNull();
    expect(trend.data('hero', 'week', 1)).not.toBeNull();
    expect(trend.data('hero', 'month', 1)).toBeNull();
  });

  test('a failure is logged, said, and asked again no sooner than a minute later', async () => {
    const {trend, calls, state} = setup();
    state.statistics = () => Promise.reject(new Error('boom'));
    trend.hostConnected();
    await settle();
    expect(trend.failed('hero', 'day', 1)).toBe(true);
    expect(console.error).toHaveBeenCalled();
    trend.hostUpdate();
    await settle();
    expect(calls.statistics).toHaveLength(1);
    state.statistics = () => Promise.resolve({'sensor.fordpass_test_soc': [row(NOW, 70)]});
    await vi.advanceTimersByTimeAsync(HISTORY_RETRY_MS);
    trend.hostUpdate();
    await settle();
    expect(calls.statistics).toHaveLength(2);
    expect(trend.failed('hero', 'day', 1)).toBe(false);
    expect(trend.data('hero', 'day', 1)).not.toBeNull();
  });

  test('a reply of a config that has gone is no failure', async () => {
    const {trend, state} = setup();
    state.statistics = () => Promise.reject(new StaleReply(1, 2));
    trend.hostConnected();
    await settle();
    expect(trend.failed('hero', 'day', 1)).toBe(false);
    expect(console.error).not.toHaveBeenCalled();
  });

  test('a reply for another range, or after the sheet left, is let go', async () => {
    const {trend, state, world} = setup();
    let release!: (stats: Stats) => void;
    state.statistics = () => new Promise<Stats>(resolve => (release = resolve));
    trend.hostConnected();
    await settle();
    trend.hostDisconnected();
    release({'sensor.fordpass_test_soc': [row(NOW, 1)]});
    await settle();
    expect(trend.data('hero', world.range, 1)).toBeNull();
  });

  test('an entry of an older config is dropped and asked again under the new one', async () => {
    const {trend, calls, world} = setup();
    trend.hostConnected();
    await settle();
    world.generation = 2;
    expect(trend.data('hero', 'day', 2)).toBeNull();
    trend.hostUpdate();
    await settle();
    expect(calls.statistics).toHaveLength(2);
    expect(trend.data('hero', 'day', 2)).not.toBeNull();
    expect(trend.data('hero', 'day', 1)).toBeNull();
  });

  test('a house with nothing to read has an entry with no line', async () => {
    const {trend, calls, world} = setup();
    world.part = 'charging';
    trend.hostConnected();
    await settle();
    expect(calls.statistics).toEqual([]);
    expect(trend.data('charging', 'day', 1)?.lines).toEqual([]);
  });
});
