// weatherBar, weatherLayout, hasFigure, figureLook and the kinds of the Weather dashboard (spec 44, Dashboards 10): the bar's chips, the default items for a phone, a tablet and a wide screen, and the kinds that know what the house has.
// The house is the test house (a weather entity and sensors for every reading), the bare house (the entity alone) and literal inputs for the cases they do not have; every word is the panel's own, through the store's `t`.
import {describe, expect, test} from 'vitest';
import type {LayoutClass} from '../../../../src/core/layout.ts';
import {
  FIGURES,
  HERO_KEY,
  RADAR_KEY,
  SUN_KEY,
  figureKey,
  figureLook,
  figureOf,
  hasFigure,
  weatherBar,
  weatherLayout,
} from '../../../../src/features/weather/dashboard.ts';
import {weatherFeature} from '../../../../src/features/weather/index.ts';
import {isLocated, weatherOf} from '../../../../src/features/weather/inputs.ts';
import {figureKind, heroKind, radarKind, sunKind, weatherKinds} from '../../../../src/features/weather/kinds.ts';
import {hasWeather, weatherBarModel} from '../../../../src/features/weather/model.ts';
import {dashboardDefaults} from '../../../../src/shell/page-layout.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';
import {EMPTY_INPUTS} from '../../../../src/providers/weather-source.ts';
import {bareHouse, fullHouse, inputsWith, storeOf, type Language} from './support.ts';

const CLASSES: LayoutClass[] = ['phone', 'tablet', 'wide'];
// a house with a place and no entity at all
const emptyHouse: typeof fullHouse = {...bareHouse, states: {}};
const envOf = (hass: typeof fullHouse, language: Language = 'en') => {
  const store = storeOf(hass, language);
  return {
    store,
    env: {store, features: [weatherFeature], rooms: [], roomCards: true, room: null} as unknown as FeatureEnv,
  };
};
const inputsOf = (hass: typeof fullHouse) => weatherOf(envOf(hass).store)!;

const ALL = FIGURES.filter(tile => tile !== 'pop').map(figureKey);

describe('weatherBar', () => {
  test('the Weather heading, the condition and the alerts as chips, and the observation as the sub-line', () => {
    const {store} = envOf(fullHouse);
    const bar = weatherBar(inputsOf(fullHouse), store);
    expect(bar.heading).toBe('Weather');
    expect(bar.chips.map(chip => chip.text)).toEqual(['Mainly sunny', 'No alerts']);
    expect(bar.sub).toContain('observed');
    expect(bar.sub).toContain('pressure rising');
    // the page has no range of its own, and the bar's chips are the weather: the shell's weather chip is left out
    expect(bar.ranges).toBeUndefined();
    expect(bar.covers).toEqual(['weather']);
  });

  test('alerts in effect are counted, in the singular and the plural', () => {
    const {store} = envOf(fullHouse);
    const alert = {title: 'Storm', level: 'warning'} as never;
    const one = weatherBar(inputsWith({temperature: 3, alerts: [alert]}), store);
    const two = weatherBar(inputsWith({temperature: 3, alerts: [alert, alert]}), store);
    expect(one.chips.map(chip => chip.text)).toEqual(['1 alert']);
    expect(two.chips.map(chip => chip.text)).toEqual(['2 alerts']);
  });

  test('is in French in a French house', () => {
    const {store} = envOf(fullHouse, 'fr');
    expect(weatherBar(inputsOf(fullHouse), store).chips.map(chip => chip.text)).toEqual([
      'Généralement ensoleillé',
      'Aucune alerte',
    ]);
  });

  test('a house that reads no weather has no chip and no sub-line', () => {
    const {store} = envOf(fullHouse);
    const bar = weatherBar(EMPTY_INPUTS, store);
    expect(bar.chips).toEqual([]);
    expect(bar.sub).toBeUndefined();
  });

  test('a house that reads a temperature only says "No alerts" and no condition', () => {
    const {store} = envOf(fullHouse);
    expect(weatherBar(inputsWith({temperature: 4}), store).chips.map(chip => chip.text)).toEqual(['No alerts']);
  });
});

