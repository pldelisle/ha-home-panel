// The heat pump and the car (spec 45, Review 13): which statistics they are read from, the reads of a month and of a year, the km of each day from an odometer (a day with no reading counted with
// the next), the heat pump's kWh per degree day and COP, the kWh per 100 km, the charging sessions from the charger's hours, what charging cost, and the words in English and French.
// An invented house in UTC: an invented FordPass car (`sensor.fordpass_testcar_*`), an invented charger and heat pump; the ids are invented.
import {describe, expect, test} from 'vitest';
import {resolveConfig} from '../../../src/core/config.ts';
import type {StatisticRow} from '../../../src/core/ha.ts';
import type {HassEntities} from '../../../src/core/hass.ts';
import {createFormatters} from '../../../src/core/i18n/format.ts';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import {
  carFigures,
  carHeadline,
  chargingCost,
  copOf,
  heatPumpFigures,
  heatPumpHeadline,
  heatPumpOptions,
  kmOptions,
  per100Km,
  perDegreeDay,
  sessionRows,
} from '../../../src/features/review/appliance-words.ts';
import type {ReviewTokens} from '../../../src/features/review/charts.ts';
import {
  applianceReads,
  applianceSources,
  reviewAppliances,
  type ApplianceSources,
  type CarPeriod,
  type ReviewAppliances,
} from '../../../src/features/review/appliances.ts';
import type {ReviewMonth} from '../../../src/features/review/model.ts';
import type {MonthWeather} from '../../../src/features/review/weather.ts';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const fmtOf = (language: 'en' | 'fr') =>
  createFormatters({
    language,
    tag: `${language}-CA`,
    timeZone: 'UTC',
    numberLocale: `${language}-CA`,
    useGrouping: true,
  });
const FMT = fmtOf('en');
const EN = {t: createMessages({language: 'en', tag: 'en-CA'}).t, fmt: FMT};
const FR = {t: createMessages({language: 'fr', tag: 'fr-CA'}).t, fmt: fmtOf('fr')};

const state = (entity_id: string, value: string) => ({entity_id, state: value, attributes: {}});
const STATES = {
  'sensor.fordpass_testcar_soc': state('sensor.fordpass_testcar_soc', '80'),
  'sensor.fordpass_testcar_odometer': state('sensor.fordpass_testcar_odometer', '12000'),
  'sensor.charger_power': state('sensor.charger_power', '0'),
} as unknown as HassEntities;
const HP = {energy: ['sensor.hp_a', 'sensor.hp_b'], heat: ['sensor.hp_heat']};
const SOURCES: ApplianceSources = {
  heatPump: HP,
  car: {
    odometer: 'sensor.fordpass_testcar_odometer',
    charger: {stat: 'sensor.charger_power', kind: 'mean-power', power: 'sensor.charger_power'},
  },
};

const OCT = Date.UTC(2026, 9, 1);
const NOV = Date.UTC(2026, 10, 1);
const DAYS = Array.from({length: 31}, (_, i) => `2026-10-${String(i + 1).padStart(2, '0')}`);
const WINDOW = {start: OCT, end: NOV, days: DAYS};
const LAST = {start: Date.UTC(2025, 9, 1), end: Date.UTC(2025, 10, 1), days: DAYS.map(d => d.replace('2026', '2025'))};
const row = (start: number, fields: Partial<StatisticRow>): StatisticRow => ({start, end: start + DAY, ...fields});

