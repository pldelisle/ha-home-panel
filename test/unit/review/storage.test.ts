// The solar panels and the batteries (spec 45, Review 14): the share of the panels' energy the house used and their highest power, a battery's round trip, cycles,
// full days, highest power each way (a signed sensor, an inverted one, one per direction) and what it was worth at each hour's price, the reads that ask for
// the state of charge and the power, and the words in English and French. Two invented days and an invented month, in UTC; the ids are invented.
import {describe, expect, test} from 'vitest';
import type {StatisticRow} from '../../../src/core/ha.ts';
import {createFormatters} from '../../../src/core/i18n/format.ts';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import {
  reviewEnergy,
  reviewStorage,
  storageIds,
  type HourlyReply,
  type PeriodWindow,
  type ReviewEnergy,
  type ReviewSources,
} from '../../../src/features/review/core.ts';
import {monthReads, type ReviewMonth} from '../../../src/features/review/model.ts';
import {
  batteryFigures,
  batteryHeadline,
  batteryName,
  batteryOptions,
  batterySheetFigures,
  batteryTotals,
  oneBatteryFigures,
  solarFigures,
  solarHeadline,
  solarOptions,
} from '../../../src/features/review/storage-words.ts';
import type {ReviewTokens} from '../../../src/features/review/charts.ts';
import type {MonthWeather} from '../../../src/features/review/weather.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const iso = (d: number | Date) => new Date(d).toISOString().slice(0, 10);
const ZONE = {isoDay: iso, dayParts: (d: number | Date) => ({day: iso(d), h: new Date(d).getUTCHours(), wd: ''})};
const fmtOf = (language: 'en' | 'fr') =>
  createFormatters({
    language,
    tag: `${language}-CA`,
    timeZone: 'UTC',
    numberLocale: `${language}-CA`,
    useGrouping: true,
  });
const EN = {t: createMessages({language: 'en', tag: 'en-CA'}).t, fmt: fmtOf('en')};
const FR = {t: createMessages({language: 'fr', tag: 'fr-CA'}).t, fmt: fmtOf('fr')};

const START = Date.UTC(2026, 9, 1);
const WINDOW: PeriodWindow = {
  start: START,
  end: START + 2 * DAY,
  hours: Array.from({length: 48}, (_, i) => START + i * HOUR),
  days: ['2026-10-01', '2026-10-02'],
  sofar: false,
};
const hourly = (from: number, count: number, row: (at: number, h: number) => Partial<StatisticRow>): StatisticRow[] =>
  Array.from({length: count}, (_, i) => {
    const start = from + i * HOUR;
    return {start, end: start + HOUR, ...row(start, new Date(start).getUTCHours())};
  });

const NONE_EXTRA = {imports: [], exports: [], uses: [], water: [], gas: [], gridPower: [], issues: []};
const SOURCES: Pick<ReviewSources, 'solar' | 'solarPower' | 'batteries'> = {
  solar: ['sensor.roof'],
  solarPower: [{kind: 'signed', stat: 'sensor.roof_power', inverted: false}],
  batteries: [
    // the house's own sensor counts charging as positive: the dashboard marks it inverted
    {
      name: 'Garage',
      charge: ['sensor.a_in'],
      discharge: ['sensor.a_out'],
      soc: 'sensor.a_soc',
      power: {kind: 'signed', stat: 'sensor.a_power', inverted: true},
    },
    {
      name: null,
      charge: ['sensor.b_in'],
      discharge: ['sensor.b_out'],
      soc: null,
      power: {kind: 'split', from: 'sensor.b_from', to: 'sensor.b_to'},
    },
  ],
};

