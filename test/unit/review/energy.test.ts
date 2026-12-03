// reviewEnergy over invented months (spec 45, Review 5): a panel-config house priced by a tariff, a house with an energy dashboard, cost statistics,
// solar and a battery, a glitch, a reset, and the one-source check against the Energy tab's month. The zone is UTC; the ids are invented.
import {describe, expect, test} from 'vitest';
import {resolveConfig, type ReviewTariff} from '../../../src/core/config.ts';
import {readEnergyPrefs} from '../../../src/core/energy-prefs.ts';
import type {StatisticRow} from '../../../src/core/ha.ts';
import {dailyTotals, monthlyTotals} from '../../../src/features/energy/history.ts';
import {periodWindow, reviewSources} from '../../../src/features/review/core.ts';
import {reviewEnergy, type HourlyReply} from '../../../src/features/review/energy.ts';
import {flowIds} from '../../../src/providers/power-history.ts';

const HOUR = 3_600_000;
const iso = (d: number | Date) => new Date(d).toISOString().slice(0, 10);
const ZONE = {
  isoDay: iso,
  dayParts: (d: number | Date) => ({day: iso(d), h: new Date(d).getUTCHours(), wd: ''}),
};
const LATER = Date.parse('2030-01-01T00:00:00Z');
const NOVEMBER = periodWindow({kind: 'month', year: 2026, month: 11}, ZONE, LATER);
const hourOfDay = (at: number) => new Date(at).getUTCHours();

/** The hours from three before the window to its end, as the Review reads them. */
const readHours = (window = NOVEMBER) => {
  const out: number[] = [];
  for (let at = window.start - 3 * HOUR; at < window.end; at += HOUR) out.push(at);
  return out;
};
/** A meter's rows: its running sum, counting `kwh(at)` in each hour. */
function meter(kwh: (at: number) => number, window = NOVEMBER, from = 0): StatisticRow[] {
  let sum = from;
  return readHours(window).map(start => {
    sum += kwh(start);
    return {start, end: start + HOUR, sum};
  });
}
/** A power sensor's hourly means, in kW. */
const power = (kw: (at: number) => number, window = NOVEMBER): StatisticRow[] =>
  readHours(window).map(start => ({start, end: start + HOUR, mean: kw(start)}));

const REVIEW = (tariff: ReviewTariff | null = null) => ({maxHourKwh: 25, tariff});
const TARIFF: ReviewTariff = {price: 0.1, firstKwhPerDay: 40, firstPrice: 0.08, fixedPerDay: 0.5, fixedPerMonth: 0};

/** The panel's own house: the grid's power, one room's heating, the water heater; 1 kW all day and 4 kW at 18:00. */
const PANEL = resolveConfig({
  entities: {grid_power: 'sensor.grid', water_heater_power: 'sensor.wh', energy_total: 'sensor.meter'},
  rooms: [{climate: 'climate.den'}],
});
const GRID_KW = (at: number) => (hourOfDay(at) === 18 ? 4 : 1);
const PANEL_REPLY: HourlyReply = {
  'sensor.grid': power(GRID_KW),
  'sensor.den_power': power(() => 0.5),
  'sensor.wh': power(at => (hourOfDay(at) === 6 ? 2 : 0)),
};

