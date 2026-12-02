// The water and the gas of a period (spec 45, Review 15): litres or gallons, the glitch cap, a gas meter in its own unit or in kWh, its cost from a cost
// statistic or a price, the day's rows of a year, and the gas each month counted. The zone is UTC; the ids are invented.
import {describe, expect, test} from 'vitest';
import type {StatisticRow} from '../../../src/core/ha.ts';
import {periodWindow, reviewUtilities, utilityIds, waterUnitOf} from '../../../src/features/review/core.ts';
import {monthlyGas, monthsRead} from '../../../src/features/review/model.ts';
import type {ReviewSources} from '../../../src/features/review/sources.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const iso = (d: number | Date) => new Date(d).toISOString().slice(0, 10);
const ZONE = {isoDay: iso, dayParts: (d: number | Date) => ({day: iso(d), h: new Date(d).getUTCHours(), wd: ''})};
const LATER = Date.parse('2030-01-01T00:00:00Z');
const NOVEMBER = periodWindow({kind: 'month', year: 2026, month: 11}, ZONE, LATER);

/** A meter counting `per(at)` each row, from three rows before the window. */
function meter(per: (at: number) => number, starts: readonly number[], step = HOUR): StatisticRow[] {
  let sum = 0;
  const first = starts[0] - 3 * step;
  return [first, first + step, first + 2 * step, ...starts].map(start => {
    sum += start < starts[0] ? 1 : per(start);
    return {start, end: start + step, sum};
  });
}

const sources = (over: Partial<Pick<ReviewSources, 'water' | 'gas'>>): Pick<ReviewSources, 'water' | 'gas'> => ({
  water: [],
  gas: [],
  ...over,
});

describe('the water', () => {
  test('litres an hour, a day each, and an hour above the cap set aside', () => {
    const GLITCH = NOVEMBER.start + 30 * HOUR;
    const rows = meter(at => (at === GLITCH ? 5000 : 10), NOVEMBER.hours);
    const {water, gas} = reviewUtilities({
      sources: sources({water: [{stat: 'sensor.water', unit: 'L'}]}),
      reply: {'sensor.water': rows},
      window: NOVEMBER,
      zone: ZONE,
      slot: 'hour',
    });
    expect(gas).toBeNull();
    expect(water).toMatchObject({unit: 'L', glitches: 1});
    expect(water!.total).toBe(10 * (30 * 24 - 1));
    expect(water!.daily[0]).toEqual({day: '2026-11-01', value: 240});
    expect(water!.daily[1]).toEqual({day: '2026-11-02', value: 230});
  });

  test('cubic metres are shown in litres; cubic feet and a second meter in litres in gallons', () => {
    const per = (n: number) => meter(() => n, NOVEMBER.hours);
    const m3 = reviewUtilities({
      sources: sources({water: [{stat: 'sensor.water', unit: 'm³'}]}),
      reply: {'sensor.water': per(0.01)},
      window: NOVEMBER,
      zone: ZONE,
      slot: 'hour',
    }).water!;
    expect(m3.unit).toBe('L');
    expect(m3.total).toBeCloseTo(10 * 720);
    const feet = reviewUtilities({
      sources: sources({
        water: [
          {stat: 'sensor.feet', unit: 'ft³'},
          {stat: 'sensor.litres', unit: 'L'},
        ],
      }),
      reply: {'sensor.feet': per(1), 'sensor.litres': per(3.78541)},
      window: NOVEMBER,
      zone: ZONE,
      slot: 'hour',
    }).water!;
    expect(feet.unit).toBe('gal');
    expect(feet.total).toBeCloseTo((7.48052 + 1) * 720);
    // a gallon meter beside a litre one: litres in gallons, gallons in litres
    const mixed = reviewUtilities({
      sources: sources({
        water: [
          {stat: 'sensor.litres', unit: 'L'},
          {stat: 'sensor.gallons', unit: 'gal'},
        ],
      }),
      reply: {'sensor.litres': per(1), 'sensor.gallons': per(1)},
      window: NOVEMBER,
      zone: ZONE,
      slot: 'hour',
    }).water!;
    expect(mixed.total).toBeCloseTo((1 + 3.78541) * 720);
    expect(waterUnitOf(null)).toEqual({unit: 'L', factor: 1});
    expect(waterUnitOf('CCF')).toEqual({unit: 'gal', factor: 748.052});
  });

  test("a year's day rows: the cap is a day of hours", () => {
    const days = NOVEMBER.days.map(day => Date.parse(`${day}T00:00:00Z`));
    const window = {hours: days, days: NOVEMBER.days};
    const water = reviewUtilities({
      sources: sources({water: [{stat: 'sensor.water', unit: 'L'}]}),
      reply: {'sensor.water': meter(() => 10_000, days, DAY)},
      window,
      zone: ZONE,
      slot: 'day',
    }).water!;
    expect(water).toMatchObject({total: 300_000, glitches: 0});
  });
});

