// The Lights page as a layout of the spec 40 model: each tile is an item `light:<key>`, a linked pair is one unit of two items, and the page is what `resolveLayout` makes of the default order and what the house saved.
// Pattern: pure functions over plain data (Bernhardt, functional core) on `src/core/layout.ts` and `lightsLayout` of `src/core/system-data.ts`, which reads a saved `light_order` as a layout (ADR 0046);
// `pairsBeside` is `applyLinks`' rule (`order.ts`) for a list of items, since the layout may have put a pair's second tile anywhere. Spec 40, "The layout model", "What is saved, and the migration".
// Must not: touch the DOM or a global, read an entity, word anything, mutate its arguments, or know which tiles are on screen (the page filters what it draws).
import type {PanelSystemData} from '../../core/ha.ts';
import {resetPlan} from '../../core/arrange.ts';
import {columnsFor, resolveLayout, type Item, type KindRules, type LayoutClass} from '../../core/layout.ts';
import {lightsLayout} from '../../core/system-data.ts';

/** What the layout reads of a tile: its key and its partner. */
export interface PlacedTile {
  key: string;
  link: {other: string; first: boolean} | null;
}

/** A light tile may be small or wide (spec 40). A linked pair is drawn as one wide block of two small tiles, whatever its tiles' sizes say. */
export const LIGHT_RULES: KindRules = {sizes: ['s', 'w'], default: 's'};

/** How many columns the page's grid has for a layout class: 2 on a phone, 4 on a tablet, 6 on a wide screen. */
export const lightsColumns = columnsFor;

/** The item key of a Lights tile. */
export const lightKey = (tileKey: string): string => `light:${tileKey}`;

/** The default: today's order by area, a linked pair side by side, every tile small. */
export const lightsDefaults = (tiles: readonly PlacedTile[]): Item[] =>
  tiles.map(tile => ({key: lightKey(tile.key), size: 's'}));

/** The `known` argument of `resolveLayout`: a key of a tile the house has. */
export const lightsKnown = (tiles: readonly PlacedTile[]): ((key: string) => KindRules | null) => {
  const keys = new Set(tiles.map(tile => lightKey(tile.key)));
  return key => (keys.has(key) ? LIGHT_RULES : null);
};

/** The linked pairs, each as the two item keys the layout moves as one unit (`move`'s `units`), the first tile's first. */
export const lightUnits = (tiles: readonly PlacedTile[]): string[][] =>
  tiles.flatMap(tile => (tile.link?.first ? [[lightKey(tile.key), lightKey(tile.link.other)]] : []));

/** The items with each pair's second item moved right after its first; a pair with a tile off the list is left alone. */
export function pairsBeside(items: readonly Item[], units: readonly (readonly string[])[]): Item[] {
  const out = [...items];
  for (const [first, second] of units) {
    const b = out.findIndex(item => item.key === second);
    if (b < 0 || !out.some(item => item.key === first)) continue;
    // the partner leaves first and the place is found after, as `applyLinks` does: removing it from before the first moves the first up
    const [partner] = out.splice(b, 1);
    out.splice(out.findIndex(item => item.key === first) + 1, 0, partner);
  }
  return out;
}

/** What the Lights page shows, and what an edit starts from. */
export interface LightsPage {
  /** The items drawn, in order, a linked pair side by side. */
  items: Item[];
  /** The default layout, the `known` rule and the saved layout the page was resolved from, for `materialise`. */
  defaults: Item[];
  known: (key: string) => KindRules | null;
  saved: ReturnType<typeof lightsLayout>;
  /** The pairs whose two tiles are both on the page: the units a move keeps whole. */
  units: string[][];
}

/**
 * The page for a class: the saved layout of the house (`layouts.lights`, else the old `light_order` read as one) over the default order. `tiles` are in the default order, links applied;
 * `data` is the parsed system data.
 */
export function lightsPage(
  tiles: readonly PlacedTile[],
  data: PanelSystemData | null | undefined,
  cls: LayoutClass,
): LightsPage {
  const defaults = lightsDefaults(tiles);
  const known = lightsKnown(tiles);
  const saved = lightsLayout(data, cls, defaults);
  const all = lightUnits(tiles);
  const items = pairsBeside(resolveLayout(defaults, saved, known), all);
  const shown = new Set(items.map(item => item.key));
  return {items, defaults, known, saved, units: all.filter(unit => unit.every(key => shown.has(key)))};
}

/**
 * The tiles in the page's order, then the ones it does not show in their own: a room view lists every light, in the order the Lights page keeps. A pair stays side by side even when the layout
 * hides one of its tiles (the hidden one follows its partner), as `unitsOf` reads a pair from two neighbours.
 */
export function inLayoutOrder<T extends PlacedTile>(tiles: readonly T[], items: readonly Item[]): T[] {
  const byKey = new Map(tiles.map(tile => [lightKey(tile.key), tile]));
  const shown = items.flatMap(item => byKey.get(item.key) ?? []);
  const ordered = [...shown, ...tiles.filter(tile => !shown.includes(tile))];
  for (const tile of ordered.filter(t => t.link?.first)) {
    const partner = ordered.findIndex(t => t.key === tile.link!.other);
    if (partner < 0) continue;
    const [other] = ordered.splice(partner, 1);
    ordered.splice(ordered.indexOf(tile) + 1, 0, other);
  }
  return ordered;
}

/**
 * What Reset this page writes on the Lights page (`resetPlan` over `layouts.lights`): the old `light_order` is the page's order wherever no layout is saved, so a reset that took the layout away would bring it
 * back. Where one is saved, a layout of the class's own with nothing in it (`shadow`, which resolves to today's order by area) is written instead, and `light_order` stays as it was.
 */
export function lightsResetPlan(
  data: PanelSystemData | null | undefined,
  cls: LayoutClass,
): 'none' | 'remove' | 'shadow' {
  const plan = resetPlan(data?.layouts?.lights, cls);
  const order = data?.light_order;
  const old = Array.isArray(order) && order.some(key => typeof key === 'string');
  return old && plan !== 'shadow' ? 'shadow' : plan;
}