// battery A's charge: 20 % before; day 1 up to 100 % by noon (30 + 30 + 20), down at 18:00; day 2 up 50 points at 10:00 and no further: 130 points, 1.3 cycles
const socOf = (at: number, h: number) => {
  if (at < START + DAY) return h < 10 ? 20 : h === 10 ? 50 : h === 11 ? 80 : h < 18 ? 100 : h === 18 ? 60 : 20;
  return h < 10 ? 20 : 70;
};
const REPLY: HourlyReply = {
  'sensor.a_soc': hourly(START - 3 * HOUR, 51, (at, h) => {
    const soc = at < START ? 20 : socOf(at, h);
    return {mean: soc, min: soc, max: soc};
  }),
  // charging at 3.2 kW at 10:00 on day 1 (positive, the house's way); discharging 2.5 kW at 18:00
  'sensor.a_power': hourly(START, 48, (at, h) =>
    at < START + DAY && h === 10
      ? {mean: 3, min: 2.6, max: 3.2}
      : h === 18
        ? {mean: -2.2, min: -2.5, max: -1.9}
        : {mean: 0, min: 0, max: 0},
  ),
  'sensor.b_from': hourly(START, 48, (_at, h) => ({mean: h === 19 ? 1.5 : 0, max: h === 19 ? 1.8 : 0})),
  'sensor.b_to': hourly(START, 48, (_at, h) => ({mean: h === 4 ? 1 : 0, max: h === 4 ? 1.1 : 0})),
  'sensor.roof_power': hourly(START, 48, (_at, h) => ({mean: h === 12 ? 4 : 0, min: 0, max: h === 12 ? 4.6 : 0})),
  // a row a day after the window is not the period's
  'sensor.roof_power_after': [],
};

describe('the panels and the batteries from the reply', () => {
  const storage = reviewStorage({
    sources: SOURCES,
    reply: REPLY,
    window: WINDOW,
    zone: ZONE,
    slot: 'hour',
    energy: {solar: 40, exported: 10},
    batteries: [
      {charged: 20, discharged: 18, value: 2.6},
      {charged: 0.4, discharged: 0.3, value: null},
    ],
  })!;

  test('the panels: the share the house used, their highest power', () => {
    expect(storage.solar).toEqual({produced: 40, usedAtHome: 0.75, peakKw: 4.6});
  });

  test('an inverted signed sensor gives the peaks the right way round; cycles from the rises; the days it was full', () => {
    expect(storage.batteries[0]).toEqual({
      name: 'Garage',
      charged: 20,
      discharged: 18,
      efficiency: 0.9,
      cycles: 1.3,
      fullDays: 1,
      peakChargeKw: 3.2,
      peakDischargeKw: 2.5,
      value: 2.6,
    });
  });

  test('one sensor each way; under half a kWh taken, no round trip; no state of charge, no cycles', () => {
    expect(storage.batteries[1]).toMatchObject({
      efficiency: null,
      cycles: null,
      fullDays: null,
      peakChargeKw: 1.1,
      peakDischargeKw: 1.8,
    });
  });

  test('the same sensor not inverted reads the other way; a year has no cycles', () => {
    const plain = reviewStorage({
      sources: {
        ...SOURCES,
        batteries: [{...SOURCES.batteries[0], power: {kind: 'signed', stat: 'sensor.a_power', inverted: false}}],
      },
      reply: REPLY,
      window: WINDOW,
      zone: ZONE,
      slot: 'day',
      energy: {solar: null, exported: 0},
      batteries: [],
    })!;
    expect(plain.batteries[0]).toMatchObject({peakChargeKw: 2.5, peakDischargeKw: 3.2, cycles: null, charged: 0});
  });

  test('a house with neither has none; panels that made nothing have no share', () => {
    const none = {
      sources: {solar: [], solarPower: [], batteries: []},
      reply: {},
      window: WINDOW,
      zone: ZONE,
      slot: 'hour' as const,
    };
    expect(reviewStorage({...none, energy: {solar: null, exported: 0}, batteries: []})).toBeNull();
    const dark = reviewStorage({
      ...none,
      sources: {...none.sources, solar: ['sensor.roof']},
      energy: {solar: 0, exported: 0},
      batteries: [],
    });
    expect(dark?.solar).toEqual({produced: 0, usedAtHome: null, peakKw: null});
  });
});