describe('a panel-config house priced by its tariff', () => {
  const sources = reviewSources(null, PANEL, {});
  const energy = reviewEnergy({sources, window: NOVEMBER, reply: PANEL_REPLY, config: REVIEW(TARIFF), zone: ZONE});

  test('the totals, the base load, the rhythm and the peak', () => {
    // 23 × 1 + 4 = 27 kWh a day, 30 days
    expect(energy.used).toBeCloseTo(810);
    expect(energy.imported).toBeCloseTo(810);
    expect(energy).toMatchObject({exported: 0, solar: null, fromBattery: null, toBattery: null, selfSufficiency: null});
    expect(energy.baseLoadW).toBe(1000);
    expect(energy.byHourOfDay).toHaveLength(24);
    expect(energy.byHourOfDay[18]).toBe(4);
    expect(energy.byHourOfDay[3]).toBe(1);
    expect(energy.busiestHour).toBe(18);
    expect(energy.peakImport).toEqual({at: NOVEMBER.start + 18 * HOUR, kw: 4});
    expect(energy.peakExport).toBeNull();
    expect(energy).toMatchObject({glitches: 0, resets: 0, partialFrom: null});
  });

  test('the daily rows: every day of the month, the grid alone', () => {
    expect(energy.daily).toHaveLength(30);
    const [first] = energy.daily;
    expect(first.day).toBe('2026-11-01');
    expect(first).toMatchObject({grid: 27, solarDirect: 0, battery: 0, returned: 0, used: 27});
    // 27 kWh under the 40 kWh first block, at 0.08, plus 0.50 a day
    expect(first.cost).toBeCloseTo(27 * 0.08 + 0.5);
  });

  test('the uses, their share and their cost at the day’s price, and the rest', () => {
    expect(energy.uses.map(use => use.key)).toEqual(['heat', 'wh']);
    const [heat, wh] = energy.uses;
    expect(heat.kwh).toBeCloseTo(360);
    expect(heat.share).toBeCloseTo(360 / 810);
    expect(heat.cost).toBeCloseTo(360 * 0.08);
    expect(wh.kwh).toBeCloseTo(60);
    expect(energy.rest).toBeCloseTo(390);
    expect(energy.overMeter).toBe(false);
    expect(energy.cost).toEqual({
      bought: expect.closeTo(810 * 0.08) as number,
      sold: null,
      fixed: 15,
      gas: null,
      total: expect.closeTo(810 * 0.08 + 15) as number,
      perKwh: expect.closeTo((810 * 0.08 + 15) / 810) as number,
      source: 'tariff',
    });
  });

  test("one figure, one source: the used total is the Energy tab's month for that month", () => {
    // the Energy tab reads each day's mean power of the same sensors and multiplies it by the day's hours
    const dayRows = (perHour: (at: number) => number): StatisticRow[] =>
      NOVEMBER.days.map(day => {
        const start = Date.parse(`${day}T00:00:00Z`);
        let sum = 0;
        for (let h = 0; h < 24; h++) sum += perHour(start + h * HOUR);
        return {start, end: start + 24 * HOUR, mean: sum / 24};
      });
    const daily = dailyTotals(
      {'sensor.grid': dayRows(GRID_KW), 'sensor.den_power': dayRows(() => 0.5)},
      flowIds(PANEL),
      {today: '2030-01-01', hoursToday: 1},
      iso,
    );
    const [, month] = monthlyTotals(daily).find(([key]) => key === '2026-11') ?? [];
    expect(month).toBeDefined();
    const energyTab = (month?.heat ?? 0) + (month?.wh ?? 0) + (month?.ev ?? 0) + (month?.rest ?? 0);
    expect(energy.used).toBeCloseTo(energyTab, 6);
  });
});

