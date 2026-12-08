// The 24-hour strip (spec 27, Network 14): a scope sensor's state history in, the day's segments out, and the one sentence a screen reader hears in both languages.
// The points are literal, as `history/history_during_period` gives them (the rules' number as text); the instant is passed in, so each case is at a known time.
import {describe, expect, test} from 'vitest';
import type {HistoryPoint} from '../../../../src/core/ha.ts';
import {
  healthStrip,
  STRIP_SPAN_MS,
  stripColor,
  stripSentence,
  stripWindow,
} from '../../../../src/features/network/history.ts';
import {fullHouse} from '../media/support.ts';
import {depsOf} from '../media/support.ts';

const NOW = Date.parse('2026-11-07T14:00:00-05:00');
const FROM = NOW - STRIP_SPAN_MS;
const MIN = 60e3;
const HOUR = 60 * MIN;
const at = (ms: number, state: string): HistoryPoint => ({state, lastChanged: ms, lastUpdated: ms});
// the night's stretch: down from 3:10 for twelve minutes
const NIGHT = Date.parse('2026-11-07T03:10:00-05:00');

const en = depsOf(fullHouse, 'en');
const fr = depsOf(fullHouse, 'fr');
const words = (strip: ReturnType<typeof healthStrip>, deps = en, area = 'Internet') =>
  stripSentence(strip, {...deps, area});

describe('stripWindow', () => {
  test('opens a day before now', () => {
    expect(stripWindow(NOW).getTime()).toBe(FROM);
  });
});

describe('healthStrip', () => {
  test('is one segment of the state the sensor held all day', () => {
    const strip = healthStrip([at(FROM, '0')], NOW);
    expect(strip).toEqual({from: FROM, to: NOW, segments: [{from: FROM, to: NOW, state: 'healthy'}]});
  });

  test('carries the state in force when the window opens, from a point before it', () => {
    const strip = healthStrip([at(FROM - 6 * HOUR, '2')], NOW);
    expect(strip.segments).toEqual([{from: FROM, to: NOW, state: 'warning'}]);
  });

  test('is a Problem for its minutes between two healthy stretches, the number read through the provider’s table', () => {
    const strip = healthStrip([at(FROM, '0'), at(NIGHT, '4'), at(NIGHT + 12 * MIN, '0')], NOW);
    expect(strip.segments).toEqual([
      {from: FROM, to: NIGHT, state: 'healthy'},
      {from: NIGHT, to: NIGHT + 12 * MIN, state: 'problem'},
      {from: NIGHT + 12 * MIN, to: NOW, state: 'healthy'},
    ]);
  });

  test.each([
    ['0', 'healthy'],
    ['1', 'checking'],
    ['2', 'warning'],
    ['3', 'unknown'],
    ['4', 'problem'],
    ['4.0', 'problem'],
  ])('reads %s as %s', (raw, state) => {
    expect(healthStrip([at(FROM, raw)], NOW).segments).toEqual([{from: FROM, to: NOW, state}]);
  });

  test.each(['unavailable', 'unknown', '', '7', '2.5'])(
    'reads %j, which is no number of the rules’, as unknown',
    raw => {
      expect(healthStrip([at(FROM, '0'), at(NIGHT, raw)], NOW).segments.map(s => s.state)).toEqual([
        'healthy',
        'unknown',
      ]);
    },
  );

  test('is unknown before the first point, a gap in the recorder’s history', () => {
    const strip = healthStrip([at(NOW - 3 * HOUR, '0')], NOW);
    expect(strip.segments).toEqual([
      {from: FROM, to: NOW - 3 * HOUR, state: 'unknown'},
      {from: NOW - 3 * HOUR, to: NOW, state: 'healthy'},
    ]);
  });

  test('is all unknown with no point at all', () => {
    expect(healthStrip([], NOW).segments).toEqual([{from: FROM, to: NOW, state: 'unknown'}]);
  });

  test('joins neighbours of one state, a point that only changed an attribute included', () => {
    const strip = healthStrip([at(FROM, '0'), at(NIGHT, '0'), at(NIGHT + HOUR, '0')], NOW);
    expect(strip.segments).toEqual([{from: FROM, to: NOW, state: 'healthy'}]);
  });

  test('puts points in order and does not hear one after now', () => {
    const strip = healthStrip([at(NIGHT + 12 * MIN, '0'), at(NOW + MIN, '4'), at(FROM, '0'), at(NIGHT, '4')], NOW);
    expect(strip.segments.map(s => s.state)).toEqual(['healthy', 'problem', 'healthy']);
    expect(strip.segments.at(-1)?.to).toBe(NOW);
  });

  test('has segments that follow each other from the start to now with no gap', () => {
    const {segments} = healthStrip(
      [at(FROM + HOUR, '0'), at(NIGHT, '2'), at(NIGHT + 5 * MIN, '4'), at(NOW - MIN, '0')],
      NOW,
    );
    expect(segments[0]?.from).toBe(FROM);
    segments.slice(1).forEach((segment, i) => expect(segment.from).toBe(segments[i]?.to));
    expect(segments.at(-1)?.to).toBe(NOW);
  });

  test('ends a state that has not changed at now, so an ongoing Problem is as long as it has stood', () => {
    const strip = healthStrip([at(FROM, '0'), at(NOW - 4 * MIN, '4')], NOW);
    expect(strip.segments.at(-1)).toEqual({from: NOW - 4 * MIN, to: NOW, state: 'problem'});
  });

  test('is a whole-window unknown for a point that is not a time', () => {
    expect(healthStrip([at(Number.NaN, '4')], NOW).segments).toEqual([{from: FROM, to: NOW, state: 'unknown'}]);
  });
});