describe('the reads and the meters', () => {
  test('the state of charge and the power sensors are read with their lows and highs; a house without them reads as before', () => {
    const sources: ReviewSources = {
      ...NONE_EXTRA,
      origin: 'energy-dashboard',
      imports: [{stat: 'sensor.grid_in', cost: null, kind: 'sum'}],
      ...SOURCES,
    };
    expect(storageIds(sources)).toEqual([
      'sensor.roof_power',
      'sensor.a_soc',
      'sensor.a_power',
      'sensor.b_from',
      'sensor.b_to',
    ]);
    const reads = monthReads(sources, {kind: 'month', year: 2026, month: 10}, ZONE, Date.UTC(2027, 0, 1));
    expect(reads.hourly.types).toEqual(['sum', 'mean', 'min', 'max']);
    expect(reads.hourly.ids).toEqual(expect.arrayContaining(['sensor.a_soc', 'sensor.b_to']));
    const bare = monthReads(
      {...sources, solarPower: [], batteries: [], solar: []},
      {kind: 'month', year: 2026, month: 10},
      ZONE,
      Date.UTC(2027, 0, 1),
    );
    expect(bare.hourly.types).toEqual(['sum', 'mean']);
  });

  test('what a battery was worth: each hour’s discharge less its charge, at that hour’s price', () => {
    // 1 kWh from the grid each hour, at 0.05 before noon and 0.20 after; the battery takes 2 kWh at 03:00 and gives 1.8 kWh at 18:00
    const meter = (kwh: (h: number) => number): StatisticRow[] => {
      let sum = 0;
      return hourly(START - 3 * HOUR, 51, (_at, h) => ({sum: (sum += kwh(h))}));
    };
    const sources: ReviewSources = {
      ...NONE_EXTRA,
      origin: 'energy-dashboard',
      imports: [{stat: 'sensor.grid_in', cost: 'sensor.grid_cost', kind: 'sum'}],
      solar: [],
      solarPower: [],
      batteries: [{name: null, charge: ['sensor.a_in'], discharge: ['sensor.a_out'], soc: null, power: null}],
    };
    const energy = reviewEnergy({
      sources,
      window: WINDOW,
      reply: {
        'sensor.grid_in': meter(() => 1),
        'sensor.grid_cost': meter(h => (h < 12 ? 0.05 : 0.2)),
        'sensor.a_in': meter(h => (h === 3 ? 2 : 0)),
        'sensor.a_out': meter(h => (h === 18 ? 1.8 : 0)),
      },
      config: {maxHourKwh: 25, tariff: null},
      zone: ZONE,
    });
    const [battery] = energy.storage!.batteries;
    expect(battery.charged).toBeCloseTo(4);
    expect(battery.discharged).toBeCloseTo(3.6);
    expect(battery.efficiency).toBeCloseTo(0.9);
    // a day: 1.8 × 0.20 − 2 × 0.05 = 0.26
    expect(battery.value).toBeCloseTo(0.52);
    expect(energy.daily[0]).toMatchObject({charged: 2, battery: 1.8, solar: 0});
    expect(energy.storage!.solar).toBeNull();
  });

  test('an hour the battery covers with nothing bought is worth the period’s price of a kWh bought', () => {
    // 1 kWh bought each hour at 0.10, but none at 18:00, when the battery gives 1.8 kWh; it takes 2 kWh at 03:00
    const meter = (kwh: (h: number) => number): StatisticRow[] => {
      let sum = 0;
      return hourly(START - 3 * HOUR, 51, (_at, h) => ({sum: (sum += kwh(h))}));
    };
    const sources: ReviewSources = {
      ...NONE_EXTRA,
      origin: 'energy-dashboard',
      imports: [{stat: 'sensor.grid_in', cost: 'sensor.grid_cost', kind: 'sum'}],
      solar: [],
      solarPower: [],
      batteries: [{name: null, charge: ['sensor.a_in'], discharge: ['sensor.a_out'], soc: null, power: null}],
    };
    const energy = reviewEnergy({
      sources,
      window: WINDOW,
      reply: {
        'sensor.grid_in': meter(h => (h === 18 ? 0 : 1)),
        'sensor.grid_cost': meter(h => (h === 18 ? 0 : 0.1)),
        'sensor.a_in': meter(h => (h === 3 ? 2 : 0)),
        'sensor.a_out': meter(h => (h === 18 ? 1.8 : 0)),
      },
      config: {maxHourKwh: 25, tariff: null},
      zone: ZONE,
    });
    // a day: 1.8 × 0.10 − 2 × 0.10 = −0.02, not 0 − 0.20
    expect(energy.storage!.batteries[0].value).toBeCloseTo(-0.04);
  });
});