describe('weatherBarModel and hasWeather', () => {
  test('say what the bar says, and whether the house reads a weather at all', () => {
    const {store} = envOf(fullHouse);
    const model = weatherBarModel(inputsOf(fullHouse), store);
    expect(model.condition).toBe('Mainly sunny');
    expect(model.alerts).toBe(0);
    expect(hasWeather(EMPTY_INPUTS)).toBe(false);
    expect(hasWeather(inputsWith({temperature: 1}))).toBe(true);
    expect(hasWeather(inputsWith({condition: 'sunny'}))).toBe(true);
    expect(weatherBarModel(EMPTY_INPUTS, store)).toEqual({condition: null, alerts: 0, line: ''});
  });
});

describe('weatherOf and isLocated', () => {
  test('read the house through the config, and nothing before Home Assistant has answered', () => {
    expect(weatherOf({hass: null, config: envOf(fullHouse).store.config})).toBeUndefined();
    expect(inputsOf(fullHouse).temperature).toBe(4.2);
    expect(isLocated({hass: null})).toBe(false);
    expect(isLocated(envOf(fullHouse).store)).toBe(true);
    expect(isLocated({hass: {config: {latitude: 1}}} as never)).toBe(false);
  });
});

describe('the figure tiles', () => {
  test('a key names its tile, and back', () => {
    expect(figureKey('wind')).toBe('weather:figure:wind');
    expect(figureOf('weather:figure:wind')).toBe('wind');
    expect(figureOf('weather:figure:nothing')).toBeUndefined();
  });

  test('a house has a tile for each reading it has: the test house all but the chance of rain, the bare one four', () => {
    expect(FIGURES.filter(tile => hasFigure(inputsOf(fullHouse), tile))).toEqual([
      'wind',
      'hum',
      'pres',
      'uv',
      'aqhi',
      'feels',
      'normal',
    ]);
    expect(FIGURES.filter(tile => hasFigure(inputsOf(bareHouse), tile))).toEqual(['wind', 'hum', 'pres', 'feels']);
    expect(FIGURES.filter(tile => hasFigure(EMPTY_INPUTS, tile))).toEqual([]);
  });

  test('feels like falls back to the air’s temperature, and the chance of rain is the day’s', () => {
    expect(hasFigure(inputsWith({temperature: 3}), 'feels')).toBe(true);
    expect(hasFigure(inputsWith({feelsLike: 1}), 'feels')).toBe(true);
    expect(hasFigure(inputsWith({today: {hi: null, lo: null, pop: 40}}), 'pop')).toBe(true);
  });

  test('each wears an icon, calm except UV and the air quality, which say their risk', () => {
    const inputs = inputsOf(fullHouse);
    for (const tile of FIGURES) {
      const look = figureLook(tile, inputs);
      expect(look.icon, tile).toBeTruthy();
    }
    expect(figureLook('wind', inputs).tone).toBe('cool');
    expect(figureLook('uv', inputsWith({uv: 1}))).toMatchObject({tone: 'ok', attention: false});
    expect(figureLook('uv', inputsWith({uv: 4}))).toMatchObject({tone: 'warn', attention: false});
    expect(figureLook('uv', inputsWith({uv: 9}))).toMatchObject({tone: 'bad', attention: true});
    expect(figureLook('uv', EMPTY_INPUTS)).toMatchObject({tone: 'neutral', attention: false});
    expect(figureLook('aqhi', inputsWith({aqhi: 1}))).toMatchObject({tone: 'ok'});
    expect(figureLook('aqhi', inputsWith({aqhi: 5}))).toMatchObject({tone: 'warn'});
    expect(figureLook('aqhi', inputsWith({aqhi: 10}))).toMatchObject({tone: 'bad', attention: true});
    expect(figureLook('aqhi', EMPTY_INPUTS)).toMatchObject({tone: 'neutral'});
  });
});