describe('the sources and the reads', () => {
  test('the heat pump from the config, the car’s odometer from FordPass, the charger from the config else its power', () => {
    const withPower = resolveConfig({
      entities: {ev_charger_power: 'sensor.charger_power'},
      review: {heat_pump: {energy: 'sensor.hp_a'}},
    });
    expect(applianceSources(withPower, STATES)).toEqual({
      heatPump: {energy: ['sensor.hp_a'], heat: []},
      car: {
        odometer: 'sensor.fordpass_testcar_odometer',
        charger: {stat: 'sensor.charger_power', kind: 'mean-power', power: 'sensor.charger_power'},
      },
    });
    const withMeter = resolveConfig({
      entities: {ev_charger_power: 'sensor.charger_power'},
      review: {car: {charger: 'sensor.charger_energy'}},
    });
    // a metered charger's sessions are still read from the Wallbox's power
    expect(applianceSources(withMeter, STATES).car?.charger).toEqual({
      stat: 'sensor.charger_energy',
      kind: 'sum',
      power: 'sensor.charger_power',
    });
    expect(applianceSources(withMeter, STATES).heatPump).toBeNull();
  });

  test('a house with neither reads nothing; a charger and no car still has a car card', () => {
    const none = resolveConfig({});
    expect(applianceSources(none, {})).toEqual({heatPump: null, car: null});
    expect(applianceReads({heatPump: null, car: null}, WINDOW, LAST, true, FMT)).toBeNull();
    const chargerOnly = resolveConfig({review: {car: {charger: 'sensor.charger_energy'}}});
    expect(applianceSources(chargerOnly, {}).car).toEqual({
      odometer: null,
      charger: {stat: 'sensor.charger_energy', kind: 'sum', power: null},
    });
  });

  test('the days from the day before, each id once, and the charger’s hours for a month only', () => {
    const reads = applianceReads(SOURCES, WINDOW, LAST, true, FMT)!;
    expect(reads.days).toEqual({
      ids: ['sensor.hp_a', 'sensor.hp_b', 'sensor.hp_heat', 'sensor.fordpass_testcar_odometer', 'sensor.charger_power'],
      period: 'day',
      start: OCT - DAY,
      end: NOV,
      types: ['change', 'max', 'mean'],
    });
    expect(reads.lastYear.start).toBe(LAST.start - DAY);
    expect(reads.hours).toEqual({
      ids: ['sensor.charger_power'],
      period: 'hour',
      start: OCT,
      end: NOV,
      types: ['mean', 'max'],
    });
    expect(applianceReads(SOURCES, WINDOW, LAST, false, FMT)!.hours).toBeNull();
    const metered: ApplianceSources = {
      heatPump: null,
      car: {odometer: null, charger: {stat: 'sensor.m', kind: 'sum', power: null}},
    };
    expect(applianceReads(metered, WINDOW, LAST, true, FMT)!.hours).toBeNull();
    const meteredWithPower: ApplianceSources = {
      heatPump: null,
      car: {odometer: null, charger: {stat: 'sensor.m', kind: 'sum', power: 'sensor.p'}},
    };
    expect(applianceReads(meteredWithPower, WINDOW, LAST, true, FMT)!.hours?.ids).toEqual(['sensor.p']);
  });
});