describe('the tariff', () => {
  const house = (kwhPerHour: number, tariff: ReviewTariff, window = NOVEMBER) =>
    reviewEnergy({
      sources: reviewSources(null, PANEL, {}),
      window,
      reply: {'sensor.grid': power(() => kwhPerHour, window)},
      config: REVIEW(tariff),
      zone: ZONE,
    });

  test('a day over the first block pays the rest at the price', () => {
    // 2 kW is 48 kWh a day: 40 at 0.08 and 8 at 0.10
    const energy = house(2, TARIFF);
    expect(energy.daily[0].cost).toBeCloseTo(40 * 0.08 + 8 * 0.1 + 0.5);
    expect(energy.uses[0].cost).toBeCloseTo(0);
    expect(energy.cost.bought).toBeCloseTo(30 * (40 * 0.08 + 8 * 0.1));
  });

  test('without a first block, every kWh is at the price; the monthly fixed part comes once', () => {
    const energy = house(1, {price: 0.1, firstKwhPerDay: 0, firstPrice: 0.1, fixedPerDay: 0, fixedPerMonth: 12});
    expect(energy.cost.bought).toBeCloseTo(720 * 0.1);
    expect(energy.cost.fixed).toBe(12);
    expect(energy.daily[0].cost).toBeCloseTo(24 * 0.1 + 12 / 30);
  });

  test('a month so far pays its share of the monthly fixed part', () => {
    const now = Date.parse('2026-11-10T12:30:00Z');
    const window = periodWindow({kind: 'month', year: 2026, month: 11}, ZONE, now);
    expect(window.sofar).toBe(true);
    const energy = house(
      1,
      {price: 0.1, firstKwhPerDay: 0, firstPrice: 0.1, fixedPerDay: 1, fixedPerMonth: 30},
      window,
    );
    // ten days of November (the tenth so far): ten days of the daily part, ten thirtieths of the monthly one
    expect(energy.cost.fixed).toBeCloseTo(10 + 10);
  });

  test('cost statistics with no compensation for what went back: nothing sold', () => {
    const prefs = readEnergyPrefs({
      energy_sources: [
        {
          type: 'grid',
          flow_from: [{stat_energy_from: 'sensor.meter_in', stat_cost: 'sensor.meter_in_cost'}],
          flow_to: [{stat_energy_to: 'sensor.meter_out'}],
        },
      ],
    });
    const energy = reviewEnergy({
      sources: reviewSources(prefs, PANEL, {}),
      window: NOVEMBER,
      reply: {
        'sensor.meter_in': meter(() => 1),
        'sensor.meter_in_cost': meter(() => 0.1),
        'sensor.meter_out': meter(() => 0),
      },
      config: REVIEW(),
      zone: ZONE,
    });
    expect(energy.cost).toMatchObject({sold: null, source: 'statistics'});
    expect(energy.cost.total).toBeCloseTo(72);
  });

  test('a house with neither cost statistics nor a tariff has no price', () => {
    const energy = reviewEnergy({
      sources: reviewSources(null, PANEL, {}),
      window: NOVEMBER,
      reply: PANEL_REPLY,
      config: REVIEW(),
      zone: ZONE,
    });
    expect(energy.cost).toEqual({
      bought: null,
      sold: null,
      fixed: null,
      gas: null,
      total: null,
      perKwh: null,
      source: null,
    });
    expect(energy.daily[0].cost).toBeNull();
    expect(energy.uses[0].cost).toBeNull();
  });
});

