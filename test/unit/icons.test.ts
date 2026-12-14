// The icons of src/ui/icons.ts: `ico` draws one at the size asked. The legacy class's own icon table, which each path was checked
// against while the class drew it, went with its last reader, the Home tiles (#268), and the class itself with the guest (#277).
import {describe, expect, test} from 'vitest';
import {DEFAULT_PAGE_ICON, ICONS, PAGE_ICONS, conditionKind, ico, pageIcon, weatherIcon} from '../../src/ui/icons.ts';

describe('the icons', () => {
  test('ico draws an svg of the size asked, and 20 pixels by default', () => {
    expect(ico('menu', 24).values[0]).toBe(24);
    expect(ico('menu').values).toEqual([20, 20, ICONS.menu]);
  });

  test('the Ask button has its own icon, a speech bubble with a question mark', () => {
    expect(ico('ask', 20).values).toEqual([20, 20, ICONS.ask]);
    expect(ICONS.ask).not.toBe(ICONS.more);
  });

  test('the Cheat sheet link has its own icon, a document with lines', () => {
    expect(ico('cheatsheet', 22).values).toEqual([22, 22, ICONS.cheatsheet]);
    expect(ICONS.cheatsheet).not.toBe(ICONS.ask);
  });

  test('the playing mark has its own note, a stem, a flag and a filled head, no other icon', () => {
    expect(ico('note', 16).values).toEqual([16, 16, ICONS.note]);
    expect(Object.entries(ICONS).filter(([name, icon]) => name !== 'note' && icon === ICONS.note)).toEqual([]);
  });

  test('the Network subject has its own two, the Wi-Fi arcs and an access point, neither another icon', () => {
    expect(ico('wifi', 22).values).toEqual([22, 22, ICONS.wifi]);
    expect(ico('ap', 22).values).toEqual([22, 22, ICONS.ap]);
    const others = Object.entries(ICONS).filter(([name]) => name !== 'wifi' && name !== 'ap');
    for (const name of ['wifi', 'ap'] as const)
      expect(others.filter(([, icon]) => icon === ICONS[name]).map(([other]) => other)).toEqual([]);
  });
});

describe('the Québec grid subject', () => {
  test('has its own four, a transmission tower, a leaf, two opposed arrows and four bars, each drawn and none another icon', () => {
    const own = ['tower', 'leaf', 'swap', 'bars'] as const;
    for (const name of own) {
      expect(ico(name, 22).values).toEqual([22, 22, ICONS[name]]);
      const others = Object.entries(ICONS).filter(([other]) => other !== name);
      expect(others.filter(([, icon]) => icon === ICONS[name]).map(([other]) => other)).toEqual([]);
    }
  });
});

describe('the icons a custom page can take', () => {
  test('are drawn icons of the kit, each once, and none of the controls the panel draws for itself', () => {
    expect(new Set(PAGE_ICONS).size).toBe(PAGE_ICONS.length);
    for (const name of PAGE_ICONS) expect(Object.keys(ICONS)).toContain(name);
    for (const chrome of ['minus', 'plus', 'check', 'chev', 'chevl', 'grip', 'dots', 'resize', 'menu', 'gear', 'more'])
      expect(PAGE_ICONS).not.toContain(chrome);
  });

  test('the first of the grid is the one a new page starts with', () => {
    expect(PAGE_ICONS[0]).toBe(DEFAULT_PAGE_ICON);
    expect(DEFAULT_PAGE_ICON).toBe('sofa');
  });

  test('a saved name the grid offers is that icon; any other is the default, so a page is always drawn', () => {
    expect(pageIcon('desk')).toBe('desk');
    expect(pageIcon('mdi:tablet')).toBe('sofa');
    expect(pageIcon('gear')).toBe('sofa');
    expect(pageIcon('')).toBe('sofa');
  });
});

describe('the weather icons', () => {
  test.each([
    ['sunny', 'clear'],
    ['partlycloudy', 'part'],
    ['pouring', 'rain'],
    ['snowy-rainy', 'sleet'],
    ['lightning-rainy', 'storm'],
    ['windy-variant', 'wind'],
    // an integration's own words
    ['Thunderstorm with light rain', 'storm'],
    ['Light Rain and Snow', 'sleet'],
    ['Flurries', 'snow'],
    ['Rain Showers', 'rain'],
    ['Ice Fog', 'snow'], // `ice|hail` is tried before `fog`, as the class's table did
    ['Fog Patches', 'fog'],
    ['Haze', 'fog'],
    ['Strong wind', 'wind'],
    ['Mainly Sunny', 'part'],
    ['Overcast', 'cloud'],
    ['Clear', 'clear'],
    ['Volcanic ash', 'cloud'],
    [null, 'cloud'],
  ] as const)('%s is drawn as %s', (condition, kind) => {
    expect(conditionKind(condition)).toBe(kind);
  });

  test.each(['sunny', 'partlycloudy', 'cloudy', 'rainy', 'snowy', 'snowy-rainy', 'lightning', 'fog', 'windy'])(
    '%s has a glyph by day and by night',
    condition => {
      for (const day of [true, false]) expect(weatherIcon(condition, 24, day).values[3]).toBeDefined();
    },
  );

  test('weatherIcon draws the size, the sun or the moon, and the name asked for', () => {
    const [width, height, label] = weatherIcon('sunny', 76, false, 'Sunny').values;
    expect([width, height, label]).toEqual([76, 76, 'Sunny']);
    expect(weatherIcon('sunny').values.slice(0, 2)).toEqual([28, 28]);
    // the moon, where the sun was
    expect(JSON.stringify(weatherIcon('sunny', 28, false).values)).not.toEqual(
      JSON.stringify(weatherIcon('sunny').values),
    );
  });
});
