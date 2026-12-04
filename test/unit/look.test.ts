// The look model: each key's parse, the precedence of the three owners, and the once-per-browser migration, as tables.
import {describe, expect, test} from 'vitest';
import {
  DEFAULT_LOOK,
  LOOK_KEYS,
  LOOK_SETTINGS,
  lookOfSettings,
  lookPatch,
  migrate,
  parseLook,
  resolveLook,
  settingsOfLook,
  type Look,
} from '../../src/core/look.ts';
import {createSettings} from '../../src/core/settings.ts';

const empty = {getItem: () => null, setItem: () => {}};

describe('DEFAULT_LOOK', () => {
  test.each(['apple', 'material'] as const)('is what the settings give an empty storage (%s device)', design => {
    const settings = createSettings(empty, {design}).get();
    const look = settingsOfLook(DEFAULT_LOOK(design));
    for (const key of LOOK_SETTINGS) expect(look[key], key).toEqual(settings[key]);
  });

  test('has no accent, wallpaper or dark times, and the device design is apple by default', () => {
    expect(DEFAULT_LOOK()).toMatchObject({accent: null, wallpaper: null, darkFrom: '', darkTo: '', design: 'apple'});
  });

  test('has every key', () => {
    expect(Object.keys(DEFAULT_LOOK()).sort()).toEqual([...LOOK_KEYS].sort());
  });
});

describe('parseLook, key by key', () => {
  test.each<[keyof Look, unknown, unknown]>([
    ['theme', 'light', 'light'],
    ['theme', 'dark', 'dark'],
    ['theme', 'auto', 'auto'],
    ['theme', 'sun', 'sun'],
    ['theme', 'times', 'times'],
    ['theme', 'dusk', undefined],
    ['theme', 1, undefined],
    ['darkFrom', '21:30', '21:30'],
    ['darkFrom', '00:00', '00:00'],
    ['darkFrom', '23:59', '23:59'],
    ['darkFrom', '24:00', undefined],
    ['darkFrom', '9:30', undefined],
    ['darkFrom', '21:60', undefined],
    ['darkTo', '07:00', '07:00'],
    ['darkTo', '7am', undefined],
    ['design', 'apple', 'apple'],
    ['design', 'material', 'material'],
    ['design', 'fluent', undefined],
    ['seed', 'dawn', 'dawn'],
    ['seed', 'house', 'house'],
    ['seed', 'nope', undefined],
    ['seed', null, undefined],
    ['accent', '#3366CC', '#3366cc'],
    ['accent', '#abcdef', '#abcdef'],
    ['accent', '#abc', undefined],
    ['accent', 'red', undefined],
    ['wallpaper', 'dawn', 'dawn'],
    ['wallpaper', 'none', 'none'],
    ['wallpaper', 'sky', 'sky'],
    ['wallpaper', 'house', 'house'],
    ['wallpaper', 'image:abc_12-3', 'image:abc_12-3'],
    ['wallpaper', 'image:', undefined],
    ['wallpaper', 'image:a/b', undefined],
    ['wallpaper', 'beach', undefined],
    ['glass', 'lake', 'lake'],
    ['glass', 'sky', 'sky'],
    ['glass', 'none', 'none'],
    ['glass', 'house', undefined],
    ['glassLevel', 0, 0],
    ['glassLevel', 100, 100],
    ['glassLevel', 42, 42],
    ['glassLevel', 101, undefined],
    ['glassLevel', -1, undefined],
    ['glassLevel', 4.5, undefined],
    ['glassLevel', '50', undefined],
    ['cards', 'solid', 'solid'],
    ['cards', 'glass', 'glass'],
    ['cards', 'paper', undefined],
    ['blur', 'live', 'live'],
    ['blur', 'light', 'light'],
    ['blur', 'off', 'off'],
    ['blur', 'heavy', undefined],
    ['text', 'auto', 'auto'],
    ['text', 'large', 'large'],
    ['text', 'smaller', 'smaller'],
    ['text', 'huge', undefined],
  ])('%s: %j reads as %j', (key, raw, expected) => {
    const look = parseLook({[key]: raw});
    if (expected === undefined) expect(look).not.toHaveProperty(key);
    else expect(look).toEqual({[key]: expected});
  });

  test('an unknown key is ignored and a good one beside a bad one is kept', () => {
    expect(parseLook({theme: 'dark', tab: 'car', sleepAfter: 1, text: 'huge'})).toEqual({theme: 'dark'});
  });

  test('an inherited key is not read', () => {
    expect(parseLook(Object.create({theme: 'dark'}))).toEqual({});
  });

  test.each([null, undefined, 'dark', 3, [], ['theme']])('%j is an empty look and does not throw', raw => {
    expect(parseLook(raw)).toEqual({});
  });

  test('a whole look reads back as itself', () => {
    const look: Look = {
      ...DEFAULT_LOOK('material'),
      theme: 'times',
      darkFrom: '22:00',
      darkTo: '06:30',
      accent: '#112233',
      wallpaper: 'image:x1',
    };
    expect(parseLook(JSON.parse(JSON.stringify(look)))).toEqual({...look, accent: '#112233', wallpaper: 'image:x1'});
  });
});

