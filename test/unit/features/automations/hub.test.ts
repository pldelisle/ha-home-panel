// The Automations hub (src/features/automations/hub.ts): the one reading of the runs the page's cards share: one hub for each panel store, the records asked for while a card is on screen, the pick, and the bar told when the records arrive (spec 44, Dashboards 12).
// Pattern: example tests over a store over the test house, a fake API client and stub cards (ADR 0005); the loader's timing rules are its own and are shown by the harness.
// Must not: draw an element, name a real person, address or device, or read the clock (a fake timer stands in for it).
/* eslint-disable @typescript-eslint/unbound-method -- the client's reads are spies, read to be asserted on */
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import type {PanelApi} from '../../../../src/core/api.ts';
import type {TraceSummary} from '../../../../src/core/ha.ts';
import {AutomationsHub, hubFor, type Subscriber} from '../../../../src/features/automations/hub.ts';
import {fullHouse, storeOf} from '../media/support.ts';

const summary = (item: string, run: string): TraceSummary => ({
  item_id: item,
  run_id: run,
  timestamp: {start: '2026-11-07T08:00:00Z'},
  state: 'stopped',
  script_execution: 'finished',
});

/** a client that answers the three reads the loader makes */
const apiOf = (list: TraceSummary[]) => {
  const api = {
    traceList: vi.fn(() => Promise.resolve(list)),
    automationConfig: vi.fn(() => Promise.resolve({config: {id: 'x', actions: []}})),
    traceGet: vi.fn(() => Promise.resolve({})),
  };
  return api as unknown as PanelApi & typeof api;
};

/** a card: an element the hub draws again and sends the bar's event from */
const card = () => {
  const events: string[] = [];
  const element = {
    requestUpdate: vi.fn(),
    dispatchEvent: vi.fn((e: Event) => events.push(e.type)),
  };
  return {element: element as unknown as Subscriber, events, updates: element.requestUpdate};
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('hubFor', () => {
  test('is one hub for each store, and another for another store', () => {
    const store = storeOf(fullHouse, {});
    expect(hubFor(store)).toBe(hubFor(store));
    expect(hubFor(storeOf(fullHouse, {}))).not.toBe(hubFor(store));
  });
});

describe('the hub', () => {
  const hubOf = () => new AutomationsHub(storeOf(fullHouse, {}));

  test('reads the house’s automations through the provider', () => {
    expect(hubOf().automations().length).toBeGreaterThan(0);
    const unheard = {...storeOf(fullHouse, {}), hass: null};
    expect(new AutomationsHub(unheard).automations()).toEqual([]);
  });

  test('asks for the runs only while a card is on screen, and tells every card and the bar when they arrive', async () => {
    const hub = hubOf();
    const api = apiOf([summary('front_door_light', 'r1')]);
    hub.setApi(api);
    const a = card();
    const b = card();
    hub.join(a.element);
    hub.join(b.element);
    // no card is on screen: nothing is read
    hub.read();
    await vi.advanceTimersByTimeAsync(0);
    expect(api.traceList).not.toHaveBeenCalled();
    hub.show(a.element, true);
    hub.read();
    await vi.advanceTimersByTimeAsync(0);
    expect(api.traceList).toHaveBeenCalledTimes(1);
    expect(hub.data.list).toHaveLength(1);
    expect(a.updates).toHaveBeenCalled();
    expect(b.updates).toHaveBeenCalled();
    // the bar is told once, from a card that is on screen
    expect(a.events).toEqual(['bar-change']);
    expect(b.events).toEqual([]);
  });

  test('the records are left alone while no card is shown, and again once one is', async () => {
    const hub = hubOf();
    const api = apiOf([]);
    hub.setApi(api);
    const a = card();
    hub.join(a.element);
    hub.show(a.element, true);
    hub.show(a.element, false);
    hub.read();
    await vi.advanceTimersByTimeAsync(0);
    expect(api.traceList).not.toHaveBeenCalled();
    hub.show(a.element, true);
    hub.read();
    await vi.advanceTimersByTimeAsync(0);
    expect(api.traceList).toHaveBeenCalledTimes(1);
  });

  test('knows whether a card that draws the flow is on screen', () => {
    const hub = hubOf();
    const today = card();
    const flow = card();
    hub.join(today.element);
    hub.join(flow.element);
    hub.show(today.element, true);
    expect(hub.flowShown).toBe(false);
    hub.show(flow.element, true, true);
    expect(hub.flowShown).toBe(true);
    hub.show(flow.element, false);
    expect(hub.flowShown).toBe(false);
  });

  test('a pick is read at once and every card draws it; clearing it does the same', async () => {
    const hub = hubOf();
    const api = apiOf([summary('front_door_light', 'r1')]);
    hub.setApi(api);
    const a = card();
    hub.join(a.element);
    hub.show(a.element, true);
    hub.select({item: 'front_door_light'});
    await vi.advanceTimersByTimeAsync(0);
    expect(hub.selection).toEqual({item: 'front_door_light'});
    expect(api.traceList).toHaveBeenCalled();
    expect(api.traceGet).toHaveBeenCalledWith('automation', 'front_door_light', 'r1');
    hub.clear();
    await vi.advanceTimersByTimeAsync(0);
    expect(hub.selection).toBeNull();
    expect(a.updates).toHaveBeenCalled();
  });

  test('a change in the automations asks for the runs again once it has settled, and the first look and the same house ask for nothing', async () => {
    const store = storeOf(fullHouse, {});
    const hub = new AutomationsHub(store);
    const api = apiOf([]);
    hub.setApi(api);
    const a = card();
    hub.join(a.element);
    hub.show(a.element, true);
    hub.statesChanged(); // nothing seen yet
    hub.read();
    await vi.advanceTimersByTimeAsync(0);
    expect(api.traceList).toHaveBeenCalledTimes(1);
    hub.statesChanged(); // the same house
    await vi.advanceTimersByTimeAsync(2_000);
    expect(api.traceList).toHaveBeenCalledTimes(1);
    // one automation is switched off: the runs are asked for again 1.5 s later, and not before
    const id = Object.keys(fullHouse.states).find(key => key.startsWith('automation.'))!;
    store.setHass({...fullHouse, states: {...fullHouse.states, [id]: {...fullHouse.states[id], state: 'off'}}});
    hub.statesChanged();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(api.traceList).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(600);
    expect(api.traceList).toHaveBeenCalledTimes(2);
    await hub.reload();
    expect(api.traceList).toHaveBeenCalledTimes(3);
  });

  test('has nothing to do for a house not yet heard', () => {
    const store = {...storeOf(fullHouse, {}), hass: null};
    const hub = new AutomationsHub(store);
    expect(() => hub.statesChanged()).not.toThrow();
    expect(hub.read()).toEqual([]);
  });

  test('forgets a card that leaves, and stops asking when none is left', async () => {
    const hub = hubOf();
    const api = apiOf([]);
    hub.setApi(api);
    const a = card();
    hub.join(a.element);
    hub.show(a.element, true);
    hub.leave(a.element);
    hub.read();
    await vi.advanceTimersByTimeAsync(0);
    expect(api.traceList).not.toHaveBeenCalled();
    hub.select({item: 'x'});
    expect(a.updates).not.toHaveBeenCalled();
  });
});
