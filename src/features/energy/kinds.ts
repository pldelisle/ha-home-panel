// The Energy item kinds (spec 44, spec 40, "The item registry"): the "Right now" hero, Hilo's tile, the Today tile of the energy rings (spec 38), today's chart card, the card that draws where the power goes, a figure tile for each load, Always on and Bill estimate, each as a kind a page of the page grid can hold.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) for each, contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); one element, `<hp-energy-item>`, draws them all, told which by `which` and, for a load, `sel`.
// A kind is known while the house has what it shows: a house with no meter and no load has none of them, one with no Hilo no Grid tile, one that measures neither heating, a water heater nor a car no Today tile, one with no charger no EV tile, one with no meter no Always on, one with no projected bill no Bill estimate. They are all Cards: a load is not a device of a room.
// Must not: read an entity but through `inputs.ts` (`energyOf`), draw (the element does), send a command, or import the shell or another feature.
import {html} from 'lit';
import type {Size} from '../../core/layout.ts';
import type {FeatureEnv, ItemContext, ItemKind} from '../../ui/feature.ts';
import './energy-item.ts'; // defines <hp-energy-item>
import {
  ALWAYS_KEY,
  BILL_KEY,
  FLOW_KEY,
  GRID_KEY,
  LOADS,
  LOAD_PREFIX,
  NOW_KEY,
  RINGS_KEY,
  TODAY_KEY,
  hasBill,
  hasLoad,
  hasPower,
  hasRings,
  loadKey,
  loadOf,
} from './dashboard.ts';
import {energyOf} from './inputs.ts';
import {loadName} from './loads.ts';
import type {ItemPart} from './energy-item.ts';

/** The item as the grid's child: the one element, told which part of Energy it is and the load it is for. */
const draw = (which: ItemPart, sel: string) =>
  function template(key: string, size: Size, _env: FeatureEnv, ctx: ItemContext) {
    return html`<hp-energy-item
      data-key=${key}
      data-size=${size}
      .which=${which}
      .sel=${sel}
      .active=${ctx.active}
    ></hp-energy-item>`;
  };

const hasEnergy = (env: FeatureEnv): boolean => {
  const inputs = energyOf(env.store);
  return inputs !== null && hasPower(inputs);
};
const hasMeter = (env: FeatureEnv): boolean => energyOf(env.store)?.metered === true;
const hasHqBill = (env: FeatureEnv): boolean => {
  const inputs = energyOf(env.store);
  return inputs !== null && hasBill(inputs);
};
const hasHilo = (env: FeatureEnv): boolean => energyOf(env.store)?.hiloPresent === true;
const hasTheRings = (env: FeatureEnv): boolean => {
  const inputs = energyOf(env.store);
  return inputs !== null && hasRings(inputs);
};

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

export const nowKind = single(NOW_KEY, 'now', {sizes: ['w', 'l', 'row'], default: 'l'}, hasEnergy, env =>
  env.store.t('energy.rightNow'),
);

export const gridKind = single(GRID_KEY, 'grid', {sizes: ['s', 'w'], default: 'w'}, hasHilo, env =>
  env.store.t('energy.flow.grid'),
);

/** The Today tile: the energy rings, for a house that measures heating, its water heater or its car (spec 38). */
export const ringsKind = single(RINGS_KEY, 'rings', {sizes: ['s', 'w'], default: 'w'}, hasTheRings, env =>
  env.store.t('energy.rings.title'),
);

export const todayKind = single(TODAY_KEY, 'today', {sizes: ['w', 'l', 'row'], default: 'l'}, hasEnergy, env =>
  env.store.t('energy.used'),
);

export const flowKind = single(FLOW_KEY, 'flow', {sizes: ['w', 'l', 'row'], default: 'l'}, hasEnergy, env =>
  env.store.t('energy.sankey.title'),
);

/** The house's lowest overnight draw and its cost over a year, for a house with a meter. */
export const alwaysOnKind = single(ALWAYS_KEY, 'alwaysOn', {sizes: ['s', 'w'], default: 's'}, hasMeter, env =>
  env.store.t('energy.alwaysOn.name'),
);

/** The period's bill as Hydro-Québec's integration projects it, for a house whose integration does. */
export const billKind = single(BILL_KEY, 'bill', {sizes: ['s', 'w'], default: 's'}, hasHqBill, env =>
  env.store.t('energy.bill.name'),
);

/** `energy:load:<id>`: the water heater, the charger, the room heating and the rest of the home, each a small tile of its power now that opens its history. */
export const loadKind: ItemKind = {
  prefix: LOAD_PREFIX,
  group: 'cards',
  sizes: ['s', 'w'],
  default: 's',
  keys: env => {
    const inputs = energyOf(env.store);
    return inputs ? LOADS.filter(id => hasLoad(inputs, id)).map(loadKey) : [];
  },
  known: (key, env) => {
    const id = loadOf(key);
    const inputs = energyOf(env.store);
    return id !== undefined && inputs !== null && hasLoad(inputs, id);
  },
  name: (key, env) => {
    const id = loadOf(key);
    return id ? loadName(id, env.store.t) : key;
  },
  template: (key, size, env, ctx) => draw('load', loadOf(key) ?? '')(key, size, env, ctx),
};

/** Every kind Energy contributes, in the order the library and a layout meet them. */
export const energyKinds: readonly ItemKind[] = [
  nowKind,
  gridKind,
  ringsKind,
  todayKind,
  flowKind,
  loadKind,
  alwaysOnKind,
  billKind,
];