describe('weatherLayout', () => {
  test('the test house: the hero, the Sun, the Radar and the readings it has', () => {
    expect(weatherLayout(inputsOf(fullHouse), {located: true})).toEqual([
      {key: HERO_KEY, size: 'row'},
      {key: SUN_KEY, size: 'w'},
      {key: RADAR_KEY, size: 'l'},
      ...ALL.map(key => ({key, size: 's'})),
    ]);
  });

  test('the bare house: the hero, the Sun, the Radar and what the entity knows', () => {
    expect(weatherLayout(inputsOf(bareHouse), {located: true}).map(item => item.key)).toEqual([
      HERO_KEY,
      SUN_KEY,
      RADAR_KEY,
      'weather:figure:wind',
      'weather:figure:hum',
      'weather:figure:pres',
      'weather:figure:feels',
    ]);
  });

  // the grid flows by row and never `dense` (page-grid.element.css): each item takes the first place at or after the last one's that it fits in
  const holes = (items: readonly {size: string}[], cols: number): number => {
    const taken = new Set<string>();
    const free = (r: number, c: number, w: number, h: number) => {
      for (let dr = 0; dr < h; dr++) for (let dc = 0; dc < w; dc++) if (taken.has(`${r + dr},${c + dc}`)) return false;
      return c + w <= cols;
    };
    let [row, col] = [0, 0];
    for (const {size} of items) {
      const [w, h] = size === 'row' ? [cols, 1] : size === 'l' ? [2, 2] : size === 'w' ? [2, 1] : [1, 1];
      while (!free(row, col, w, h)) [row, col] = col + 1 >= cols ? [row + 1, 0] : [row, col + 1];
      for (let dr = 0; dr < h; dr++) for (let dc = 0; dc < w; dc++) taken.add(`${row + dr},${col + dc}`);
      col += w;
    }
    // an empty cell in a row before the last one an item reaches is a hole; the last row may end short
    const last = Math.max(...[...taken].map(cell => Number(cell.split(',')[0])));
    let count = 0;
    for (let r = 0; r < last; r++) for (let c = 0; c < cols; c++) if (!taken.has(`${r},${c}`)) count++;
    return count;
  };

  test.each([2, 4, 6])('leaves no hole on %i columns, whatever the count of readings', cols => {
    for (let n = 0; n <= ALL.length; n++) {
      const items = weatherLayout(inputsOf(fullHouse), {located: true});
      const figures = items.filter(item => item.size === 's');
      const page = [...items.filter(item => item.size !== 's'), ...figures.slice(0, n)];
      // the Radar's column is filled once there are tiles enough for it: two on four columns, four on six
      if (n >= (cols === 6 ? 4 : cols === 4 ? 2 : 0)) expect(holes(page, cols), `${n} tiles`).toBe(0);
    }
  });

  test('a house with no weather has the Sun and the Radar alone, and one with no place has nothing but the weather', () => {
    expect(weatherLayout(EMPTY_INPUTS, {located: true})).toEqual([
      {key: SUN_KEY, size: 'w'},
      {key: RADAR_KEY, size: 'l'},
    ]);
    expect(weatherLayout(EMPTY_INPUTS, {located: false})).toEqual([]);
    expect(weatherLayout(inputsWith({temperature: 3}), {located: false}).map(item => item.key)).toEqual([
      HERO_KEY,
      'weather:figure:feels',
    ]);
  });
});

