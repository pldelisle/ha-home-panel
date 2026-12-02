// The Car's trends at the pure-function seam (ADR 0005): the plan of each part, the lines a recorder reply makes of it and the options of the chart, in both languages.
// Literal replies in, plain data out; the formats and the catalog are the panel's own, the clock is passed in.
import {describe, expect, test} from 'vitest';
import type {HistoryPoint, StatisticRow} from '../../../../src/core/ha.ts';
import {createFormatters} from '../../../../src/core/i18n/format.ts';
import {panelLocale} from '../../../../src/core/i18n/locale.ts';
import {createMessages} from '../../../../src/core/i18n/messages.ts';
import {
  deriveTrend,
  isBinary,
  trendOptions,
  trendPlan,
  trendValue,
  trendWindow,
  type TrendHouse,
  type TrendPart,
} from '../../../../src/features/car/trend.ts';
import {findCar} from '../../../../src/providers/fordpass.ts';
import {RANGES} from '../../../../src/ui/ranges.ts';
import {fakeHass} from '../../fake-hass.ts';

const NOW = Date.parse('2026-11-09T09:45:00-05:00');
const HOUR = 36e5;
const deps = (language: 'en' | 'fr' = 'en') => {
  const locale = panelLocale(fakeHass({locale: {language}}), {timeZone: 'America/Toronto', browserLocale: 'en'});
  return {
    fmt: createFormatters(locale),
    t: createMessages(locale).t,
    colors: ['#111', '#222', '#333', '#444'],
    title: 'Title',
  };
};

const states = Object.fromEntries(
  ['sensor.fordpass_test_soc', 'lock.fordpass_test_doorlock', 'sensor.fordpass_test_odometer'].map(id => [id, {}]),
) as never;

const house = (): TrendHouse => ({
  ref: findCar(states),
  entities: {evP: 'sensor.charger_power', wbAmps: 'number.wallbox_amps'},
});

const stat = (start: number, mean: number | null, state?: number | null): StatisticRow => ({
  start,
  end: start + HOUR,
  mean,
  state,
});
const point = (state: string, at: number, attributes: Record<string, unknown> = {}): HistoryPoint => ({
  state,
  lastChanged: at,
  lastUpdated: at,
  attributes,
});

describe('trendPlan', () => {
  test('each part reads its own entity the way its entity is recorded', () => {
    const h = house();
    const plan = (part: TrendPart) => trendPlan(part, h);
    expect(plan('hero')).toEqual({read: 'statistics', ids: ['sensor.fordpass_test_soc'], kind: 'percent'});
    expect(plan('charging')).toEqual({read: 'statistics', ids: ['sensor.charger_power'], kind: 'kilowatts'});
    expect(plan('odometer')).toEqual({read: 'statistics', ids: ['sensor.fordpass_test_odometer'], kind: 'kilometres'});
    expect(plan('charger')).toEqual({read: 'history', ids: ['number.wallbox_amps'], kind: 'amps'});
    expect(plan('lock')).toEqual({read: 'history', ids: ['lock.fordpass_test_doorlock'], kind: 'lock'});
    expect(plan('departure')).toEqual({read: 'history', ids: ['switch.fordpass_test_departuretimes'], kind: 'switch'});
    expect(plan('tires')).toEqual({read: 'history', ids: ['sensor.fordpass_test_tirepressure'], kind: 'psi'});
  });

  test('a house with no car and no Wallbox has no plan', () => {
    const none: TrendHouse = {ref: null, entities: {evP: null, wbAmps: null}};
    for (const part of ['hero', 'charging', 'odometer', 'charger', 'lock', 'departure', 'tires'] as const)
      expect(trendPlan(part, none), part).toBeNull();
  });
});

describe('trendWindow', () => {
  test('starts at the top of the hour the range reaches back to and takes the range’s period', () => {
    const {start, period, types} = trendWindow('week', NOW);
    expect(period).toBe(RANGES.week.period);
    expect(types).toEqual(['mean', 'state']);
    expect(start.getTime() % HOUR).toBe(0);
    expect(start.getTime()).toBeLessThan(NOW - 6 * 24 * HOUR);
  });
});

