// NetworkHistory at the loader seam (ADR 0005): a fake cache, a fake clock and fake tiles; no Lit element is mounted in Node.
// What it must do: read the four scope sensors once for all the tiles, keep the strips ten minutes, read again when an area's state changes or the config does, and not hammer a recorder that failed.
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {StaleReply} from '../../../../src/core/api.ts';
import type {HistoryPoint} from '../../../../src/core/ha.ts';
import {HISTORY_RETRY_MS} from '../../../../src/core/statistics-cache.ts';
import {STRIP_SPAN_MS} from '../../../../src/features/network/history.ts';
import {
  historyFor,
  NetworkHistory,
  STRIP_TTL_MS,
  stripAsk,
  type StripAsk,
} from '../../../../src/features/network/loader.ts';
import type {HealthState, ScopeKey} from '../../../../src/providers/home-health.ts';
import type {PanelStore} from '../../../../src/core/store.ts';

const NOW = Date.parse('2026-11-07T14:00:00-05:00');
const IDS = {
  internet: 'sensor.home_health_internet',
  dns: 'sensor.home_health_dns',
  pihole: 'sensor.home_health_pihole',
  unifi: 'sensor.home_health_unifi',
};
const point = (state: string, lastChanged: number): HistoryPoint => ({state, lastChanged, lastUpdated: lastChanged});

type Reply = Record<string, HistoryPoint[]>;

