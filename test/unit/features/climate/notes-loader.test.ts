// ClimateNotes at the controller seam (ADR 0005): a fake cache, a fake store and a fake host; no Lit element is mounted in Node.
// What the kit does for every loader (the hidden host, the fifteen minutes, the late reply) is test/unit/ui/windowed-history.test.ts's; here are the windows Climate's notes ask and what they derive.
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import type {ResolvedConfig} from '../../../../src/core/config.ts';
import {DEFAULT_ENTITIES} from '../../../../src/core/entities.ts';
import type {HistoryPoint, StatisticRow} from '../../../../src/core/ha.ts';
import {createFormatters} from '../../../../src/core/i18n/format.ts';
import {panelLocale} from '../../../../src/core/i18n/locale.ts';
import {ClimateNotes, type ClimateNotesDeps} from '../../../../src/features/climate/notes-loader.ts';
import {fakeHass} from '../../fake-hass.ts';

const fmt = createFormatters(
  panelLocale(fakeHass({locale: {language: 'en'}}), {timeZone: 'America/Toronto', browserLocale: 'en'}),
);
const NOW = Date.parse('2026-11-21T09:45:00-05:00');
const DAY = 864e5;
const midnight = Date.parse('2026-11-21T00:00:00-05:00');
/** Thirty-one days of daily means before today: around 20° (19.8, 20, 20.2 in turn), yesterday's `yesterday`. */
const month = (yesterday: number): StatisticRow[] =>
  Array.from({length: 31}, (_, i) => {
    const start = midnight - (31 - i) * DAY;
    return {start, end: start + DAY, mean: i === 30 ? yesterday : [19.8, 20, 20.2][i % 3]};
  });
const config = (anomalyNotes = true) =>
  ({
    entities: {...DEFAULT_ENTITIES},
    rooms: [
      {k: 'den', temp: 'sensor.den_t'},
      {k: 'attic', temp: null},
    ],
    anomalyNotes,
  }) as unknown as ResolvedConfig;
const {rate, rateReward, defi} = DEFAULT_ENTITIES;

type Call = {ids: readonly (string | null | undefined)[]; period: string; types: readonly string[]};

function setup({
  notes = true,
  states,
  challenge = [],
  rateMax = null,
  wanted,
}: {
  notes?: boolean;
  states?: Record<string, unknown>;
  challenge?: HistoryPoint[];
  rateMax?: number | null;
  wanted?: () => boolean;
} = {}) {
  const calls: Call[] = [];
  const histories: (readonly string[])[] = [];
  const cache = {
    statistics: (ids: Call['ids'], period: string, _start: Date, types: readonly string[]) => {
      calls.push({ids, period, types});
      if (types.includes('max'))
        return Promise.resolve(
          rateMax === null ? {} : {[rate]: [{start: midnight - DAY, end: midnight, max: rateMax}]},
        );
      return Promise.resolve({'sensor.den_t': month(17.9)});
    },
    history: (ids: readonly string[]) => {
      histories.push(ids);
      return Promise.resolve({[defi]: challenge});
    },
  };
  const store = {generation: 1, config: config(notes), ...(states ? {hass: {states}} : {})};
  const controllers: object[] = [];
  const host = {
    active: true,
    addController: (controller: object) => controllers.push(controller),
    removeController: () => undefined,
    requestUpdate: vi.fn(),
    updateComplete: Promise.resolve(true),
  };
  const deps = {cache, store, fmt} as unknown as ClimateNotesDeps;
  // no `wanted` is wanted whenever the host is shown (a room's page)
  const loader = wanted ? new ClimateNotes(host, () => deps, wanted) : new ClimateNotes(host, () => deps);
  return {loader, calls, histories, controllers, host};
}

const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('ClimateNotes', () => {
  test('registers with its host, asks the rooms’ daily means and the challenge reads, and keeps each room’s note by its key', async () => {
    const {loader, calls, histories, controllers, host} = setup();
    expect(controllers).toEqual([loader]);
    expect(loader.notes.size).toBe(0);
    loader.hostConnected();
    await settle();
    expect(calls).toEqual([
      {ids: ['sensor.den_t'], period: 'day', types: ['mean']},
      {ids: [rate], period: 'day', types: ['max']},
    ]);
    expect(histories).toEqual([[defi]]);
    expect([...loader.notes.keys()]).toEqual(['den']);
    expect(loader.notes.get('den')?.difference).toBeCloseTo(-2.1, 9);
    expect(host.requestUpdate).toHaveBeenCalledTimes(1);
  });

  test('asks nothing while it is not wanted, and loads once it is', async () => {
    let wanted = false;
    const {loader, calls} = setup({wanted: () => wanted});
    loader.hostConnected();
    loader.hostUpdate();
    await settle();
    expect(calls).toEqual([]);
    wanted = true;
    loader.hostUpdate();
    await settle();
    expect(calls).toHaveLength(2);
    loader.hostDisconnected();
  });

  test('`anomaly_notes: false` asks nothing and has no note', async () => {
    const {loader, calls, histories} = setup({notes: false});
    loader.hostConnected();
    await settle();
    expect(calls).toEqual([]);
    expect(histories).toEqual([]);
    expect(loader.notes.size).toBe(0);
  });

  test('a house without Hilo asks neither challenge read', async () => {
    const {loader, calls, histories} = setup({states: {'sensor.den_t': {state: '20'}}});
    loader.hostConnected();
    await settle();
    expect(calls.map(call => call.types)).toEqual([['mean']]);
    expect(histories).toEqual([]);
    expect(loader.notes.size).toBe(1);
  });

  test('a challenge yesterday, by the rate or by the challenge sensor, is no note', async () => {
    const states = {
      'sensor.den_t': {state: '20'},
      [rate]: {state: '0.52'},
      [rateReward]: {state: '0.52'},
      [defi]: {state: 'off'},
    };
    const byRate = setup({states, rateMax: 0.52});
    byRate.loader.hostConnected();
    await settle();
    expect(byRate.loader.notes.size).toBe(0);
    const at = midnight - DAY + 17 * 36e5;
    const bySensor = setup({states, challenge: [{state: 'reduction', lastChanged: at, lastUpdated: at}]});
    bySensor.loader.hostConnected();
    await settle();
    expect(bySensor.loader.notes.size).toBe(0);
  });
});
