// QuebecHistory and OutsideTrace at the loader seam (ADR 0005): a fake cache, a fake clock and a fake host; no Lit element is mounted in Node.
// What they must do: ask the recorder only while the host is shown, once for the windows and once for the weather, keep what they derived for the cache's own time, read the weather's attributes, let a stale reply go, and not hammer a recorder that failed.
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {StaleReply} from '../../../../src/core/api.ts';
import {HISTORY_RETRY_MS, STATISTICS_TTL_MS} from '../../../../src/core/statistics-cache.ts';
import {OutsideTrace, QuebecHistory, hostFor} from '../../../../src/features/quebec-grid/loader.ts';
import {quebecGridSeries} from '../../../../src/providers/quebec-grid.ts';
import {NOW} from './support.ts';

const flush = async () => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};

function host(active = true) {
  const controllers: {hostConnected?(): void; hostUpdate?(): void; hostDisconnected?(): void}[] = [];
  const element = {
    addController: (c: (typeof controllers)[number]) => controllers.push(c),
    removeController: vi.fn(),
    requestUpdate: vi.fn(),
    updateComplete: Promise.resolve(true),
  };
  const state = {active};
  return {
    element,
    controllers,
    state,
    view: hostFor(element, () => state.active),
    update: () => controllers.forEach(c => c.hostUpdate?.()),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the host', () => {
  test('hands the element’s three members and says active from the function', async () => {
    const h = host();
    h.view.addController({});
    h.view.removeController({});
    h.view.requestUpdate();
    expect(h.controllers).toHaveLength(1);
    expect(h.element.removeController).toHaveBeenCalled();
    expect(h.element.requestUpdate).toHaveBeenCalled();
    expect(await h.view.updateComplete).toBe(true);
    h.state.active = false;
    expect(h.view.active).toBe(false);
  });
});

describe('the recorder’s hours and days', () => {
  const store = {generation: 1, config: {}} as never;
  const setup = () => {
    const h = host();
    const reply = {[quebecGridSeries().demand]: [{start: NOW - 3.6e6, end: NOW, mean: 21000, max: 21500}]};
    const statistics = vi.fn(() => Promise.resolve(reply));
    const history = new QuebecHistory(h.view, () => ({cache: {statistics}, store, fmt: {}}));
    return {h, statistics, history};
  };

  test('is asked for once for both windows while the host is shown, and derived', async () => {
    const {h, statistics, history} = setup();
    expect(history.state).toEqual({data: null, failed: false});
    h.controllers[0].hostConnected?.();
    await flush();
    expect(statistics).toHaveBeenCalledTimes(2);
    expect(statistics.mock.calls.map(call => call[1] as string).sort()).toEqual(['day', 'hour']);
    expect(history.data?.hourly.demand).toHaveLength(1);
    expect(history.state.failed).toBe(false);
    // fresh: not asked again
    h.update();
    await flush();
    expect(statistics).toHaveBeenCalledTimes(2);
    vi.setSystemTime(NOW + STATISTICS_TTL_MS + 1000);
    h.update();
    await flush();
    expect(statistics).toHaveBeenCalledTimes(4);
    h.controllers[0].hostDisconnected?.();
  });

  test('asks nothing while the host is hidden', async () => {
    const {h, statistics} = setup();
    h.state.active = false;
    h.controllers[0].hostConnected?.();
    h.update();
    await flush();
    expect(statistics).not.toHaveBeenCalled();
  });

  test('says it failed, and asks again no sooner than a minute later', async () => {
    const h = host();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const statistics = vi.fn(() => Promise.reject(new Error('recorder down')));
    const history = new QuebecHistory(h.view, () => ({
      cache: {statistics},
      store: {generation: 1, config: {}} as never,
      fmt: {},
    }));
    h.update();
    await flush();
    expect(history.state).toEqual({data: null, failed: true});
    h.update();
    await flush();
    expect(statistics).toHaveBeenCalledTimes(2);
    vi.setSystemTime(NOW + HISTORY_RETRY_MS + 1);
    h.update();
    await flush();
    expect(statistics).toHaveBeenCalledTimes(4);
  });
});

