// The appearance rules (src/shell/appearance-rules.ts), over the values the legacy class's apply methods were given.
import {describe, expect, test} from 'vitest';
import {
  dockChoosable,
  dockInset,
  dockLayout,
  glassDensity,
  glassWallpaper,
  housePicture,
  houseOffered,
  isDark,
  isLargeText,
  textScale,
} from '../../../src/shell/appearance-rules.ts';

describe('isDark', () => {
  test('dark is dark and light is light, whatever the device says', () => {
    expect(isDark('dark', false)).toBe(true);
    expect(isDark('dark', true)).toBe(true);
    expect(isDark('light', false)).toBe(false);
    expect(isDark('light', true)).toBe(false);
  });

  test('auto is exactly the device: dark when it is dark, light when it is light', () => {
    expect(isDark('auto', true)).toBe(true);
    expect(isDark('auto', false)).toBe(false);
  });

  test('a theme setting nobody wrote is light', () => {
    expect(isDark('purple', true)).toBe(false);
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

describe('housePicture', () => {
  const house = {day: '/local/day.webp', night: '/local/night.webp'};
  test('is the day picture in light and the night picture in dark', () => {
    expect(housePicture(house, 'house', '', true, false)).toBe('/local/day.webp');
    expect(housePicture(house, 'house', '', true, true)).toBe('/local/night.webp');
  });

  test('is none without a picture, with the config saying wallpaper none, or with glass off', () => {
    expect(housePicture(null, 'house', '', true, false)).toBeNull();
    expect(housePicture(house, 'none', '', true, false)).toBeNull();
    expect(housePicture(house, 'house', '', false, false)).toBeNull();
  });

  test('gives way to a glass wallpaper the person chose, and comes back when they choose House', () => {
    expect(housePicture(house, 'house', 'glass', true, false)).toBeNull();
    expect(housePicture(house, 'house', 'house', true, false)).toBe('/local/day.webp');
    expect(housePicture(house, 'none', 'house', true, false)).toBeNull();
  });

  test('takes the other picture when one of the two is missing', () => {
    expect(housePicture({day: '/d.webp', night: null}, 'house', '', true, true)).toBe('/d.webp');
    expect(housePicture({day: null, night: '/n.webp'}, 'house', '', true, false)).toBe('/n.webp');
    expect(housePicture({day: null, night: null}, 'house', '', true, false)).toBeNull();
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
    expect(dockInset('side', 1)).toBe(64 + 20 + 24);
  });

  test('the named column takes its widest, and both grow with the text size up to one and a half times', () => {
    expect(dockInset('side-labels', 1)).toBe(264 + 20 + 24);
    expect(dockInset('side', 1.3)).toBeCloseTo(64 * 1.3 + 20 + 24);
    expect(dockInset('side', 1.6)).toBeCloseTo(64 * 1.5 + 20 + 24);
  });
});