describe('the words', () => {
  const storage = {
    solar: {produced: 412, usedAtHome: 0.68, peakKw: 4.6},
    batteries: [
      {
        name: 'Garage',
        charged: 120,
        discharged: 108,
        efficiency: 0.9,
        cycles: 9.4,
        fullDays: 12,
        peakChargeKw: 3.2,
        peakDischargeKw: 2.5,
        value: 14.2,
      },
    ],
  };
  const MONTH = {
    period: {kind: 'month', year: 2026, month: 10},
    window: {sofar: false, days: []},
    energy: {storage},
    lastYear: {
      storage: {
        solar: {produced: 380, usedAtHome: 0.7, peakKw: 4.1},
        batteries: [{...storage.batteries[0], charged: 100, discharged: 85}],
      },
    },
  } as unknown as ReviewMonth;

  test('the Solar card, in English and French', () => {
    expect(solarHeadline(MONTH, EN)).toBe('The panels made 412 kWh, 68% of it used at home');
    expect(solarHeadline(MONTH, FR)).toBe('Les panneaux ont produit 412 kWh, dont 68 % utilisés à la maison');
    expect(solarFigures(MONTH, null, EN).map(f => [f.key, f.value, f.refValue, f.delta])).toEqual([
      ['produced', '412 kWh', '380 kWh', '+8%'],
      ['usedAtHome', '68%', '', ''],
      ['peakSolar', '4.6 kW', '', ''],
    ]);
  });

  test('the Battery card and sheet, in English and French', () => {
    expect(batteryHeadline(MONTH, EN)).toBe('The battery gave back 108 kWh, 90% of what it took');
    expect(batteryHeadline(MONTH, FR)).toBe('La batterie a rendu 108 kWh, 90 % de ce qu’elle a pris');
    expect(batteryFigures(MONTH, EN).map(f => [f.key, f.value, f.delta])).toEqual([
      ['charged', '120 kWh', '+20%'],
      ['discharged', '108 kWh', '+27%'],
      ['efficiency', '90%', ''],
      ['worth', '$14.20', ''],
    ]);
    expect(
      batterySheetFigures(MONTH, EN)
        .map(f => [f.key, f.value])
        .slice(4),
    ).toEqual([
      ['cycles', '9.4'],
      ['fullDays', '12 days'],
      ['peakCharge', '3.2 kW'],
      ['peakDischarge', '2.5 kW'],
    ]);
  });

  test('several batteries: added on the card, a table each with its own name', () => {
    const second = {...storage.batteries[0], name: null, charged: 0.2, discharged: 0.1, efficiency: null, value: null};
    const both = {
      ...MONTH,
      energy: {storage: {...storage, batteries: [storage.batteries[0], second]}},
    } as unknown as ReviewMonth;
    expect(batteryTotals(both.energy.storage!.batteries)).toEqual({
      charged: 120.2,
      discharged: 108.1,
      efficiency: 108.1 / 120.2,
      value: null,
    });
    expect(batteryHeadline(both, EN)).toBe('The batteries gave back 108 kWh, 90% of what they took');
    expect(batterySheetFigures(both, EN).map(f => f.key)).toEqual(['charged', 'discharged', 'efficiency']);
    expect(batteryName(second, 1, EN)).toBe('Battery 2');
    expect(oneBatteryFigures(both, second, EN).map(f => f.key)).toEqual([
      'charged',
      'discharged',
      'cycles',
      'fullDays',
      'peakCharge',
      'peakDischarge',
    ]);
  });
});

