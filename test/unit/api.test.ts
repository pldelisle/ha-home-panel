// The API client at the hass seam (ADR 0005, ADR 0014): hand it the fake hass, assert the exact message that left and the
// typed value that came back from a literal wire reply. No socket is mocked; callWS is a function on an object.
import {afterEach, describe, expect, test, vi} from 'vitest';
import {CALENDAR_TIMEOUT_MS, Cancelled, createApi, LookOnly, StaleReply} from '../../src/core/api.ts';
import type {ForecastEntry} from '../../src/core/ha.ts';
import {resolveConfig} from '../../src/core/config.ts';
import {createStore} from '../../src/core/store.ts';
import {fakeHass} from './fake-hass.ts';

const setup = (init: Parameters<typeof fakeHass>[0] = {}) => {
  const hass = fakeHass(init);
  const store = createStore({defaultTimeZone: 'UTC', resolve: resolveConfig});
  store.setHass(hass);
  return {hass, store, api: createApi(store)};
};

const START = new Date('2026-01-01T00:00:00.000Z');
const END = new Date('2026-01-02T00:00:00.000Z');

describe('statistics', () => {
  test('sends the statistics message, with the ids asked once and the empty ones dropped', async () => {
    const {hass, api} = setup();
    await api.statistics(['sensor.a', undefined, 'sensor.a', null, 'sensor.b'], 'hour', START, ['mean', 'max']);
    expect(hass.calls.ws).toEqual([
      {
        type: 'recorder/statistics_during_period',
        start_time: '2026-01-01T00:00:00.000Z',
        statistic_ids: ['sensor.a', 'sensor.b'],
        period: 'hour',
        types: ['mean', 'max'],
        units: {power: 'kW', energy: 'kWh', temperature: '°C'},
      },
    ]);
  });

  test('adds the end time when there is one', async () => {
    const {hass, api} = setup();
    await api.statistics(['sensor.a'], 'day', START, ['change'], END);
    expect(hass.calls.ws[0]).toMatchObject({end_time: '2026-01-02T00:00:00.000Z', types: ['change']});
  });

  test('asks nothing when no id is left', async () => {
    const {hass, api} = setup();
    expect(await api.statistics([undefined, null, ''], 'hour', START, ['mean'])).toEqual({});
    expect(hass.calls.ws).toEqual([]);
  });

  test('reads start and end as milliseconds, whether Home Assistant sent a number or an ISO string', async () => {
    const {hass, api} = setup();
    hass.replies.set('recorder/statistics_during_period', () => ({
      'sensor.a': [
        {
          start: 1767225600000,
          end: 1767229200000,
          mean: 1.5,
          min: 1,
          max: 2,
          change: null,
          sum: 9,
          state: 3,
          extra: 'x',
        },
        {start: '2026-01-01T01:00:00+00:00', end: '2026-01-01T02:00:00+00:00', mean: null},
      ],
    }));
    expect(await api.statistics(['sensor.a'], 'hour', START, ['mean'])).toEqual({
      'sensor.a': [
        {start: 1767225600000, end: 1767229200000, mean: 1.5, min: 1, max: 2, change: null, sum: 9, state: 3},
        {start: 1767229200000, end: 1767232800000, mean: null},
      ],
    });
  });

  test('an empty reply is an empty record', async () => {
    const {hass, api} = setup();
    hass.replies.set('recorder/statistics_during_period', () => null);
    expect(await api.statistics(['sensor.a'], 'hour', START, ['mean'])).toEqual({});
  });
});

describe('history', () => {
  test('sends the minimal message the sensor sheet and the weather sheet send', async () => {
    const {hass, api} = setup();
    await api.history(['binary_sensor.door'], START, {minimal: true, attributes: false});
    expect(hass.calls.ws).toEqual([
      {
        type: 'history/history_during_period',
        start_time: '2026-01-01T00:00:00.000Z',
        entity_ids: ['binary_sensor.door'],
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      },
    ]);
  });

  test('sends the full message the heat pump loads send, and the end time when there is one', async () => {
    const {hass, api} = setup();
    await api.history(['climate.pump'], START, {minimal: false, attributes: true, end: END});
    expect(hass.calls.ws).toEqual([
      {
        type: 'history/history_during_period',
        start_time: '2026-01-01T00:00:00.000Z',
        entity_ids: ['climate.pump'],
        minimal_response: false,
        no_attributes: false,
        significant_changes_only: false,
        end_time: '2026-01-02T00:00:00.000Z',
      },
    ]);
  });

  test('reads the minimal shape: seconds to milliseconds, lu else lc, lc else lu', async () => {
    const {hass, api} = setup();
    hass.replies.set('history/history_during_period', () => ({
      'binary_sensor.door': [
        {s: 'on', a: {friendly_name: 'Door'}, lu: 1767225601, lc: 1767225600},
        {s: 'off', lc: 1767225700},
        {s: 'on', lu: 1767225800},
        {s: 'off'},
      ],
    }));
    expect(await api.history(['binary_sensor.door'], START, {minimal: true, attributes: false})).toEqual({
      'binary_sensor.door': [
        {state: 'on', lastUpdated: 1767225601000, lastChanged: 1767225600000, attributes: {friendly_name: 'Door'}},
        {state: 'off', lastUpdated: 1767225700000, lastChanged: 1767225700000},
        {state: 'on', lastUpdated: 1767225800000, lastChanged: 1767225800000},
        {state: 'off', lastUpdated: 0, lastChanged: 0},
      ],
    });
  });

  test('reads the full shape: ISO strings or numbers to milliseconds, attributes kept', async () => {
    const {hass, api} = setup();
    hass.replies.set('history/history_during_period', () => ({
      'climate.pump': [
        {
          state: 'heat',
          attributes: {current_temperature: 21},
          last_updated: '2026-01-01T00:00:01+00:00',
          last_changed: '2026-01-01T00:00:00+00:00',
        },
        {state: 'off', last_updated: 1767225700000, last_changed: 1767225700000},
      ],
    }));
    expect(await api.history(['climate.pump'], START, {minimal: false, attributes: true})).toEqual({
      'climate.pump': [
        {state: 'heat', lastUpdated: 1767225601000, lastChanged: 1767225600000, attributes: {current_temperature: 21}},
        {state: 'off', lastUpdated: 1767225700000, lastChanged: 1767225700000},
      ],
    });
  });

  test('an empty reply is an empty record', async () => {
    const {hass, api} = setup();
    hass.replies.set('history/history_during_period', () => undefined);
    expect(await api.history(['climate.pump'], START, {minimal: false, attributes: true})).toEqual({});
  });
});