describe('the gas', () => {
  test('in its own unit, priced by its cost statistic; a day with no reading is null', () => {
    const hours = NOVEMBER.hours.slice(0, 24 * 29);
    const {gas} = reviewUtilities({
      sources: sources({gas: [{stat: 'sensor.gas', unit: 'm³', cost: 'sensor.gas_cost', price: null}]}),
      reply: {'sensor.gas': meter(() => 0.5, hours), 'sensor.gas_cost': meter(() => 0.25, hours)},
      window: NOVEMBER,
      zone: ZONE,
      slot: 'hour',
    });
    expect(gas).toMatchObject({unit: 'm³', total: 0.5 * 24 * 29, cost: 0.25 * 24 * 29});
    expect(gas!.daily.at(-1)).toEqual({day: '2026-11-30', value: null});
  });

  test('an energy unit arrives in kWh; a fixed price; no price at all', () => {
    const read = (price: number | null) =>
      reviewUtilities({
        sources: sources({gas: [{stat: 'sensor.gas', unit: 'MJ', cost: null, price}]}),
        reply: {'sensor.gas': meter(() => 2, NOVEMBER.hours)},
        window: NOVEMBER,
        zone: ZONE,
        slot: 'hour',
      }).gas!;
    expect(read(0.1)).toMatchObject({unit: 'kWh', total: 1440, cost: expect.closeTo(144) as number});
    expect(read(null).cost).toBeNull();
    expect(
      reviewUtilities({
        sources: sources({gas: [{stat: 'sensor.gas', unit: null, cost: null, price: null}]}),
        reply: {},
        window: NOVEMBER,
        zone: ZONE,
        slot: 'hour',
      }).gas,
    ).toMatchObject({unit: null, total: 0});
  });

  test('the ids a period reads, and the months the gas counted', () => {
    const both = sources({
      water: [{stat: 'sensor.water', unit: 'L'}],
      gas: [
        {stat: 'sensor.gas', unit: 'm³', cost: 'sensor.gas_cost', price: null},
        {stat: 'sensor.stove', unit: 'm³', cost: null, price: 1},
      ],
    });
    expect(utilityIds(both)).toEqual(['sensor.water', 'sensor.gas', 'sensor.gas_cost', 'sensor.stove']);
    const month = (start: string, change: number | null): StatisticRow => ({
      start: Date.parse(`${start}T00:00:00Z`),
      end: Date.parse(`${start}T00:00:00Z`) + 30 * DAY,
      change,
    });
    expect(
      monthlyGas(
        both,
        {'sensor.gas': [month('2026-07-01', 40), month('2026-08-01', null)], 'sensor.stove': [month('2026-07-01', 2)]},
        ZONE,
      ),
    ).toEqual({'2026-07': 42});
    expect(
      monthsRead({...both, imports: [], exports: [], solar: [], batteries: []} as unknown as ReviewSources).ids,
    ).toEqual(['sensor.gas', 'sensor.stove']);
  });
});