describe('the period', () => {
  // the odometer: 1,000 km the day before; 30 km a day, but no reading on Oct 3; the heat pump: 10 + 2 kWh a day, 36 kWh of heat
  const odometer = [row(OCT - DAY, {max: 1000})];
  let km = 1000;
  DAYS.forEach((_, i) => {
    km += 30;
    if (i !== 2) odometer.push(row(OCT + i * DAY, {max: km, min: km - 30}));
  });
  const days = DAYS.map((_, i) => OCT + i * DAY);
  // two charging nights: 7 kW for 4 hours on Oct 5, 3.5 kW for 2 hours on Oct 20, a 0.1 kW standby between
  const hours: StatisticRow[] = [];
  for (let h = 0; h < 4; h++)
    hours.push({start: OCT + 4 * DAY + (22 + h) * HOUR, end: OCT + 4 * DAY + (23 + h) * HOUR, mean: 7, max: 7.4});
  hours.push({start: OCT + 10 * DAY, end: OCT + 10 * DAY + HOUR, mean: 0.1, max: 0.1});
  for (let h = 0; h < 2; h++)
    hours.push({start: OCT + 19 * DAY + h * HOUR, end: OCT + 19 * DAY + (h + 1) * HOUR, mean: 3.5, max: 3.6});
  const reply = {
    'sensor.hp_a': days.map(at => row(at, {change: 10})),
    'sensor.hp_b': days.map(at => row(at, {change: 2})),
    'sensor.hp_heat': days.map(at => row(at, {change: 36})),
    'sensor.fordpass_testcar_odometer': odometer,
    // the charger's power by the day: a mean that is 35 kWh over the month
    'sensor.charger_power': [row(OCT + 4 * DAY, {mean: 28 / 24}), row(OCT + 19 * DAY, {mean: 7 / 24})],
  };
  const lastYearReply = {
    'sensor.hp_a': LAST.days.map((_, i) => row(LAST.start + i * DAY, {change: 10})),
  };
  const appliances = reviewAppliances(
    SOURCES,
    {days: reply, lastYear: lastYearReply, hours: {'sensor.charger_power': hours}},
    WINDOW,
    LAST,
    FMT,
  );

  test('the heat pump’s electricity, heat and days', () => {
    expect(appliances.heatPump?.electricity).toBe(31 * 12);
    expect(appliances.heatPump?.heat).toBe(31 * 36);
    expect(appliances.heatPump?.daily[0]).toEqual({day: '2026-10-01', kwh: 12});
    expect(copOf(appliances.heatPump)).toBe(3);
    expect(appliances.lastYear.heatPump?.electricity).toBe(310);
    expect(appliances.lastYear.heatPump?.heat).toBe(0);
  });

  test('the km of each day, a day with no reading counted with the next', () => {
    const car = appliances.car!;
    expect(car.km).toBe(31 * 30);
    expect(car.daily.slice(0, 4)).toEqual([
      {day: '2026-10-01', km: 30},
      {day: '2026-10-02', km: 30},
      {day: '2026-10-03', km: null},
      {day: '2026-10-04', km: 60},
    ]);
  });

  test('the kWh charged from the power’s mean, the sessions from its hours, and per 100 km', () => {
    const car = appliances.car!;
    expect(car.kwh).toBeCloseTo(35, 6);
    expect(car.sessions).toEqual([
      {start: OCT + 4 * DAY + 22 * HOUR, end: OCT + 5 * DAY + 2 * HOUR, kwh: 28, peak: 7.4},
      {start: OCT + 19 * DAY, end: OCT + 19 * DAY + 2 * HOUR, kwh: 7, peak: 3.6},
    ]);
    expect(per100Km(car)).toBeCloseTo((35 / 930) * 100, 6);
    // last year read no odometer and no charger: no car to compare with
    expect(appliances.lastYear.car).toBeNull();
  });

  test('with no reading before the period, the first day’s lowest is where it started', () => {
    const fresh = reviewAppliances(
      {heatPump: null, car: {odometer: 'sensor.o', charger: null}},
      {days: {'sensor.o': [row(OCT, {min: 500, max: 520}), row(OCT + DAY, {max: 560})]}, lastYear: {}, hours: null},
      WINDOW,
      LAST,
      FMT,
    );
    expect(fresh.car?.km).toBe(60);
    expect(fresh.car?.kwh).toBeNull();
    expect(per100Km(fresh.car)).toBeNull();
  });

  test('a metered charger adds its changes; a car that drove under 10 km has no kWh per 100 km', () => {
    const metered = reviewAppliances(
      {heatPump: null, car: {odometer: 'sensor.o', charger: {stat: 'sensor.m', kind: 'sum', power: null}}},
      {
        days: {
          'sensor.o': [row(OCT - DAY, {max: 100}), row(OCT, {max: 108})],
          'sensor.m': [row(OCT - DAY, {change: 99}), row(OCT, {change: 5}), row(OCT + DAY, {change: -2})],
        },
        lastYear: {},
        hours: null,
      },
      WINDOW,
      LAST,
      FMT,
    );
    expect(metered.car?.kwh).toBe(5);
    expect(metered.car?.km).toBe(8);
    expect(per100Km(metered.car)).toBeNull();
  });
});

// the month: what the words read of the electricity document
const MONTH = {
  period: {kind: 'month', year: 2026, month: 10},
  window: {sofar: false, days: DAYS},
  energy: {cost: {perKwh: 0.1}, uses: [{key: 'ev', cost: 4.5}]},
} as unknown as ReviewMonth;
const weatherOf = (now: number, then: number) =>
  ({month: {degreeDays: now}, lastYear: {degreeDays: then}}) as unknown as MonthWeather;
const HEAT: ReviewAppliances = {
  heatPump: {electricity: 400, heat: 1200, daily: []},
  car: null,
  lastYear: {heatPump: {electricity: 300, heat: null, daily: []}, car: null},
};
const CAR: CarPeriod = {
  km: 1240,
  kwh: 40.9,
  daily: [],
  sessions: [{start: OCT + 4 * DAY + 22 * HOUR, end: OCT + 5 * DAY + 2 * HOUR, kwh: 28, peak: 7.4}],
};