describe('system data', () => {
  test('gets the value under the key', async () => {
    const {hass, api} = setup();
    hass.replies.set('frontend/get_system_data', () => ({value: {light_order: ['a', 'b'], light_links: [['a', 'b']]}}));
    expect(await api.getSystemData('home_panel')).toEqual({light_order: ['a', 'b'], light_links: [['a', 'b']]});
    expect(hass.calls.ws).toEqual([{type: 'frontend/get_system_data', key: 'home_panel'}]);
  });

  test('a house seeded with the saved config answers for its key and for no other', async () => {
    const saved = {version: 1, config: {people: ['Alex']}};
    const {api} = setup({systemData: {home_panel_config: saved}});
    expect(await api.getSystemData('home_panel_config')).toEqual(saved);
    expect(await api.getSystemData('home_panel')).toBeNull();
  });

  test('is null when nothing is set, or when there is no reply', async () => {
    const {hass, api} = setup();
    expect(await api.getSystemData('home_panel')).toBeNull();
    hass.replies.set('frontend/get_system_data', () => null);
    expect(await api.getSystemData('home_panel')).toBeNull();
  });

  test('a read that opts out of the staleness check resolves although the config changed meanwhile', async () => {
    const ctx = setup();
    let release = () => {};
    ctx.hass.replies.set(
      'frontend/get_system_data',
      () =>
        new Promise(resolve => {
          release = () => resolve({value: {light_order: ['a']}});
        }),
    );
    const asked = ctx.api.getSystemData('home_panel', {stale: false});
    ctx.store.setPanelConfig({people: ['x']});
    release();
    await expect(asked).resolves.toEqual({light_order: ['a']});
    expect(ctx.hass.calls.ws).toEqual([{type: 'frontend/get_system_data', key: 'home_panel'}]);
  });

  test('sets the value under the key', async () => {
    const {hass, api} = setup();
    await api.setSystemData('home_panel', {light_order: null, light_links: [['a', 'b']]});
    expect(hass.calls.ws).toEqual([
      {type: 'frontend/set_system_data', key: 'home_panel', value: {light_order: null, light_links: [['a', 'b']]}},
    ]);
  });
});

describe('user data (spec 41)', () => {
  test("gets the person's value under the key, from the fake's memory", async () => {
    const {hass, api} = setup();
    hass.userData.home_panel = {look: {theme: 'dark'}};
    expect(await api.getUserData('home_panel')).toEqual({look: {theme: 'dark'}});
    expect(hass.calls.ws).toEqual([{type: 'frontend/get_user_data', key: 'home_panel'}]);
  });

  test('is null when nothing is set, or when there is no reply', async () => {
    const {hass, api} = setup();
    expect(await api.getUserData('home_panel')).toBeNull();
    hass.replies.set('frontend/get_user_data', () => null);
    expect(await api.getUserData('home_panel')).toBeNull();
  });

  test('sets the value under the key, and a read then has it', async () => {
    const {hass, api} = setup();
    await api.setUserData('home_panel', {look: {text: 'large'}});
    expect(hass.calls.ws).toEqual([
      {type: 'frontend/set_user_data', key: 'home_panel', value: {look: {text: 'large'}}},
    ]);
    expect(hass.userData).toEqual({home_panel: {look: {text: 'large'}}});
    expect(await api.getUserData('home_panel')).toEqual({look: {text: 'large'}});
  });

  test('a read that opts out of the staleness check resolves although the config changed meanwhile', async () => {
    const ctx = setup();
    let release = () => {};
    ctx.hass.replies.set(
      'frontend/get_user_data',
      () =>
        new Promise(resolve => {
          release = () => resolve({value: {look: {theme: 'light'}}});
        }),
    );
    const asked = ctx.api.getUserData('home_panel', {stale: false});
    ctx.store.setPanelConfig({people: ['x']});
    release();
    await expect(asked).resolves.toEqual({look: {theme: 'light'}});
  });
});

describe('automation traces', () => {
  const summary = {
    item_id: 'a1',
    run_id: 'r1',
    timestamp: {start: '2026-01-01T00:00:00+00:00', finish: '2026-01-01T00:00:01+00:00'},
    state: 'stopped',
    script_execution: 'finished',
    last_step: 'action/0',
  };

  test('lists the runs of a domain', async () => {
    const {hass, api} = setup();
    hass.replies.set('trace/list', () => [summary]);
    expect(await api.traceList('automation')).toEqual([summary]);
    expect(hass.calls.ws).toEqual([{type: 'trace/list', domain: 'automation'}]);
  });

  test('a missing list is an empty list', async () => {
    const {hass, api} = setup();
    hass.replies.set('trace/list', () => null);
    expect(await api.traceList('automation')).toEqual([]);
  });

  test('gets one trace', async () => {
    const {hass, api} = setup();
    const trace = {trace: {'trigger/0': [{timestamp: '2026-01-01T00:00:00+00:00'}]}, last_step: 'action/0'};
    hass.replies.set('trace/get', () => trace);
    expect(await api.traceGet('automation', 'a1', 'r1')).toEqual(trace);
    expect(hass.calls.ws).toEqual([{type: 'trace/get', domain: 'automation', item_id: 'a1', run_id: 'r1'}]);
  });

  test('a missing trace is an empty one', async () => {
    const {hass, api} = setup();
    hass.replies.set('trace/get', () => undefined);
    expect(await api.traceGet('automation', 'a1', 'r1')).toEqual({});
  });

  test('gets the configuration of an automation', async () => {
    const {hass, api} = setup();
    hass.replies.set('automation/config', () => ({config: {alias: 'Porch light', triggers: []}}));
    expect(await api.automationConfig('automation.porch')).toEqual({config: {alias: 'Porch light', triggers: []}});
    expect(hass.calls.ws).toEqual([{type: 'automation/config', entity_id: 'automation.porch'}]);
  });

  test('a missing configuration is null, so the caller falls back to the trace', async () => {
    const {hass, api} = setup();
    hass.replies.set('automation/config', () => null);
    expect((await api.automationConfig('automation.porch')).config).toBeNull();
  });

  test('a reply that is the bare configuration is read as the configuration', async () => {
    const {hass, api} = setup();
    hass.replies.set('automation/config', () => ({alias: 'Porch light', triggers: []}));
    expect(await api.automationConfig('automation.porch')).toEqual({config: {alias: 'Porch light', triggers: []}});
  });
});

