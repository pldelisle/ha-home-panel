// The history sheet's rules (segments, isOn, stripBars, axisLabels, periodStats, axisTicks, durationText, eventRows, statTiles, sheetTexts), as pure
// functions over literal points.
import {describe, expect, test} from 'vitest';
import {
  EVENT_LIMIT,
  axisLabels,
  axisTicks,
  durationText,
  eventRows,
  isOn,
  periodStats,
  segments,
  sheetTexts,
  statTiles,
  stripBars,
  type Segment,
} from '../../../../src/features/security/history.ts';
import type {HistoryPoint} from '../../../../src/core/ha.ts';
import {NOW, depsOf, fullHouse, type Language} from '../media/support.ts';

const MIN = 6e4;
const HOUR = 36e5;
const T0 = NOW - 24 * HOUR;

const point = (state: string, lastUpdated: number): HistoryPoint => ({state, lastUpdated, lastChanged: lastUpdated});
const seg = (a: number, b: number, live = false): Segment => ({a, b, live});
const words = (language: Language = 'en') => depsOf(fullHouse, language);

describe('segments', () => {
  test('an on that began before the window starts at the window', () => {
    expect(segments([point('on', T0 - 5 * HOUR), point('off', T0 + HOUR)], T0, NOW)).toEqual([seg(T0, T0 + HOUR)]);
  });

  test('an on that is still on at the end closes at now and is live', () => {
    expect(segments([point('off', T0), point('on', NOW - 5 * MIN)], T0, NOW)).toEqual([seg(NOW - 5 * MIN, NOW, true)]);
  });

  test('back-to-back runs are two segments, and a repeated state changes nothing', () => {
    const points = [
      point('on', T0 + HOUR),
      point('on', T0 + 2 * HOUR),
      point('off', T0 + 3 * HOUR),
      point('off', T0 + 4 * HOUR),
      point('on', T0 + 5 * HOUR),
      point('unavailable', T0 + 6 * HOUR),
    ];
    expect(segments(points, T0, NOW)).toEqual([seg(T0 + HOUR, T0 + 3 * HOUR), seg(T0 + 5 * HOUR, T0 + 6 * HOUR)]);
  });

  test('no point, or no on, is no segment', () => {
    expect(segments([], T0, NOW)).toEqual([]);
    expect(segments([point('off', T0), point('unknown', T0 + HOUR)], T0, NOW)).toEqual([]);
  });
});

describe('isOn', () => {
  test.each([
    ['door', 'on', true],
    ['door', 'off', false],
    ['motion', 'on', true],
    ['leak', 'on', true],
    ['leak', 'unavailable', false],
    ['lock', 'unlocked', true],
    ['lock', 'unlocking', true],
    ['lock', 'open', true],
    ['lock', 'opening', true],
    ['lock', 'jammed', true],
    ['lock', 'locked', false],
    ['lock', 'locking', false],
    ['lock', 'unavailable', false],
    ['garage', 'open', true],
    ['garage', 'opening', true],
    ['garage', 'closing', true],
    ['garage', 'closed', false],
    ['garage', 'unavailable', false],
    ['alarm', 'armed_away', true],
    ['alarm', 'armed_night', true],
    ['alarm', 'arming', true],
    ['alarm', 'pending', true],
    ['alarm', 'triggered', true],
    ['alarm', 'disarmed', false],
    ['alarm', 'disarming', false],
    ['alarm', 'unknown', false],
  ] as const)('%s is %s: %s', (kind, state, on) => {
    expect(isOn(kind, state)).toBe(on);
  });

  test('segments takes the kind’s rule: a lock’s unlocked periods, a garage door’s open ones', () => {
    const lock = [
      point('locked', T0),
      point('unlocked', T0 + HOUR),
      point('jammed', T0 + 2 * HOUR),
      point('locked', T0 + 3 * HOUR),
    ];
    expect(segments(lock, T0, NOW, state => isOn('lock', state))).toEqual([seg(T0 + HOUR, T0 + 3 * HOUR)]);
    const garage = [point('closed', T0), point('open', NOW - 5 * MIN)];
    expect(segments(garage, T0, NOW, state => isOn('garage', state))).toEqual([seg(NOW - 5 * MIN, NOW, true)]);
  });
});

