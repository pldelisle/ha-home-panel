// ForecastController at the controller seam (ADR 0005): a fake host that answers the store and the client, a fake store and a fake client; no element is mounted in Node.
// What it pins: the two subscriptions of the weather entity, and that a subscription Home Assistant refused is asked for again (it was left for good, so the hero and the days stayed empty as long as the entity held still).
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import type {ForecastType, PanelApi} from '../../../../src/core/api.ts';
import type {HassChange, PanelStore} from '../../../../src/core/store.ts';
import {ForecastController, ForecastEvent} from '../../../../src/features/weather/forecast-controller.ts';
import type {ForecastEntry} from '../../../../src/providers/weather-source.ts';
import {apiContext, storeContext} from '../../../../src/ui/contexts.ts';
import {fakeHost} from '../../ui/support.ts';

const ENTITY = 'weather.home';
const DAY: ForecastEntry = {datetime: '2026-12-03T12:00:00-05:00', temperature: 4, condition: 'cloudy'};

/** A client whose first `refuse` asks of each type are refused, then answers; every live callback is kept to deliver a message to. */
function setup(refuse: Partial<Record<ForecastType, number>> = {}) {
  const asked: ForecastType[] = [];
  const live: Array<{type: ForecastType; cb: (forecast: ForecastEntry[]) => void; ended: boolean}> = [];
  const left = {...refuse};
  const api = {
    subscribeForecast: (_id: string, type: ForecastType, cb: (forecast: ForecastEntry[]) => void) => {
      asked.push(type);
      if ((left[type] ?? 0) > 0) {
        left[type]!--;
        return Promise.reject(new Error('the entity is not ready'));
      }
      const sub = {type, cb, ended: false};
      live.push(sub);
      return Promise.resolve(() => {
        sub.ended = true;
      });
    },
  } as unknown as PanelApi;
  let listener: ((change: HassChange) => void) | undefined;
  const store = {
    generation: 1,
    hass: {connection: {}},
    config: {entities: {weather: ENTITY}},
    state: (id: string) => (id === ENTITY ? {state: 'sunny'} : undefined),
    subscribe: (_ids: unknown, fn: (change: HassChange) => void) => {
      listener = fn;
      return () => (listener = undefined);
    },
  } as unknown as PanelStore;
  const host = fakeHost([
    [storeContext, store],
    [apiContext, api],
  ]);
  const controller = new ForecastController(host);
  return {controller, host, asked, live, entityChanged: () => listener?.({} as HassChange)};
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('ForecastController', () => {
  test('subscribes to the entity’s daily and hourly forecasts when the host connects, and tells the host of each message', async () => {
    const {controller, host, asked, live} = setup();
    host.connect();
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toEqual(['daily', 'hourly']);
    live.find(sub => sub.type === 'daily')!.cb([DAY]);
    expect(controller.daily).toEqual([DAY]);
    expect(host.events.at(-1)).toBeInstanceOf(ForecastEvent);
    expect((host.events.at(-1) as ForecastEvent).detail).toEqual({type: 'daily', forecast: [DAY]});
  });

  test('a subscription that was refused is asked for again after three seconds, and the other is not asked for twice', async () => {
    const {controller, host, asked, live} = setup({daily: 1});
    host.connect();
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toEqual(['daily', 'hourly']);
    expect(live.map(sub => sub.type)).toEqual(['hourly']);
    await vi.advanceTimersByTimeAsync(2_999);
    expect(asked).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(asked).toEqual(['daily', 'hourly', 'daily']);
    live.find(sub => sub.type === 'daily')!.cb([DAY]);
    expect(controller.daily).toEqual([DAY]);
  });

  test('a refusal that goes on is asked again after 3, 10 and 30 seconds, then every minute', async () => {
    const {host, asked} = setup({daily: 99});
    host.connect();
    await vi.advanceTimersByTimeAsync(0);
    const dailies = () => asked.filter(type => type === 'daily').length;
    expect(dailies()).toBe(1);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(dailies()).toBe(2);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(dailies()).toBe(3);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(dailies()).toBe(4);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(dailies()).toBe(5);
  });

  test('the entity’s next change asks again at once for what was refused', async () => {
    const {host, asked, live, entityChanged} = setup({hourly: 1});
    host.connect();
    await vi.advanceTimersByTimeAsync(0);
    expect(live.map(sub => sub.type)).toEqual(['daily']);
    entityChanged();
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toEqual(['daily', 'hourly', 'hourly']);
    expect(live.map(sub => sub.type)).toEqual(['daily', 'hourly']);
  });

  test('a host that leaves lets go of what it held and asks for nothing more', async () => {
    const {controller, host, asked, live} = setup({daily: 99});
    host.connect();
    await vi.advanceTimersByTimeAsync(0);
    host.disconnect();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(asked).toEqual(['daily', 'hourly']);
    expect(live.every(sub => sub.ended)).toBe(true);
    expect(controller.hourly).toEqual([]);
  });
});