describe('resolveLook', () => {
  const defaults = DEFAULT_LOOK();
  const device = {theme: 'dark'};
  const person = {theme: 'light'};
  const house = {theme: 'sun'};

  test.each<[string, Partial<Look> | null, Partial<Look> | null, Partial<Look> | null, string]>([
    ['device over person', device, person, null, 'dark'],
    ['device over house', device, null, house, 'dark'],
    ['person over house', null, person, house, 'light'],
    ['device over person and house', device, person, house, 'dark'],
    ['house over the default', null, null, house, 'sun'],
    ['the default when no owner has it', null, null, null, 'auto'],
    ['the default when every owner is empty', {}, {}, {}, 'auto'],
  ])('%s', (_name, d, p, h, theme) => {
    expect(resolveLook(d, p, h, defaults).theme).toBe(theme);
  });

  test('per key: each key from the first owner that has it', () => {
    const look = resolveLook(
      {text: 'large'},
      {theme: 'dark', text: 'normal'},
      {theme: 'light', seed: 'lake', blur: 'off'},
      defaults,
    );
    expect(look).toEqual({...defaults, text: 'large', theme: 'dark', seed: 'lake', blur: 'off'});
  });

  test('an explicit null from an owner wins over a later owner (only undefined passes on)', () => {
    expect(resolveLook({accent: null}, {accent: '#ff0000'}, null, defaults).accent).toBeNull();
  });

  test('does not change its inputs', () => {
    const d = DEFAULT_LOOK();
    resolveLook({theme: 'dark'}, null, null, d);
    expect(d).toEqual(DEFAULT_LOOK());
  });
});

describe('migrate', () => {
  const browser = {theme: 'dark', glass: 'lake'} satisfies Partial<Look>;

  test('never stored, the person has no look: the browser gives its look to the person', () => {
    expect(migrate({scopeStored: null, browser, person: null})).toEqual({scope: 'person', writePerson: browser});
  });

  test('never stored, the person has an empty look: the same', () => {
    expect(migrate({scopeStored: null, browser, person: {}})).toEqual({scope: 'person', writePerson: browser});
  });

  test('never stored, the person has a look: the browser is dropped in its favour', () => {
    expect(migrate({scopeStored: null, browser, person: {theme: 'light'}})).toEqual({
      scope: 'person',
      writePerson: null,
    });
  });

  test('never stored, and the browser holds nothing: nothing to write', () => {
    expect(migrate({scopeStored: null, browser: {}, person: null})).toEqual({scope: 'person', writePerson: null});
  });

  test.each(['person', 'device'] as const)('stored as %s: nothing to do, the scope stays', scope => {
    expect(migrate({scopeStored: scope, browser, person: null})).toEqual({scope, writePerson: null});
  });

  test('the look written is a copy', () => {
    const written = migrate({scopeStored: null, browser, person: null}).writePerson;
    expect(written).not.toBe(browser);
  });
});

