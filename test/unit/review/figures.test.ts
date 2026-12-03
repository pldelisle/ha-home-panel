// The household's own figures (spec 45, Review 16): each way of summing a period up on an invented series, `runs` merging blocks closer than the gap, the units,
// the sources and the reads. The zone is UTC; the ids are invented.
import {describe, expect, test} from 'vitest';
import {resolveConfig, type OwnFigureSpec} from '../../../src/core/config.ts';
import type {StatisticRow} from '../../../src/core/ha.ts';
import type {HassEntities} from '../../../src/core/hass.ts';
import {periodWindow} from '../../../src/features/review/core.ts';
import {
  figurePeriod,
  figureReads,
  figureSources,
  reviewFigures,
  rowUnitOf,
  runsOf,
  valueUnit,
  type FigureSource,
} from '../../../src/features/review/figures.ts';

const HOUR = 3_600_000;
const iso = (d: number | Date) => new Date(d).toISOString().slice(0, 10);
const ZONE = {isoDay: iso, dayParts: (d: number | Date) => ({day: iso(d), h: new Date(d).getUTCHours(), wd: ''})};
const LATER = Date.parse('2030-01-01T00:00:00Z');
const NOVEMBER = periodWindow({kind: 'month', year: 2026, month: 11}, ZONE, LATER);
const LAST = periodWindow({kind: 'month', year: 2025, month: 11}, ZONE, LATER);
const at = (day: number, hour: number) => NOVEMBER.start + ((day - 1) * 24 + hour) * HOUR;

const spec = (how: OwnFigureSpec['how'], over: Partial<OwnFigureSpec> = {}): OwnFigureSpec => ({
  name: 'X',
  statistic: 'sensor.x',
  how,
  threshold: null,
  gapMinutes: 30,
  icon: null,
  ...over,
});
const source = (how: OwnFigureSpec['how'], over: Partial<OwnFigureSpec> = {}, unit: string | null = 'kW') => ({
  spec: spec(how, over),
  unit,
  statistics: true,
});
/** A measurement's hourly rows: `mean(at)`, its low a tenth under, its high a tenth over. */
const measured = (mean: (start: number) => number | null, window = NOVEMBER): StatisticRow[] =>
  window.hours.flatMap(start => {
    const m = mean(start);
    return m === null ? [] : [{start, end: start + HOUR, mean: m, min: m - 0.1, max: m + 0.1}];
  });
const read = (src: FigureSource, rows: StatisticRow[], window = NOVEMBER) =>
  figurePeriod(src, {'sensor.x': rows}, window, ZONE);

// the dryer: 2 kW from 10:00 to 12:00 every day, and on the 1st again from 13:00 to 14:00 (an hour below between)
const dryer = (start: number) => {
  const h = new Date(start).getUTCHours();
  const first = start < at(2, 0);
  return (h >= 10 && h < 12) || (first && h === 13) ? 2 : 0;
};