describe('stripColor', () => {
  test('is the tile’s colour for a state, and a faint grey, not the amber of “Can’t check”, for no reading', () => {
    expect(stripColor('problem')).toBe('var(--crit)');
    expect(stripColor('warning')).toBe('var(--warn)');
    expect(stripColor('healthy')).toBe('var(--ok)');
    expect(stripColor('checking')).toBe('var(--fg3)');
    expect(stripColor('unknown')).toContain('--fg3');
    expect(stripColor('unknown')).not.toContain('--warn');
  });
});

describe('stripSentence', () => {
  const night = healthStrip([at(FROM, '0'), at(NIGHT, '4'), at(NIGHT + 12 * MIN, '0')], NOW);

  test('says how long the area was down and when, in English', () => {
    expect(words(night)).toBe('Internet: down 12 min at 3:10 am');
  });

  test('says it in Québec French', () => {
    expect(words(night, fr)).toBe('Internet : en panne 12 min à 3 h 10');
  });

  test('says a warning as a warning', () => {
    const strip = healthStrip([at(FROM, '0'), at(NIGHT, '2'), at(NIGHT + 30 * MIN, '0')], NOW);
    expect(words(strip, en, 'DNS')).toBe('DNS: warning for 30 min at 3:10 am');
    expect(words(strip, fr, 'DNS')).toBe('DNS : en alerte pendant 30 min à 3 h 10');
  });

  test('tells the worst stretch and counts the others, once more or several times more', () => {
    const twice = healthStrip(
      [
        at(FROM, '0'),
        at(NIGHT, '4'),
        at(NIGHT + 12 * MIN, '0'),
        at(NOW - 2 * HOUR, '4'),
        at(NOW - 2 * HOUR + 3 * MIN, '0'),
      ],
      NOW,
    );
    expect(words(twice)).toBe('Internet: down 12 min at 3:10 am, and once more');
    expect(words(twice, fr)).toBe('Internet : en panne 12 min à 3 h 10, et une autre fois');
    const thrice = healthStrip(
      [
        at(FROM, '0'),
        at(NIGHT, '4'),
        at(NIGHT + 12 * MIN, '0'),
        at(NOW - 2 * HOUR, '4'),
        at(NOW - 2 * HOUR + 3 * MIN, '0'),
        at(NOW - HOUR, '2'),
      ],
      NOW,
    );
    expect(words(thrice)).toBe('Internet: down 12 min at 3:10 am, and 2 more times');
    expect(words(thrice, fr)).toBe('Internet : en panne 12 min à 3 h 10, et 2 autres fois');
  });

  test('puts a Problem before a longer Warning, and the longer of two Problems first', () => {
    const strip = healthStrip(
      [at(FROM, '0'), at(FROM + HOUR, '2'), at(FROM + 5 * HOUR, '4'), at(FROM + 5 * HOUR + 2 * MIN, '0')],
      NOW,
    );
    expect(words(strip)).toMatch(/^Internet: down 2 min at .*, and once more$/);
  });

  test('on a tie, tells the latest', () => {
    const strip = healthStrip(
      [at(FROM, '0'), at(NIGHT, '4'), at(NIGHT + 5 * MIN, '0'), at(NOW - HOUR, '4'), at(NOW - HOUR + 5 * MIN, '0')],
      NOW,
    );
    expect(words(strip)).toBe('Internet: down 5 min at 1:00 pm, and once more');
  });

  test('says an ongoing Problem as long as it has stood', () => {
    expect(words(healthStrip([at(FROM, '0'), at(NOW - 4 * MIN, '4')], NOW))).toBe('Internet: down 4 min at 1:56 pm');
  });

  test('says a good day, in both languages', () => {
    const good = healthStrip([at(FROM, '0')], NOW);
    expect(words(good)).toBe('Internet: good for the last 24 hours');
    expect(words(good, fr)).toBe('Internet : bon depuis 24 heures');
  });

  test('counts Checking, Recovering and Maintenance as no fault', () => {
    const good = healthStrip([at(FROM, '1'), at(NIGHT, '0')], NOW);
    expect(words(good)).toBe('Internet: good for the last 24 hours');
  });

  test('says how long it had no reading when the day has gaps and no fault', () => {
    const gappy = healthStrip([at(NOW - 21 * HOUR, '0')], NOW);
    expect(words(gappy)).toBe('Internet: good, with no reading for 3 h');
    expect(words(gappy, fr)).toBe('Internet : bon, sans lecture pendant 3 h');
  });

  test('says there is no reading when there is none all day', () => {
    expect(words(healthStrip([], NOW))).toBe('Internet: no reading in the last 24 hours');
    expect(words(healthStrip([], NOW), fr)).toBe('Internet : aucune lecture depuis 24 heures');
  });
});