// the browser's settings and the look: the wallpaper is two settings (`wallpaperChoice` and `glass`) and one key of the look
const settingsWith = (init: Record<string, string>) => {
  const map = new Map(Object.entries(init));
  return createSettings({getItem: k => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v)});
};

describe('lookOfSettings', () => {
  test('only what this browser stored: a browser that stored nothing has no look of its own', () => {
    const s = settingsWith({});
    expect(lookOfSettings(s.get(), key => s.stored(key))).toEqual({});
  });

  test.each([
    [{'home-panel-wallpaper': 'house'}, 'house'],
    [{'home-panel-wallpaper': 'glass', 'home-panel-glass': 'lake'}, 'lake'],
    [{'home-panel-wallpaper': 'glass', 'home-panel-glass': 'sky'}, 'sky'],
    [{'home-panel-wallpaper': 'image:ab12'}, 'image:ab12'],
    [{'home-panel-wallpaper': ''}, null],
  ])('the wallpaper of %j is %s', (init, wallpaper) => {
    const s = settingsWith(init);
    expect(lookOfSettings(s.get(), key => s.stored(key)).wallpaper).toBe(wallpaper);
  });

  test('a stored "no accent" is a choice: null, which wins over the person\'s', () => {
    const s = settingsWith({'home-panel-accent': ''});
    expect(lookOfSettings(s.get(), key => s.stored(key))).toEqual({accent: null});
  });

  test('every stored key of the look, read as the look reads it', () => {
    const s = settingsWith({
      'home-panel-theme': 'times',
      'home-panel-dark-from': '20:00',
      'home-panel-dark-to': '07:00',
      'home-panel-text': 'large',
      'home-panel-blur': 'off',
      'home-panel-accent': '#336699',
      'home-panel-tab': 'climate',
    });
    expect(lookOfSettings(s.get(), key => s.stored(key))).toEqual({
      theme: 'times',
      darkFrom: '20:00',
      darkTo: '07:00',
      text: 'large',
      blur: 'off',
      accent: '#336699',
    });
  });
});

describe('settingsOfLook', () => {
  test.each([
    [null, '', 'dawn'],
    ['house', 'house', 'dawn'],
    ['lake', 'glass', 'lake'],
    ['sky', 'glass', 'sky'],
    ['image:ab12', 'image:ab12', 'dawn'],
  ] as const)('the wallpaper %s is the choice %j over the glass %s', (wallpaper, choice, glass) => {
    const s = settingsOfLook({...DEFAULT_LOOK(), wallpaper});
    expect([s.wallpaperChoice, s.glass]).toEqual([choice, glass]);
  });

  test('round trip: the look of its own settings is itself', () => {
    const look: Look = {
      ...DEFAULT_LOOK('material'),
      theme: 'sun',
      accent: '#aa3300',
      wallpaper: 'image:photo-1',
      text: 'larger',
      blur: 'light',
    };
    const s = {...createSettings(empty).get(), ...settingsOfLook(look)};
    expect(
      resolveLook(
        lookOfSettings(s, () => true),
        null,
        null,
        DEFAULT_LOOK(),
      ),
    ).toEqual(look);
  });
});

describe('lookPatch', () => {
  const before = createSettings(empty).get();

  test('one key of the look changes one key', () => {
    expect(lookPatch(before, 'theme', 'dark')).toEqual({theme: 'dark'});
  });

  test('a Glass swatch: the glass, then the choice, and the wallpaper follows', () => {
    const glass = lookPatch(before, 'glass', 'lake');
    expect(glass).toEqual({glass: 'lake'});
    expect(lookPatch({...before, glass: 'lake'}, 'wallpaperChoice', 'glass')).toEqual({wallpaper: 'lake'});
  });

  test('a setting that is not the look changes nothing of it', () => {
    expect(lookPatch(before, 'tab', 'climate')).toEqual({});
  });

  test('the accent taken away is null', () => {
    expect(lookPatch({...before, accent: '#123456'}, 'accent', '')).toEqual({accent: null});
  });
});
