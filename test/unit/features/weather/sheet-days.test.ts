// The day strip of the Weather sheets (sheet-days.ts): the days a sheet can show, the seven around the chosen one, the arrows and the title, in English and in French.
import {describe, expect, test} from 'vitest';
import {dayInstant, dayList, dayStrip, shiftDay, STRIP_DAYS} from '../../../../src/features/weather/sheet-days.ts';
import {depsOf} from './sheet-support.ts';

const TODAY = '2026-11-07';

describe('shiftDay', () => {
  test('moves a day key across a month and a year', () => {
    expect(shiftDay('2026-11-07', 1)).toBe('2026-11-08');
    expect(shiftDay('2026-11-30', 1)).toBe('2026-12-01');
    expect(shiftDay('2026-01-01', -1)).toBe('2025-12-31');
    expect(shiftDay('2026-11-07', 0)).toBe('2026-11-07');
  });
});

describe('dayInstant', () => {
  test('is noon UTC where the zone keeps that day, and a day on where it does not', () => {
    const noon = Date.parse('2026-11-07T12:00:00Z');
    expect(dayInstant('2026-11-07', () => '2026-11-07')).toBe(noon);
    expect(dayInstant('2026-11-07', () => '2026-11-06')).toBe(noon + 864e5);
    expect(dayInstant('2026-11-07', () => '2026-11-08')).toBe(noon - 864e5);
  });
});

describe('dayList', () => {
  test('three days of the recorder, today and the days of the forecast after it, once each and in order', () => {
    expect(dayList(TODAY, ['2026-11-08', '2026-11-09', '2026-11-07', '2026-11-06'])).toEqual([
      '2026-11-04',
      '2026-11-05',
      '2026-11-06',
      '2026-11-07',
      '2026-11-08',
      '2026-11-09',
    ]);
  });

  test('with no forecast it is the past and today; the past is a parameter', () => {
    expect(dayList(TODAY, [])).toHaveLength(4);
    expect(dayList(TODAY, [], 0)).toEqual([TODAY]);
  });
});

describe('dayStrip', () => {
  const {fmt, t} = depsOf('en');
  const days = dayList(TODAY, ['2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13']);

  test('seven days around the chosen one, today accented, the past marked, the chosen one selected', () => {
    const strip = dayStrip(days, TODAY, TODAY, {fmt, t});
    expect(strip.cells).toHaveLength(STRIP_DAYS);
    expect(strip.cells.map(c => c.letter).join('')).toBe('WTFSSMT');
    expect(strip.cells.map(c => c.number)).toEqual(['4', '5', '6', '7', '8', '9', '10']);
    expect(strip.cells.filter(c => c.today).map(c => c.key)).toEqual([TODAY]);
    expect(strip.cells.filter(c => c.past)).toHaveLength(3);
    expect(strip.cells.filter(c => c.selected).map(c => c.key)).toEqual([TODAY]);
    expect(strip.cells[3].label).toBe('Saturday, November 7, today');
    expect(strip.cells[4].label).toBe('Sunday, November 8');
    expect(strip.title).toBe('Saturday, November 7');
    expect(strip.previous).toBe('2026-11-06');
    expect(strip.next).toBe('2026-11-08');
  });

  test('the window slides with the chosen day and stops at the ends of the list', () => {
    const first = dayStrip(days, days[0], TODAY, {fmt, t});
    expect(first.cells[0].key).toBe(days[0]);
    expect(first.previous).toBeNull();
    const last = dayStrip(days, days[days.length - 1], TODAY, {fmt, t});
    expect(last.cells[STRIP_DAYS - 1].key).toBe(days[days.length - 1]);
    expect(last.next).toBeNull();
    expect(last.cells.some(c => c.selected)).toBe(true);
  });

  test('a day that is not in the list falls back to the first; a short list shows what it has', () => {
    const strip = dayStrip(['2026-11-07', '2026-11-08'], '2030-01-01', TODAY, {fmt, t});
    expect(strip.cells).toHaveLength(2);
    expect(strip.title).toBe('Saturday, November 7');
  });

  test('French letters and title', () => {
    const fr = depsOf('fr');
    const strip = dayStrip(days, TODAY, TODAY, {fmt: fr.fmt, t: fr.t});
    expect(strip.cells.map(c => c.letter).join('')).toBe('MJVSDLM');
    expect(strip.title).toBe('samedi 7 novembre');
    expect(strip.cells[3].label).toContain('aujourd');
  });
});
