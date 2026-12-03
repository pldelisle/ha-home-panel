// weatherBar, weatherLayout and the item keys: what Weather is as a dashboard (spec 44, ADR 0047): the header bar's properties and the default items of the page, from the house's inputs.
// Pattern: pure functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), the shape Climate set (`<subject>Bar(inputs, deps): HeaderBarView`, `<subject>Layout(inputs): LayoutItem[]`): inputs in, the bar's chips and the
// ordered keys of the page out, every word through `deps.t`, so the page is a table test in Node. The page reads forecast-first, top to bottom: the hero (`row`: the figure, the condition, the day's high and low), the Conditions card (`row`: the next hours as
// columns), the daily list (`l`) beside a block of four small cards (UV index, Feels like, Averages, the Sun's next event), the Radar (`l`) beside Wind and Air quality (`w`), then the small readings (Precipitation, Moon, Visibility, Humidity, Pressure), each only
// when the house has what it shows. The grid flows by row and never `dense`, so each run is packed to leave no hole: a run that does not fill its last row has its first cards widened (`pack`). On a phone every card has the width of the screen, in the same order.
// Must not: import Lit or the DOM, read an entity (`readWeather` does), read the clock, word a string but through `deps.t`, or know the shell: a feature never imports it (ADR 0017).
import type {Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {columnsFor, type Item, type LayoutClass, type Size} from '../../core/layout.ts';
import type {WeatherInputs} from '../../providers/weather-source.ts';
import type {Chip} from '../../ui/card-parts.ts';
import type {Tone} from '../../ui/device-tile-view.ts';
import type {HeaderBarView} from '../../ui/feature.ts';
import type {IconName} from '../../ui/icons.ts';
import {aqhiRisk, hasWeather, uvWord, weatherBarModel} from './model.ts';
import type {TileKey} from './tiles.ts';

/** The keys of the items that are one of a kind: the hero, the Conditions card (the hours), the daily list, the Sun card, the Radar card, the Moon and the Visibility. */
export const HERO_KEY = 'weather:hero';
export const HOURS_KEY = 'weather:hours';
export const DAYS_KEY = 'weather:days';
export const SUN_KEY = 'weather:sun';
export const RADAR_KEY = 'weather:radar';
export const MOON_KEY = 'weather:moon';
export const VISIBILITY_KEY = 'weather:visibility';

/** The readings' cards (a figure key each), in the order the library lists them: each is the key `weather:figure:<tile>` and the detail's tile of the same key. */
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
 * A run of cards as the grid flows them: every card a `s` (one cell), the `wide` ones a `w` (two), and the first of the others widened to a `w` for as many cells as the run's last row lacks, so that the run ends on a full row (`cells` is the
 * number of cells the run is to fill, when it is not whole rows of `columns`: the block beside a tall card fills its two rows). A run with more cells to fill than cards widens each of its cards once.
 */
function pack(keys: readonly string[], columns: number, wide: readonly string[] = [], cells?: number): Item[] {
  const used = 2 * wide.length + keys.length;
  const total = cells ?? Math.ceil(used / columns) * columns;
  let spare = Math.max(0, total - used);
  return [
    ...wide.map(key => item(key, 'w')),
    ...keys.map(key => {
      if (spare === 0) return item(key, 's');
      spare--;
      return item(key, 'w');
    }),
  ];
}

/**
 * The items of the page with nothing saved, for a layout class (`LayoutClass`): the hero (`row`) and the Conditions card (`row`) when the house reads a weather; then the daily list (`l`, ten days when the forecast has them) with the block of four small cards
 * beside it (UV index, Feels like, Averages, the Sun's next event: two across, two down); then the Radar (`l`, when the house has a place) with Wind and Air quality (`w`) beside it on a tablet; on a wide screen the Radar comes before the block, so that the
 * three fill the row of the list's height, and Wind and Air quality start the run below; then the readings that remain (Precipitation, the Moon, Visibility, Humidity, Pressure), packed to whole rows. A house that reads no weather has the Sun (`w`) and the Radar (`l`) alone. A phone has one column: every card is a
 * `w` (the screen's width), the hours and the days a `row`, the Radar an `l`.
 */
export function weatherLayout(
  inputs: WeatherInputs,
  {located, cls = 'tablet'}: {located: boolean; cls?: LayoutClass},
): Item[] {
  const weather = hasWeather(inputs);
  const has = (tile: TileKey) => hasFigure(inputs, tile);
  const fig = (tile: TileKey) => figureKey(tile);
  const moon = located ? [MOON_KEY] : [];
  const visibility = inputs.visibility !== null ? [VISIBILITY_KEY] : [];
  if (!weather) return located ? [item(SUN_KEY, 'w'), item(RADAR_KEY, 'l')] : [];
  const sun = located ? [SUN_KEY] : [];
  const readings = (tiles: readonly TileKey[]) => tiles.filter(has).map(fig);
  if (cls === 'phone') {
    const keys = [...sun, ...readings(['uv', 'feels', 'normal'])];
    return [
      item(HERO_KEY, 'row'),
      item(HOURS_KEY, 'row'),
      item(DAYS_KEY, 'row'),
      ...keys.map(key => item(key, 'w')),
      ...(located ? [item(RADAR_KEY, 'l')] : []),
      ...[...readings(['aqhi', 'wind', 'pop']), ...moon, ...visibility, ...readings(['hum', 'pres'])].map(key =>
        item(key, 'w'),
      ),
    ];
  }
  const columns = columnsFor(cls);
  const block = pack([...readings(['uv', 'feels', 'normal']), ...sun], 2, [], 4);
  const partner = located && cls === 'tablet' ? readings(['wind', 'aqhi']) : [];
  const rest = [
    ...(cls === 'tablet' && located ? [] : readings(['wind', 'aqhi'])),
    ...readings(['pop']),
    ...moon,
    ...visibility,
    ...readings(['hum', 'pres']),
  ];
  const wide = rest.filter(key => key === fig('wind') || key === fig('aqhi'));
  return [
    item(HERO_KEY, 'row'),
    item(HOURS_KEY, 'row'),
    item(DAYS_KEY, 'l'),
    // a wide screen has room for the Radar across the list's row, beside the block; the grid never goes back to a hole behind it
    ...(located && cls === 'wide' ? [item(RADAR_KEY, 'l')] : []),
    ...block,
    ...(located && cls === 'tablet' ? [item(RADAR_KEY, 'l')] : []),
    ...partner.map(key => item(key, 'w')),
    ...pack(
      rest.filter(key => !wide.includes(key)),
      columns,
      wide,
    ),
  ];
}