describe('the weather’s temperature', () => {
  const point = (lastUpdated: number, temperature: number) => ({
    state: 'cloudy',
    lastUpdated,
    lastChanged: lastUpdated,
    attributes: {temperature},
  });
  const setup = (weather: string | null = 'weather.springfield_forecast') => {
    const h = host();
    const deps = {weather, generation: 1};
    const history = vi.fn(() => Promise.resolve({'weather.springfield_forecast': [point(1, -4), point(2, -5)]}));
    const trace = new OutsideTrace(
      h.view,
      () => ({cache: {history}, store: {generation: deps.generation}, weather: deps.weather}),
      () => Date.now(),
    );
    return {h, deps, history, trace};
  };

  test('is read with its attributes once, then kept for the cache’s time', async () => {
    const {h, history, trace} = setup();
    h.controllers[0].hostConnected?.();
    await flush();
    expect(history).toHaveBeenCalledTimes(1);
    expect((history.mock.calls[0] as unknown[])[2]).toEqual({minimal: false, attributes: true});
    expect(trace.trace).toEqual([
      [1, -4],
      [2, -5],
    ]);
    h.update();
    await flush();
    expect(history).toHaveBeenCalledTimes(1);
    vi.setSystemTime(NOW + STATISTICS_TTL_MS + 1000);
    h.update();
    await flush();
    expect(history).toHaveBeenCalledTimes(2);
  });

  test('is read again for another config, and not at all while the host is hidden or the house has no weather', async () => {
    const {h, deps, history} = setup();
    h.state.active = false;
    h.update();
    await flush();
    expect(history).not.toHaveBeenCalled();
    h.state.active = true;
    h.update();
    await flush();
    deps.generation = 2;
    h.update();
    await flush();
    expect(history).toHaveBeenCalledTimes(2);
    const none = setup(null);
    none.h.update();
    await flush();
    expect(none.history).not.toHaveBeenCalled();
    expect(none.trace.trace).toBeNull();
  });

  test('is forgotten when the weather entity goes', async () => {
    const {h, deps, trace} = setup();
    h.update();
    await flush();
    expect(trace.trace).not.toBeNull();
    deps.weather = null;
    h.update();
    expect(trace.trace).toBeNull();
    expect(h.element.requestUpdate).toHaveBeenCalled();
  });

  test('lets a stale reply go without a failure, and a reply after the host left', async () => {
    const h = host();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    let fail: (reason: unknown) => void = () => {};
    const history = vi.fn(() => new Promise((_, reject) => (fail = reject)));
    const trace = new OutsideTrace(h.view, () => ({
      cache: {history} as never,
      store: {generation: 1},
      weather: 'weather.springfield_forecast',
    }));
    h.update();
    fail(new StaleReply());
    await flush();
    expect(trace.error).toBeNull();
    expect(log).not.toHaveBeenCalled();
    h.update();
    await flush();
    expect(history).toHaveBeenCalledTimes(2);
    h.controllers[0].hostDisconnected?.();
    fail(new Error('late'));
    await flush();
    expect(trace.error).toBeNull();
  });

  test('says why it failed, and asks again no sooner than a minute later', async () => {
    const h = host();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const history = vi.fn(() => Promise.reject(new Error('recorder down')));
    const trace = new OutsideTrace(h.view, () => ({
      cache: {history},
      store: {generation: 1},
      weather: 'weather.springfield_forecast',
    }));
    h.update();
    await flush();
    expect(trace.error).not.toBeNull();
    expect(trace.trace).toBeNull();
    h.update();
    await flush();
    expect(history).toHaveBeenCalledTimes(1);
    vi.setSystemTime(NOW + HISTORY_RETRY_MS + 1);
    h.update();
    await flush();
    expect(history).toHaveBeenCalledTimes(2);
  });

  test('asks once while a read is on its way, and lets a reply go that comes after the host left', async () => {
    const h = host();
    let answer: (reply: object) => void = () => {};
    const history = vi.fn(() => new Promise<object>(resolve => (answer = resolve)));
    const trace = new OutsideTrace(h.view, () => ({
      cache: {history} as never,
      store: {generation: 1},
      weather: 'weather.springfield_forecast',
    }));
    h.controllers[0].hostConnected?.();
    h.update();
    await flush();
    expect(history).toHaveBeenCalledTimes(1);
    h.controllers[0].hostDisconnected?.();
    answer({});
    await flush();
    expect(trace.trace).toBeNull();
  });

  test('has no points for a weather entity the recorder knows nothing of', async () => {
    const h = host();
    const trace = new OutsideTrace(h.view, () => ({
      cache: {history: () => Promise.resolve({})},
      store: {generation: 1},
      weather: 'weather.springfield_forecast',
    }));
    h.update();
    await flush();
    expect(trace.trace).toEqual([]);
  });
});
