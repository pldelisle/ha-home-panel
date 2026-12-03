// The Sun's sheet (sun-sheet.ts): the next event, the curve over the horizon, the list with the first and last light, the year's longest and shortest day; in English, in French and where the sun does not set.
import {describe, expect, test} from 'vitest';
import {duration, SUN_BOX, sunSheet} from '../../../../src/features/weather/sun-sheet.ts';
import {depsOf, HOUR, MIDNIGHT} from './sheet-support.ts';

const at = (hours: number) => MIDNIGHT + hours * HOUR;

describe('duration', () => {
  test('hours and minutes, the minutes rounded', () => {
    const {t} = depsOf('en');
    expect(duration(10 * HOUR, t)).toBe('10 h 0 min');
    expect(duration(8.9 * HOUR + 20e3, t)).toBe('8 h 54 min');
    expect(duration(0, t)).toBe('0 h 0 min');
  });
});

describe('the sun at the reference afternoon', () => {
  const view = sunSheet(depsOf('en'));

  test('the next event is the sunset of the day', () => {
    expect(view.next).toEqual({time: '5:02 pm', label: 'Sunset today'});
  });

  test('the list: first light, sunrise, sunset, last light and the length of the daylight', () => {
    expect(view.rows.map(r => [r.key, r.label, r.value])).toEqual([
      ['dawn', 'First light', '6:32 am'],
      ['rise', 'Sunrise today', '7:02 am'],
      ['set', 'Sunset today', '5:02 pm'],
      ['dusk', 'Last light', '5:33 pm'],
      ['daylight', 'Total daylight', '10 h 0 min'],
    ]);
  });

  test('the year’s longest and shortest daylight, computed', () => {
    expect(view.averages).toEqual({
      longest: 'Longest daylight: 15 h 27 min, Jun 21',
      shortest: 'Shortest daylight: 8 h 56 min, Dec 22',
    });
  });

  test('the curve is drawn in its box, with the four marks, the sun now and the hours of the axis', () => {
    expect(view.curve.startsWith('M0 ')).toBe(true);
    expect(view.marks.map(m => m.kind)).toEqual(['dawn', 'rise', 'set', 'dusk']);
    for (const mark of view.marks) {
      expect(mark.x).toBeGreaterThan(0);
      expect(mark.x).toBeLessThan(SUN_BOX.width);
    }
    expect(view.now.x).toBe(350);
    expect(view.now.y).toBeLessThan(view.horizon);
    expect(view.hours.map(h => h.text)).toEqual(['12 am', '6 am', '12 pm', '6 pm']);
    expect(view.hours.map(h => h.x)).toEqual([0, 150, 300, 450]);
    expect(view.label).toBe('The sun over the day. Next: 5:02 pm, Sunset today. Daylight: 10 h 0 min.');
  });
});

describe('the next event through the day', () => {
  const deps = depsOf('en');
  test('before the sunrise it is today’s sunrise, after the sunset tomorrow’s', () => {
    expect(sunSheet({...deps, now: at(3)}).next).toEqual({time: '7:02 am', label: 'Sunrise today'});
    expect(sunSheet({...deps, now: at(20)}).next).toEqual({time: '7:03 am', label: 'Sunrise tomorrow'});
  });

  test('the sun is below the horizon at night', () => {
    const night = sunSheet({...deps, now: at(3)});
    expect(night.now.y).toBeGreaterThan(night.horizon);
  });
});

describe('where the sun does not set', () => {
  const polar = sunSheet({...depsOf('en'), latitude: 80, longitude: -79, now: Date.parse('2026-06-21T12:00:00Z')});
  test('there are no events, the day is twenty-four hours and no mark is drawn', () => {
    expect(polar.rows.map(r => r.value)).toEqual(['–', '–', '–', '–', '24 h 0 min']);
    expect(polar.next.time).toBe('–');
    expect(polar.marks).toEqual([]);
  });

  test('and where it does not rise, the day is none', () => {
    const night = sunSheet({...depsOf('en'), latitude: 80, longitude: -79, now: Date.parse('2026-12-21T12:00:00Z')});
    expect(night.rows[4].value).toBe('0 h 0 min');
    expect(night.marks).toEqual([]);
  });
});

describe('in French', () => {
  const view = sunSheet(depsOf('fr'));
  test('the words and the 24-hour clock', () => {
    expect(view.next).toEqual({time: '17 h 02', label: 'Coucher du soleil aujourd’hui'});
    expect(view.averages?.longest).toBe('Jour le plus long : 15 h 27 min, 21 juin');
    expect(view.hours[1].text).toBe('6 h');
  });
});
