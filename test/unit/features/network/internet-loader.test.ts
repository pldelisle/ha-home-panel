// InternetHistory at the cache seam (ADR 0005, ADR 0028): a fake cache, and the clock is Vitest's, so "fifteen minutes" is a call to advanceTimersByTime. No Lit element is mounted in Node.
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {StaleReply} from '../../../../src/core/api.ts';
import type {HistoryPoint, StatisticRow} from '../../../../src/core/ha.ts';
import {HISTORY_RETRY_MS, STATISTICS_TTL_MS} from '../../../../src/core/statistics-cache.ts';
import {InternetHistory, type InternetAsk} from '../../../../src/features/network/internet-loader.ts';
import type {InternetSources} from '../../../../src/features/network/internet-history.ts';

const NOW = Date.parse('2026-11-09T09:45:00-05:00');
const HOUR = 36e5;
const SOURCES: InternetSources = {
  response: ['sensor.rtt_a', 'sensor.rtt_b'],
  down: 'sensor.down',
  up: 'sensor.up',
  testDown: 'sensor.test_down',
  testUp: 'sensor.test_up',
  plan: null,
};
const row = (start: number, mean: number): StatisticRow => ({start, end: start + HOUR, mean});
const point = (state: string, lastChanged: number): HistoryPoint => ({state, lastChanged, lastUpdated: lastChanged});

