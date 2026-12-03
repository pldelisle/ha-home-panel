// The Review's item kinds (spec 45, spec 40 "The item registry"): the cover, the electricity card, the costs, where it went, the day's rhythm, the weather and the rooms, each a kind the Review page's grid can hold.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) for each, contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); one element, `<hp-review-item>`, draws them, told which by `which`.
// A kind is known while the house has an electricity source (`reviewHubFor(store).sources()`), as the tab is; the costs while it has a price (cost statistics or `review.tariff`), where it went while it has a use;
// the day's rhythm and the rooms only while a month is on screen (Review 12); the heat pump while the settings name it, the car while the house has one or a charger (Review 13); the solar panels and the batteries while the energy dashboard has them (Review 14), and its water and gas likewise (Review 15); the summary written by AI while an AI Task can write it (Review 17).
// Must not: read the recorder, draw (the element does), or import the shell or another feature.
import {html} from 'lit';
import type {Size} from '../../core/layout.ts';
import type {FeatureEnv, ItemContext, ItemKind} from '../../ui/feature.ts';
import {
  CAR_KEY,
  COSTS_KEY,
  COVER_KEY,
  DEVICES_KEY,
  HEAT_PUMP_KEY,
  INDOOR_KEY,
  POWER_KEY,
  RHYTHM_KEY,
  SUMMARY_KEY,
  SOLAR_KEY,
  BATTERY_KEY,
  FIGURE_PREFIX,
  GAS_KEY,
  WATER_KEY,
  WEATHER_KEY,
} from './dashboard.ts';
import {reviewHubFor} from './hub.ts';
import './review-item.ts'; // defines <hp-review-item>
import type {ReviewPart} from './review-item.ts';

/**
 * Whether the house has anything to review: the energy dashboard's grid, or a meter or grid power of the panel's config that the house has (the config names a default meter every house is given). Until the first states arrive
 * the tab is shown, as Climate's is.
 */
export function hasReview({store}: Pick<FeatureEnv, 'store'>): boolean {
  if (!store.hass) return true;
  const sources = reviewHubFor(store).sources();
  if (sources.origin === 'energy-dashboard') return true;
  const {states} = store.hass;
  return sources.origin === 'panel-config' && sources.imports.some(source => source.stat in states);
}

/** Whether the month can have a cost: the energy dashboard prices the grid, or the settings hold a tariff. A house with neither has no Costs card (its cover says so once). */
export function hasCosts(env: Pick<FeatureEnv, 'store'>): boolean {
  if (!hasReview(env)) return false;
  const {store} = env;
  if (store.config.review.tariff) return true;
  return reviewHubFor(store)
    .sources()
    .imports.some(source => source.cost !== null);
}

/** Whether the house measures a use: a device of the energy dashboard, or a room's, the water heater's or the charger's power the house has. */
export function hasUses(env: Pick<FeatureEnv, 'store'>): boolean {
  if (!hasReview(env)) return false;
  const {store} = env;
  const {uses} = reviewHubFor(store).sources();
  const states = store.hass?.states;
  return uses.some(use => !states || use.stats.some(stat => stat in states));
}

/** Whether the house has a place to read the weather for: a station or a location for ECCC (or Open-Meteo), or an outdoor sensor. */
export function hasWeather(env: Pick<FeatureEnv, 'store'>): boolean {
  if (!hasReview(env)) return false;
  const {config, hass} = env.store;
  if (config.entities.outT || typeof config.climateStation === 'string') return true;
  const placed = hass?.config.latitude != null && hass.config.longitude != null;
  return placed && (config.climateStation !== false || config.review.openMeteo);
}

/** Whether the house has a room with a temperature the Review can read. */
export function hasIndoor(env: Pick<FeatureEnv, 'store'>): boolean {
  return hasReview(env) && env.store.config.rooms.some(room => !!room.temp);
}

/** Whether the settings name the heat pump's electricity (`review.heat_pump.energy`). */
export function hasHeatPump(env: Pick<FeatureEnv, 'store'>): boolean {
  return hasReview(env) && !!reviewHubFor(env.store).applianceSources().heatPump;
}

/** Whether the house has a car with an odometer, or a charger: the settings' kWh meter or the Wallbox's power. */
export function hasCar(env: Pick<FeatureEnv, 'store'>): boolean {
  return hasReview(env) && !!reviewHubFor(env.store).applianceSources().car;
}

/** Whether the energy dashboard has solar panels. */
export function hasSolar(env: Pick<FeatureEnv, 'store'>): boolean {
  return hasReview(env) && reviewHubFor(env.store).sources().solar.length > 0;
}

/** Whether the energy dashboard has a battery. */
export function hasBattery(env: Pick<FeatureEnv, 'store'>): boolean {
  return hasReview(env) && reviewHubFor(env.store).sources().batteries.length > 0;
}

/** Whether the energy dashboard has water. */
export function hasWaterMeter(env: Pick<FeatureEnv, 'store'>): boolean {
  return hasReview(env) && reviewHubFor(env.store).sources().water.length > 0;
}

/** Whether the energy dashboard has gas. */
export function hasGasMeter(env: Pick<FeatureEnv, 'store'>): boolean {
  return hasReview(env) && reviewHubFor(env.store).sources().gas.length > 0;
}

/** Whether the summary can be written: an AI Task (`review.summary.entity`, else the Ask sheet's). */
export function hasSummary(env: Pick<FeatureEnv, 'store'>): boolean {
  return hasReview(env) && reviewHubFor(env.store).summaryEntity() !== null;
}

/** A figure's place in `review.figures`, from its key; past any list's end for a key that is not one. */
export const figureIndex = (key: string): number => {
  const n = Number(key.slice(FIGURE_PREFIX.length));
  return key.startsWith(FIGURE_PREFIX) && Number.isInteger(n) && n >= 0 ? n : Number.MAX_SAFE_INTEGER;
};

