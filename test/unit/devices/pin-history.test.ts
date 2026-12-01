// PinHistory (spec 31, B14): the last day's rows of each numeric pin are asked once, kept for the cache's quarter of an hour, asked again after a failure
// only once a minute, and let go with the host or the config. A fake cache and host, and a clock the test drives.
import {afterEach, describe, expect, test, vi} from 'vitest';
import {StaleReply} from '../../../src/core/api.ts';
import type {StatisticRow} from '../../../src/core/ha.ts';
import {HISTORY_RETRY_MS, STATISTICS_TTL_MS} from '../../../src/core/statistics-cache.ts';
import {PinHistory} from '../../../src/devices/pin-history.ts';

const NOW = Date.parse('2026-11-28T15:20:00Z');
const ROW: StatisticRow = {start: NOW - 36e5, end: NOW, mean: 4};

type Reply = Record<string, StatisticRow[]>;

function setup() {
  const pending: {ids: readonly string[]; settle: (reply: Reply | Error) => void}[] = [];
  const statistics = vi.fn<
    (ids: readonly string[], period: string, start: Date, types: readonly string[]) => Promise<Reply>
  >(
    ids =>
      new Promise<Reply>((resolve, reject) => {
        pending.push({ids, settle: reply => (reply instanceof Error ? reject(reply) : resolve(reply))});
      }),
  );
  const host = {requestUpdate: vi.fn()};
  const state = {
    generation: 1,
    cache: {statistics} as {statistics: typeof statistics} | undefined,
    store: true,
  };
  const history = new PinHistory(host as never, () => ({
    cache: state.cache,
    store: state.store ? {generation: state.generation} : undefined,
  }));
  const answer = async (reply: Reply | Error, index = pending.length - 1) => {
    pending[index].settle(reply);
    await Promise.resolve();
    await Promise.resolve();
  };
  return {history, host, statistics, state, pending, answer};
}

afterEach(() => vi.restoreAllMocks());

describe('asking', () => {
  test('one request for each pin, of the hourly means and states from the hour a day ago, and the host draws when it is answered', async () => {
    const {history, host, statistics, pending, answer} = setup();
    history.ask(['sensor.a', 'sensor.b', 'sensor.a'], NOW);
    expect(statistics).toHaveBeenCalledTimes(2);
    expect(statistics.mock.calls[0][0]).toEqual(['sensor.a']);
    expect(statistics.mock.calls[0][1]).toBe('hour');
    // 15:20 on the 28th less a day is 15:20 on the 27th, and the start is the top of that hour
    expect(statistics.mock.calls[0][2].toISOString()).toBe('2026-11-27T15:00:00.000Z');
    expect(statistics.mock.calls[0][3]).toEqual(['mean', 'state']);
    expect(history.rowsOf('sensor.a')).toBeUndefined();
    await answer({'sensor.a': [ROW]}, 0);
    expect(history.rowsOf('sensor.a')).toEqual([ROW]);
    expect(host.requestUpdate).toHaveBeenCalledTimes(1);
    expect(pending).toHaveLength(2);
  });

  test('a reply with no rows for the pin is no rows, which is an answer', async () => {
    const {history, statistics, answer} = setup();
    history.ask(['sensor.a'], NOW);
    await answer({});
    expect(history.rowsOf('sensor.a')).toEqual([]);
    history.ask(['sensor.a'], NOW + 1000);
    expect(statistics).toHaveBeenCalledTimes(1);
  });

  test('a sensor that changes every second asks once: not while the request is on its way, not within the quarter of an hour', async () => {
    const {history, statistics, answer} = setup();
    history.ask(['sensor.a'], NOW);
    history.ask(['sensor.a'], NOW + 1000);
    expect(statistics).toHaveBeenCalledTimes(1);
    await answer({'sensor.a': [ROW]});
    for (let second = 2; second < 900; second += 1) history.ask(['sensor.a'], NOW + second * 1000);
    expect(statistics).toHaveBeenCalledTimes(1);
  });

  test('after the quarter of an hour it asks again, and keeps showing the rows it has meanwhile', async () => {
    const {history, statistics, answer} = setup();
    history.ask(['sensor.a'], NOW);
    await answer({'sensor.a': [ROW]});
    history.ask(['sensor.a'], NOW + STATISTICS_TTL_MS);
    expect(statistics).toHaveBeenCalledTimes(2);
    expect(history.rowsOf('sensor.a')).toEqual([ROW]);
  });

  test('without the cache or the store, nothing is asked yet', () => {
    const {history, statistics, state} = setup();
    state.cache = undefined;
    history.ask(['sensor.a'], NOW);
    state.cache = {statistics};
    state.store = false;
    history.ask(['sensor.a'], NOW);
    expect(statistics).not.toHaveBeenCalled();
  });

  test('asked with no clock, it reads the clock', () => {
    const {history, statistics} = setup();
    history.ask(['sensor.a']);
    expect(statistics).toHaveBeenCalledTimes(1);
  });
});

