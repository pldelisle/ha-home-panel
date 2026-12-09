// The appearance rules (src/shell/appearance-rules.ts), over the values the legacy class's apply methods were given.
import {describe, expect, test} from 'vitest';
import {
  dockChoosable,
  dockInset,
  dockLayout,
  glassDensity,
  glassWallpaper,
  wallPicture,
  houseOffered,
  isDark,
  isLargeText,
  nextThemeChange,
  textScale,
  type ThemeContext,
} from '../../../src/shell/appearance-rules.ts';

// the house keeps Eastern time: 20:00 there is 01:00 UTC the next day (UTC-5 in winter, UTC-4 in summer)
const TZ = 'America/Toronto';
const at = (iso: string) => Date.parse(iso);
const ctx = (over: Partial<ThemeContext> = {}): ThemeContext => ({
  deviceDark: false,
  sunBelow: null,
  now: at('2026-12-04T12:00:00-05:00'),
  timeZone: TZ,
  ...over,
});
const look = (theme: string, darkFrom = '', darkTo = '') => ({theme, darkFrom, darkTo});

describe('isDark', () => {
  test('dark is dark and light is light, whatever the device and the sun say', () => {
    for (const deviceDark of [false, true])
      for (const sunBelow of [null, false, true]) {
        expect(isDark(look('dark'), ctx({deviceDark, sunBelow}))).toBe(true);
        expect(isDark(look('light'), ctx({deviceDark, sunBelow}))).toBe(false);
      }
  });

  test('auto is exactly the device: the sun has no part in it', () => {
    expect(isDark(look('auto'), ctx({deviceDark: true, sunBelow: false}))).toBe(true);
    expect(isDark(look('auto'), ctx({deviceDark: false, sunBelow: true}))).toBe(false);
  });

  test.each([
    [true, false, true],
    [false, true, false],
    [null, true, true],
    [null, false, false],
  ] as const)(
    'Sunset to sunrise: the sun below %s on a device dark %s is dark %s (no sun entity: the device)',
    (sunBelow, deviceDark, dark) => {
      expect(isDark(look('sun'), ctx({sunBelow, deviceDark}))).toBe(dark);
    },
  );

  test.each([
    ['19:59', false],
    ['20:00', true],
    ['23:30', true],
    ['00:00', true],
    ['06:59', true],
    ['07:00', false],
    ['12:00', false],
  ])("Between 20:00 and 07:00, across midnight: at %s it is dark %s, in the house's time zone", (time, dark) => {
    expect(isDark(look('times', '20:00', '07:00'), ctx({now: at(`2026-12-04T${time}:00-05:00`)}))).toBe(dark);
  });

  test('Between 09:00 and 17:00, within a day', () => {
    expect(isDark(look('times', '09:00', '17:00'), ctx({now: at('2026-12-04T08:59:00-05:00')}))).toBe(false);
    expect(isDark(look('times', '09:00', '17:00'), ctx({now: at('2026-12-04T09:00:00-05:00')}))).toBe(true);
    expect(isDark(look('times', '09:00', '17:00'), ctx({now: at('2026-12-04T17:00:00-05:00')}))).toBe(false);
  });

  test("the window is read in the house's time zone, not the device's: 21:00 Eastern is 18:00 Pacific", () => {
    const now = at('2026-12-04T21:00:00-05:00');
    expect(isDark(look('times', '20:00', '07:00'), ctx({now, timeZone: TZ}))).toBe(true);
    expect(isDark(look('times', '20:00', '07:00'), ctx({now, timeZone: 'America/Vancouver'}))).toBe(false);
  });

  test("across a change of the clock: the hours are the wall clock's, before and after summer time begins", () => {
    // 2026-03-08: the clocks go forward at 02:00, Eastern time
    expect(isDark(look('times', '20:00', '07:00'), ctx({now: at('2026-03-08T06:30:00-04:00')}))).toBe(true);
    expect(isDark(look('times', '20:00', '07:00'), ctx({now: at('2026-03-08T07:00:00-04:00')}))).toBe(false);
    expect(isDark(look('times', '20:00', '07:00'), ctx({now: at('2026-03-07T20:00:00-05:00')}))).toBe(true);
  });

  test('Between two times with the same two ends, or either empty, is never dark', () => {
    expect(isDark(look('times', '20:00', '20:00'), ctx({now: at('2026-12-04T21:00:00-05:00')}))).toBe(false);
    expect(isDark(look('times', '', '07:00'), ctx({now: at('2026-12-04T03:00:00-05:00')}))).toBe(false);
  });

  test('a theme nobody wrote is light', () => {
    expect(isDark(look('purple'), ctx({deviceDark: true, sunBelow: true}))).toBe(false);
  });
});