describe('an energy-dashboard house with cost statistics, solar and a battery', () => {
  const prefs = readEnergyPrefs({
    energy_sources: [
      {
        type: 'grid',
        flow_from: [{stat_energy_from: 'sensor.meter_in', stat_cost: 'sensor.meter_in_cost'}],
        flow_to: [{stat_energy_to: 'sensor.meter_out', stat_compensation: 'sensor.meter_out_comp'}],
      },
      {type: 'solar', stat_energy_from: 'sensor.roof'},
      {
        type: 'battery',
        stat_energy_from: 'sensor.bat_out',
        stat_energy_to: 'sensor.bat_in',
        stat_soc: 'sensor.bat_soc',
      },
    ],
    device_consumption: [
      {stat_consumption: 'sensor.kitchen', name: 'Kitchen'},
      {stat_consumption: 'sensor.oven', name: 'Oven', included_in_stat: 'sensor.kitchen'},
    ],
  });
  const sources = reviewSources(prefs, PANEL, {});
  const GLITCH = NOVEMBER.start + 50 * HOUR;
  const RESET = NOVEMBER.start + 100 * HOUR;
  const day = (at: number) => hourOfDay(at) >= 10 && hourOfDay(at) < 14;
  // the grid's meter: 1 kWh an hour, a 500 kWh jump at GLITCH, and a meter that starts again from zero at RESET
  const meterIn = (() => {
    let sum = 0;
    return readHours().map(start => {
      if (start === RESET) sum = 0;
      sum += start === GLITCH ? 500 : 1;
      return {start, end: start + HOUR, sum};
    });
  })();
  const reply: HourlyReply = {
    'sensor.meter_in': meterIn,
    // 0.12 an hour (with the glitch's cost, which goes with its hour)
    'sensor.meter_in_cost': meter(at => (at === GLITCH ? 60 : 0.12)),
    'sensor.meter_out': meter(at => (day(at) ? 0.5 : 0)),
    'sensor.meter_out_comp': meter(at => (day(at) ? 0.02 : 0)),
    'sensor.roof': meter(at => (day(at) ? 2 : 0)),
    'sensor.bat_in': meter(at => (day(at) ? 0.5 : 0)),
    'sensor.bat_out': meter(at => (hourOfDay(at) === 20 ? 1.5 : 0)),
    'sensor.kitchen': meter(() => 0.4),
    'sensor.oven': meter(() => 0.1),
  };
  const energy = reviewEnergy({sources, window: NOVEMBER, reply, config: REVIEW(), zone: ZONE});

  test('the glitch hour is skipped everywhere and counted; the reset hour is read through', () => {
    expect(energy.glitches).toBe(1);
    expect(energy.resets).toBe(1);
    // 720 hours, less the glitch's hour and the reset's hour
    expect(energy.imported).toBeCloseTo(718);
    expect(energy.daily[2].grid).toBeCloseTo(23);
    expect(energy.cost.bought).toBeCloseTo(719 * 0.12);
  });

  test('used is import − export + solar + from the battery − to the battery, and the self-sufficiency', () => {
    // a day: 24 in, 4 × 0.5 out, 4 × 2 solar, 1.5 from and 4 × 0.5 to the battery
    expect(energy.daily[0]).toMatchObject({grid: 24, returned: 2, battery: 1.5, used: 24 - 2 + 8 + 1.5 - 2});
    expect(energy.daily[0].solarDirect).toBeCloseTo(4);
    expect(energy.solar).toBeCloseTo(8 * 30);
    expect(energy.fromBattery).toBeCloseTo(45);
    expect(energy.toBattery).toBeCloseTo(60);
    expect(energy.selfSufficiency).toBeCloseTo((energy.used - energy.imported) / energy.used);
    expect(energy.peakExport).toEqual({at: NOVEMBER.start + 10 * HOUR, kw: 0.5});
  });

  test('the cost statistics price each hour; what was sold comes off', () => {
    expect(energy.cost.source).toBe('statistics');
    expect(energy.cost.sold).toBeCloseTo(30 * 4 * 0.02);
    expect(energy.cost.total).toBeCloseTo((energy.cost.bought ?? 0) - (energy.cost.sold ?? 0));
    expect(energy.cost.perKwh).toBeCloseTo((energy.cost.bought ?? 0) / energy.imported);
    expect(energy.daily[0].cost).toBeCloseTo(24 * 0.12);
  });

  test('a device inside another is listed but not counted twice in the rest', () => {
    const [kitchen, oven] = energy.uses;
    expect(kitchen).toMatchObject({key: 'sensor.kitchen', name: 'Kitchen', parent: null});
    expect(oven).toMatchObject({key: 'sensor.oven', parent: 'sensor.kitchen'});
    // the kitchen's own meter has the reset's hour (only the glitch's is skipped everywhere); that hour has no grid price
    expect(kitchen.kwh).toBeCloseTo(0.4 * 719);
    expect(energy.rest).toBeCloseTo(energy.used - kitchen.kwh);
    expect(kitchen.cost).toBeCloseTo(0.4 * 718 * 0.12);
  });
});

test('a meter that starts after the window says where; uses beyond the meter are flagged', () => {
  const late = NOVEMBER.start + 48 * HOUR;
  const config = resolveConfig({entities: {energy_total: 'sensor.meter', water_heater_energy: 'sensor.wh_kwh'}});
  const energy = reviewEnergy({
    sources: reviewSources(null, config, {}),
    window: NOVEMBER,
    reply: {
      'sensor.meter': meter(() => 1).filter(row => row.start >= late - HOUR),
      'sensor.wh_kwh': meter(() => 2),
    },
    config: REVIEW(),
    zone: ZONE,
  });
  expect(energy.partialFrom).toBe(late);
  expect(energy.overMeter).toBe(true);
  expect(energy.rest).toBe(0);
});

test('a month with no reading has nothing to say', () => {
  const energy = reviewEnergy({
    sources: reviewSources(null, PANEL, {}),
    window: NOVEMBER,
    reply: {},
    config: REVIEW(TARIFF),
    zone: ZONE,
  });
  expect(energy).toMatchObject({used: 0, baseLoadW: null, busiestHour: null, peakImport: null, partialFrom: null});
  expect(energy.uses[0].share).toBe(0);
  expect(energy.cost.perKwh).toBeNull();
});

