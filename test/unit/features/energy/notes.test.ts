// Energy's anomaly notes at the pure-function seam (spec 37, ADR 0059): literal days in, a note or nothing out.
import {describe, expect, test} from 'vitest';
import {
  detailNotes,
  energyNotes,
  measuredByAll,
  measuredDays,
  type AnomalyNote,
  type NoteContext,
} from '../../../../src/features/energy/notes.ts';
import type {DailyRow} from '../../../../src/features/energy/history.ts';

/** `count` day keys ending on `last`, one a day. */
const keysTo = (last: string, count: number): string[] => {
  const end = Date.UTC(+last.slice(0, 4), +last.slice(5, 7) - 1, +last.slice(8, 10));
  return Array.from({length: count}, (_, i) => new Date(end - (count - 1 - i) * 864e5).toISOString().slice(0, 10));
};

/** Thirty reference days around 10 kWh (9.2, 10, 10.8 in turn: a median of 10 and a MAD of 0.8), then yesterday's value, then today's. */
const month = (yesterday: number, today = 3): [string, number][] => {
  const keys = keysTo('2026-11-21', 32);
  return keys.map((day, i) => [day, i === 31 ? today : i === 30 ? yesterday : [9.2, 10, 10.8][i % 3]]);
};

describe('measuredDays', () => {
  test('the day keys of an id whose rows have a mean, by the noon of the row', () => {
    const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
    const start = Date.UTC(2026, 10, 19);
    const stats = {
      w: [
        {start, end: start + 864e5, mean: 1},
        {start: start + 864e5, end: start + 2 * 864e5, mean: null},
      ],
    };
    expect([...measuredDays(stats, 'w', isoDay)]).toEqual(['2026-11-19']);
    expect([...measuredDays(stats, null, isoDay)]).toEqual([]);
  });
});

describe('measuredByAll', () => {
  test('the days every sensor measured; none without a sensor', () => {
    expect([...measuredByAll([new Set(['a', 'b', 'c']), new Set(['b', 'c']), new Set(['c', 'b', 'd'])])]).toEqual([
      'b',
      'c',
    ]);
    expect([...measuredByAll([])]).toEqual([]);
  });
});

describe('energyNotes', () => {
  type Use = {wh?: number; heat?: number; rest?: number};
  /** A month of the uses: each 10 kWh in turn as 9.2, 10, 10.8, except yesterday's, which `yesterday` gives, and today's 3. */
  const daily = (yesterday: Use = {}): DailyRow[] =>
    month(10).map(([day, usual], i) => {
      const of = (use: keyof Use) => (i === 31 ? 3 : i === 30 ? (yesterday[use] ?? 10) : usual);
      const [wh, heat, rest] = [of('wh'), of('heat'), of('rest')];
      return {day, heat, wh, ev: 0, rest, total: wh + heat + rest, rooms: [heat]};
    });
  const keys = {today: '2026-11-21', yesterday: '2026-11-20'};
  const all = new Set(month(10).map(([day]) => day));
  const has = {water: true, heating: true, outdoor: true};
  /** Every day as cold as yesterday, unless `over` says otherwise. */
  const context = (over: Partial<NoteContext> = {}): NoteContext => ({
    measured: {wh: all, heat: all, rest: all},
    outdoor: [...all].map(day => [day, -10] as const),
    challenge: new Set(),
    ...over,
  });
  const series = (notes: AnomalyNote[]) => notes.map(note => [note.series, Math.round(note.difference)]);

  test('a usual day is no note, and today (3 kWh of each, far under usual) is never judged', () => {
    expect(energyNotes(daily(), keys, has, context())).toEqual([]);
  });

  test('each use that stood out: the water heater’s, the rest’s, then the heating’s', () => {
    expect(series(energyNotes(daily({wh: 15, heat: 20, rest: 4}), keys, has, context()))).toEqual([
      ['water', 5],
      ['rest', -6],
      ['heating', 10],
    ]);
  });

  test('none for the water heater without one, or when its sensor had no row yesterday', () => {
    expect(energyNotes(daily({wh: 15}), keys, {...has, water: false}, context())).toEqual([]);
    const gap = new Set([...all].filter(day => day !== '2026-11-20'));
    expect(energyNotes(daily({wh: 15}), keys, has, context({measured: {wh: gap, heat: all, rest: all}}))).toEqual([]);
  });

  test('the heating against the days as cold as yesterday only, seven at least, and never without the weather', () => {
    const days = [...all];
    // yesterday at −10 and the `cold` days before it too; the rest of the month at +5
    const outdoor = (cold: number) => days.map((day, i) => [day, i >= 30 - cold && i <= 30 ? -10 : 5] as const);
    expect(series(energyNotes(daily({heat: 20}), keys, has, context({outdoor: outdoor(7)})))).toEqual([
      ['heating', 10],
    ]);
    expect(energyNotes(daily({heat: 20}), keys, has, context({outdoor: outdoor(6)}))).toEqual([]);
    expect(energyNotes(daily({heat: 20}), keys, {...has, outdoor: false}, context())).toEqual([]);
    expect(energyNotes(daily({heat: 20}), keys, {...has, heating: false}, context())).toEqual([]);
    // yesterday with no outdoor mean
    expect(energyNotes(daily({heat: 20}), keys, has, context({outdoor: []}))).toEqual([]);
  });

  test('a Hilo challenge day yesterday is never judged, for any use', () => {
    const challenge = new Set(['2026-11-20']);
    expect(energyNotes(daily({wh: 15, heat: 20, rest: 4}), keys, has, context({challenge}))).toEqual([]);
  });

  test('the full test house’s curve gives no note', () => {
    // the fake recorder's daily rows (test/houses/read.mjs): 61 days, w = sin(i / 6) × 0.5 + 0.5, a power sensor at 0.4 + 2w kW, the last row today
    const days = keysTo('2026-11-21', 61);
    const curve = days.map((day, index): DailyRow => {
      const i = 60 - index;
      const kwh = (0.4 + 2 * (Math.sin(i / 6) * 0.5 + 0.5)) * 24;
      return {day, heat: kwh, wh: kwh, ev: 0, rest: kwh, total: 3 * kwh, rooms: [kwh]};
    });
    const every = new Set(days);
    const notes = energyNotes(curve, keys, has, {
      measured: {wh: every, heat: every, rest: every},
      outdoor: days.map(day => [day, -10] as const),
      challenge: new Set(),
    });
    expect(notes).toEqual([]);
  });
});

describe('detailNotes', () => {
  const note = (series: AnomalyNote['series'], score: number): AnomalyNote => ({series, difference: score, score});

  test('the history sheet’s: no water heater’s, the furthest from usual first, two at most', () => {
    const notes = [note('water', 9), note('rest', -4), note('heating', 6), note('rest', 1)];
    expect(detailNotes(notes).map(n => [n.series, n.score])).toEqual([
      ['heating', 6],
      ['rest', -4],
    ]);
    expect(detailNotes([note('water', 9)])).toEqual([]);
  });
});
