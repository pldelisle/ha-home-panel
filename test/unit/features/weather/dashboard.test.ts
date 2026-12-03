// weatherBar, weatherLayout, hasFigure, figureLook and the kinds of the Weather dashboard (spec 44, Dashboards 10): the bar's chips, the default items for a phone, a tablet and a wide screen (forecast first: the hero, the hours, the days and a card for each reading), and the kinds that know what the house has.
// The house is the test house (a weather entity and sensors for every reading), the bare house (the entity alone) and literal inputs for the cases they do not have; every word is the panel's own, through the store's `t`.
import {describe, expect, test} from 'vitest';
import type {LayoutClass} from '../../../../src/core/layout.ts';
import {
  DAYS_KEY,
  FIGURES,
  HERO_KEY,
  HOURS_KEY,
  MOON_KEY,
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
import {
  daysKind,
  figureKind,
  heroKind,
  hoursKind,
  moonKind,
  radarKind,
  sunKind,
  visibilityKind,
  weatherKinds,
} from '../../../../src/features/weather/kinds.ts';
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
  const sized = (items: readonly {key: string; size: string}[]) => items.map(item => `${item.key}:${item.size}`);

  test('the test house on a tablet: the hero and the hours, the days beside four small cards, the Radar beside Wind and Air quality, then the rest in whole rows', () => {
    expect(sized(weatherLayout(inputsOf(fullHouse), {located: true, cls: 'tablet'}))).toEqual([
      `${HERO_KEY}:row`,
      `${HOURS_KEY}:row`,
      `${DAYS_KEY}:l`,
      'weather:figure:uv:s',
      'weather:figure:feels:s',
      'weather:figure:normal:s',
      `${SUN_KEY}:s`,
      `${RADAR_KEY}:l`,
      'weather:figure:wind:w',
      'weather:figure:aqhi:w',
      // three cards are left for a row of four cells: the first is widened
      `${MOON_KEY}:w`,
      'weather:figure:hum:s',
      'weather:figure:pres:s',
    ]);
  });

  test('on a wide screen the Radar comes before the block, and Wind and Air quality start the run below', () => {
    expect(sized(weatherLayout(inputsOf(fullHouse), {located: true, cls: 'wide'}))).toEqual([
      `${HERO_KEY}:row`,
      `${HOURS_KEY}:row`,
      `${DAYS_KEY}:l`,
      `${RADAR_KEY}:l`,
      'weather:figure:uv:s',
      'weather:figure:feels:s',
      'weather:figure:normal:s',
      `${SUN_KEY}:s`,
      'weather:figure:wind:w',
      'weather:figure:aqhi:w',
      `${MOON_KEY}:w`,
      'weather:figure:hum:w',
      'weather:figure:pres:w',
    ]);
  });

  test('on a phone every card is the screen’s width, in the same order', () => {
    expect(sized(weatherLayout(inputsOf(fullHouse), {located: true, cls: 'phone'}))).toEqual([
      `${HERO_KEY}:row`,
      `${HOURS_KEY}:row`,
      `${DAYS_KEY}:row`,
      `${SUN_KEY}:w`,
      'weather:figure:uv:w',
      'weather:figure:feels:w',
      'weather:figure:normal:w',
      `${RADAR_KEY}:l`,
      'weather:figure:aqhi:w',
      'weather:figure:wind:w',
      `${MOON_KEY}:w`,
      'weather:figure:hum:w',
      'weather:figure:pres:w',
    ]);
  });

  test('the bare house has the cards of what the entity knows, the small ones widened to fill their block', () => {
    expect(sized(weatherLayout(inputsOf(bareHouse), {located: true, cls: 'tablet'}))).toEqual([
      `${HERO_KEY}:row`,
      `${HOURS_KEY}:row`,
      `${DAYS_KEY}:l`,
      'weather:figure:feels:w',
      `${SUN_KEY}:w`,
      `${RADAR_KEY}:l`,
      'weather:figure:wind:w',
      `${MOON_KEY}:w`,
      'weather:figure:hum:s',
      'weather:figure:pres:s',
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
      const w = Math.min(cols, size === 'row' ? cols : size === 'l' || size === 'w' ? 2 : 1);
      const h = size === 'l' ? 2 : 1;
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

  test.each([
    ['phone', 2],
    ['tablet', 4],
    ['wide', 6],
  ] as const)('leaves no hole on a %s’s %i columns, for the test house and the bare one', (cls, cols) => {
    for (const house of [fullHouse, bareHouse])
      expect(
        holes(weatherLayout(inputsOf(house), {located: true, cls}), cols),
        `${house === fullHouse ? 'full' : 'bare'}`,
      ).toBe(0);
  });

  test('a house with no weather has the Sun and the Radar alone, and one with no place has nothing but the weather', () => {
    expect(weatherLayout(EMPTY_INPUTS, {located: true})).toEqual([
      {key: SUN_KEY, size: 'w'},
      {key: RADAR_KEY, size: 'l'},
    ]);
    expect(weatherLayout(EMPTY_INPUTS, {located: false})).toEqual([]);
    expect(weatherLayout(inputsWith({temperature: 3}), {located: false}).map(item => item.key)).toEqual([
      HERO_KEY,
      HOURS_KEY,
      DAYS_KEY,
      'weather:figure:feels',
    ]);
  });

  test('a reading the house lacks has no card: the visibility is there only when the weather source gives one', () => {
    const keys = (inputs: ReturnType<typeof inputsWith>) =>
      weatherLayout(inputs, {located: true, cls: 'tablet'}).map(item => item.key);
    expect(keys(inputsOf(fullHouse))).not.toContain('weather:visibility');
    expect(keys(inputsWith({temperature: 3, visibility: 24}))).toContain('weather:visibility');
  });
});

describe('the descriptor’s default layout, for each class', () => {
  test.each(CLASSES)('the test house, on a %s, has every card it reads', cls => {
    const {env} = envOf(fullHouse);
    const keys = dashboardDefaults(weatherFeature, env, cls).map(item => item.key);
    expect([...keys].sort()).toEqual([HERO_KEY, HOURS_KEY, DAYS_KEY, SUN_KEY, RADAR_KEY, MOON_KEY, ...ALL].sort());
    expect(keys.slice(0, 3)).toEqual([HERO_KEY, HOURS_KEY, DAYS_KEY]);
  });

  test.each(CLASSES)('the bare house, on a %s, has no card for a reading it lacks', cls => {
    const {env} = envOf(bareHouse);
    const keys = dashboardDefaults(weatherFeature, env, cls).map(item => item.key);
    expect(keys).not.toContain('weather:figure:uv');
    expect(keys).toHaveLength(10);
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
    expect(weatherKinds.flatMap(kind => kind.keys(env, 'tablet'))).toEqual([
      HERO_KEY,
      HOURS_KEY,
      DAYS_KEY,
      SUN_KEY,
      ...ALL,
      MOON_KEY,
      RADAR_KEY,
    ]);
  });

  test('a house with no weather has no hero and no tile, and every house has the Sun and the Radar', () => {
    const {env} = envOf(emptyHouse);
    expect(heroKind.keys(env, 'tablet')).toEqual([]);
    expect(hoursKind.keys(env, 'tablet')).toEqual([]);
    expect(daysKind.keys(env, 'tablet')).toEqual([]);
    expect(figureKind.keys(env, 'tablet')).toEqual([]);
    expect(visibilityKind.keys(env, 'tablet')).toEqual([]);
    expect(moonKind.keys(env, 'tablet')).toEqual([MOON_KEY]);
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
      [HOURS_KEY, 'cards', ['w', 'row'], 'row'],
      [DAYS_KEY, 'cards', ['l', 'row'], 'l'],
      [SUN_KEY, 'cards', ['s', 'w', 'l'], 's'],
      ['weather:figure:', 'cards', ['s', 'w'], 's'],
      [MOON_KEY, 'cards', ['s', 'w'], 's'],
      ['weather:visibility', 'cards', ['s', 'w'], 's'],
      [RADAR_KEY, 'cards', ['w', 'l', 'row'], 'l'],
    ]);
    const {env} = envOf(fullHouse);
    expect(figureKind.name('weather:figure:wind', env)).toBe('Wind');
    expect(figureKind.name('weather:figure:other', env)).toBe('weather:figure:other');
    expect(figureKind.name('weather:figure:normal', env)).toBe('Averages');
    expect(figureKind.name('weather:figure:pop', env)).toBe('Precipitation');
    expect(heroKind.name(HERO_KEY, env)).toBe('Weather');
    expect(hoursKind.name(HOURS_KEY, env)).toBe('Conditions');
    expect(daysKind.name(DAYS_KEY, env)).toBe('Daily forecast');
    expect(moonKind.name(MOON_KEY, env)).toBe('Moon');
    expect(sunKind.name(SUN_KEY, env)).toBe('Sun');
    expect(radarKind.name(RADAR_KEY, env)).toBe('Radar');
  });

  test('each kind draws an `<hp-weather-item>` for its part', () => {
    const {env} = envOf(fullHouse);
    const ctx = {active: true} as never;
    const result = (kind: (typeof weatherKinds)[number], key: string) => kind.template(key, 's', env, ctx);
    for (const [kind, key] of [
      [heroKind, HERO_KEY],
      [hoursKind, HOURS_KEY],
      [daysKind, DAYS_KEY],
      [moonKind, MOON_KEY],
      [sunKind, SUN_KEY],
      [figureKind, 'weather:figure:wind'],
      [radarKind, RADAR_KEY],
    ] as const)
      expect(result(kind, key), key).toBeTruthy();
    expect(result(figureKind, 'weather:figure:nothing')).toBeTruthy();
  });
});