describe('periodStats', () => {
  test('the count, the total, the longest and when the last one ended', () => {
    const segs = [seg(0, 10 * MIN), seg(HOUR, HOUR + 30 * MIN)];
    expect(periodStats(segs, 2 * HOUR)).toEqual({count: 2, total: 40 * MIN, longest: 30 * MIN, last: HOUR + 30 * MIN});
  });

  test('a live period grows with `now` and counts from its start', () => {
    const segs = [seg(HOUR, HOUR + MIN, true)];
    expect(periodStats(segs, HOUR + 10 * MIN)).toEqual({count: 1, total: 10 * MIN, longest: 10 * MIN, last: HOUR});
  });

  test('none is zero and no last', () => {
    expect(periodStats([], NOW)).toEqual({count: 0, total: 0, longest: 0, last: null});
  });
});

describe('axisTicks', () => {
  test('n + 1 instants, evenly from the start to now', () => {
    expect(axisTicks(0, 24 * HOUR, 4)).toEqual([0, 6 * HOUR, 12 * HOUR, 18 * HOUR, 24 * HOUR]);
    expect(axisTicks(T0, NOW, 7)).toHaveLength(8);
  });
});

describe('stripBars', () => {
  test('each period is a bar placed by percent of the window, with two decimals', () => {
    const bars = stripBars([seg(T0 + 6 * HOUR, T0 + 12 * HOUR), seg(T0 + 18 * HOUR, NOW, true)], T0, NOW);
    expect(bars).toEqual([
      {left: '25.00', width: '25.00'},
      {left: '75.00', width: '25.00'},
    ]);
  });

  test('a blink is drawn at least a third of a percent wide', () => {
    expect(stripBars([seg(T0 + 12 * HOUR, T0 + 12 * HOUR + 1000)], T0, NOW)).toEqual([{left: '50.00', width: '0.35'}]);
  });
});

describe('axisLabels', () => {
  const {fmt} = words();
  test('the day is four spans labelled by time, the week seven labelled by date', () => {
    const day = axisLabels('day', T0, NOW, fmt);
    expect(day).toHaveLength(5);
    expect(day[0]).toBe(fmt.time(T0));
    const week = axisLabels('week', NOW - 7 * 24 * HOUR, NOW, fmt);
    expect(week).toHaveLength(8);
    expect(week[7]).toBe(fmt.date(NOW));
  });

  test('French writes them its way', () => {
    const {fmt: fr} = words('fr');
    expect(axisLabels('day', T0, NOW, fr)[0]).toBe(fr.time(T0));
    expect(axisLabels('day', T0, NOW, fr)[0]).toContain('h');
  });
});

describe('durationText', () => {
  test.each([
    [0, '1 s'],
    [40_000, '40 s'],
    [59_000, '59 s'],
    [60_000, '1 min'],
    [59 * MIN, '59 min'],
    [61 * MIN, '1 h 1 min'],
    [HOUR + 5 * MIN, '1 h 5 min'],
    [3 * HOUR, '3 h 0 min'],
  ])('%s ms is %s', (ms, text) => {
    expect(durationText(ms, words().t)).toBe(text);
  });
});

describe('eventRows', () => {
  const {t, fmt} = words();

  test('newest first, a live door is still open, the others say how long', () => {
    const rows = eventRows([seg(T0 + HOUR, T0 + HOUR + 3 * MIN), seg(NOW - MIN, NOW, true)], 'door', 'day', fmt, t);
    expect(rows.map(r => r.text)).toEqual(['Still open', 'Open for 3 min']);
    expect(rows.map(r => r.key)).toEqual([NOW - MIN, T0 + HOUR]);
  });

  test('motion words its rows its own way', () => {
    const rows = eventRows(
      [seg(NOW - 2 * HOUR, NOW - 2 * HOUR + 40_000), seg(NOW - MIN, NOW, true)],
      'motion',
      'day',
      fmt,
      t,
    );
    expect(rows.map(r => r.text)).toEqual(['Motion now', 'Motion for 40 s']);
  });

  test.each([
    ['leak', 'Leak now', 'Leak for 3 min'],
    ['lock', 'Still unlocked', 'Unlocked for 3 min'],
    ['garage', 'Still open', 'Open for 3 min'],
    ['alarm', 'Still armed', 'Armed for 3 min'],
  ] as const)('a %s words its rows its own way', (kind, live, lasted) => {
    const rows = eventRows([seg(T0 + HOUR, T0 + HOUR + 3 * MIN), seg(NOW - MIN, NOW, true)], kind, 'day', fmt, t);
    expect(rows.map(r => r.text)).toEqual([live, lasted]);
  });

  test('the day gives the time, the week the date and the time', () => {
    const one = [seg(NOW - HOUR, NOW - 30 * MIN)];
    const day = eventRows(one, 'door', 'day', fmt, t)[0].when;
    expect(day).toBe(fmt.time(NOW - HOUR));
    expect(eventRows(one, 'door', 'week', fmt, t)[0].when).toBe(`${fmt.date(NOW - HOUR)} ${day}`);
  });

  test('only the last forty are listed', () => {
    const many = Array.from({length: EVENT_LIMIT + 10}, (_, i) => seg(T0 + i * 10 * MIN, T0 + i * 10 * MIN + MIN));
    const rows = eventRows(many, 'door', 'day', fmt, t);
    expect(rows).toHaveLength(EVENT_LIMIT);
    expect(rows[0].key).toBe(many.at(-1)!.a);
    expect(rows.at(-1)!.key).toBe(many[10].a);
  });
});