describe('the descriptor’s default layout, for each class', () => {
  test.each(CLASSES)('the test house, on a %s, is the same page', cls => {
    const {env} = envOf(fullHouse);
    expect(dashboardDefaults(weatherFeature, env, cls).map(item => item.key)).toEqual([
      HERO_KEY,
      SUN_KEY,
      RADAR_KEY,
      ...ALL,
    ]);
  });

  test.each(CLASSES)('the bare house, on a %s, has no empty tile', cls => {
    const {env} = envOf(bareHouse);
    const keys = dashboardDefaults(weatherFeature, env, cls).map(item => item.key);
    expect(keys).not.toContain('weather:figure:uv');
    expect(keys).toHaveLength(7);
  });

  test.each(CLASSES)('an empty house, on a %s, has the Sun and the Radar, which are the place’s', cls => {
    const {env} = envOf(emptyHouse);
    expect(dashboardDefaults(weatherFeature, env, cls).map(item => item.key)).toEqual([SUN_KEY, RADAR_KEY]);
  });
});

describe('the kinds', () => {
  test('each key the test house has is known by the kind its prefix names, and has a name', () => {
    const {env} = envOf(fullHouse);
    for (const kind of weatherKinds) {
      for (const key of kind.keys(env, 'tablet')) {
        expect(kind.known(key, env, 'tablet'), key).toBe(true);
        expect(kind.name(key, env), key).not.toBe('');
      }
    }
    expect(weatherKinds.flatMap(kind => kind.keys(env, 'tablet'))).toEqual([HERO_KEY, SUN_KEY, ...ALL, RADAR_KEY]);
  });

  test('a house with no weather has no hero and no tile, and every house has the Sun and the Radar', () => {
    const {env} = envOf(emptyHouse);
    expect(heroKind.keys(env, 'tablet')).toEqual([]);
    expect(figureKind.keys(env, 'tablet')).toEqual([]);
    expect(sunKind.keys(env, 'tablet')).toEqual([SUN_KEY]);
    expect(radarKind.keys(env, 'tablet')).toEqual([RADAR_KEY]);
    expect(figureKind.known('weather:figure:wind', env, 'tablet')).toBe(false);
    expect(figureKind.known('weather:figure:nothing', envOf(fullHouse).env, 'tablet')).toBe(false);
  });

  test('before Home Assistant answers nothing is known', () => {
    const store = {hass: null, config: envOf(fullHouse).store.config, t: envOf(fullHouse).store.t};
    const env = {store} as unknown as FeatureEnv;
    expect(weatherKinds.flatMap(kind => kind.keys(env, 'tablet'))).toEqual([]);
  });

  test('the kinds are cards of the library, each with the sizes the page names, and a name for the tiles', () => {
    expect(weatherKinds.map(kind => [kind.prefix, kind.group, kind.sizes, kind.default])).toEqual([
      [HERO_KEY, 'cards', ['l', 'row'], 'row'],
      [SUN_KEY, 'cards', ['w', 'l'], 'w'],
      ['weather:figure:', 'cards', ['s', 'w'], 's'],
      [RADAR_KEY, 'cards', ['w', 'l', 'row'], 'l'],
    ]);
    const {env} = envOf(fullHouse);
    expect(figureKind.name('weather:figure:wind', env)).toBe('Wind');
    expect(figureKind.name('weather:figure:other', env)).toBe('weather:figure:other');
    expect(heroKind.name(HERO_KEY, env)).toBe('Weather');
    expect(sunKind.name(SUN_KEY, env)).toBe('Sun');
    expect(radarKind.name(RADAR_KEY, env)).toBe('Radar');
  });

  test('each kind draws an `<hp-weather-item>` for its part', () => {
    const {env} = envOf(fullHouse);
    const ctx = {active: true} as never;
    const result = (kind: (typeof weatherKinds)[number], key: string) => kind.template(key, 's', env, ctx);
    for (const [kind, key] of [
      [heroKind, HERO_KEY],
      [sunKind, SUN_KEY],
      [figureKind, 'weather:figure:wind'],
      [radarKind, RADAR_KEY],
    ] as const)
      expect(result(kind, key), key).toBeTruthy();
    expect(result(figureKind, 'weather:figure:nothing')).toBeTruthy();
  });
});