function setup() {
  const asked: {ids: readonly string[]; start: number; options: unknown}[] = [];
  const world = {
    reply: (): Promise<Reply> => Promise.resolve({[IDS.internet]: [point('0', NOW - STRIP_SPAN_MS)]}),
    generation: 1,
    states: {internet: 'healthy', dns: 'healthy', pihole: 'healthy', unifi: 'healthy'} as Record<ScopeKey, HealthState>,
    ids: {...IDS} as Partial<Record<ScopeKey, string>>,
  };
  const cache = {
    history: (ids: readonly string[], start: Date, options: unknown) => {
      asked.push({ids, start: start.getTime(), options});
      return world.reply();
    },
  };
  const history = new NetworkHistory();
  const tile = {requestUpdate: vi.fn()};
  history.join(tile);
  const ensure = () =>
    history.ensure({ids: world.ids, states: world.states, generation: world.generation, cache} satisfies StripAsk);
  return {history, tile, asked, world, ensure};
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

describe('NetworkHistory', () => {
  test('asks once for the four scope sensors, minimal and without attributes, from a day ago', async () => {
    const {ensure, asked} = setup();
    ensure();
    await settle();
    expect(asked).toEqual([
      {ids: Object.values(IDS), start: NOW - STRIP_SPAN_MS, options: {minimal: true, attributes: false}},
    ]);
  });

  test('is one request for the four tiles, each asking while the first is on its way', async () => {
    const {ensure, asked} = setup();
    for (let tile = 0; tile < 4; tile++) ensure();
    await settle();
    ensure();
    expect(asked).toHaveLength(1);
  });

  test('draws a strip for each area, an area with no reply as no reading, and tells the tiles', async () => {
    const {ensure, history, tile} = setup();
    ensure();
    await settle();
    const strips = history.strips(1);
    expect(Object.keys(strips).sort()).toEqual(['dns', 'internet', 'pihole', 'unifi']);
    expect(strips.internet?.segments.map(s => s.state)).toEqual(['healthy']);
    expect(strips.dns?.segments.map(s => s.state)).toEqual(['unknown']);
    expect(tile.requestUpdate).toHaveBeenCalledTimes(1);
  });

  test('asks only for the areas the house has', async () => {
    const {ensure, asked, world, history} = setup();
    world.ids = {internet: IDS.internet, unifi: IDS.unifi};
    ensure();
    await settle();
    expect(asked[0]?.ids).toEqual([IDS.internet, IDS.unifi]);
    expect(Object.keys(history.strips(1)).sort()).toEqual(['internet', 'unifi']);
  });

  test('asks nothing for a house with no scope sensor', async () => {
    const {ensure, asked, world} = setup();
    world.ids = {};
    ensure();
    await settle();
    expect(asked).toEqual([]);
  });

  test('does not ask again within ten minutes, as when the person returns to the tab', async () => {
    const {ensure, asked} = setup();
    ensure();
    await settle();
    await vi.advanceTimersByTimeAsync(STRIP_TTL_MS - 1);
    ensure();
    await settle();
    expect(asked).toHaveLength(1);
  });

  test('asks again after ten minutes', async () => {
    const {ensure, asked} = setup();
    ensure();
    await settle();
    await vi.advanceTimersByTimeAsync(STRIP_TTL_MS);
    ensure();
    await settle();
    expect(asked).toHaveLength(2);
    expect(asked[1]?.start).toBe(NOW + STRIP_TTL_MS - STRIP_SPAN_MS);
  });

  test('asks once more when an area’s state changes, and not for a state that stays', async () => {
    const {ensure, asked, world, history} = setup();
    ensure();
    await settle();
    world.states = {...world.states, internet: 'problem'};
    await vi.advanceTimersByTimeAsync(5000);
    world.reply = () => Promise.resolve({[IDS.internet]: [point('0', NOW - STRIP_SPAN_MS), point('4', NOW + 4000)]});
    ensure();
    ensure();
    await settle();
    ensure();
    expect(asked).toHaveLength(2);
    expect(history.strips(1).internet?.segments.map(s => s.state)).toEqual(['healthy', 'problem']);
  });

  test('lets go of a reply when a state changed while it was on its way, and keeps the newer', async () => {
    const {ensure, asked, world, history, tile} = setup();
    const releases: ((reply: Reply) => void)[] = [];
    world.reply = () => new Promise<Reply>(resolve => releases.push(resolve));
    ensure();
    world.states = {...world.states, dns: 'warning'};
    ensure();
    expect(asked).toHaveLength(2);
    releases[1]?.({[IDS.dns]: [point('2', NOW - 60_000)]});
    await settle();
    releases[0]?.({[IDS.dns]: [point('0', NOW - STRIP_SPAN_MS)]});
    await settle();
    expect(history.strips(1).dns?.segments.map(s => s.state)).toEqual(['unknown', 'warning']);
    expect(tile.requestUpdate).toHaveBeenCalledTimes(1);
  });

  test('does not call the failure of a read that another has replaced a failure', async () => {
    const {ensure, asked, world, history} = setup();
    const releases: {resolve: (reply: Reply) => void; reject: (error: Error) => void}[] = [];
    world.reply = () => new Promise<Reply>((resolve, reject) => releases.push({resolve, reject}));
    ensure();
    world.states = {...world.states, dns: 'warning'};
    ensure();
    releases[0]?.reject(new Error('the first read broke'));
    releases[1]?.resolve({});
    await settle();
    expect(console.error).not.toHaveBeenCalled();
    expect(asked).toHaveLength(2);
    expect(Object.keys(history.strips(1))).toHaveLength(4);
  });

  test('reads an area whose state is not told as a state of its own', async () => {
    const {history, asked} = setup();
    const cache = {history: () => Promise.resolve({})};
    history.ensure({ids: {internet: IDS.internet}, states: {}, generation: 1, cache});
    history.ensure({ids: {internet: IDS.internet}, states: {}, generation: 1, cache});
    await settle();
    expect(asked).toEqual([]);
    expect(Object.keys(history.strips(1))).toEqual(['internet']);
  });

  test('draws nothing of a config that has gone, and asks again under the new one', async () => {
    const {ensure, asked, world, history} = setup();
    ensure();
    await settle();
    world.generation = 2;
    expect(history.strips(2)).toEqual({});
    ensure();
    await settle();
    expect(asked).toHaveLength(2);
    expect(Object.keys(history.strips(2))).toHaveLength(4);
  });

  test('says nothing of a failed read, logs it, and asks again no sooner than a minute later', async () => {
    const {ensure, asked, world, history, tile} = setup();
    world.reply = () => Promise.reject(new Error('the recorder is down'));
    ensure();
    await settle();
    expect(history.strips(1)).toEqual({});
    expect(tile.requestUpdate).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith('home-panel network history', expect.any(Error));
    await vi.advanceTimersByTimeAsync(HISTORY_RETRY_MS - 1);
    ensure();
    await settle();
    expect(asked).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    world.reply = () => Promise.resolve({});
    ensure();
    await settle();
    expect(asked).toHaveLength(2);
    expect(Object.keys(history.strips(1))).toHaveLength(4);
  });

  test('does not call a reply of a config that is gone a failure', async () => {
    const {ensure, asked, world} = setup();
    world.reply = () => Promise.reject(new StaleReply(1, 2));
    ensure();
    await settle();
    expect(console.error).not.toHaveBeenCalled();
    ensure();
    await settle();
    expect(asked).toHaveLength(2);
  });

  test('does not tell a tile that left', async () => {
    const {ensure, history, tile} = setup();
    history.leave(tile);
    ensure();
    await settle();
    expect(tile.requestUpdate).not.toHaveBeenCalled();
  });
});

describe('historyFor', () => {
  test('is one loader for a store, and another for another store', () => {
    const [a, b] = [{} as PanelStore, {} as PanelStore];
    expect(historyFor(a)).toBe(historyFor(a));
    expect(historyFor(a)).not.toBe(historyFor(b));
  });
});

describe('stripAsk', () => {
  const cache = {history: () => Promise.resolve({})};
  const config = {entities: {}};

  test('names the sensor and the state of each area the house’s rules have', () => {
    const health = {scopes: {internet: {state: 'problem', since: null}, unifi: {state: 'healthy', since: 1}}} as const;
    expect(stripAsk(health, config, 3, cache)).toEqual({
      ids: {internet: IDS.internet, unifi: IDS.unifi},
      states: {internet: 'problem', unifi: 'healthy'},
      generation: 3,
      cache,
    });
  });

  test('follows the config’s own ids for the sensors', () => {
    const health = {scopes: {dns: {state: 'healthy', since: null}}} as const;
    const mine = {entities: {homeHealthDns: 'sensor.my_dns'}};
    expect(stripAsk(health, mine, 1, cache)?.ids).toEqual({dns: 'sensor.my_dns'});
  });

  test('is nothing for a house with no bridge', () => {
    expect(stripAsk(null, config, 1, cache)).toBeNull();
  });
});
