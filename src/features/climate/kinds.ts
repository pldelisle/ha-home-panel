// The Climate item kinds (spec 44, spec 40, "The item registry"): the whole house, a thermostat tile for each room, the heat pump, the card that sets every room, the four figures and the history, each as a kind a page of the page grid can hold.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) for each, contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); one element, `<hp-climate-item>`, draws them all, told which by `which` and, for a room or a figure, `sel`.
// The rooms' list (`climate:rooms`) is the person's other view of the thermostats, never in the library. A kind is known while the house has what it shows: a house with no thermostat has none of them, one with no heat pump no heat pump tile. The first heat pump's key says it whole, as it did when a house had one; each other's names its entity. The thermostats are the library's Devices, by the room they sit in; the rest are Cards.
// Must not: read an entity but through `inputs.ts` (`climateOf`), draw (the element does), send a command, or import the shell or another feature.
import {html} from 'lit';
import type {Size} from '../../core/layout.ts';
import {areaOf, registriesOf} from '../../core/registry.ts';
import {RANGES} from '../../ui/ranges.ts';
import type {FeatureEnv, ItemContext, ItemKind} from '../../ui/feature.ts';
import './climate-item.ts'; // defines <hp-climate-item>
import './climate-rooms.ts'; // defines <hp-climate-rooms>
import {
  ALL_KEY,
  ROOM_CHART_PREFIX,
  areaOfChartKey,
  FIGURE_PREFIX,
  FIGURES,
  HISTORY_KEY,
  HOUSE_KEY,
  HP_KEY,
  HP_PREFIX,
  ROOMS_KEY,
  THERMOSTAT_PREFIX,
  figureKey,
  figureOf,
  heatPumpKey,
  pumpOfKey,
  roomChartKey,
  roomOfKey,
  thermostatKey,
  type FigureId,
} from './dashboard.ts';
import {climateOf} from './inputs.ts';
import {climateItems} from './items.ts';
import {climateKeysIn, climateRoomAreas} from './room-items.ts';
import type {ItemPart} from './climate-item.ts';

/** The item as the grid's child: the one element, told which part of Climate it is and the room or figure it is for. */
const draw = (which: ItemPart, sel: string, fit = false) =>
  function template(key: string, size: Size, _env: FeatureEnv, ctx: ItemContext) {
    return html`<hp-climate-item
      data-key=${key}
      data-size=${size}
      ?data-fit=${fit}
      .which=${which}
      .sel=${sel}
      .active=${ctx.active}
      .pictures=${ctx.pictures}
    ></hp-climate-item>`;
  };

const hasRooms = (env: FeatureEnv): boolean => (climateOf(env.store)?.rooms.length ?? 0) > 0;
const hasHeatPump = (env: FeatureEnv): boolean => (climateOf(env.store)?.heatPumps.length ?? 0) > 0;

// the words an item is called by, from the model's own: a room's name, the house's, the heat pump's
const nameOfItem = (id: string, env: FeatureEnv): string | undefined => {
  const inputs = climateOf(env.store);
  if (!inputs) return undefined;
  const {t, fmt, names, language} = env.store;
  return climateItems(inputs, {t, fmt, names, language}).find(item => item.id === id)?.name;
};

/** One of a kind: the key says it whole. */
const single = (
  key: string,
  part: ItemPart,
  spec: Pick<ItemKind, 'sizes' | 'default'>,
  known: (env: FeatureEnv) => boolean,
  name: (env: FeatureEnv) => string,
  fit = false,
): ItemKind => ({
  prefix: key,
  group: 'cards',
  ...spec,
  keys: env => (known(env) ? [key] : []),
  known: (_key, env) => known(env),
  name: (_key, env) => name(env),
  template: draw(part, '', fit),
});

export const houseKind = single(HOUSE_KEY, 'house', {sizes: ['w', 'l', 'row'], default: 'l'}, hasRooms, env =>
  env.store.t('climate.wholeHouse'),
);

/** The tile of the heat pump a key names: `climate:hp` (the first) or `climate:hp:<entity>` (each other). */
const pumpKind = (prefix: string): ItemKind => {
  const keys = (env: FeatureEnv) =>
    (climateOf(env.store)?.heatPumps ?? [])
      .map(pump => heatPumpKey(pump.key))
      .filter(key => (prefix === HP_KEY ? key === prefix : key.startsWith(prefix)));
  return {
    prefix,
    group: 'cards',
    sizes: ['s', 'w'],
    default: 'w',
    keys,
    known: (key, env) => keys(env).includes(key),
    name: (key, env) => nameOfItem(pumpOfKey(key), env) ?? env.store.t('climate.heatPump'),
    template: (key, size, env, ctx) => draw('hp', pumpOfKey(key))(key, size, env, ctx),
  };
};
export const heatPumpKind = pumpKind(HP_KEY);
export const otherHeatPumpKind = pumpKind(HP_PREFIX);

