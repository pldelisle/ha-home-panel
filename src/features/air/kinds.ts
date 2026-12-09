// The Air item kinds (spec 44, spec 40, "The item registry"): a purifier's room card, each of its seven readings, the outside air and the four pollen reports, each as a kind a page of the page grid can hold.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) for each, contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); one element, `<hp-air-item>`, draws them all, told which by `which`
// and `sel`. A kind is known while the house has what it shows: a house with no purifier has no room card and no reading, one with no station no outside card and no pollen, a purifier that lacks a sensor has no tile for it.
// The room cards are the library's Devices, by the room they sit in; the readings are Sensors, listed under their room; the outside card and the pollen are Cards.
// Must not: read an entity but through `inputs.ts` (`airOf`), draw (the element does), send a command, or import the shell or another feature.
import {html} from 'lit';
import type {Size} from '../../core/layout.ts';
import {POLLEN_KINDS} from '../../providers/mila.ts';
import type {FeatureEnv, ItemContext, ItemKind} from '../../ui/feature.ts';
import './air-item.ts'; // defines <hp-air-item>
import type {ItemPart} from './air-item.ts';
import {
  METRIC_PREFIX,
  OUTSIDE_KEY,
  POLLEN_PREFIX,
  ROOM_PREFIX,
  fanOfKey,
  hasMetric,
  hasOutside,
  hasPollen,
  metricKey,
  metricOfKey,
  pollenKey,
  pollenOfKey,
  roomKey,
} from './dashboard.ts';
import {METRICS, type Metric} from './history.ts';
import {airOf} from './inputs.ts';

/** The metrics in the order a purifier lists them: the four Mila rates, then the three it measures. */
const METRIC_ORDER: readonly Metric[] = ['pm2_5', 'co2', 'voc', 'co', 'pm1', 'pm10', 'humidity'];

/** The item as the grid's child: the one element, told which part of Air it is and which room, reading or report it is for. */
const draw = (which: ItemPart, sel: string) =>
  function template(key: string, size: Size, _env: FeatureEnv, ctx: ItemContext) {
    return html`<hp-air-item
      data-key=${key}
      data-size=${size}
      .which=${which}
      .sel=${sel}
      .active=${ctx.active}
    ></hp-air-item>`;
  };

const roomOf = (fanId: string, env: FeatureEnv) => airOf(env.store)?.rooms.find(room => room.fanId === fanId);

/** `air:room:<fan>`: one purifier's card: its level, its picture and, when the card is big enough, its mode and its fan; a tap opens the room's history and controls. Small (`s`, #1112) is the square tile: the room and its level, the controls in its sheet. */
export const roomKind: ItemKind = {
  prefix: ROOM_PREFIX,
  group: 'devices',
  sizes: ['s', 'w', 'l'],
  default: 'l',
  keys: env => (airOf(env.store)?.rooms ?? []).map(room => roomKey(room.fanId)),
  known: (key, env) => roomOf(fanOfKey(key), env) !== undefined,
  name: (key, env) => roomOf(fanOfKey(key), env)?.name ?? fanOfKey(key),
  area: (key, env) => roomOf(fanOfKey(key), env)?.areaId ?? null,
  template: (key, size, env, ctx) => draw('room', fanOfKey(key))(key, size, env, ctx),
};

/** `air:metric:<fan>:<reading>`: one of a purifier's seven readings as a small tile that opens its history. */
export const metricKind: ItemKind = {
  prefix: METRIC_PREFIX,
  group: 'sensors',
  sizes: ['s', 'w'],
  default: 's',
  keys: env =>
    (airOf(env.store)?.rooms ?? []).flatMap(room =>
      METRIC_ORDER.filter(metric => hasMetric(room, metric)).map(metric => metricKey(room.fanId, metric)),
    ),
  known: (key, env) => {
    const named = metricOfKey(key);
    const room = named && roomOf(named.fanId, env);
    return !!named && !!room && hasMetric(room, named.metric);
  },
  name: (key, env) => {
    const named = metricOfKey(key);
    if (!named) return key;
    const {t} = env.store;
    const label = t(METRICS[named.metric].label);
    const room = roomOf(named.fanId, env);
    return room ? t('air.metricItem', {room: room.name, metric: label}) : label;
  },
  area: (key, env) => {
    const named = metricOfKey(key);
    return (named && roomOf(named.fanId, env)?.areaId) || null;
  },
  template: (key, size, env, ctx) => {
    const named = metricOfKey(key);
    return draw('metric', named ? `${named.fanId}:${named.metric}` : '')(key, size, env, ctx);
  },
};

const hasOutsideAir = (env: FeatureEnv): boolean => {
  const inputs = airOf(env.store);
  return inputs !== null && hasOutside(inputs);
};

/** `air:outside`: the outside air's card, the station's index and its day's curve (the AQHI when there is no station); a tap opens the charts and the station's words. */
export const outsideKind: ItemKind = {
  prefix: OUTSIDE_KEY,
  group: 'cards',
  sizes: ['w', 'l', 'row'],
  default: 'w',
  keys: env => (hasOutsideAir(env) ? [OUTSIDE_KEY] : []),
  known: (_key, env) => hasOutsideAir(env),
  name: (_key, env) => env.store.t('air.outside'),
  template: draw('outside', ''),
};

const POLLEN_LABELS = {
  trees: 'air.pollen.trees',
  grass: 'air.pollen.grass',
  weeds: 'air.pollen.weeds',
  mold: 'air.pollen.mold',
} as const;

const hasPollenReports = (env: FeatureEnv): boolean => {
  const inputs = airOf(env.store);
  return inputs !== null && hasPollen(inputs);
};

/** `air:pollen:<kind>`: one of the station's four pollen reports as a small tile; a tap opens the outside air's sheet. */
export const pollenKind: ItemKind = {
  prefix: POLLEN_PREFIX,
  group: 'cards',
  sizes: ['s', 'w'],
  default: 's',
  keys: env => (hasPollenReports(env) ? POLLEN_KINDS.map(pollenKey) : []),
  known: (key, env) => pollenOfKey(key) !== undefined && hasPollenReports(env),
  name: (key, env) => {
    const kind = pollenOfKey(key);
    return kind ? env.store.t(POLLEN_LABELS[kind]) : key;
  },
  template: (key, size, env, ctx) => draw('pollen', pollenOfKey(key) ?? '')(key, size, env, ctx),
};

/** Every kind Air contributes, in the order the library and a layout meet them. */
export const airKinds: readonly ItemKind[] = [roomKind, metricKind, outsideKind, pollenKind];