describe('nextThemeChange', () => {
  test('Between two times: the next end of the window, the start or the end', () => {
    expect(nextThemeChange(look('times', '20:00', '07:00'), at('2026-12-04T12:00:00-05:00'), TZ)).toEqual(
      new Date('2026-12-04T20:00:00-05:00'),
    );
    expect(nextThemeChange(look('times', '20:00', '07:00'), at('2026-12-04T20:00:00-05:00'), TZ)).toEqual(
      new Date('2026-12-05T07:00:00-05:00'),
    );
  });

  test('every other theme changes with the device or the sun, not the clock', () => {
    for (const theme of ['light', 'dark', 'auto', 'sun'])
      expect(nextThemeChange(look(theme, '20:00', '07:00'), at('2026-12-04T12:00:00-05:00'), TZ)).toBeNull();
    expect(nextThemeChange(look('times', '20:00', '20:00'), at('2026-12-04T12:00:00-05:00'), TZ)).toBeNull();
  });
});

describe('glassWallpaper', () => {
  test('none, and anything the popup does not offer, is glass off', () => {
    const never = () => {
      throw new Error('the sky was asked');
    };
    expect(glassWallpaper('none', never)).toBeNull();
    expect(glassWallpaper('night', never)).toBeNull();
  });

  test('a named wallpaper is shown as it is, without asking the sky', () => {
    const never = () => {
      throw new Error('the sky was asked');
    };
    for (const name of ['dawn', 'lake', 'meadow', 'ember', 'aurora', 'sand'])
      expect(glassWallpaper(name, never)).toBe(name);
  });

  test('sky shows the sky’s pick', () => {
    expect(glassWallpaper('sky', () => 'ember')).toBe('ember');
  });

  test('under Material there is no glass, whatever the setting holds, and the sky is not asked', () => {
    const never = () => {
      throw new Error('the sky was asked');
    };
    for (const name of ['none', 'dawn', 'lake', 'sky', 'night'])
      expect(glassWallpaper(name, never, 'material')).toBeNull();
  });

  test('under Apple the wallpaper is as before', () => {
    expect(glassWallpaper('lake', () => 'ember', 'apple')).toBe('lake');
    expect(glassWallpaper('sky', () => 'ember', 'apple')).toBe('ember');
  });
});

describe('glassDensity', () => {
  test('0 is 1.8 times denser, 50 is the tuned default, 100 is 0.2 times', () => {
    expect(glassDensity(0)).toBeCloseTo(1.8, 10);
    expect(glassDensity(50)).toBeCloseTo(1, 10);
    expect(glassDensity(100)).toBeCloseTo(0.2, 10);
  });

  test('written to three decimals, as the property was', () => {
    expect(glassDensity(50).toFixed(3)).toBe('1.000');
    expect(glassDensity(33).toFixed(3)).toBe('1.272');
  });
});

describe('textScale', () => {
  test('the four fixed sizes ignore the probe', () => {
    expect(textScale('smaller', 30)).toBe(0.9);
    expect(textScale('normal', 30)).toBe(1);
    expect(textScale('large', 10)).toBe(1.15);
    expect(textScale('larger', 17)).toBe(1.3);
  });

  test('auto is the probe over 17 px, never below 1 and never above 1.6', () => {
    expect(textScale('auto', 17)).toBe(1);
    expect(textScale('auto', 14)).toBe(1);
    expect(textScale('auto', 21.25)).toBeCloseTo(1.25, 10);
    expect(textScale('auto', 40)).toBe(1.6);
  });

  test('a probe that reads nothing counts as the default size', () => {
    expect(textScale('auto', Number.NaN)).toBe(1);
    expect(textScale('auto', 0)).toBe(1);
  });

  test('a setting nobody wrote is 1', () => {
    expect(textScale('huge', 30)).toBe(1);
  });

  test('large text starts at 1.25', () => {
    expect(isLargeText(1.25)).toBe(true);
    expect(isLargeText(1.24)).toBe(false);
    expect(isLargeText(textScale('larger', 17))).toBe(true);
    expect(isLargeText(textScale('large', 17))).toBe(false);
  });
});