export const allKind = single(
  ALL_KEY,
  'all',
  {sizes: ['w', 'l', 'row'], default: 'w'},
  hasRooms,
  env => env.store.t('climate.setEveryRoom'),
  true,
);

export const historyKind = single(
  HISTORY_KEY,
  'history',
  {sizes: ['w', 'l', 'row'], default: 'row'},
  env => hasRooms(env) || hasHeatPump(env),
  env => env.store.t('climate.history'),
);

const figureName = (id: FigureId, env: FeatureEnv): string => {
  const {t} = env.store;
  switch (id) {
    case 'warmest':
      return t('climate.warmest');
    case 'coolest':
      return t('climate.coolest');
    case 'heating':
      return t('climate.heatingNow');
    case 'span':
      return t('climate.heatingSpan', {span: t(RANGES.day.shortKey)});
  }
};

/** `climate:figure:<id>`: Warmest, Coolest, Heating now and Heating over the range, each a small tile of the house's figure that opens the history. */
export const figureKind: ItemKind = {
  prefix: FIGURE_PREFIX,
  group: 'cards',
  sizes: ['s', 'w'],
  default: 's',
  keys: env => (hasRooms(env) ? FIGURES.map(figureKey) : []),
  known: (key, env) => figureOf(key) !== undefined && hasRooms(env),
  name: (key, env) => {
    const id = figureOf(key);
    return id ? figureName(id, env) : key;
  },
  template: (key, size, env, ctx) => draw('figure', figureOf(key) ?? '')(key, size, env, ctx),
};

/** `thermostat:<room key>`: one room's thermostat as the device tile that is its setpoint, which a tap opens the sheet of. */
export const thermostatKind: ItemKind = {
  prefix: THERMOSTAT_PREFIX,
  group: 'devices',
  sizes: ['s', 'w'],
  default: 's',
  keys: env => (climateOf(env.store)?.rooms ?? []).map(room => thermostatKey(room.key)),
  known: (key, env) => climateOf(env.store)?.rooms.some(room => room.key === roomOfKey(key)) ?? false,
  name: (key, env) => nameOfItem(roomOfKey(key), env) ?? roomOfKey(key),
  area: (key, env) => {
    const {hass} = env.store;
    const room = climateOf(env.store)?.rooms.find(candidate => candidate.key === roomOfKey(key));
    return hass && room ? areaOf(room.climate, registriesOf(hass)) || null : null;
  },
  template: (key, size, env, ctx) => draw('room', roomOfKey(key))(key, size, env, ctx),
};

/**
 * `climate:room-chart:<area_id>`: the room's temperature as a chart card (`w`): its figure now and its curve over the last day, the heating under it, which a tap opens the history of (the room's thermostat). Known while a thermostat sits
 * in the area; it is the last item of a room's dashboard (spec 44, "A room").
 */
export const roomChartKind: ItemKind = {
  prefix: ROOM_CHART_PREFIX,
  group: 'cards',
  sizes: ['w', 'l', 'row'],
  default: 'w',
  keys: ({store}) => (store.hass ? climateRoomAreas(store.config, registriesOf(store.hass)).map(roomChartKey) : []),
  known: (key, {store}) => {
    const inputs = climateOf(store);
    return !!store.hass && !!inputs && climateKeysIn(inputs, areaOfChartKey(key), registriesOf(store.hass)).length > 0;
  },
  name: (key, {store}) => store.t('climate.roomChart.name', {name: store.names.name(areaOfChartKey(key))}),
  area: key => areaOfChartKey(key),
  template: (key, size, env, ctx) => draw('roomchart', areaOfChartKey(key))(key, size, env, ctx),
};

/**
 * `climate:rooms`: the rooms as one list, a row for each thermostat, which the page draws in place of the thermostat tiles while the person chose the list (`dashboard.list`, core/page-view.ts). It is no item an admin adds or arranges:
 * the library never offers it (no `keys`), and edit mode arranges the tiles it stands for.
 */
export const roomsKind: ItemKind = {
  prefix: ROOMS_KEY,
  group: 'cards',
  sizes: ['row'],
  default: 'row',
  keys: () => [],
  known: (_key, env) => hasRooms(env),
  name: (_key, env) => env.store.t('climate.rooms.name'),
  template: (key, size, _env, ctx) =>
    html`<hp-climate-rooms data-key=${key} data-size=${size} .active=${ctx.active}></hp-climate-rooms>`,
};

/** Every kind Climate contributes, in the order the library and a layout meet them. */
export const climateKinds: readonly ItemKind[] = [
  houseKind,
  thermostatKind,
  heatPumpKind,
  otherHeatPumpKind,
  allKind,
  figureKind,
  historyKind,
  roomChartKind,
  roomsKind,
];