describe('the edges', () => {
  test('a split sensor with means only, a missing direction; a state of charge read by its means', () => {
    const storage = reviewStorage({
      sources: {
        solar: [],
        solarPower: [],
        batteries: [
          {name: null, charge: [], discharge: [], soc: 'sensor.s', power: {kind: 'split', from: 'sensor.f', to: null}},
        ],
      },
      reply: {
        'sensor.f': hourly(START, 2, () => ({mean: 1.5})),
        // no reading before the period: it counts from its first hour
        'sensor.s': hourly(START, 3, (_at, h) => ({mean: [40, 70, 100][h]})),
      },
      window: WINDOW,
      zone: ZONE,
      slot: 'hour',
      energy: {solar: null, exported: 0},
      batteries: [],
    })!;
    expect(storage.batteries[0]).toMatchObject({
      peakDischargeKw: 1.5,
      peakChargeKw: null,
      cycles: 0.6,
      fullDays: 1,
      efficiency: null,
    });
    const none = reviewStorage({
      sources: {
        solar: [],
        solarPower: [],
        batteries: [{name: null, charge: [], discharge: [], soc: 'sensor.s', power: null}],
      },
      reply: {},
      window: WINDOW,
      zone: ZONE,
      slot: 'hour',
      energy: {solar: null, exported: 0},
      batteries: [],
    })!;
    expect(none.batteries[0]).toMatchObject({cycles: null, fullDays: null, peakChargeKw: null, peakDischargeKw: null});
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

describe('the words’ edges and the charts', () => {
  const empty = {
    period: {kind: 'month', year: 2026, month: 10},
    window: {sofar: false, days: []},
    energy: {storage: null},
    lastYear: null,
  } as unknown as ReviewMonth;
  const quiet = {
    ...empty,
    energy: {
      storage: {
        solar: {produced: 0, usedAtHome: null, peakKw: null},
        batteries: [
          {
            name: null,
            charged: 0.2,
            discharged: 0.1,
            efficiency: null,
            cycles: null,
            fullDays: null,
            peakChargeKw: null,
            peakDischargeKw: null,
            value: -0.93,
          },
          {
            name: 'B',
            charged: 1,
            discharged: 1,
            efficiency: 1,
            cycles: null,
            fullDays: null,
            peakChargeKw: null,
            peakDischargeKw: null,
            value: 0.5,
          },
        ],
      },
    },
  } as unknown as ReviewMonth;

  test('nothing to say: no panels, no battery', () => {
    expect(solarFigures(empty, null, EN)).toEqual([]);
    expect(batteryFigures(empty, EN)).toEqual([]);
    expect(solarHeadline(empty, EN)).toBe('The panels made 0.0 kWh');
    expect(batteryHeadline(empty, FR)).toBe('La batterie a rendu 0,0\u00a0kWh');
  });

  test('panels that made nothing; a loss written with its sign; the sunshine against normal where it is measured', () => {
    expect(solarFigures(quiet, null, EN).map(f => f.key)).toEqual(['produced']);
    const sunny = {
      month: {sunHours: 150, normal: {normal: {sunHours: 120}}, days: []},
      lastYear: null,
    } as unknown as MonthWeather;
    expect(solarFigures(quiet, sunny, EN).map(f => [f.key, f.value])).toEqual([
      ['produced', '0.0 kWh'],
      ['sun', '150 h'],
    ]);
    expect(oneBatteryFigures(quiet, quiet.energy.storage!.batteries[0], EN).map(f => [f.key, f.value])).toEqual([
      ['charged', '0.2 kWh'],
      ['discharged', '0.1 kWh'],
      ['worth', '−$0.93'],
    ]);
    expect(batteryFigures(quiet, EN).map(f => [f.key, f.value])).toEqual([
      ['charged', '1.2 kWh'],
      ['discharged', '1.1 kWh'],
      ['efficiency', '92%'],
      ['worth', '−$0.43'],
    ]);
    expect(batteryHeadline(quiet, EN)).toBe('The batteries gave back 1.1 kWh, 92% of what they took');
    expect(batteryTotals([])).toEqual({charged: 0, discharged: 0, efficiency: null, value: null});
  });

  test('the Solar sheet’s days as bars; the Battery sheet’s taken and given side by side', () => {
    const energy = {
      daily: [
        {day: '2026-10-01', solar: 12.34, charged: 3, battery: 2.7},
        {day: '2026-10-02', solar: 0, charged: 0, battery: 0},
      ],
    } as unknown as ReviewEnergy;
    for (const compact of [false, true]) {
      const deps = {...EN, tokens: TOKENS, compact};
      const solar = solarOptions(energy, deps);
      expect((solar.series as {data: number[]}[])[0]?.data).toEqual([12.3, 0]);
      expect(solar.colors).toEqual(['#222']);
      expect((solar.yaxis as {labels: {formatter: (v: number) => string}}).labels.formatter(12)).toBe('12 kWh');
      expect((solar.tooltip as {y: {formatter: (v: number) => string}}).y.formatter(12.34)).toBe('12.3 kWh');
      expect((solar.stroke as {width: number}).width).toBe(compact ? 1 : 2);
      const battery = batteryOptions(energy, deps);
      expect((battery.series as {data: number[]}[]).map(one => one.data)).toEqual([
        [3, 0],
        [2.7, 0],
      ]);
      expect((battery.yaxis as {labels: {formatter: (v: number) => string}}).labels.formatter(3)).toBe('3 kWh');
      expect((battery.tooltip as {y: {formatter: (v: number) => string}}).y.formatter(2.7)).toBe('2.7 kWh');
      expect((battery.stroke as {width: number}).width).toBe(compact ? 1 : 2);
    }
  });
});
