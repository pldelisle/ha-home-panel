// OutageHistory at the controller seam (ADR 0005): a fake cache, a fake store and a fake host. It asks the Internet scope sensor's state history when
// that sensor's state changes (not on every tick, not on an attribute), and derives the spans at Problem from the points.
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {StaleReply} from '../../../../src/core/api.ts';
import {DEFAULT_ENTITIES} from '../../../../src/core/entities.ts';
import type {HistoryPoint} from '../../../../src/core/ha.ts';
import {OutageHistory, type OutageHistoryDeps} from '../../../../src/features/stack/outage-history.ts';

const NOW = Date.parse('2026-12-07T14:00:00-05:00');
const MIN = 60_000;
const ID = 'sensor.home_health_internet';
const point = (minutesAgo: number, state: string): HistoryPoint => ({
  state,
  lastUpdated: NOW - minutesAgo * MIN,
  lastChanged: NOW - minutesAgo * MIN,
});
const config = {entities: DEFAULT_ENTITIES, rooms: []};
const stateOf = (minutesAgo: number) => ({
  [ID]: {state: '0', last_changed: new Date(NOW - minutesAgo * MIN).toISOString()},
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function setup(answer: () => Promise<Record<string, HistoryPoint[]>>) {
  const history = vi.fn<
    (ids: readonly string[], start: Date, options: object) => Promise<Record<string, HistoryPoint[]>>
  >(() => answer());
  const host = {requestUpdate: vi.fn(), addController: vi.fn()};
  const store = {generation: 1, config, hass: {states: stateOf(18)}};
  const controller = new OutageHistory(
    host as never,
    () => ({cache: {history}, store}) as unknown as OutageHistoryDeps,
  );
  return {history, host, store, controller};
}

test('asks the scope sensor’s history from a day before its last change, minimal, and reads the spans at Problem', async () => {
  const {history, host, controller} = setup(() =>
    Promise.resolve({[ID]: [point(40, '0'), point(30, '4'), point(18, '0')]}),
  );
  expect(host.addController).toHaveBeenCalledWith(controller);
  expect(controller.outages).toEqual([]);
  controller.hostConnected();
  await vi.advanceTimersByTimeAsync(0);
  expect(history).toHaveBeenCalledTimes(1);
  const [ids, start, options] = history.mock.calls[0];
  expect(ids).toEqual([ID]);
  expect(start.getTime()).toBe(NOW - 18 * MIN - 24 * 60 * MIN);
  expect(options).toEqual({minimal: true, attributes: false});
  expect(controller.outages).toEqual([{from: NOW - 30 * MIN, to: NOW - 18 * MIN}]);
  expect(host.requestUpdate).toHaveBeenCalledTimes(1);
});

test('a reply the recorder wrote before the change that made the ask ends the span at that change, from the state the panel holds', async () => {
  // the scope left Problem 18 minutes ago, but the recorder's reply still ends at Problem
  const {controller} = setup(() => Promise.resolve({[ID]: [point(40, '0'), point(30, '4')]}));
  controller.hostConnected();
  await vi.advanceTimersByTimeAsync(0);
  expect(controller.outages).toEqual([{from: NOW - 30 * MIN, to: NOW - 18 * MIN}]);
});

test('asks once per state change: an update with the same change asks nothing, a new change asks again', async () => {
  const {history, store, controller} = setup(() => Promise.resolve({[ID]: [point(5, '4')]}));
  controller.hostConnected();
  controller.hostUpdate();
  controller.hostUpdate();
  await vi.advanceTimersByTimeAsync(0);
  expect(history).toHaveBeenCalledTimes(1);
  store.hass = {states: stateOf(1)};
  controller.hostUpdate();
  await vi.advanceTimersByTimeAsync(0);
  expect(history).toHaveBeenCalledTimes(2);
  // a new config generation asks again as well
  store.generation = 2;
  controller.hostUpdate();
  await vi.advanceTimersByTimeAsync(0);
  expect(history).toHaveBeenCalledTimes(3);
});

test('a scope that last changed more than half an hour ago asks nothing: no outage it ended can still be news', async () => {
  const {history, store, controller} = setup(() => Promise.resolve({[ID]: [point(90, '4')]}));
  store.hass = {states: stateOf(31)};
  controller.hostConnected();
  await vi.advanceTimersByTimeAsync(0);
  expect(history).not.toHaveBeenCalled();
  store.hass = {states: stateOf(29)};
  controller.hostUpdate();
  await vi.advanceTimersByTimeAsync(0);
  expect(history).toHaveBeenCalledTimes(1);
});

test('a house without the Internet scope, or before the states, asks nothing', async () => {
  const {history, store, controller} = setup(() => Promise.resolve({}));
  store.hass = {states: {}};
  controller.hostConnected();
  (store as {hass: unknown}).hass = undefined;
  controller.hostUpdate();
  await vi.advanceTimersByTimeAsync(0);
  expect(history).not.toHaveBeenCalled();
  expect(controller.outages).toEqual([]);
});

test('a sensor with no history in the reply is no outage', async () => {
  const {controller} = setup(() => Promise.resolve({}));
  controller.hostConnected();
  await vi.advanceTimersByTimeAsync(0);
  expect(controller.outages).toEqual([]);
});

test('a reply that arrives after a newer change is let go', async () => {
  const replies: ((points: Record<string, HistoryPoint[]>) => void)[] = [];
  const {store, controller} = setup(() => new Promise(resolve => replies.push(resolve)));
  controller.hostConnected();
  store.hass = {states: stateOf(1)};
  controller.hostUpdate();
  replies[0]({[ID]: [point(30, '4'), point(10, '0')]});
  await vi.advanceTimersByTimeAsync(0);
  expect(controller.outages).toEqual([]);
  replies[1]({[ID]: [point(30, '4'), point(10, '0')]});
  await vi.advanceTimersByTimeAsync(0);
  expect(controller.outages).toHaveLength(1);
});

test('a failure that arrives after a newer change is let go: no log, and the newer ask stands', async () => {
  const replies: ((error: Error) => void)[] = [];
  const {history, store, controller} = setup(() => new Promise((_, reject) => replies.push(reject)));
  controller.hostConnected();
  store.hass = {states: stateOf(1)};
  controller.hostUpdate();
  replies[0](new Error('recorder down'));
  await vi.advanceTimersByTimeAsync(0);
  expect(console.error).not.toHaveBeenCalled();
  controller.hostUpdate();
  expect(history).toHaveBeenCalledTimes(2);
});

test('a failure is logged and asked again no sooner than a minute later; a stale reply is no failure', async () => {
  let fail: Error = new Error('recorder down');
  const {history, controller} = setup(() => Promise.reject(fail));
  controller.hostConnected();
  await vi.advanceTimersByTimeAsync(0);
  expect(console.error).toHaveBeenCalledTimes(1);
  controller.hostUpdate();
  await vi.advanceTimersByTimeAsync(0);
  expect(history).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(60_000);
  fail = new StaleReply(1, 2);
  controller.hostUpdate();
  await vi.advanceTimersByTimeAsync(0);
  expect(history).toHaveBeenCalledTimes(2);
  expect(console.error).toHaveBeenCalledTimes(1);
});

test('a reply that comes after the host left is let go', async () => {
  let answer: (points: Record<string, HistoryPoint[]>) => void = () => undefined;
  const {host, controller} = setup(() => new Promise(resolve => (answer = resolve)));
  controller.hostConnected();
  controller.hostDisconnected();
  answer({[ID]: [point(30, '4')]});
  await vi.advanceTimersByTimeAsync(0);
  expect(controller.outages).toEqual([]);
  expect(host.requestUpdate).not.toHaveBeenCalled();
});