describe('the words', () => {
  test('the heat pump per degree day against last year, in English and French', () => {
    // 400 kWh over 400 DD = 1; 300 kWh over 200 DD = 1.5: a third less
    expect(perDegreeDay(HEAT, weatherOf(400, 200))).toEqual({now: 1, then: 1.5});
    expect(heatPumpHeadline(MONTH, HEAT, weatherOf(400, 200), EN)).toBe(
      'The heat pump used 33% less per degree day than October last year',
    );
    expect(heatPumpHeadline(MONTH, HEAT, weatherOf(400, 200), FR)).toBe(
      'La thermopompe a consommé 33\u00a0% de moins par degré-jour qu’en octobre l’an dernier',
    );
    // without degree days, what it used
    expect(heatPumpHeadline(MONTH, HEAT, null, EN)).toBe('The heat pump used 400 kWh');
  });

  test('the heat pump’s figures: electricity, per degree day, heat and COP', () => {
    const figures = heatPumpFigures(MONTH, HEAT, weatherOf(400, 200), EN);
    expect(figures.map(f => [f.key, f.value, f.refValue, f.delta])).toEqual([
      ['electricity', '400 kWh', '300 kWh', '+33%'],
      ['perDegreeDay', '1.00 kWh', '1.50 kWh', '−33%'],
      ['heat', '1,200 kWh', '', ''],
      ['cop', '3.0', '', ''],
    ]);
    expect(heatPumpFigures(MONTH, {...HEAT, heatPump: null}, null, EN)).toEqual([]);
  });

  test('what charging cost: the use’s priced hours, else its kWh at the month’s price', () => {
    expect(chargingCost(MONTH, CAR, 'sensor.charger_power', [{stats: ['sensor.charger_power'], key: 'ev'}])).toBe(4.5);
    expect(chargingCost(MONTH, CAR, 'sensor.charger_power', [])).toBeCloseTo(4.09, 6);
    expect(chargingCost(MONTH, {...CAR, kwh: null}, null, [])).toBeNull();
    const unpriced = {...MONTH, energy: {...MONTH.energy, cost: {perKwh: null}}} as unknown as ReviewMonth;
    expect(chargingCost(unpriced, CAR, null, [])).toBeNull();
  });

  test('the car’s sentence and figures, in English and French', () => {
    const appliances: ReviewAppliances = {heatPump: null, car: CAR, lastYear: {heatPump: null, car: null}};
    expect(carHeadline(appliances, EN)).toBe('1,240 km driven, 40.9 kWh charged at home');
    expect(carHeadline(appliances, FR)).toBe('1\u202f240\u00a0km parcourus, 40,9\u00a0kWh rechargés à la maison');
    expect(carHeadline({...appliances, car: {...CAR, kwh: null}}, EN)).toBe('1,240 km driven');
    expect(carHeadline({...appliances, car: null}, EN)).toBe('Nothing was read of the car');
    const figures = carFigures(MONTH, appliances, 4.09, EN);
    expect(figures.map(f => [f.key, f.value])).toEqual([
      ['km', '1,240 km'],
      ['charged', '40.9 kWh'],
      ['per100', '3.3 kWh'],
      ['cost', '$4.09'],
      ['sessions', '1'],
    ]);
    const year = {...MONTH, period: {kind: 'year', startYear: 2026, startMonth: 1}} as unknown as ReviewMonth;
    expect(carFigures(year, appliances, null, EN).map(f => f.key)).toEqual(['km', 'charged', 'per100']);
  });

  test('the sessions for the sheet’s table', () => {
    expect(sessionRows(CAR, EN)).toEqual([
      {
        key: String(CAR.sessions[0].start),
        when: `${FMT.dateWeekday(CAR.sessions[0].start)}, ${FMT.hour(CAR.sessions[0].start)}`,
        length: FMT.durationShort(4 * HOUR),
        kwh: '28.0 kWh',
        peak: '7.4 kW',
      },
    ]);
  });
});