function setup() {
  const statistics = vi.fn(
    (
      ids: readonly string[],
      period: string,
      start: Date,
      types: readonly string[],
    ): Promise<Record<string, StatisticRow[]>> => {
      void [ids, period, start, types];
      return Promise.resolve({'sensor.rtt_a': [row(NOW - 2 * HOUR, 12)], 'sensor.down': [row(NOW - 2 * HOUR, 5e7)]});
    },
  );
  const history = vi.fn(
    (ids: readonly string[], start: Date, options: object): Promise<Record<string, HistoryPoint[]>> => {
      void [ids, start, options];
      return Promise.resolve({'sensor.test_down': [point('612', NOW - HOUR)]});
    },
  );
  const changed = vi.fn();
  const loader = new InternetHistory({statistics, history}, changed, () => Date.now());
  const ask = (over: Partial<InternetAsk> = {}): void =>
    loader.ask({range: 'day', sources: SOURCES, generation: 1, ...over});
  return {loader, statistics, history, changed, ask};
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

describe('InternetHistory', () => {
  test('asks the recorder once for the means of the response time and the speed, and once for the speed tests’ state history', async () => {
    const {loader, statistics, history, ask, changed} = setup();
    expect(loader.state).toEqual({status: 'idle'});
    ask();
    expect(loader.state).toEqual({status: 'loading'});
    await settle();
    expect(statistics).toHaveBeenCalledTimes(1);
    const [ids, period, start, types] = statistics.mock.calls[0];
    expect([...ids].sort()).toEqual(['sensor.down', 'sensor.rtt_a', 'sensor.rtt_b', 'sensor.up']);
    expect(period).toBe('5minute');
    expect(start.getTime()).toBe(Date.parse('2026-11-09T09:00:00-05:00') - 864e5);
    expect(types).toEqual(['mean']);
    expect(history).toHaveBeenCalledTimes(1);
    expect(history.mock.calls[0][0]).toEqual(['sensor.test_down', 'sensor.test_up']);
    expect(history.mock.calls[0][2]).toEqual({minimal: true, attributes: false});
    expect(changed).toHaveBeenCalledTimes(1);
    const {state} = loader;
    expect(state.status).toBe('ready');
    if (state.status !== 'ready') return;
    expect(state.load.range).toBe('day');
    expect(state.load.at).toBe(NOW);
    // a five-minute row is drawn at the middle of its bucket
    expect(state.load.series.response).toEqual([[NOW - 2 * HOUR + 150_000, 12]]);
    expect(state.load.series.testsDown).toEqual([[NOW - HOUR, 612]]);
  });

  test('the same ask again, while it is on its way or answered, is no new request', async () => {
    const {statistics, history, ask} = setup();
    ask();
    ask();
    await settle();
    ask();
    expect([statistics.mock.calls.length, history.mock.calls.length]).toEqual([1, 1]);
  });

  test('another range or other sensors is a new ask, and the reply of the one before is let go', async () => {
    const {loader, statistics, ask} = setup();
    ask();
    ask({range: 'week'});
    await settle();
    expect(statistics).toHaveBeenCalledTimes(2);
    const {state} = loader;
    expect(state.status === 'ready' && state.load.range).toBe('week');
    ask({generation: 2});
    expect(loader.state).toEqual({status: 'loading'});
    await settle();
    expect(statistics).toHaveBeenCalledTimes(3);
  });

  test('reads again when what it kept is as old as the cache keeps a reply', async () => {
    const {statistics, ask} = setup();
    ask();
    await settle();
    await vi.advanceTimersByTimeAsync(STATISTICS_TTL_MS - 1);
    ask();
    expect(statistics).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    ask();
    await settle();
    expect(statistics).toHaveBeenCalledTimes(2);
  });

  test('keeps what it has drawn while it reads again', async () => {
    const {loader, ask} = setup();
    ask();
    await settle();
    await vi.advanceTimersByTimeAsync(STATISTICS_TTL_MS);
    ask();
    expect(loader.state.status).toBe('ready');
  });

  test('with no sensor of a kind it asks nothing of that kind, and with none at all it asks nothing and is ready and empty', async () => {
    const {loader, statistics, history, ask} = setup();
    ask({sources: {...SOURCES, testDown: null, testUp: null}});
    await settle();
    expect(history).not.toHaveBeenCalled();
    ask({sources: {...SOURCES, response: [], down: null, up: null}});
    await settle();
    expect(statistics).toHaveBeenCalledTimes(1);
    ask({sources: {response: [], down: null, up: null, testDown: null, testUp: null, plan: null}});
    await settle();
    expect(statistics).toHaveBeenCalledTimes(1);
    expect(loader.state.status).toBe('ready');
  });

  test('a failure is told, logged, and asked again no sooner than a minute later', async () => {
    const {loader, statistics, ask, changed} = setup();
    statistics.mockRejectedValueOnce(new Error('the recorder is down'));
    ask();
    await settle();
    expect(loader.state).toEqual({status: 'failed'});
    expect(console.error).toHaveBeenCalled();
    expect(changed).toHaveBeenCalledTimes(1);
    ask();
    expect(statistics).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(HISTORY_RETRY_MS);
    ask();
    await settle();
    expect(statistics).toHaveBeenCalledTimes(2);
    expect(loader.state.status).toBe('ready');
  });

  test('the speed tests’ history failing is no failure of the charts: they read as none', async () => {
    const {loader, history, ask} = setup();
    history.mockRejectedValueOnce(new Error('no history'));
    ask();
    await settle();
    const {state} = loader;
    expect(state.status).toBe('ready');
    if (state.status === 'ready') expect(state.load.series.testsDown).toEqual([]);
  });

  test('a reply of a config that has gone is no failure and draws nothing', async () => {
    const {loader, statistics, ask, changed} = setup();
    statistics.mockRejectedValueOnce(new StaleReply(1, 2));
    ask();
    await settle();
    expect(console.error).not.toHaveBeenCalled();
    expect(changed).not.toHaveBeenCalled();
    expect(loader.state.status).toBe('loading');
  });

  test('release lets a reply on its way go, and the same ask afterwards is a new one', async () => {
    const {loader, statistics, ask, changed} = setup();
    ask();
    loader.release();
    await settle();
    expect(changed).not.toHaveBeenCalled();
    expect(loader.state).toEqual({status: 'idle'});
    ask();
    await settle();
    expect(statistics).toHaveBeenCalledTimes(2);
  });
});