describe('lovelace resources', () => {
  test('lists them', async () => {
    const {hass, api} = setup();
    const rs = [{id: 'x', url: '/hacsfiles/a/a.js', type: 'module'}];
    hass.replies.set('lovelace/resources', () => rs);
    expect(await api.lovelaceResources()).toEqual(rs);
    expect(hass.calls.ws).toEqual([{type: 'lovelace/resources'}]);
  });

  test('an answer that is not a list is an empty list', async () => {
    const {hass, api} = setup();
    hass.replies.set('lovelace/resources', () => ({}));
    expect(await api.lovelaceResources()).toEqual([]);
  });
});

describe('subscribeForecast', () => {
  const forecast: ForecastEntry[] = [{datetime: '2026-01-01T12:00:00+00:00', condition: 'sunny', temperature: 3}];

  test('sends the message, forwards the forecast and returns the unsubscribe function', async () => {
    const unsubscribe = vi.fn(() => Promise.resolve());
    const subscribeMessage = vi.fn((cb: (m: unknown) => void) => {
      cb({forecast});
      cb({});
      cb(null);
      return Promise.resolve(unsubscribe);
    });
    const {api} = setup({connection: {subscribeMessage}});
    const cb = vi.fn();
    const off = await api.subscribeForecast('weather.home', 'hourly', cb);
    expect(subscribeMessage).toHaveBeenCalledWith(expect.any(Function), {
      type: 'weather/subscribe_forecast',
      forecast_type: 'hourly',
      entity_id: 'weather.home',
    });
    expect(cb.mock.calls).toEqual([[forecast], [[]], [[]]]);
    off();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  test('rejects when the hass has no connection', async () => {
    const {api} = setup();
    await expect(api.subscribeForecast('weather.home', 'daily', vi.fn())).rejects.toThrow(/no live connection/);
  });
});

describe('calendarEvents', () => {
  const START = new Date('2026-11-07T05:00:00.000Z');
  const END = new Date('2026-11-14T05:00:00.000Z');
  const wire = {
    events: [
      {
        summary: 'Dentist',
        start: '2026-11-09T15:30:00-05:00',
        end: '2026-11-09T16:30:00-05:00',
        location: 'Clinic',
        uid: 'a',
      },
      {summary: 'Recycling pickup', start: '2026-11-09', end: '2026-11-10', description: null, location: null},
      {start: '2026-11-10T09:00:00Z', end: '', summary: null},
      {summary: 'Open end', start: '2026-11-12', end: ''},
    ],
  };

  /** A connection whose first message is sent when `send` is called (or at once with `first`). */
  const connect = (first?: unknown) => {
    const unsubscribe = vi.fn(() => Promise.resolve());
    let send: (m: unknown) => void = () => {};
    const subscribeMessage = vi.fn((cb: (m: unknown) => void) => {
      send = cb;
      if (first !== undefined) cb(first);
      return Promise.resolve(unsubscribe);
    });
    return {unsubscribe, subscribeMessage, send: (m: unknown) => send(m)};
  };

  test('opens the calendar’s subscription between the two instants, reads the first message, and lets go of it', async () => {
    const connection = connect();
    const {api} = setup({connection: {subscribeMessage: connection.subscribeMessage}});
    const events = api.calendarEvents('calendar.family', START, END);
    await Promise.resolve();
    expect(connection.subscribeMessage).toHaveBeenCalledWith(expect.any(Function), {
      type: 'calendar/event/subscribe',
      entity_id: 'calendar.family',
      start: '2026-11-07T05:00:00.000Z',
      end: '2026-11-14T05:00:00.000Z',
    });
    connection.send(wire);
    expect(await events).toEqual([
      {
        uid: 'a',
        summary: 'Dentist',
        location: 'Clinic',
        allDay: false,
        start: Date.parse('2026-11-09T20:30:00Z'),
        end: Date.parse('2026-11-09T21:30:00Z'),
      },
      {
        uid: null,
        summary: 'Recycling pickup',
        location: null,
        allDay: true,
        startDay: '2026-11-09',
        endDay: '2026-11-10',
      },
      {
        uid: null,
        summary: '',
        location: null,
        allDay: false,
        start: Date.parse('2026-11-10T09:00:00Z'),
        end: Date.parse('2026-11-10T09:00:00Z'),
      },
      {uid: null, summary: 'Open end', location: null, allDay: true, startDay: '2026-11-12', endDay: '2026-11-12'},
    ]);
    expect(connection.unsubscribe).toHaveBeenCalledTimes(1);
    // a later message of the same subscription (Home Assistant sends one when the calendar changes) is not heard, and nothing is let go of twice
    connection.send({events: []});
    await Promise.resolve();
    expect(connection.unsubscribe).toHaveBeenCalledTimes(1);
  });

  test('a first message that comes before the subscription is known still lets go of it', async () => {
    const connection = connect({events: []});
    const {api} = setup({connection: {subscribeMessage: connection.subscribeMessage}});
    expect(await api.calendarEvents('calendar.family', START, END)).toEqual([]);
    await Promise.resolve();
    expect(connection.unsubscribe).toHaveBeenCalledTimes(1);
  });

  test('a message with an empty list is an empty list; one with no list at all (null, absent, or no message) is a failure, not a calendar with nothing on', async () => {
    const empty = connect({events: []});
    expect(
      await setup({connection: {subscribeMessage: empty.subscribeMessage}}).api.calendarEvents(
        'calendar.family',
        START,
        END,
      ),
    ).toEqual([]);
    for (const message of [{events: null}, {}, null]) {
      const connection = connect(message);
      const {api} = setup({connection: {subscribeMessage: connection.subscribeMessage}});
      await expect(api.calendarEvents('calendar.family', START, END)).rejects.toThrow(/no events/);
      await Promise.resolve();
      expect(connection.unsubscribe).toHaveBeenCalledTimes(1);
    }
  });

  describe('a calendar that does not answer', () => {
    afterEach(() => vi.useRealTimers());

    test('rejects after 15 seconds and lets go of the subscription', async () => {
      vi.useFakeTimers();
      const connection = connect();
      const {api} = setup({connection: {subscribeMessage: connection.subscribeMessage}});
      const events = api.calendarEvents('calendar.family', START, END);
      const failed = expect(events).rejects.toThrow(/did not answer/);
      await vi.advanceTimersByTimeAsync(CALENDAR_TIMEOUT_MS - 1);
      expect(connection.unsubscribe).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      await failed;
      expect(connection.unsubscribe).toHaveBeenCalledTimes(1);
    });

    test('an answer in time stops the timer', async () => {
      vi.useFakeTimers();
      const connection = connect({events: []});
      const {api} = setup({connection: {subscribeMessage: connection.subscribeMessage}});
      await expect(api.calendarEvents('calendar.family', START, END)).resolves.toEqual([]);
      expect(vi.getTimerCount()).toBe(0);
    });

    test('a subscription that is not known when it times out is let go of when it is', async () => {
      vi.useFakeTimers();
      const unsubscribe = vi.fn();
      let known!: (u: () => void) => void;
      const subscribeMessage = vi.fn(() => new Promise<() => void>(resolve => (known = resolve)));
      const {api} = setup({connection: {subscribeMessage}});
      const failed = expect(api.calendarEvents('calendar.family', START, END)).rejects.toThrow(/did not answer/);
      await vi.advanceTimersByTimeAsync(CALENDAR_TIMEOUT_MS);
      await failed;
      known(unsubscribe);
      await vi.advanceTimersByTimeAsync(0);
      expect(unsubscribe).toHaveBeenCalledTimes(1);
    });
  });

  describe('a signal', () => {
    test('aborted before the call rejects with a Cancelled and subscribes to nothing', async () => {
      const connection = connect();
      const {api} = setup({connection: {subscribeMessage: connection.subscribeMessage}});
      const controller = new AbortController();
      controller.abort();
      await expect(
        api.calendarEvents('calendar.family', START, END, {signal: controller.signal}),
      ).rejects.toBeInstanceOf(Cancelled);
      expect(connection.subscribeMessage).not.toHaveBeenCalled();
    });

    test('aborted while waiting rejects with a Cancelled and lets go of the subscription', async () => {
      const connection = connect();
      const {api} = setup({connection: {subscribeMessage: connection.subscribeMessage}});
      const controller = new AbortController();
      const events = api.calendarEvents('calendar.family', START, END, {signal: controller.signal});
      await Promise.resolve();
      controller.abort();
      await expect(events).rejects.toBeInstanceOf(Cancelled);
      expect(connection.unsubscribe).toHaveBeenCalledTimes(1);
    });

    test('aborted as the answer comes wins over the answer; a signal never aborted answers as usual', async () => {
      const controller = new AbortController();
      const connection = connect();
      const {api} = setup({connection: {subscribeMessage: connection.subscribeMessage}});
      const events = api.calendarEvents('calendar.family', START, END, {signal: controller.signal});
      await Promise.resolve();
      connection.send({events: []});
      controller.abort();
      await expect(events).rejects.toBeInstanceOf(Cancelled);
      const calm = connect({events: []});
      const other = setup({connection: {subscribeMessage: calm.subscribeMessage}}).api;
      await expect(
        other.calendarEvents('calendar.family', START, END, {signal: new AbortController().signal}),
      ).resolves.toEqual([]);
    });
  });

  test('a subscription that cannot be let go of, its connection being gone, does not spoil the answer', async () => {
    const connection = connect({events: []});
    connection.unsubscribe.mockImplementation(() => Promise.reject(new Error('the connection is closed')));
    const {api} = setup({connection: {subscribeMessage: connection.subscribeMessage}});
    expect(await api.calendarEvents('calendar.family', START, END)).toEqual([]);
    await Promise.resolve();
    expect(connection.unsubscribe).toHaveBeenCalledTimes(1);
  });

  test('a calendar that cannot be subscribed to rejects with Home Assistant’s reason', async () => {
    const subscribeMessage = vi.fn(() =>
      Promise.reject(Object.assign(new Error('Entity not found'), {code: 'not_found'})),
    );
    const {api} = setup({connection: {subscribeMessage: subscribeMessage}});
    await expect(api.calendarEvents('calendar.gone', START, END)).rejects.toMatchObject({message: 'Entity not found'});
  });

  test('rejects when the hass has no connection', async () => {
    const {api} = setup();
    await expect(api.calendarEvents('calendar.family', START, END)).rejects.toThrow(/no live connection/);
  });

  test.each([
    ['is dropped', undefined],
    ['is kept when the caller takes any reply', {stale: false}],
  ])('a reply of a config that was replaced meanwhile %s', async (_name, options) => {
    const connection = connect();
    const {api, store} = setup({connection: {subscribeMessage: connection.subscribeMessage}});
    const events = api.calendarEvents('calendar.family', START, END, options);
    await Promise.resolve();
    store.setPanelConfig({people: ['x']});
    connection.send(wire);
    if (options) expect(await events).toHaveLength(4);
    else await expect(events).rejects.toBeInstanceOf(StaleReply);
    expect(connection.unsubscribe).toHaveBeenCalledTimes(1);
  });
});

describe('subscribeTodoItems', () => {
  test('sends the message and reads each item: done is its status, an item with no uid or no text is dropped', async () => {
    const unsubscribe = vi.fn(() => Promise.resolve());
    const subscribeMessage = vi.fn((cb: (m: unknown) => void) => {
      cb({
        items: [
          {uid: 'a', summary: 'Milk', status: 'needs_action'},
          {uid: 'b', summary: 'Bread', status: 'completed', due: '2026-12-02'},
          {uid: 'c', summary: 'Eggs', status: 'needs_action', due: null},
          {summary: 'No uid', status: 'needs_action'},
          {uid: 'd', status: 'needs_action'},
          null,
        ],
      });
      cb({});
      cb({items: 'none'});
      cb(null);
      return Promise.resolve(unsubscribe);
    });
    const {api} = setup({connection: {subscribeMessage}});
    const cb = vi.fn();
    const off = await api.subscribeTodoItems('todo.shopping_list', cb);
    expect(subscribeMessage).toHaveBeenCalledWith(expect.any(Function), {
      type: 'todo/item/subscribe',
      entity_id: 'todo.shopping_list',
    });
    expect(cb.mock.calls).toEqual([
      [
        [
          {uid: 'a', summary: 'Milk', done: false, due: null},
          {uid: 'b', summary: 'Bread', done: true, due: '2026-12-02'},
          {uid: 'c', summary: 'Eggs', done: false, due: null},
        ],
      ],
      [[]],
      [[]],
      [[]],
    ]);
    off();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  test('rejects when the hass has no connection', async () => {
    const {api} = setup();
    await expect(api.subscribeTodoItems('todo.x', vi.fn())).rejects.toThrow(/no live connection/);
  });
});

describe('subscribeRepairs', () => {
  const issue = (over: object) => ({
    domain: 'demo',
    issue_id: 'old_setting',
    severity: 'warning',
    created: '2026-12-01T12:00:00+00:00',
    ignored: false,
    dismissed_version: null,
    ...over,
  });

  test('lists the repairs: ignored, dismissed and nameless ones are dropped, an unknown severity is a warning, created is in ms', async () => {
    const unsubscribe = vi.fn(() => Promise.resolve());
    const subscribeMessage = vi.fn(() => Promise.resolve(unsubscribe));
    const {hass, api} = setup({connection: {subscribeMessage}});
    hass.replies.set('repairs/list_issues', () => ({
      issues: [
        issue({}),
        issue({issue_id: 'critical_one', severity: 'critical'}),
        issue({issue_id: 'error_one', severity: 'error', created: undefined}),
        issue({issue_id: 'odd', severity: 'urgent', created: 'not a date'}),
        issue({issue_id: 'ignored', ignored: true}),
        issue({issue_id: 'dismissed', dismissed_version: '2026.11.0'}),
        issue({issue_id: undefined}),
        issue({domain: undefined}),
        null,
      ],
    }));
    const cb = vi.fn();
    const off = await api.subscribeRepairs(cb);
    expect(hass.calls.ws).toEqual([{type: 'repairs/list_issues'}]);
    expect(subscribeMessage).toHaveBeenCalledWith(expect.any(Function), {
      type: 'subscribe_events',
      event_type: 'repairs_issue_registry_updated',
    });
    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb.mock.calls[0][0]).toEqual([
      {domain: 'demo', id: 'old_setting', severity: 'warning', created: Date.parse('2026-12-01T12:00:00Z')},
      {domain: 'demo', id: 'critical_one', severity: 'critical', created: Date.parse('2026-12-01T12:00:00Z')},
      {domain: 'demo', id: 'error_one', severity: 'error', created: 0},
      {domain: 'demo', id: 'odd', severity: 'warning', created: 0},
    ]);
    off();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  test('reads a reply with no list as no repairs', async () => {
    const {hass, api} = setup({connection: {subscribeMessage: () => Promise.resolve(() => undefined)}});
    hass.replies.set('repairs/list_issues', () => null);
    const cb = vi.fn();
    await api.subscribeRepairs(cb);
    expect(cb).toHaveBeenCalledWith([]);
  });

  test('lists again at each event and calls back', async () => {
    let heard: () => void = () => undefined;
    const subscribeMessage = vi.fn((cb: () => void) => {
      heard = cb;
      return Promise.resolve(() => undefined);
    });
    const {hass, api} = setup({connection: {subscribeMessage}});
    let list = [issue({})];
    hass.replies.set('repairs/list_issues', () => ({issues: list}));
    const cb = vi.fn();
    await api.subscribeRepairs(cb);
    list = [];
    heard();
    await vi.waitFor(() => expect(cb).toHaveBeenCalledTimes(2));
    expect(cb.mock.calls[1][0]).toEqual([]);
    expect(hass.calls.ws).toHaveLength(2);
  });

  test('a list that answers after a newer one is dropped: the last list wins', async () => {
    let heard: () => void = () => undefined;
    const subscribeMessage = vi.fn((cb: () => void) => {
      heard = cb;
      return Promise.resolve(() => undefined);
    });
    const {hass, api} = setup({connection: {subscribeMessage}});
    const answers: Array<(v: unknown) => void> = [];
    let first = true;
    hass.replies.set('repairs/list_issues', () => {
      if (first) {
        first = false;
        return {issues: []};
      }
      return new Promise(resolve => answers.push(resolve));
    });
    const cb = vi.fn();
    await api.subscribeRepairs(cb);
    heard();
    heard();
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    answers[1]({issues: [issue({issue_id: 'newer'})]});
    await vi.waitFor(() => expect(cb).toHaveBeenCalledTimes(2));
    answers[0]({issues: [issue({issue_id: 'older'})]});
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(cb).toHaveBeenCalledTimes(2);
    expect((cb.mock.calls[1][0] as Array<{id: string}>).map(i => i.id)).toEqual(['newer']);
  });

  test('a list that fails again is warned about and the subscription goes on; a first list that fails rejects', async () => {
    let heard: () => void = () => undefined;
    const subscribeMessage = vi.fn((cb: () => void) => {
      heard = cb;
      return Promise.resolve(() => undefined);
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const {hass, api} = setup({connection: {subscribeMessage}});
    let fail = false;
    hass.replies.set('repairs/list_issues', () => {
      if (fail) return Promise.reject(Object.assign(new Error('no luck'), {code: 'unknown_error'}));
      return {issues: []};
    });
    const cb = vi.fn();
    await api.subscribeRepairs(cb);
    fail = true;
    heard();
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith(expect.stringContaining('no luck')));
    expect(cb).toHaveBeenCalledTimes(1);
    await expect(api.subscribeRepairs(vi.fn())).rejects.toMatchObject({message: 'no luck'});
    warn.mockRestore();
  });

  test('rejects when the hass has no connection', async () => {
    const {api} = setup();
    await expect(api.subscribeRepairs(vi.fn())).rejects.toThrow(/no live connection/);
  });
});

describe('runService', () => {
  test('forwards the domain, the service and the data', async () => {
    const {hass, api} = setup();
    await expect(api.runService('media_player', 'turn_on', {entity_id: 'media_player.tv'})).resolves.toBeUndefined();
    expect(hass.calls.service).toEqual([
      {domain: 'media_player', service: 'turn_on', data: {entity_id: 'media_player.tv'}},
    ]);
  });

  test('lets the error of Home Assistant through', async () => {
    const {api} = setup({callService: () => Promise.reject(new Error('Service not found'))});
    await expect(api.runService('light', 'turn_on')).rejects.toThrow('Service not found');
  });

  test('on a look-only screen it rejects with a LookOnly and sends nothing (ADR 0052)', async () => {
    const {hass, api} = setup();
    expect(api.lookOnly).toBe(false);
    api.lookOnly = true;
    const refused = api.runService('light', 'turn_on', {entity_id: 'light.hall'});
    await expect(refused).rejects.toBeInstanceOf(LookOnly);
    await expect(refused).rejects.not.toBeInstanceOf(StaleReply);
    expect(hass.calls.service).toEqual([]);

    api.lookOnly = false;
    await api.runService('light', 'turn_on', {entity_id: 'light.hall'});
    expect(hass.calls.service).toEqual([{domain: 'light', service: 'turn_on', data: {entity_id: 'light.hall'}}]);
  });

  test('a look-only screen refuses before it looks for a connection', async () => {
    const api = createApi(createStore({defaultTimeZone: 'UTC', resolve: resolveConfig}));
    api.lookOnly = true;
    await expect(api.runService('light', 'turn_on')).rejects.toBeInstanceOf(LookOnly);
  });

  test('a look-only screen still reads', async () => {
    const {hass, api} = setup();
    api.lookOnly = true;
    await api.getSystemData('home_panel');
    expect(hass.calls.ws).toEqual([{type: 'frontend/get_system_data', key: 'home_panel'}]);
  });
});

describe('listUsers', () => {
  test('sends config/auth/list and reads the people by name, without system users and inactive ones, an admin marked', async () => {
    const {hass, api} = setup();
    hass.replies.set('config/auth/list', () => [
      {
        id: 'u3',
        name: 'Sam Example',
        is_owner: false,
        is_active: true,
        system_generated: false,
        group_ids: ['system-users'],
      },
      {
        id: 'u1',
        name: 'Alex Example',
        is_owner: true,
        is_active: true,
        system_generated: false,
        group_ids: ['system-users'],
      },
      {id: 'u2', name: 'Robin Example', is_active: true, system_generated: false, group_ids: ['system-admin']},
      {id: 'u4', name: 'Supervisor', is_active: true, system_generated: true, group_ids: ['system-admin']},
      {id: 'u5', name: 'Old Guest', is_active: false, system_generated: false, group_ids: ['system-users']},
      {id: 'u6', name: null, username: 'kiosk', is_active: true, system_generated: false},
      {id: 'u7', is_active: true, system_generated: false},
      {name: 'No id'},
    ]);
    await expect(api.listUsers()).resolves.toEqual([
      {id: 'u1', name: 'Alex Example', admin: true},
      {id: 'u6', name: 'kiosk', admin: false},
      {id: 'u2', name: 'Robin Example', admin: true},
      {id: 'u3', name: 'Sam Example', admin: false},
      {id: 'u7', name: 'u7', admin: false},
    ]);
    expect(hass.calls.ws).toEqual([{type: 'config/auth/list'}]);
  });

  test('a reply that is no list is nobody', async () => {
    const {hass, api} = setup();
    hass.replies.set('config/auth/list', () => ({}));
    await expect(api.listUsers()).resolves.toEqual([]);
  });
});

describe('manifests', () => {
  test('sends manifest/list and reads the domain, iot_class and dependencies, a row with no domain left out', async () => {
    const {hass, api} = setup();
    hass.replies.set('manifest/list', () => [
      {domain: 'acme_cloud', name: 'Acme', iot_class: 'cloud_push', dependencies: ['http']},
      {domain: 'acme_local', iot_class: null, dependencies: null},
      {domain: 'acme_bare'},
      {name: 'No domain', iot_class: 'local_push'},
      null,
    ]);
    await expect(api.manifests()).resolves.toEqual([
      {domain: 'acme_cloud', iotClass: 'cloud_push', dependencies: ['http']},
      {domain: 'acme_local', iotClass: null, dependencies: []},
      {domain: 'acme_bare', iotClass: null, dependencies: []},
    ]);
    expect(hass.calls.ws).toEqual([{type: 'manifest/list'}]);
  });

  test('a reply that is no list is no manifest', async () => {
    const {hass, api} = setup();
    hass.replies.set('manifest/list', () => ({}));
    await expect(api.manifests()).resolves.toEqual([]);
  });

  test('a reply that comes after the config changed is dropped, unless the caller takes any reply', async () => {
    const {hass, store, api} = setup();
    hass.replies.set('manifest/list', () => [{domain: 'acme_cloud', iot_class: 'cloud_push'}]);
    const stale = api.manifests();
    const any = api.manifests({stale: false});
    store.setPanelConfig({people: ['x']});
    await expect(stale).rejects.toBeInstanceOf(StaleReply);
    await expect(any).resolves.toHaveLength(1);
  });
});

describe('uploadImage', () => {
  test("sends the picture as the form's `file` to Home Assistant's image upload and answers its id", async () => {
    const {hass, api} = setup();
    const photo = new Blob([new Uint8Array([1, 2, 3])], {type: 'image/jpeg'});
    await expect(api.uploadImage(photo)).resolves.toEqual({id: 'upload-1'});
    expect(hass.uploads).toHaveLength(1);
    expect(hass.uploads[0]?.type).toBe('image/jpeg');
    expect(hass.uploads[0]?.size).toBe(3);
    expect(hass.calls.ws).toEqual([]);
  });

  test('rejects when Home Assistant refuses the picture, or answers no id', async () => {
    const photo = new Blob(['x'], {type: 'image/jpeg'});
    const refused = setup({fetchWithAuth: () => Promise.resolve(new Response('Only jpeg', {status: 400}))});
    await expect(refused.api.uploadImage(photo)).rejects.toThrow('refused');
    const empty = setup({fetchWithAuth: () => Promise.resolve(Response.json({}))});
    await expect(empty.api.uploadImage(photo)).rejects.toThrow('no picture');
  });

  test('rejects, sending nothing, when this Home Assistant cannot take an upload', async () => {
    const {hass, api} = setup({fetchWithAuth: undefined});
    await expect(api.uploadImage(new Blob(['x'], {type: 'image/jpeg'}))).rejects.toThrow('cannot take an upload');
    expect(hass.uploads).toEqual([]);
  });

  test('is a write that look-only does not stop: a photo is the look, not a control', async () => {
    const {api} = setup();
    api.lookOnly = true;
    await expect(api.uploadImage(new Blob(['x'], {type: 'image/jpeg'}))).resolves.toEqual({id: 'upload-1'});
  });
});

describe('generateData', () => {
  const STRUCTURE = {form: {selector: {select: {options: ['series', 'event']}}, required: true}};
  const PLAN = {form: 'series', sensor: 'sensor.attic_temperature', period: 'week', test: 'none'};

  test('sends ai_task.generate_data asking for the response, and returns the response data as it came', async () => {
    const {hass, api} = setup({aiTask: {replies: {'attic is warmest': PLAN}}});
    const data = await api.generateData('ai_task.assistant', 'When was the attic is warmest?', STRUCTURE, {
      taskName: 'Ask the history',
    });
    expect(data).toEqual(PLAN);
    expect(hass.calls.service).toEqual([
      {
        domain: 'ai_task',
        service: 'generate_data',
        data: {
          task_name: 'Ask the history',
          instructions: 'When was the attic is warmest?',
          entity_id: 'ai_task.assistant',
          structure: STRUCTURE,
        },
        notifyOnError: false,
        returnResponse: true,
      },
    ]);
  });

  test('names the task when the caller does not, and answers an unknown question with the unsupported form', async () => {
    const {hass, api} = setup();
    expect(await api.generateData('ai_task.assistant', 'anything', STRUCTURE)).toEqual({form: 'unsupported'});
    expect(hass.calls.service[0]).toMatchObject({data: {task_name: 'Home panel'}});
  });

  test('rejects with StaleReply when the config changed meanwhile, and takes the reply when stale is false', async () => {
    const {api, store, hass} = setup();
    const releases: Array<() => void> = [];
    const slow = hass.callService.bind(hass);
    hass.callService = (...args) =>
      new Promise(resolve => {
        releases.push(() => resolve(slow(...args)));
      });
    const stale = api.generateData('ai_task.assistant', 'q', STRUCTURE);
    const fresh = api.generateData('ai_task.assistant', 'q', STRUCTURE, {stale: false});
    store.setPanelConfig({people: ['x']});
    releases.forEach(release => release());
    await expect(stale).rejects.toBeInstanceOf(StaleReply);
    await expect(fresh).resolves.toEqual({form: 'unsupported'});
  });

  test('rejects with Cancelled, and sends nothing, when the signal is already aborted', async () => {
    const {hass, api} = setup();
    const err = await api.generateData('e', 'q', STRUCTURE, {signal: AbortSignal.abort()}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Cancelled);
    expect(err).toMatchObject({name: 'Cancelled'});
    expect(hass.calls.service).toEqual([]);
  });

  /** What a call settled with, in order: a call that settles twice shows as two entries. */
  function outcomes(asked: Promise<unknown>) {
    const seen: unknown[] = [];
    asked.then(
      value => seen.push(value),
      (error: unknown) => seen.push(error),
    );
    return seen;
  }
  const later = () => new Promise(resolve => setTimeout(resolve, 0));

  test('rejects with Cancelled as soon as the signal aborts: it settles once, and the late reply changes nothing', async () => {
    const {api, hass} = setup();
    let reply: (value: unknown) => void = () => {};
    hass.callService = () =>
      new Promise(resolve => {
        reply = resolve;
      });
    const controller = new AbortController();
    const asked = api.generateData('e', 'q', STRUCTURE, {signal: controller.signal});
    const seen = outcomes(asked);
    controller.abort();
    await later();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toBeInstanceOf(Cancelled);
    reply({response: {data: PLAN}});
    await later();
    expect(seen).toHaveLength(1);
  });

  test('a late rejection of an aborted call is dropped too: Cancelled stays the only outcome', async () => {
    const {api, hass} = setup();
    let fail: (reason: unknown) => void = () => {};
    hass.callService = () =>
      new Promise((_, reject) => {
        fail = reject;
      });
    const controller = new AbortController();
    const asked = api.generateData('e', 'q', STRUCTURE, {signal: controller.signal});
    const seen = outcomes(asked);
    controller.abort();
    await later();
    fail(new Error('too late'));
    await later();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toBeInstanceOf(Cancelled);
  });

  test('rejects with Cancelled when the signal aborts as the reply arrives, ahead of the stale check', async () => {
    const {api, hass, store} = setup();
    const controller = new AbortController();
    const asked = api.generateData('e', 'q', STRUCTURE, {signal: controller.signal});
    store.setPanelConfig({people: ['x']});
    controller.abort();
    expect(hass.calls.service).toHaveLength(1);
    await expect(asked).rejects.toBeInstanceOf(Cancelled);
  });

  test('a call that finished no longer listens to its signal', async () => {
    const {api} = setup();
    const controller = new AbortController();
    const remove = vi.spyOn(controller.signal, 'removeEventListener');
    await api.generateData('e', 'q', STRUCTURE, {signal: controller.signal});
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
  });

  test('lets the error of Home Assistant through', async () => {
    const {api} = setup({aiTask: {replies: {}, fail: true}});
    await expect(api.generateData('e', 'q', STRUCTURE)).rejects.toMatchObject({code: 'unknown_error'});
  });

  test('a reply without data is undefined, for the feature to refuse', async () => {
    const {api} = setup({callService: () => Promise.resolve({context: {}})});
    await expect(api.generateData('e', 'q', STRUCTURE)).resolves.toBeUndefined();
  });
});

describe('stale replies', () => {
  /** A reply the test resolves when it chooses, so the config can change while the call is in flight. */
  function held(type: string, value: unknown) {
    const ctx = setup();
    let release = () => {};
    ctx.hass.replies.set(
      type,
      () =>
        new Promise(resolve => {
          release = () => resolve(value);
        }),
    );
    return {...ctx, release: () => release()};
  }

  test('a read rejects with StaleReply, carrying both generations, when the config changed meanwhile', async () => {
    const {api, store, release} = held('recorder/statistics_during_period', {});
    const asked = api.statistics(['sensor.a'], 'hour', START, ['mean']);
    store.setPanelConfig({people: ['x']});
    release();
    const err = await asked.catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StaleReply);
    expect(err).toBeInstanceOf(Error);
    expect(err).toMatchObject({name: 'StaleReply', requested: 0, current: 1});
    expect((err as Error).message).toMatch(/generation 0.*at 1/);
  });

  test.each([
    [
      'history',
      'history/history_during_period',
      (api: ReturnType<typeof setup>['api']) => api.history(['a.b'], START, {minimal: true, attributes: false}),
    ],
    [
      'getSystemData',
      'frontend/get_system_data',
      (api: ReturnType<typeof setup>['api']) => api.getSystemData('home_panel'),
    ],
    ['getUserData', 'frontend/get_user_data', (api: ReturnType<typeof setup>['api']) => api.getUserData('home_panel')],
    ['traceList', 'trace/list', (api: ReturnType<typeof setup>['api']) => api.traceList('automation')],
    ['traceGet', 'trace/get', (api: ReturnType<typeof setup>['api']) => api.traceGet('automation', 'a', 'b')],
    [
      'automationConfig',
      'automation/config',
      (api: ReturnType<typeof setup>['api']) => api.automationConfig('automation.a'),
    ],
    ['lovelaceResources', 'lovelace/resources', (api: ReturnType<typeof setup>['api']) => api.lovelaceResources()],
  ])('%s is a read too', async (_name, type, call) => {
    const {api, store, release} = held(type, {});
    const asked = call(api);
    store.setPanelConfig({people: ['x']});
    release();
    await expect(asked).rejects.toBeInstanceOf(StaleReply);
  });

  test('a network error is the error of Home Assistant, not a StaleReply, even when the config changed meanwhile', async () => {
    const ctx = setup();
    let fail: (e: Error) => void = () => {};
    ctx.hass.replies.set(
      'history/history_during_period',
      () =>
        new Promise((_resolve, reject) => {
          fail = reject;
        }),
    );
    const asked = ctx.api.history(['a.b'], START, {minimal: true, attributes: false});
    ctx.store.setPanelConfig({people: ['x']});
    fail(new Error('connection lost'));
    const err = await asked.catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(StaleReply);
    expect(err).toMatchObject({message: 'connection lost'});
  });

  test('a read is not stale when the config is written again unchanged', async () => {
    const {api, store, release} = held('trace/list', []);
    store.setPanelConfig({people: ['x']});
    const asked = api.traceList('automation');
    store.setPanelConfig({people: ['x']});
    release();
    await expect(asked).resolves.toEqual([]);
  });

  test('setSystemData is a save: it resolves although the config changed meanwhile', async () => {
    const {api, store, release} = held('frontend/set_system_data', null);
    const saved = api.setSystemData('home_panel', {light_order: ['a']});
    store.setPanelConfig({people: ['x']});
    release();
    await expect(saved).resolves.toBeUndefined();
  });

  test('setUserData is a save: it resolves although the config changed meanwhile', async () => {
    const {api, store, release} = held('frontend/set_user_data', null);
    const saved = api.setUserData('home_panel', {look: {theme: 'dark'}});
    store.setPanelConfig({people: ['x']});
    release();
    await expect(saved).resolves.toBeUndefined();
  });

  test('runService resolves although the config changed meanwhile', async () => {
    const ctx = setup();
    let release = () => {};
    ctx.hass.callService = () =>
      new Promise<void>(resolve => {
        release = resolve;
      });
    const called = ctx.api.runService('light', 'turn_off');
    ctx.store.setPanelConfig({people: ['x']});
    release();
    await expect(called).resolves.toBeUndefined();
  });

  test('a subscription is never stale: the forecast arrives after the config changed', async () => {
    const forecast = [{datetime: '2026-01-01T12:00:00+00:00'}];
    let push: (m: unknown) => void = () => {};
    const {api, store} = setup({
      connection: {
        subscribeMessage: ((cb: (m: unknown) => void) => {
          push = cb;
          return Promise.resolve(() => Promise.resolve());
        }) as never,
      },
    });
    const cb = vi.fn();
    await api.subscribeForecast('weather.home', 'daily', cb);
    store.setPanelConfig({people: ['x']});
    push({forecast});
    expect(cb).toHaveBeenCalledWith(forecast);
  });
});

describe('before Home Assistant has handed over a hass', () => {
  test('every method rejects instead of throwing', async () => {
    const api = createApi(createStore({defaultTimeZone: 'UTC', resolve: resolveConfig}));
    await expect(api.traceList('automation')).rejects.toThrow('not connected');
    await expect(api.setSystemData('home_panel', {})).rejects.toThrow('not connected');
    await expect(api.setUserData('home_panel', {})).rejects.toThrow('not connected');
    await expect(api.runService('light', 'turn_on')).rejects.toThrow('not connected');
    await expect(api.subscribeForecast('weather.home', 'daily', vi.fn())).rejects.toThrow('not connected');
    await expect(api.calendarEvents('calendar.family', START, END)).rejects.toThrow('not connected');
    await expect(api.subscribeTodoItems('todo.x', vi.fn())).rejects.toThrow('not connected');
    await expect(api.subscribeRepairs(vi.fn())).rejects.toThrow('not connected');
  });
});

describe('the fake hass router', () => {
  test('answers each message with its typed default and logs it', async () => {
    const hass = fakeHass();
    const asked = [
      'recorder/statistics_during_period',
      'history/history_during_period',
      'frontend/get_system_data',
      'frontend/set_system_data',
      'trace/list',
      'trace/get',
      'automation/config',
      'lovelace/resources',
      'something/else',
    ];
    const answers = await Promise.all(asked.map(type => hass.callWS({type})));
    expect(answers).toEqual([{}, {}, {value: null}, null, [], {}, {config: {}}, [], {}]);
    expect(hass.calls.ws).toHaveLength(asked.length);
  });

  test('a next hass shares the replies and the log', async () => {
    const hass = fakeHass();
    const next = hass.next({});
    next.replies.set('trace/list', () => ['x']);
    expect(await hass.callWS({type: 'trace/list'})).toEqual(['x']);
    expect(next.calls).toBe(hass.calls);
  });
});

describe('energyPrefs', () => {
  test("sends energy/get_prefs and reads the reply into the panel's shape", async () => {
    const {hass, api} = setup();
    hass.replies.set('energy/get_prefs', () => ({
      energy_sources: [{type: 'grid', stat_energy_from: 'sensor.grid_in', stat_cost: 'sensor.grid_in_cost'}],
      device_consumption: [{stat_consumption: 'sensor.dryer'}],
    }));
    const prefs = await api.energyPrefs();
    expect(hass.calls.ws).toEqual([{type: 'energy/get_prefs'}]);
    expect(prefs?.grid.imports).toEqual([{stat: 'sensor.grid_in', cost: 'sensor.grid_in_cost', price: null}]);
    expect(prefs?.devices).toEqual([{stat: 'sensor.dryer', name: null, parent: null}]);
  });

  test('is null when the energy dashboard was never set up', async () => {
    const {hass, api} = setup();
    hass.replies.set('energy/get_prefs', () =>
      Promise.reject(Object.assign(new Error('No prefs'), {code: 'not_found'})),
    );
    expect(await api.energyPrefs()).toBeNull();
  });

  test('passes any other rejection on', async () => {
    const {hass, api} = setup();
    hass.replies.set('energy/get_prefs', () =>
      Promise.reject(Object.assign(new Error('Unknown command.'), {code: 'unknown_command'})),
    );
    await expect(api.energyPrefs()).rejects.toMatchObject({code: 'unknown_command'});
  });
});

describe('statistics by week and month', () => {
  test('passes the period through', async () => {
    const {hass, api} = setup();
    await api.statistics(['sensor.a'], 'month', START, ['change']);
    await api.statistics(['sensor.a'], 'week', START, ['change']);
    expect(hass.calls.ws.map(m => (m as {period?: string}).period)).toEqual(['month', 'week']);
  });
});