describe('a failure and a change of config', () => {
  test('a failure is logged with its reason, and the pin is asked again only after a minute', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const {history, statistics, host, answer} = setup();
    history.ask(['sensor.a'], NOW);
    await answer(new Error('no recorder'));
    expect(error).toHaveBeenCalledWith('home-panel pin history', 'sensor.a', 'no recorder');
    expect(host.requestUpdate).not.toHaveBeenCalled();
    history.ask(['sensor.a'], NOW + HISTORY_RETRY_MS - 1);
    expect(statistics).toHaveBeenCalledTimes(1);
    history.ask(['sensor.a'], NOW + HISTORY_RETRY_MS);
    expect(statistics).toHaveBeenCalledTimes(2);
    expect(history.rowsOf('sensor.a')).toBeUndefined();
  });

  test('a reply of a config that is gone is no failure: nothing is logged and the next update asks again', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const {history, statistics, answer} = setup();
    history.ask(['sensor.a'], NOW);
    await answer(new StaleReply(1, 2));
    expect(error).not.toHaveBeenCalled();
    history.ask(['sensor.a'], NOW + 1000);
    expect(statistics).toHaveBeenCalledTimes(2);
  });

  test('a new config forgets the rows and lets go of the request on its way, which the old reply does not fill', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const {history, statistics, host, state, answer} = setup();
    history.ask(['sensor.a', 'sensor.b'], NOW);
    await answer({'sensor.a': [ROW]}, 0);
    expect(history.rowsOf('sensor.a')).toEqual([ROW]);
    state.generation = 2;
    history.ask(['sensor.a', 'sensor.b'], NOW + 1000);
    expect(history.rowsOf('sensor.a')).toBeUndefined();
    expect(statistics).toHaveBeenCalledTimes(4);
    // the first request of sensor.b answers late: it is the old config's, and fills nothing
    host.requestUpdate.mockClear();
    await answer({'sensor.b': [ROW]}, 1);
    expect(history.rowsOf('sensor.b')).toBeUndefined();
    expect(host.requestUpdate).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  test('the host leaving lets go of what is on its way, and a return asks again', async () => {
    const {history, statistics, host, answer} = setup();
    history.ask(['sensor.a'], NOW);
    history.release();
    await answer({'sensor.a': [ROW]});
    expect(history.rowsOf('sensor.a')).toBeUndefined();
    expect(host.requestUpdate).not.toHaveBeenCalled();
    history.ask(['sensor.a'], NOW + 1000);
    expect(statistics).toHaveBeenCalledTimes(2);
  });

  test('a failure that comes after the host left is not logged', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const {history, answer} = setup();
    history.ask(['sensor.a'], NOW);
    history.release();
    await answer(new Error('late'));
    expect(error).not.toHaveBeenCalled();
  });
});