test("an hour outside the window's days is left out of the daily rows, not given a row of its own", () => {
  const window = {...NOVEMBER, days: NOVEMBER.days.slice(1)};
  const energy = reviewEnergy({
    sources: reviewSources(null, PANEL, {}),
    window,
    reply: PANEL_REPLY,
    config: REVIEW(TARIFF),
    zone: ZONE,
  });
  expect(energy.daily.map(row => row.day)).toEqual(NOVEMBER.days.slice(1));
  expect(energy.used).toBeCloseTo(810);
  // the tariff prices the days it has; the uses' hours of the other day go at the plain price
  expect(energy.cost.bought).toBeCloseTo(29 * 27 * 0.08);
  expect(energy.uses[0].cost).toBeCloseTo(29 * 12 * 0.08 + 12 * 0.1);
});

test('cost statistics with nothing sold: no compensation, the total is what was bought; a day with no reading costs nothing', () => {
  const prefs = readEnergyPrefs({
    energy_sources: [
      {
        type: 'grid',
        flow_from: [{stat_energy_from: 'sensor.meter_in', stat_cost: 'sensor.meter_in_cost'}],
        flow_to: [],
      },
    ],
  });
  const firstDay = NOVEMBER.start + 24 * HOUR;
  const energy = reviewEnergy({
    sources: reviewSources(prefs, PANEL, {}),
    window: NOVEMBER,
    reply: {
      'sensor.meter_in': meter(() => 1).filter(row => row.start >= firstDay - HOUR),
      'sensor.meter_in_cost': meter(() => 0.1).filter(row => row.start >= firstDay - HOUR),
    },
    config: REVIEW(),
    zone: ZONE,
  });
  expect(energy.cost).toMatchObject({sold: null, source: 'statistics'});
  expect(energy.cost.total).toBeCloseTo(29 * 24 * 0.1);
  expect(energy.daily[0].cost).toBe(0);
});

test('the gas is priced into the total, beside the electricity or alone; its hours read by the water and gas model', () => {
  const prefs = (grid: boolean) =>
    readEnergyPrefs({
      energy_sources: [
        ...(grid
          ? [
              {
                type: 'grid',
                flow_from: [{stat_energy_from: 'sensor.meter_in', stat_cost: 'sensor.meter_in_cost'}],
                flow_to: [],
              },
            ]
          : [{type: 'grid', flow_from: [{stat_energy_from: 'sensor.meter_in'}], flow_to: []}]),
        {type: 'gas', stat_energy_from: 'sensor.gas', stat_cost: 'sensor.gas_cost'},
        {type: 'water', stat_energy_from: 'sensor.water'},
      ],
    });
  const reply = {
    'sensor.meter_in': meter(() => 1),
    'sensor.meter_in_cost': meter(() => 0.1),
    'sensor.gas': meter(() => 0.2),
    'sensor.gas_cost': meter(() => 0.05),
    'sensor.water': meter(at => (at === NOVEMBER.start + 5 * HOUR ? 9000 : 10)),
  };
  const read = (grid: boolean) =>
    reviewEnergy({
      sources: reviewSources(prefs(grid), PANEL, {}),
      window: NOVEMBER,
      reply,
      config: REVIEW(),
      zone: ZONE,
    });
  const both = read(true);
  expect(both.cost.gas).toBeCloseTo(720 * 0.05);
  expect(both.cost.total).toBeCloseTo(720 * 0.1 + 720 * 0.05);
  expect(both.cost.perKwh).toBeCloseTo(0.1);
  expect(both.utilities.gas?.total).toBeCloseTo(720 * 0.2);
  // the water's glitch hour is the About sheet's too
  expect(both.utilities.water?.glitches).toBe(1);
  expect(both.glitches).toBe(1);
  const gasOnly = read(false);
  expect(gasOnly.cost).toMatchObject({bought: null, source: 'statistics'});
  expect(gasOnly.cost.total).toBeCloseTo(720 * 0.05);
});
