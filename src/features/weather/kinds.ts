// The Weather item kinds (spec 44, spec 40, "The item registry"): the hero, the Conditions card (the next hours), the daily list, the Sun card, a card for each reading, the Moon, the Visibility and the Radar card, each as a kind a page of the page grid can hold.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) for each, contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); one element, `<hp-weather-item>`, draws them all, told which by `which`
// and, for a reading, `sel`. A kind is known while the house has what it shows: a house that reads no weather has no hero, hours, days or reading's card, and the Sun, the Moon and the Radar are the house's place, which every house has. They are all Cards in the library.
// Must not: read an entity but through `inputs.ts`, draw (the element does), send a command, or import the shell or another feature.
import {html} from 'lit';
import type {Size} from '../../core/layout.ts';
import type {FeatureEnv, ItemContext, ItemKind} from '../../ui/feature.ts';
import './weather-item.ts'; // defines <hp-weather-item>
import {
  DAYS_KEY,
  FIGURE_PREFIX,
  FIGURES,
  HERO_KEY,
  HOURS_KEY,
  MOON_KEY,
  RADAR_KEY,
  SUN_KEY,
  VISIBILITY_KEY,
  figureKey,
  figureOf,
  hasFigure,
} from './dashboard.ts';
import {isLocated, weatherOf} from './inputs.ts';
import {hasWeather} from './model.ts';
import {tileDefinition} from './tiles.ts';
import type {ItemPart} from './weather-item.ts';

/** The item as the grid's child: the one element, told which part of Weather it is, the tile it is for and the size the grid gave it. */
const draw = (which: ItemPart, sel: string) =>
  function template(key: string, size: Size, _env: FeatureEnv, ctx: ItemContext) {
    return html`<hp-weather-item
      data-key=${key}
      data-size=${size}
      .which=${which}
      .sel=${sel}
      .size=${size}
      .active=${ctx.active}
    ></hp-weather-item>`;
  };

const inputsOf = ({store}: FeatureEnv) => weatherOf(store);
const located = ({store}: FeatureEnv): boolean => isLocated(store);

/** One of a kind: the key says it whole. */
const single = (
  key: string,
  part: ItemPart,
  spec: Pick<ItemKind, 'sizes' | 'default'>,
  known: (env: FeatureEnv) => boolean,
  name: (env: FeatureEnv) => string,
): ItemKind => ({
  prefix: key,
  group: 'cards',
  ...spec,
  keys: env => (known(env) ? [key] : []),
  known: (_key, env) => known(env),
  name: (_key, env) => name(env),
  template: draw(part, ''),
});

export const heroKind = single(
  HERO_KEY,
  'hero',
  {sizes: ['l', 'row'], default: 'row'},
  env => {
    const inputs = inputsOf(env);
    return inputs !== undefined && hasWeather(inputs);
  },
  env => env.store.t('weather.title'),
);

const weathered = (env: FeatureEnv): boolean => {
  const inputs = inputsOf(env);
  return inputs !== undefined && hasWeather(inputs);
};

export const hoursKind = single(HOURS_KEY, 'hours', {sizes: ['w', 'row'], default: 'row'}, weathered, env =>
  env.store.t('weather.hours.title'),
);

export const daysKind = single(DAYS_KEY, 'days', {sizes: ['l', 'row'], default: 'l'}, weathered, env =>
  env.store.t('weather.days.title'),
);

export const sunKind = single(SUN_KEY, 'sun', {sizes: ['s', 'w', 'l'], default: 's'}, located, env =>
  env.store.t('weather.detail.sun'),
);

export const moonKind = single(MOON_KEY, 'moon', {sizes: ['s', 'w'], default: 's'}, located, env =>
  env.store.t('weather.cards.moon'),
);

export const visibilityKind = single(
  VISIBILITY_KEY,
  'visibility',
  {sizes: ['s', 'w'], default: 's'},
  env => inputsOf(env)?.visibility != null,
  env => env.store.t('weather.cards.visibility'),
);

export const radarKind = single(RADAR_KEY, 'radar', {sizes: ['w', 'l', 'row'], default: 'l'}, located, env =>
  env.store.t('weather.detail.radar'),
);

const figureHas = (key: string, env: FeatureEnv): boolean => {
  const tile = figureOf(key);
  const inputs = inputsOf(env);
  return tile !== undefined && inputs !== undefined && hasFigure(inputs, tile);
};

/** `weather:figure:<tile>`: Wind, Humidity, Pressure, UV index, Air quality, Feels like, Averages and Precipitation, each a card of one reading that opens its history. */
export const figureKind: ItemKind = {
  prefix: FIGURE_PREFIX,
  group: 'cards',
  sizes: ['s', 'w'],
  default: 's',
  keys: env => FIGURES.map(figureKey).filter(key => figureHas(key, env)),
  known: (key, env) => figureHas(key, env),
  name: (key, env) => {
    const tile = figureOf(key);
    if (tile === 'normal') return env.store.t('weather.cards.averages');
    if (tile === 'pop') return env.store.t('weather.cards.precipitation');
    return tile ? env.store.t(tileDefinition(tile).labelKey) : key;
  },
  template: (key, size, env, ctx) => draw('figure', figureOf(key) ?? '')(key, size, env, ctx),
};

/** Every kind Weather contributes, in the order the library and a layout meet them. */
export const weatherKinds: readonly ItemKind[] = [
  heroKind,
  hoursKind,
  daysKind,
  sunKind,
  figureKind,
  moonKind,
  visibilityKind,
  radarKind,
];