describe('deriveTrend', () => {
  test('statistics: the mean of a bucket, else its state, at the middle of the bucket; a row with neither is skipped', () => {
    const plan = trendPlan('hero', house())!;
    const data = deriveTrend(
      plan,
      {statistics: {'sensor.fordpass_test_soc': [stat(0, 50.123), stat(HOUR, null, 60), stat(2 * HOUR, null, null)]}},
      'day',
      NOW,
    );
    expect(data).toMatchObject({at: NOW, range: 'day', kind: 'percent'});
    expect(data.lines).toHaveLength(1);
    expect(data.lines[0].stepped).toBe(false);
    expect(data.lines[0].points.map(([, v]) => v)).toEqual([50.12, 60]);
  });

  test('a reply with nothing in it is no line', () => {
    const plan = trendPlan('odometer', house())!;
    expect(deriveTrend(plan, {statistics: {}}, 'week', NOW).lines).toEqual([]);
  });

  test('the lock is a stepped line of 1 and 0 held to now, with an unavailable state skipped', () => {
    const plan = trendPlan('lock', house())!;
    const data = deriveTrend(
      plan,
      {
        history: {
          'lock.fordpass_test_doorlock': [
            point('locked', NOW - 3 * HOUR),
            point('unavailable', NOW - 2 * HOUR),
            point('unlocked', NOW - HOUR),
          ],
        },
      },
      'day',
      NOW,
    );
    expect(data.lines[0]).toEqual({
      key: 'lock',
      stepped: true,
      points: [
        [NOW - 3 * HOUR, 1],
        [NOW - HOUR, 0],
        [NOW, 0],
      ],
    });
    expect(isBinary(data.kind)).toBe(true);
  });

  test('the departure switch is on or off', () => {
    const plan = trendPlan('departure', house())!;
    const data = deriveTrend(
      plan,
      {history: {'switch.fordpass_test_departuretimes': [point('off', NOW - HOUR), point('on', NOW)]}},
      'day',
      NOW,
    );
    expect(data.lines[0].points).toEqual([
      [NOW - HOUR, 0],
      [NOW, 1],
    ]);
  });

  test('the charger’s current limit steps, and a state that is no number is skipped', () => {
    const plan = trendPlan('charger', house())!;
    const data = deriveTrend(
      plan,
      {history: {'number.wallbox_amps': [point('16', NOW - 2 * HOUR), point('unknown', NOW - HOUR)]}},
      'day',
      NOW,
    );
    expect(data.lines[0]).toMatchObject({
      stepped: true,
      points: [
        [NOW - 2 * HOUR, 16],
        [NOW, 16],
      ],
    });
  });

  test('the tires: one line for each tire that has a reading', () => {
    const plan = trendPlan('tires', house())!;
    const data = deriveTrend(
      plan,
      {
        history: {
          'sensor.fordpass_test_tirepressure': [
            point('NORMAL_OPERATION', NOW - HOUR, {frontLeft: 240, frontRight: 241}),
          ],
        },
      },
      'day',
      NOW,
    );
    expect(data.lines.map(line => line.key)).toEqual(['frontLeft', 'frontRight']);
    for (const line of data.lines) expect(line.points).toHaveLength(2);
  });
});

describe('trendValue and trendOptions', () => {
  test.each([
    ['percent', 64, '64%', '64\u202f%'],
    ['lock', 1, 'Locked', 'Verrouillée'],
    ['lock', 0, 'Unlocked', 'Déverrouillée'],
    ['switch', 1, 'On', 'Activé'],
  ] as const)('%s %s is written in both languages', (kind, value, en, fr) => {
    expect(trendValue(kind, value, deps('en'))).toBe(en);
    expect(trendValue(kind, value, deps('fr'))).toBe(fr);
  });

  test('a line for each series on the range’s axis, the first colour for a single line, a step for a stepped one', () => {
    const plan = trendPlan('lock', house())!;
    const data = deriveTrend(
      plan,
      {history: {'lock.fordpass_test_doorlock': [point('locked', NOW - HOUR)]}},
      'week',
      NOW,
    );
    const options = trendOptions(data, deps('en'));
    expect(options.series).toEqual([{name: 'Title', data: data.lines[0].points}]);
    expect(options.colors).toEqual(['#111']);
    expect(options.stroke?.curve).toEqual(['stepline']);
    expect(options.yaxis).toMatchObject({min: 0, max: 1, tickAmount: 1});
  });

  test('the tires’ lines are named by the tire, in the language of the house', () => {
    const plan = trendPlan('tires', house())!;
    const data = deriveTrend(
      plan,
      {
        history: {
          'sensor.fordpass_test_tirepressure': [
            point('NORMAL_OPERATION', NOW - HOUR, {frontLeft: 240, rearRight: 240}),
          ],
        },
      },
      'day',
      NOW,
    );
    const en = trendOptions(data, deps('en')).series as {name: string}[];
    const fr = trendOptions(data, deps('fr')).series as {name: string}[];
    expect(en.map(s => s.name)).not.toEqual(fr.map(s => s.name));
    expect(en.map(s => s.name)).not.toContain('Title');
  });
});