describe('each way', () => {
  test('total: a measurement’s means times an hour, in kWh for kW', () => {
    const fig = read(source('total'), measured(dryer))!;
    expect(fig.value).toBeCloseTo(30 * 4 + 2);
    expect(fig.unit).toBe('kWh');
    expect(fig.daily[0]).toEqual({day: '2026-11-01', value: 6});
  });

  test('total: a meter’s hourly differences, in its own unit', () => {
    let total = 0;
    const rows: StatisticRow[] = [NOVEMBER.start - HOUR, ...NOVEMBER.hours].map(start => {
      total += start < NOVEMBER.start ? 5 : 0.5;
      return {start, end: start + HOUR, sum: total};
    });
    const fig = read(source('total', {}, 'L'), rows)!;
    expect(fig.value).toBeCloseTo(360);
    expect(fig.unit).toBe('L');
    expect(fig.daily[1]?.value).toBeCloseTo(12);
  });

  test('mean, max and min of the hours', () => {
    const rows = measured(start => (start < at(16, 0) ? 10 : 20));
    expect(read(source('mean'), rows)!.value).toBeCloseTo(15);
    expect(read(source('max'), rows)!.value).toBeCloseTo(20.1);
    expect(read(source('min'), rows)!.value).toBeCloseTo(9.9);
    // a row with only a mean reads its mean for its high and low
    const plain = [{start: at(1, 0), end: at(1, 1), mean: 4}];
    expect(read(source('max'), plain)!.value).toBe(4);
    expect(read(source('min'), plain)!.value).toBe(4);
  });

  test('hours above and days above a threshold', () => {
    const rows = measured(dryer);
    expect(read(source('hours_above', {threshold: 1}), rows)!).toMatchObject({value: 61, unit: null});
    // the dryer runs above 1.5 on each of the first three days, and not after
    const days = read(
      source('days_above', {threshold: 1.5}),
      measured(s => (s < at(4, 0) ? dryer(s) : 0)),
    )!;
    expect(days.value).toBe(3);
    expect(days.daily.slice(0, 4).map(d => d.value)).toEqual([1, 1, 1, 0]);
  });

  test('runs: a block of hours above is one; blocks closer than the gap are one; each counted on the day it starts', () => {
    const rows = measured(dryer);
    expect(read(source('runs', {threshold: 1}), rows)!.value).toBe(31);
    // an hour below is less than a gap of 90 minutes: the 1st's two blocks are one
    const merged = read(source('runs', {threshold: 1, gapMinutes: 90}), rows)!;
    expect(merged.value).toBe(30);
    expect(merged.daily[0]?.value).toBe(1);
    expect(runsOf(rows, 1, 30).slice(0, 2)).toEqual([at(1, 10), at(1, 13)]);
    // a run across midnight counts on the day it began
    const late = measured(s => (s >= at(1, 23) && s < at(2, 2) ? 5 : 0));
    expect(
      read(source('runs', {threshold: 1}), late)!
        .daily.slice(0, 2)
        .map(d => d.value),
    ).toEqual([1, 0]);
  });

  test('nothing read: no value; a day with no row is null', () => {
    for (const how of ['total', 'mean', 'max', 'min', 'hours_above', 'days_above', 'runs'] as const)
      expect(read(source(how, {threshold: 1}), [])).toBeNull();
    const half = read(
      source('runs', {threshold: 1}),
      measured(s => (s < at(16, 0) ? dryer(s) : null)),
    )!;
    expect(half.daily.at(-1)).toEqual({day: '2026-11-30', value: null});
    expect(read(source('total'), [{start: at(1, 0), end: at(1, 1), sum: 3}])).toBeNull();
  });
});

describe('the sources and the reads', () => {
  const states = (attrs: Record<string, Record<string, unknown>>): HassEntities =>
    Object.fromEntries(
      Object.entries(attrs).map(([id, attributes]) => [
        id,
        {
          entity_id: id,
          state: '1',
          attributes,
          last_changed: '',
          last_updated: '',
          context: {id: '', parent_id: null, user_id: null},
        },
      ]),
    );
  const config = resolveConfig({
    review: {
      figures: [
        {name: 'Dryer', statistic: 'sensor.dryer', how: 'runs', threshold: 100},
        {name: 'Door', statistic: 'sensor.door_count', how: 'total'},
        {name: 'Outside', statistic: 'sensor.unknown', how: 'mean'},
      ],
    },
  });

  test('the unit rows arrive in; a sensor without a state class has no statistics', () => {
    const sources = figureSources(
      config,
      states({
        'sensor.dryer': {unit_of_measurement: 'W', state_class: 'measurement'},
        'sensor.door_count': {unit_of_measurement: 'opens'},
      }),
    );
    expect(sources.map(s => [s.unit, s.statistics])).toEqual([
      ['kW', true],
      ['opens', false],
      [null, true],
    ]);
    expect([rowUnitOf('Wh'), rowUnitOf('°F'), rowUnitOf(null), rowUnitOf('ppm')]).toEqual(['kWh', '°C', null, 'ppm']);
    expect([valueUnit('total', 'ppm', false), valueUnit('total', null, false), valueUnit('mean', 'kW', false)]).toEqual(
      ['ppm·h', null, 'kW'],
    );
    const reads = figureReads(sources, NOVEMBER, LAST)!;
    expect(reads.now).toMatchObject({
      ids: ['sensor.dryer', 'sensor.unknown'],
      period: 'hour',
      start: NOVEMBER.start - HOUR,
    });
    expect(reads.lastYear.end).toBe(LAST.end);
    expect(figureReads([], NOVEMBER, LAST)).toBeNull();
  });

  test('the period and last year’s; a sensor with no statistics reads nothing', () => {
    const src = [source('mean'), {...source('mean'), statistics: false}];
    const figures = reviewFigures(
      src,
      {now: {'sensor.x': measured(() => 3)}, lastYear: {'sensor.x': measured(() => 2, LAST)}},
      NOVEMBER,
      LAST,
      ZONE,
    );
    expect(figures.map(f => [f.now?.value, f.lastYear?.value])).toEqual([
      [3, 2],
      [undefined, undefined],
    ]);
  });
});