/**
 * A card read hour by hour (the day's rhythm, the rooms) is a month's: a year's days say nothing of an hour, so the Year leaves it out (a saved layout keeps its place).
 */
const monthOnly =
  (shown: (env: FeatureEnv) => boolean) =>
  (env: FeatureEnv): boolean =>
    shown(env) && reviewHubFor(env.store).period(Date.now()).kind === 'month';

const single = (
  key: string,
  part: ReviewPart,
  spec: Pick<ItemKind, 'sizes' | 'default'>,
  name: (env: FeatureEnv) => string,
  shown: (env: FeatureEnv) => boolean = hasReview,
  // a card whose height is its content's (a list, not a strip that fills the cell), so a phone's short `w` never cuts it
  fit = false,
): ItemKind => ({
  prefix: key,
  group: 'cards',
  ...spec,
  keys: env => (shown(env) ? [key] : []),
  known: (_key, env) => shown(env),
  name: (_key, env) => name(env),
  template: (itemKey: string, size: Size, _env: FeatureEnv, ctx: ItemContext) =>
    html`<hp-review-item
      data-key=${itemKey}
      data-size=${size}
      ?data-fit=${fit}
      .which=${part}
      .active=${ctx.active}
    ></hp-review-item>`,
});

export const coverKind = single(COVER_KEY, 'cover', {sizes: ['w', 'l', 'row'], default: 'row'}, env =>
  env.store.t('review.title'),
);

export const summaryKind = single(
  SUMMARY_KEY,
  'summary',
  {sizes: ['w', 'l', 'row'], default: 'row'},
  env => env.store.t('review.summary.name'),
  hasSummary,
  true,
);

export const powerKind = single(POWER_KEY, 'power', {sizes: ['w', 'l', 'row'], default: 'l'}, env =>
  env.store.t('review.power.name'),
);

export const costsKind = single(
  COSTS_KEY,
  'costs',
  {sizes: ['w', 'l', 'row'], default: 'w'},
  env => env.store.t('review.costs.name'),
  hasCosts,
  true,
);

export const devicesKind = single(
  DEVICES_KEY,
  'devices',
  {sizes: ['w', 'l', 'row'], default: 'l'},
  env => env.store.t('review.devices.name'),
  hasUses,
  true,
);

export const rhythmKind = single(
  RHYTHM_KEY,
  'rhythm',
  {sizes: ['w', 'l', 'row'], default: 'w'},
  env => env.store.t('review.rhythm.name'),
  monthOnly(hasReview),
);

export const weatherKind = single(
  WEATHER_KEY,
  'weather',
  {sizes: ['w', 'l', 'row'], default: 'l'},
  env => env.store.t('review.weather.name'),
  hasWeather,
  true,
);

export const indoorKind = single(
  INDOOR_KEY,
  'indoor',
  {sizes: ['w', 'l', 'row'], default: 'l'},
  env => env.store.t('review.indoor.name'),
  monthOnly(hasIndoor),
  true,
);

export const heatPumpKind = single(
  HEAT_PUMP_KEY,
  'heatPump',
  {sizes: ['w', 'l', 'row'], default: 'w'},
  env => env.store.t('review.heatPump.name'),
  hasHeatPump,
  true,
);

export const carKind = single(
  CAR_KEY,
  'car',
  {sizes: ['w', 'l', 'row'], default: 'w'},
  env => env.store.t('review.car.name'),
  hasCar,
  true,
);

export const solarKind = single(
  SOLAR_KEY,
  'solar',
  {sizes: ['w', 'l', 'row'], default: 'w'},
  env => env.store.t('review.solar.name'),
  hasSolar,
  true,
);

export const batteryKind = single(
  BATTERY_KEY,
  'battery',
  {sizes: ['w', 'l', 'row'], default: 'w'},
  env => env.store.t('review.battery.name'),
  hasBattery,
  true,
);

export const waterKind = single(
  WATER_KEY,
  'water',
  {sizes: ['s', 'w', 'l'], default: 's'},
  env => env.store.t('review.water.name'),
  hasWaterMeter,
  true,
);

export const gasKind = single(
  GAS_KEY,
  'gas',
  {sizes: ['w', 'l', 'row'], default: 'w'},
  env => env.store.t('review.gas.name'),
  hasGasMeter,
  true,
);

/** The household's own figures (`review.figures`): one `s` card each, keyed by its place in the list. */
export const figureKind: ItemKind = {
  prefix: FIGURE_PREFIX,
  group: 'cards',
  sizes: ['s', 'w', 'l'],
  default: 's',
  keys: env => (hasReview(env) ? env.store.config.review.figures.map((_, i) => `${FIGURE_PREFIX}${i}`) : []),
  known: (key, env) => hasReview(env) && figureIndex(key) < env.store.config.review.figures.length,
  name: (key, env) => env.store.config.review.figures[figureIndex(key)]?.name ?? '',
  template: (itemKey: string, size: Size, _env: FeatureEnv, ctx: ItemContext) =>
    html`<hp-review-item
      data-key=${itemKey}
      data-size=${size}
      data-fit
      .which=${'figure'}
      .index=${figureIndex(itemKey)}
      .active=${ctx.active}
    ></hp-review-item>`,
};

/** Every kind the Review contributes, in the order the library and a layout meet them. */
export const reviewKinds: readonly ItemKind[] = [
  coverKind,
  summaryKind,
  powerKind,
  costsKind,
  devicesKind,
  rhythmKind,
  weatherKind,
  indoorKind,
  heatPumpKind,
  carKind,
  solarKind,
  batteryKind,
  waterKind,
  gasKind,
  figureKind,
];
