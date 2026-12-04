// hiloRates, hiloChallenge, hiloRewards, hiloPresent and hiloGateway: the tier the current rate is, the challenge, the rewards,
// whether the house has Hilo, and its gateway. The test house has none; literal houses give the tiers; the recorded house is read when the owner has
// one (#170).
import {describe, expect, test} from 'vitest';
import {entity, fakeHass} from '../fake-hass.ts';
import {fullHouse, houseOf, recorded, storeOf} from '../features/media/support.ts';
import {
  challengeDays,
  challengeHistory,
  challengeHistoryStart,
  challengeRateWindow,
  hiloChallenge,
  hiloGateway,
  hiloPresent,
  hiloRates,
  hiloRewards,
  type HiloTier,
} from '../../../src/providers/hilo.ts';

const CFG = {
  entities: {
    hilo_rate: 'sensor.rate',
    hilo_rate_low: 'sensor.low',
    hilo_rate_medium: 'sensor.medium',
    hilo_rate_reward: 'sensor.reward',
    hilo_challenge: 'sensor.challenge',
    hilo_rewards: 'sensor.rewards',
  },
};
type Rates = {current?: string; low?: string; medium?: string; reward?: string};
/** A house with Hilo's sensors at the states given; a rate left out is a sensor the house lacks. */
const hilo = ({current, low, medium, reward}: Rates, extra: ReturnType<typeof entity>[] = []) =>
  houseOf(
    [],
    [
      ...Object.entries({rate: current, low, medium, reward})
        .filter(([, state]) => state !== undefined)
        .map(([key, state]) => entity(`sensor.${key}`, state as string)),
      ...extra,
    ],
  );
const read = (hass: ReturnType<typeof houseOf>) => {
  const {config} = storeOf(hass, CFG);
  return {
    rates: hiloRates(hass.states, config),
    challenge: hiloChallenge(hass.states, config),
    rewards: hiloRewards(hass.states, config),
    present: hiloPresent(hass.states, config),
  };
};
const tierOf = (rates: Rates): HiloTier => read(hilo(rates)).rates.tier;

describe('the test house', () => {
  test('has no Hilo: nothing reads, the tier is unknown and the card is absent', () => {
    const {config} = storeOf(fullHouse);
    expect(hiloRates(fullHouse.states, config)).toEqual({
      current: null,
      low: null,
      medium: null,
      reward: null,
      tier: 'unknown',
    });
    expect([hiloChallenge(fullHouse.states, config), hiloRewards(fullHouse.states, config)]).toEqual([null, null]);
    expect(hiloPresent(fullHouse.states, config)).toBe(false);
  });
});

describe('the recorded house', () => {
  if (!recorded) {
    test.skip('main.json is not recorded yet (the owner records it, #170): the rules are tested on literal houses', () => {});
    return;
  }

  test('the tier agrees with the rates, and Hilo is present when the current rate is in the states', () => {
    const hass = fakeHass.fromFixture('main');
    const {config} = storeOf(hass);
    const {current, low, medium, reward, tier} = hiloRates(hass.states, config);
    expect(tier === 'unknown').toBe(current === null);
    if (tier === 'low') expect(current).toBe(low);
    if (tier === 'medium') expect(current).toBe(medium);
    if (tier === 'challenge') expect(current).toBe(reward);
    expect(hiloPresent(hass.states, config)).toBe(
      config.entities.rate !== null && hass.states[config.entities.rate] !== undefined,
    );
  });
});

describe('the tier', () => {
  const rates = {low: '0.06', medium: '0.1', reward: '0.5'};

  test.each([
    ['0.06', 'low'],
    ['0.1', 'medium'],
    ['0.5', 'challenge'],
    ['0.2', 'current'],
  ] as const)('a current rate of %s is %s', (current, tier) => {
    expect(tierOf({...rates, current})).toBe(tier);
  });

  test('the reward rate wins over the medium and the medium over the low when they are equal', () => {
    expect(tierOf({current: '0.1', low: '0.1', medium: '0.1', reward: '0.1'})).toBe('challenge');
    expect(tierOf({current: '0.1', low: '0.1', medium: '0.1'})).toBe('medium');
    expect(tierOf({current: '0.1', low: '0.1'})).toBe('low');
  });

  test('a rate the sensors do not give is the current rate, and no current rate is unknown whatever the others read', () => {
    expect(tierOf({current: '0.3'})).toBe('current');
    expect(tierOf({low: '0.06', medium: '0.1', reward: '0.5'})).toBe('unknown');
    expect(tierOf({current: 'unavailable', low: '0.06'})).toBe('unknown');
  });

  test('the rates are numbers, in dollars per kWh as the sensors give them', () => {
    expect(read(hilo({current: '0.0642', low: '0.0642', medium: '0.1', reward: '0.5'})).rates).toEqual({
      current: 0.0642,
      low: 0.0642,
      medium: 0.1,
      reward: 0.5,
      tier: 'low',
    });
  });
});

