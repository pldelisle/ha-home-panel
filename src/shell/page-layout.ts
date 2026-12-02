// pageLayout: what an arrangeable page shows, from its default items, what was saved for it under its key and the item registry: Home's and every dashboard's one rule (spec 40, "The layout model"; spec 44).
// Pattern: a pure function over plain data (Bernhardt, functional core) that joins `pickSaved` and `resolveLayout` (`src/core/layout.ts`) with the registry's `known` (`items.ts`); the page asks for the layout of its class
// and gets the defaults, the `known` function (which a save needs too), the saved layout it used and the items.
// `dashboardDefaults` is the other half of a dashboard: the descriptor's `dashboard.defaultLayout(cls)`, and nothing for a feature that has none.
// Must not: touch the DOM or a global, read an entity (the registry's `known` does, through the store), mutate its arguments, or save anything (the pane does).
import {unitsBeside} from '../core/arrange.ts';
import {
  pickSaved,
  resolveLayout,
  type Item,
  type KindRules,
  type LayoutClass,
  type SavedByClass,
  type SavedLayout,
} from '../core/layout.ts';
import type {FeatureDescriptor, FeatureEnv} from '../ui/feature.ts';
import {itemKnown} from './items.ts';
import {roomItemsOf} from './room-parts.ts';

/** What a page shows for a class. */
export interface PageLayout {
  /** The default items, as the page composed them. */
  defaults: Item[];
  /** The registry's rules for a key the house has, else null: what `resolveLayout`, `materialise` and `keepingSaved` take. */
  known: (key: string) => KindRules | null;
  /** The layout saved for this class (a wide screen is lent the tablet's, with the wide defaults' sizes), or null. */
  saved: SavedLayout | null;
  /** The items drawn, in order: the items of a unit side by side. */
  items: Item[];
  /** The units whose items are all on the page: a linked pair of lights, which the page moves, removes and names as one block. */
  units: string[][];
}

/**
 * The layout of a page: the saved items still known, in their order, then every default neither saved nor hidden (`resolveLayout`), the saved ones taken from `byClass` under this class. The `units` the page says are
 * one block have their items put side by side (`unitsBeside`), whatever the layout put between them, and those with every item on the page are returned.
 */
export function pageLayout(
  defaults: Item[],
  byClass: SavedByClass | null | undefined,
  env: FeatureEnv,
  cls: LayoutClass,
  units: readonly (readonly string[])[] = [],
): PageLayout {
  const known = itemKnown(env, cls);
  const saved = pickSaved(byClass, cls, defaults);
  const items = unitsBeside(resolveLayout(defaults, saved, known), units);
  const shown = new Set(items.map(item => item.key));
  return {
    defaults,
    known,
    saved,
    items,
    units: units.filter(unit => unit.every(key => shown.has(key))).map(unit => [...unit]),
  };
}

/** The items of a default list the house has, each at a size its kind allows (else the kind's own): what a page's defaults are once the registry has had its say. */
function knownDefaults(list: readonly Item[], env: FeatureEnv, cls: LayoutClass): Item[] {
  const known = itemKnown(env, cls);
  return list.flatMap(({key, size}) => {
    const rules = known(key);
    return rules ? [{key, size: rules.sizes.includes(size) ? size : rules.default}] : [];
  });
}

/**
 * The default items of a feature's dashboard for a class, those the house has: `defaultLayout(cls, env)` says what the page is made of (a subject whose items are the house's own things reads the house through `env`), so an item whose kind says the house has
 * none (a house with no car has no Car items) is left out, and a size its kind does not allow becomes the kind's own. None for a feature that has no dashboard.
 */
export const dashboardDefaults = (feature: FeatureDescriptor, env: FeatureEnv, cls: LayoutClass): Item[] =>
  knownDefaults(feature.dashboard?.defaultLayout(cls, env) ?? [], env, cls);

/** The default items of a subject whose pane is arranged under its own header (`arranged`, spec 40, C12), those the house has, as `dashboardDefaults` filters them. None for a subject that is not. */
export const arrangedDefaults = (feature: FeatureDescriptor, env: FeatureEnv, cls: LayoutClass): Item[] =>
  knownDefaults(feature.arranged?.defaults(env, cls) ?? [], env, cls);

/**
 * The default items of a room view for a class: its subjects' items in the registry's order (`roomItemsOf`, ADR 0039), those the house has, as `dashboardDefaults` filters them. Asked with `env.room` set to `areaId`, the room the page shows.
 */
export const roomDefaults = (env: FeatureEnv, areaId: string, cls: LayoutClass): Item[] =>
  knownDefaults(roomItemsOf(env.features, env, areaId, cls), env, cls);