describe('statTiles', () => {
  const {t, fmt} = words();

  test('a door: how many times, the total, the longest and when it last closed', () => {
    const stats = periodStats(
      [seg(NOW - 3 * HOUR, NOW - 3 * HOUR + 5 * MIN), seg(NOW - 2 * HOUR, NOW - 30 * MIN)],
      NOW,
    );
    expect(statTiles(stats, 'door', NOW, fmt, t)).toEqual([
      {label: 'Times opened', value: '2'},
      {label: 'Total open', value: '1 h 35 min'},
      {label: 'Longest', value: '1 h 30 min'},
      {label: 'Last', value: '30 min ago'},
    ]);
  });

  test('a motion sensor words its first two tiles its own way; a live period counts from its start', () => {
    const stats = periodStats([seg(NOW - 5 * MIN, NOW, true)], NOW);
    expect(statTiles(stats, 'motion', NOW, fmt, t).map(tile => [tile.label, tile.value])).toEqual([
      ['Motion events', '1'],
      ['Total motion', '5 min'],
      ['Longest', '5 min'],
      ['Last', '5 min ago'],
    ]);
  });

  test.each([
    ['leak', ['Leaks', 'Total leaking']],
    ['lock', ['Times unlocked', 'Total unlocked']],
    ['garage', ['Times opened', 'Total open']],
    ['alarm', ['Times armed', 'Total armed']],
  ] as const)('a %s words its first two tiles its own way', (kind, labels) => {
    const tiles = statTiles(periodStats([seg(NOW - HOUR, NOW - 30 * MIN)], NOW), kind, NOW, fmt, t);
    expect(tiles.slice(0, 2).map(tile => tile.label)).toEqual(labels);
  });

  test('without a period the figures say "No reading"', () => {
    expect(statTiles(periodStats([], NOW), 'door', NOW, fmt, t).map(tile => tile.value)).toEqual([
      '0',
      'No reading',
      'No reading',
      'No reading',
    ]);
  });
});

describe('sheetTexts', () => {
  test('a door, in English and in French', () => {
    const en = words();
    expect(sheetTexts('door', 'Front door', 'last 24 hours', en.t)).toEqual({
      title: 'Front door',
      kind: 'Door',
      heading: 'Front door, last 24 hours',
      strip: 'Open periods',
      empty: 'Not opened in this period',
      loading: 'Loading history…',
      unavailable: 'History is not available right now.',
      overPeriod: 'Over the period',
    });
    expect(sheetTexts('door', 'Front door', 'dernières 24 heures', words('fr').t)).toMatchObject({
      kind: 'Porte',
      heading: 'Front door, dernières 24 heures',
      empty: 'Pas ouverte sur la période',
    });
  });

  test.each([
    ['leak', 'Leak sensor', 'Leak periods', 'No leak in this period', 'Détecteur de fuite'],
    ['lock', 'Lock', 'Unlocked periods', 'Not unlocked in this period', 'Serrure'],
    ['garage', 'Garage door', 'Open periods', 'Not opened in this period', 'Porte de garage'],
    ['alarm', 'Alarm', 'Armed periods', 'Not armed in this period', 'Alarme'],
  ] as const)('a %s, in English and in French', (kind, name, strip, empty, french) => {
    expect(sheetTexts(kind, 'X', 'last 24 hours', words().t)).toMatchObject({kind: name, strip, empty});
    expect(sheetTexts(kind, 'X', 'dernières 24 heures', words('fr').t).kind).toBe(french);
  });

  test('a motion sensor', () => {
    expect(sheetTexts('motion', 'Hall', 'last 7 days', words().t)).toMatchObject({
      kind: 'Motion',
      strip: 'Motion periods',
      empty: 'No motion in this period',
    });
  });
});