describe('the challenge, the rewards and the presence', () => {
  const sensors = (challenge: string) => [entity('sensor.challenge', challenge), entity('sensor.rewards', '42.5')];

  test('a challenge is active unless the sensor says off; one that reads nothing is none', () => {
    expect(read(hilo({}, sensors('reduction'))).challenge).toEqual({state: 'reduction', active: true, nextEvent: null});
    expect(read(hilo({}, sensors('off'))).challenge).toEqual({state: 'off', active: false, nextEvent: null});
    expect(read(hilo({}, sensors('unavailable'))).challenge).toBeNull();
    expect(read(hilo({})).challenge).toBeNull();
  });

  test('the challenge carries its next event: the phases’ times as text, the energy used and allowed as numbers', () => {
    const event = (attributes: Record<string, unknown>) =>
      read(hilo({}, [entity('sensor.challenge', 'pre_heat', {next_events: [attributes, {phases: {other: 'x'}}]})]))
        .challenge;
    expect(
      event({
        phases: {preheat_start: '2026-11-15 05:00:00', reduction_start: 7, bad: null},
        used_kWh: '1.5',
        allowed_kWh: 4,
      }),
    ).toEqual({
      state: 'pre_heat',
      active: true,
      nextEvent: {phases: {preheat_start: '2026-11-15 05:00:00'}, used: 1.5, allowed: 4},
    });
    expect(event({used_kWh: '', allowed_kWh: 'soon'})?.nextEvent).toEqual({phases: {}, used: null, allowed: null});
    expect(event({phases: null})?.nextEvent?.phases).toEqual({});
    const none = (next_events: unknown) =>
      read(hilo({}, [entity('sensor.challenge', 'off', {next_events})])).challenge?.nextEvent;
    expect([none([]), none('soon'), none(undefined)]).toEqual([null, null, null]);
  });

  test('the rewards are the sensor’s number, null when it reads none', () => {
    expect(read(hilo({}, sensors('off'))).rewards).toBe(42.5);
    expect(read(hilo({}, [entity('sensor.rewards', 'unknown')])).rewards).toBeNull();
  });

  test('Hilo is present when the current rate is in the states, even unavailable, and not for the other sensors alone', () => {
    expect(read(hilo({current: '0.06'})).present).toBe(true);
    expect(read(hilo({current: 'unavailable'})).present).toBe(true);
    expect(read(hilo({low: '0.06'}, sensors('off'))).present).toBe(false);
  });
});

describe('the gateway', () => {
  const gateway = (...states: ReturnType<typeof entity>[]) => {
    const hass = houseOf([], states);
    return hiloGateway(hass.states, storeOf(hass).config);
  };

  test('is on only when its sensor says on, and disconnected when the attribute is set', () => {
    expect(gateway(entity('sensor.hilo_gateway', 'on'))).toEqual({on: true, disconnected: false});
    expect(gateway(entity('sensor.hilo_gateway', 'on', {disconnected: true}))).toEqual({on: true, disconnected: true});
    expect(gateway(entity('sensor.hilo_gateway', 'unavailable'))).toEqual({on: false, disconnected: false});
  });

  test('is null where the house has no gateway sensor', () => {
    expect(gateway()).toBeNull();
    expect(hiloGateway(fullHouse.states, storeOf(fullHouse).config)).toBeNull();
  });
});

describe('challengeDays', () => {
  const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
  const DAY = 864e5;
  const start = Date.UTC(2026, 10, 17);
  const rows = (maxes: (number | null)[]) => ({
    'sensor.rate': maxes.map((max, i) => ({start: start + i * DAY, end: start + (i + 1) * DAY, max})),
  });
  const point = (state: string, at: string) => ({state, lastChanged: Date.parse(at), lastUpdated: Date.parse(at)});
  const withReward = (reward?: string) => {
    const hass = hilo({current: '0.06', reward});
    return {states: hass.states, config: storeOf(hass, CFG).config};
  };

  test('the days whose rate reached the reward rate', () => {
    const {states, config} = withReward('0.52');
    const days = challengeDays(rows([0.06, 0.52, null, 0.0891]), {}, states, config, isoDay);
    expect([...days]).toEqual(['2026-11-18']);
  });

  test('the days the challenge sensor was other than off, merged with the rate’s', () => {
    const {states, config} = withReward('0.52');
    const history = {
      'sensor.challenge': [
        point('off', '2026-11-17T08:00:00Z'),
        point('appreciation', '2026-11-19T15:00:00Z'),
        point('unavailable', '2026-11-20T15:00:00Z'),
      ],
    };
    expect([...challengeDays(rows([0.06, 0.52]), history, states, config, isoDay)].sort()).toEqual([
      '2026-11-18',
      '2026-11-19',
    ]);
  });

  test('none without a reward rate and without a history: a house without Hilo has no challenge day', () => {
    const {states, config} = withReward();
    expect([...challengeDays(rows([0.52]), {}, states, config, isoDay)]).toEqual([]);
    const {config: none} = storeOf(fullHouse);
    expect([...challengeDays({}, {}, fullHouse.states, none, isoDay)]).toEqual([]);
  });

  test('the rate’s daily maximum for 33 days, from the top of the hour, and the history from the same start', () => {
    const now = Date.UTC(2026, 10, 21, 9, 37);
    const {config} = withReward('0.52');
    const from = new Date(Date.UTC(2026, 10, 21, 9) - 33 * DAY);
    expect(challengeRateWindow(now, config)).toEqual({
      start: from,
      period: 'day',
      ids: ['sensor.rate'],
      types: ['max'],
    });
    expect(challengeHistoryStart(now)).toEqual(from);
  });

  test('the challenge sensor’s history is read only with the notes on and the sensor in the house', () => {
    const now = Date.UTC(2026, 10, 21, 9, 37);
    const {config} = withReward('0.52');
    const on = {...config, anomalyNotes: true};
    expect(challengeHistory(now, on).ids).toEqual(['sensor.challenge']);
    expect(challengeHistory(now, on, () => false).ids).toEqual([]);
    expect(challengeHistory(now, {...on, anomalyNotes: false}).ids).toEqual([]);
    expect(challengeHistory(now, {...on, entities: {...on.entities, defi: null}}).ids).toEqual([]);
  });
});