describe('the edges', () => {
  test('a charger and no car: no km, its kWh from a meter that has no change for a day; nothing last year, nothing compared', () => {
    const sources: ApplianceSources = {
      heatPump: null,
      car: {odometer: null, charger: {stat: 'sensor.m', kind: 'sum', power: null}},
    };
    const appliances = reviewAppliances(
      sources,
      {days: {'sensor.m': [row(OCT, {change: 6}), row(OCT + DAY, {})]}, lastYear: {}, hours: null},
      WINDOW,
      LAST,
      FMT,
    );
    expect(appliances.car).toMatchObject({km: null, kwh: 6, sessions: []});
    expect(appliances.car?.daily.every(day => day.km === null)).toBe(true);
    expect(appliances.lastYear.car).toBeNull();
    expect(carHeadline(appliances, EN)).toBe('6.0 kWh charged at home');
    expect(carFigures(MONTH, appliances, null, EN).map(f => [f.key, f.delta])).toEqual([['charged', '']]);
  });

  test('a power with no mean that hour adds nothing; a heat pump with no heat meter has no COP', () => {
    const sources: ApplianceSources = {
      heatPump: {energy: ['sensor.hp'], heat: []},
      car: {odometer: null, charger: {stat: 'sensor.p', kind: 'mean-power', power: 'sensor.p'}},
    };
    const appliances = reviewAppliances(
      sources,
      {
        days: {'sensor.hp': [row(OCT, {change: 5})], 'sensor.p': [row(OCT, {mean: 1}), row(OCT + DAY, {})]},
        lastYear: {'sensor.p': [row(LAST.start, {mean: 0.5})]},
        hours: {},
      },
      WINDOW,
      LAST,
      FMT,
    );
    expect(appliances.heatPump).toMatchObject({electricity: 5, heat: null});
    expect(copOf(appliances.heatPump)).toBeNull();
    expect(appliances.car?.kwh).toBe(24);
    // last year charged but did not drive: still a car to compare with
    expect(appliances.lastYear.car?.kwh).toBe(12);
    expect(appliances.lastYear.heatPump).toBeNull();
    expect(heatPumpHeadline(MONTH, appliances, null, EN)).toBe('The heat pump used 5.0 kWh');
    expect(heatPumpFigures(MONTH, appliances, null, EN).map(f => [f.key, f.refValue])).toEqual([['electricity', '']]);
    expect(perDegreeDay(appliances, weatherOf(0, 0))).toEqual({now: null, then: null});
  });

  test('nothing read of the car; a car with no km has no km figure', () => {
    const none: ReviewAppliances = {heatPump: null, car: null, lastYear: {heatPump: null, car: null}};
    expect(carFigures(MONTH, none, null, EN)).toEqual([]);
    expect(heatPumpHeadline(MONTH, none, null, EN)).toBe('The heat pump used 0.0 kWh');
    const unread: ReviewAppliances = {...none, car: {km: null, kwh: null, daily: [], sessions: []}};
    expect(carHeadline(unread, EN)).toBe('Nothing was read of the car');
    expect(carHeadline({...none, car: {...CAR, kwh: null}}, FR)).toBe('1\u202f240\u00a0km parcourus');
    expect(carFigures(MONTH, unread, null, EN)).toEqual([]);
  });

  test('the heat against last year’s, and last year’s COP', () => {
    const both: ReviewAppliances = {
      heatPump: {electricity: 400, heat: 1200, daily: []},
      car: null,
      lastYear: {heatPump: {electricity: 400, heat: 1000, daily: []}, car: null},
    };
    expect(heatPumpFigures(MONTH, both, null, EN).map(f => [f.key, f.value, f.refValue, f.delta])).toEqual([
      ['electricity', '400 kWh', '400 kWh', '≈'],
      ['heat', '1,200 kWh', '1,000 kWh', '+20%'],
      ['cop', '3.0', '2.5', '+20%'],
    ]);
  });
});

const TOKENS: ReviewTokens = {
  grid: '#111',
  solar: '#222',
  battery: '#333',
  returned: '#444',
  card: '#fff',
  accent: '#555',
};

describe('the sheets’ charts', () => {
  const hp = {
    electricity: 24,
    heat: null,
    daily: [
      {day: '2026-10-01', kwh: 12.34},
      {day: '2026-10-02', kwh: null},
    ],
  };
  const weather = {
    month: {
      degreeDays: 30,
      days: [
        {day: '2026-10-01', mean: 8},
        {day: '2026-10-02', mean: null},
      ],
    },
    lastYear: null,
  } as unknown as MonthWeather;

  test('the heat pump: its days as bars, the degree days as a line on a second axis', () => {
    const options = heatPumpOptions(hp, weather, {...EN, tokens: TOKENS, compact: false});
    const series = options.series as {name: string; data: (number | null)[]}[];
    expect(series.map(one => one.data)).toEqual([
      [12.3, null],
      [10, null],
    ]);
    expect((options.stroke as {width: number[]}).width).toEqual([0, 3]);
    const axes = options.yaxis as {labels: {formatter: (v: number) => string}}[];
    expect(axes.map(axis => axis.labels.formatter(12))).toEqual(['12 kWh', '12']);
    const alone = heatPumpOptions(hp, null, {...EN, tokens: TOKENS, compact: true});
    expect((alone.series as unknown[]).length).toBe(1);
    expect((alone.stroke as {width: number[]}).width).toEqual([0, 2]);
  });

  test('the car: the km of each day', () => {
    const car: CarPeriod = {
      km: 61,
      kwh: null,
      daily: [
        {day: '2026-10-01', km: 60.6},
        {day: '2026-10-02', km: null},
      ],
      sessions: [],
    };
    for (const compact of [false, true]) {
      const options = kmOptions(car, {...EN, tokens: TOKENS, compact});
      expect((options.series as {data: (number | null)[]}[])[0]?.data).toEqual([61, null]);
      expect((options.stroke as {width: number}).width).toBe(compact ? 1 : 2);
      expect((options.yaxis as {labels: {formatter: (v: number) => string}}).labels.formatter(1240)).toBe('1,240 km');
      expect((options.tooltip as {y: {formatter: (v: number) => string}}).y.formatter(60)).toBe('60 km');
    }
  });
});