describe('wallPicture', () => {
  const house = {day: '/local/day.webp', night: '/local/night.webp'};
  test('is the day picture in light and the night picture in dark', () => {
    expect(wallPicture(house, 'house', '', true, false)).toBe('/local/day.webp');
    expect(wallPicture(house, 'house', '', true, true)).toBe('/local/night.webp');
  });

  test('is none without a picture, with the config saying wallpaper none, or with glass off', () => {
    expect(wallPicture(null, 'house', '', true, false)).toBeNull();
    expect(wallPicture(house, 'none', '', true, false)).toBeNull();
    expect(wallPicture(house, 'house', '', false, false)).toBeNull();
  });

  test('gives way to a glass wallpaper the person chose, and comes back when they choose House', () => {
    expect(wallPicture(house, 'house', 'glass', true, false)).toBeNull();
    expect(wallPicture(house, 'house', 'house', true, false)).toBe('/local/day.webp');
    expect(wallPicture(house, 'none', 'house', true, false)).toBeNull();
  });

  test('takes the other picture when one of the two is missing', () => {
    expect(wallPicture({day: '/d.webp', night: null}, 'house', '', true, true)).toBe('/d.webp');
    expect(wallPicture({day: null, night: '/n.webp'}, 'house', '', true, false)).toBe('/n.webp');
    expect(wallPicture({day: null, night: null}, 'house', '', true, false)).toBeNull();
  });

  test("is the person's own photo when they chose one (spec 41, D9), over the house picture, with or without one; none with glass off", () => {
    expect(wallPicture(house, 'house', 'image:abc123', true, false)).toBe('/api/image/serve/abc123/original');
    expect(wallPicture(house, 'house', 'image:abc123', true, true)).toBe('/api/image/serve/abc123/original');
    expect(wallPicture(null, 'none', 'image:abc123', true, false)).toBe('/api/image/serve/abc123/original');
    expect(wallPicture(house, 'house', 'image:abc123', false, false)).toBeNull();
  });
});

describe('houseOffered', () => {
  test('is a config with a picture that has not turned the role off', () => {
    expect(houseOffered({day: '/d.webp', night: null}, 'house')).toBe(true);
    expect(houseOffered({day: '/d.webp', night: null}, 'none')).toBe(false);
    expect(houseOffered({day: null, night: null}, 'house')).toBe(false);
    expect(houseOffered(null, 'house')).toBe(false);
  });
});

describe('dockLayout', () => {
  test('a tablet under Liquid Glass draws the place the setting names', () => {
    expect(dockLayout('bottom', 'apple', false)).toBe('bottom');
    expect(dockLayout('side', 'apple', false)).toBe('side');
    expect(dockLayout('side-labels', 'apple', false)).toBe('side-labels');
  });

  test('a phone always keeps its bottom bar, and the stored choice is kept for the tablet', () => {
    expect(dockLayout('side', 'apple', true)).toBe('bottom');
    expect(dockLayout('side-labels', 'apple', true)).toBe('bottom');
  });

  test('Material keeps its rail and bar, whatever the dock setting holds', () => {
    expect(dockLayout('side', 'material', false)).toBe('bottom');
    expect(dockLayout('side-labels', 'material', false)).toBe('bottom');
  });
});

describe('dockChoosable', () => {
  test('the Navigation choice is drawn on a tablet under Liquid Glass and nowhere else', () => {
    expect(dockChoosable('apple', false)).toBe(true);
    expect(dockChoosable('apple', true)).toBe(false);
    expect(dockChoosable('material', false)).toBe(false);
    expect(dockChoosable('material', true)).toBe(false);
  });
});

describe('dockInset', () => {
  test('the bottom dock takes nothing from the page on the left', () => {
    expect(dockInset('bottom', 1)).toBe(0);
  });

  test('the icon column takes its width, the gap at the edge and the air beside it', () => {
    expect(dockInset('side', 1)).toBe(64 + 12 + 24);
  });

  test('the named column takes its widest, and both grow with the text size up to one and a half times', () => {
    expect(dockInset('side-labels', 1)).toBe(264 + 12 + 24);
    expect(dockInset('side', 1.3)).toBeCloseTo(64 * 1.3 + 12 + 24);
    expect(dockInset('side', 1.6)).toBeCloseTo(64 * 1.5 + 12 + 24);
  });
});
