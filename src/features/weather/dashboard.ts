// weatherBar, weatherLayout and the item keys: what Weather is as a dashboard (spec 44, ADR 0047): the header bar's properties and the default items of the page, from the house's inputs.
// Pattern: pure functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), the shape Climate set (`<subject>Bar(inputs, deps): HeaderBarView`, `<subject>Layout(inputs): LayoutItem[]`): inputs in, the bar's chips and the
// ordered keys of the page out, every word through `deps.t`, so the page is a table test in Node. The page is the weather hero (`row`: the sky, the figure, the next hours and the days), the Sun card (`w`), a figure tile for each reading the house has
// (`s`: Wind, Humidity, Pressure, UV, Air quality, Feels like, Normal and Chance of rain or snow), the Radar card (`l`) before them. A house that reads no weather has neither the hero nor a tile; the Sun and the Radar need only the house's place.
// Must not: import Lit or the DOM, read an entity (`readWeather` does), read the clock, word a string but through `deps.t`, or know the shell: a feature never imports it (ADR 0017).
import type {Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {Item, Size} from '../../core/layout.ts';
import type {WeatherInputs} from '../../providers/weather-source.ts';
import type {Chip} from '../../ui/card-parts.ts';
import type {Tone} from '../../ui/device-tile-view.ts';
import type {HeaderBarView} from '../../ui/feature.ts';
import type {IconName} from '../../ui/icons.ts';
import {aqhiRisk, hasWeather, uvWord, weatherBarModel} from './model.ts';
import type {TileKey} from './tiles.ts';

/** The keys of the items that are one of a kind: the hero, the Sun card and the Radar card. */
export const HERO_KEY = 'weather:hero';
export const SUN_KEY = 'weather:sun';
export const RADAR_KEY = 'weather:radar';

/** The figure tiles, in the order the page draws them: each is the key `weather:figure:<tile>` and the detail's tile of the same key. */
export const FIGURES: readonly TileKey[] = ['wind', 'hum', 'pres', 'uv', 'aqhi', 'feels', 'normal', 'pop'];
export const FIGURE_PREFIX = 'weather:figure:';

/** The key of a figure tile, and the tile a key names (undefined for a key that names none). */
export const figureKey = (key: TileKey): string => `${FIGURE_PREFIX}${key}`;
export const figureOf = (key: string): TileKey | undefined => FIGURES.find(tile => figureKey(tile) === key);

/** What the bar's chips are worded with. */
export interface WeatherBarDeps {
  t: Translate;
  fmt: Formatters;
}

/**
 * The bar of the page: the Weather badge and name, the chips "Mainly sunny" (left out when the house reads no condition) and "No alerts" or "2 alerts" (left out when it reads no weather at all), and, on a tablet, the line
 * the old pane said under its title about the observation and the pressure ("observed 1:30 pm at Springfield · pressure rising"). The page has no range of its own: the history is in the sheets. The bar's chips are the weather,
 * so the shell's weather chip is left out of its end (`covers`).
 */
export function weatherBar(inputs: WeatherInputs, {t, fmt}: WeatherBarDeps): HeaderBarView {
  const {condition, alerts, line} = weatherBarModel(inputs, {t, fmt});
  const chips: Chip[] = [
    ...(condition === null ? [] : [{icon: 'wx' as const, text: condition}]),
    ...(hasWeather(inputs)
      ? [
          alerts > 0
            ? {icon: 'warn' as const, text: t('weather.chip.alerts', {n: alerts})}
            : {icon: 'check' as const, text: t('weather.chip.noAlerts')},
        ]
      : []),
  ];
  return {
    icon: 'wx',
    color: 'var(--m-blue)',
    heading: t('weather.title'),
    ...(line ? {sub: line} : {}),
    chips,
    covers: ['weather'],
  };
}

/** Whether the house has the reading a figure tile shows: a house that has none has no tile for it (the pane drew dashes for it). Feels like falls back to the air's temperature, as its tile does. */
export function hasFigure(
  {wind, humidity, pressure, uv, aqhi, feelsLike, temperature, normals, today}: WeatherInputs,
  tile: TileKey,
): boolean {
  switch (tile) {
    case 'wind':
      return wind.speed !== null;
    case 'hum':
      return humidity !== null;
    case 'pres':
      return pressure.kpa !== null;
    case 'uv':
      return uv !== null;
    case 'aqhi':
      return aqhi !== null;
    case 'feels':
      return feelsLike !== null || temperature !== null;
    case 'normal':
      return normals.hi !== null;
    case 'pop':
      return today.pop !== null;
  }
}

/** What a figure tile wears: its icon, and a tone that says the risk where the tile has bands (UV, air quality: green, amber, red) and is calm everywhere else. */
export function figureLook(tile: TileKey, {uv, aqhi}: WeatherInputs): {icon: IconName; tone: Tone; attention: boolean} {
  const calm = (icon: IconName, tone: Tone = 'neutral') => ({icon, tone, attention: false});
  // green while it is low, amber while it is moderate, red from high up
  const risky = (icon: IconName, low: boolean, moderate: boolean) => {
    const tone: Tone = low ? 'ok' : moderate ? 'warn' : 'bad';
    return {icon, tone, attention: tone === 'bad'};
  };
  switch (tile) {
    case 'wind':
      return calm('wind', 'cool');
    case 'hum':
      return calm('hum', 'cool');
    case 'pres':
      return calm('wx');
    case 'uv': {
      const word = uv === null ? null : uvWord(uv);
      return uv === null ? calm('sun') : risky('sun', word === 'weather.uv.low', word === 'weather.uv.moderate');
    }
    case 'aqhi': {
      const risk = aqhi === null ? null : aqhiRisk(aqhi);
      return aqhi === null ? calm('aq') : risky('aq', risk === 'low', risk === 'moderate');
    }
    case 'feels':
      return calm('therm');
    case 'normal':
      return calm('cal');
    case 'pop':
      return calm('drop', 'cool');
  }
}

const item = (key: string, size: Size): Item => ({key, size});

/**
 * The items of the page with nothing saved, the same for a phone, a tablet and a wide screen (a `w` and an `l` are the phone's full width): the hero (`row`) when the house reads a weather, the Sun card (`w`) and the Radar card (`l`)
 * when the house has a place (`located`: every house does, the sun and the map are the place's), then a figure tile (`s`) for each reading the house has. A house with no weather has the Sun and the Radar alone.
 * The Radar comes before the tiles: the grid flows by row and never `dense`, so an `l` after a run of tiles would leave holes beside it wherever the count of tiles does not end a row, and before them the tiles fill the
 * column beside it (two on a tablet's four columns, four on a wide screen's six) and then whole rows, whatever their count.
 */
export function weatherLayout(inputs: WeatherInputs, {located}: {located: boolean}): Item[] {
  const weather = hasWeather(inputs);
  return [
    ...(weather ? [item(HERO_KEY, 'row')] : []),
    ...(located ? [item(SUN_KEY, 'w'), item(RADAR_KEY, 'l')] : []),
    ...FIGURES.filter(tile => hasFigure(inputs, tile)).map(tile => item(figureKey(tile), 's')),
  ];
}
