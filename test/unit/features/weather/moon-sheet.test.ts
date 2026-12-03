// The Moon's sheet (moon-sheet.ts): the moon at an instant with its list, the ruler of days and the month's calendar, in English and in French, at the afternoon instant (a Saturday in Toronto).
import {describe, expect, test} from 'vitest';
import {
  dayStart,
  monthOf,
  moonSheet,
  rulerAt,
  rulerBounds,
  shiftMonth,
} from '../../../../src/features/weather/moon-sheet.ts';
import {depsOf, HOUR, MIDNIGHT} from './sheet-support.ts';

describe('the moon at the reference instant', () => {
  const deps = depsOf('en');
  const view = moonSheet(deps.now, '2026-11', deps);

  test('names the phase and the moment', () => {
    expect(view.phase).toBe('waningCrescent');
    expect(view.name).toBe('Waning crescent');
    expect(view.moment).toBe('Saturday, November 7 at 2:00 pm');
  });

  test('the list: the illumination, the rise and the set of the day, the days to the full moon, the distance', () => {
    expect(view.rows.map(r => [r.key, r.value])).toEqual([
      ['illumination', '2%'],
      ['rise', '5:23 am'],
      ['set', '3:49 pm'],
      ['full', 'In 17 days'],
      ['distance', '393,075 km'],
    ]);
  });

  test('the next new moon and full moon', () => {
    expect(view.next).toEqual([
      {label: 'New moon', date: 'Mon, Nov 9'},
      {label: 'Full moon', date: 'Tue, Nov 24'},
    ]);
  });

  test('the ruler spans a day before today to three after, with a longer tick at each midnight', () => {
    const {start, end, ticks, labels} = view.ruler;
    expect(start).toBe(MIDNIGHT - 24 * HOUR);
    expect(end).toBe(MIDNIGHT + 3 * 24 * HOUR);
    expect(ticks).toHaveLength(32);
    expect(ticks.filter(tick => tick.major)).toHaveLength(4);
    expect(labels.map(l => l.text)).toEqual(['Fri', 'Today', 'Sun', 'Mon']);
    expect(labels.filter(l => l.today)).toHaveLength(1);
  });

  test('the month: its title, the weekdays from Sunday, the blank cells before the first, a cell a day with today marked', () => {
    const {month} = view;
    expect(month.title).toBe('November 2026');
    expect(month.weekdays.join('')).toBe('SMTWTFS');
    expect(month.cells).toHaveLength(30);
    expect(month.cells[0]?.day).toBe(1);
    const today = month.cells.filter(c => c?.today);
    expect(today).toHaveLength(1);
    expect(today[0]?.label).toBe('Saturday, November 7, Waning crescent');
    expect(month.cells.filter(c => c?.selected)).toHaveLength(1);
  });

  test('a month that starts later in the week is led by blanks, and today is not in another month', () => {
    const december = moonSheet(deps.now, '2026-12', deps).month;
    expect(december.title).toBe('December 2026');
    expect(december.cells.slice(0, 2)).toEqual([null, null]);
    expect(december.cells.filter(c => c?.today)).toHaveLength(0);
  });
});

describe('a moon with no rise or no set in the place', () => {
  test('is a dash for each', () => {
    const polar = {...depsOf('en'), latitude: 80, longitude: -79};
    const rows = moonSheet(polar.now, '2026-11', polar).rows;
    expect(rows.find(r => r.key === 'rise')?.value).toBe('–');
    expect(rows.find(r => r.key === 'set')?.value).toBe('–');
  });
});

describe('the days to the full moon', () => {
  test('say today, tomorrow or in days', () => {
    const deps = depsOf('en');
    const value = (at: number) => moonSheet(at, '2026-11', deps).rows.find(r => r.key === 'full')?.value;
    expect(value(Date.parse('2026-11-24T12:00:00-05:00'))).toBe('Today');
    expect(value(Date.parse('2026-11-23T08:00:00-05:00'))).toBe('Tomorrow');
    expect(value(deps.now)).toBe('In 17 days');
  });
});

describe('in French', () => {
  const fr = depsOf('fr');
  const view = moonSheet(fr.now, '2026-11', fr);
  test('the words and the formats', () => {
    expect(view.name).toBe('Dernier croissant');
    expect(view.moment).toBe('samedi 7 novembre à 14 h');
    expect(view.month.title).toBe('Novembre 2026');
    expect(view.month.weekdays.join('')).toBe('DLMMJVS');
    expect(view.rows.map(r => r.value)).toEqual(['2\u202f%', '5 h 23', '15 h 49', 'Dans 17 jours', '393\u202f075 km']);
  });
});

describe('the ruler', () => {
  const {fmt, now} = depsOf('en');
  test('begins its bounds at the midnight before today', () => {
    expect(dayStart(now, fmt)).toBe(MIDNIGHT);
    expect(rulerBounds(now, fmt)).toEqual({start: MIDNIGHT - 24 * HOUR, end: MIDNIGHT + 72 * HOUR});
  });

  test('a share of its width is an instant to the quarter hour, kept inside the ruler', () => {
    const {start, end} = rulerBounds(now, fmt);
    expect(rulerAt(now, -1, fmt)).toBe(start);
    expect(rulerAt(now, 2, fmt)).toBe(end);
    expect(rulerAt(now, 0.5, fmt)).toBe(1794114000000);
    expect(rulerAt(now, 0.1234, fmt) % (15 * 60e3)).toBe(0);
  });
});

describe('the months', () => {
  test('the month of an instant and the months either side of it', () => {
    const {fmt, now} = depsOf('en');
    expect(monthOf(now, fmt)).toBe('2026-11');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });
});
