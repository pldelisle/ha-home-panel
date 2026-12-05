// What a change on an arrangeable page asks of the layout: which item a drag moved and the saved layout it makes, the layout a removal makes, and what Undo gives back.
// Pattern: pure functions over plain data (Bernhardt, functional core) on `move` of `src/core/layout.ts`; `DragReorderController` reports the whole new order of what is drawn, and the layout
// speaks of one item placed before another (spec 40, "The layout model"), so this is the seam between them.
// Must not: touch the DOM or a global, know what an item is, mutate its arguments, or save anything (the page does).
import {
  move,
  pickSaved,
  remove,
  type Item,
  type LayoutClass,
  type LayoutOwner,
  type PageId,
  type SavedByClass,
  type SavedLayout,
} from './layout.ts';

/** What Undo gives back: the layout saved for a page and class before a change (null: none was, the page showed what the panel composes). The page is named so that another page's edits can join the stack. */
export interface LayoutSnapshot {
  page: PageId;
  cls: LayoutClass;
  layout: SavedLayout | null;
  /** Whose layout it is (spec 41, D10): the house's when absent, or the person's own. */
  owner?: LayoutOwner;
}

/**
 * The item that was moved between two orders of the same keys, and the key that now follows it (null at the end); null when the orders are not one move apart. Two neighbours that swapped are
 * one move either way (the order is the same), so `grabbed`, the key the hand was on, is the one named when it can be.
 */
export function movedItem(
  before: readonly string[],
  after: readonly string[],
  grabbed?: string,
): {key: string; beforeKey: string | null} | null {
  if (before.length !== after.length || before.every((k, i) => k === after[i])) return null;
  const candidates = grabbed === undefined ? before : [grabbed, ...before.filter(k => k !== grabbed)];
  for (const key of candidates) {
    const rest = before.filter(k => k !== key);
    const kept = after.filter(k => k !== key);
    if (after.includes(key) && rest.length === kept.length && rest.every((k, i) => k === kept[i]))
      return {key, beforeKey: after[after.indexOf(key) + 1] ?? null};
  }
  return null;
}

/**
 * The layout a drop saves: `layout` (what the page shows, from `materialise`) with the item the drag moved placed where the drag left it. `shown` and `dropped` are the keys drawn, before and
 * after the drag, and `grabbed` the key the hand was on; an item on the page that is not drawn (a card with nothing to say) keeps its place among the rest. Null when nothing moved.
 * A key of `shown` that stands for a unit of several items (a linked pair of Lights, drawn as one block under its first key) moves them all: `units` is passed on to `move`.
 */
export function reorderedLayout(
  layout: SavedLayout,
  shown: readonly string[],
  dropped: readonly string[],
  grabbed?: string,
  units: string[][] = [],
): SavedLayout | null {
  const moved = movedItem(shown, dropped, grabbed);
  return moved && move(layout, moved.key, moved.beforeKey, units);
}

/** The layout a removal saves: `key` out of `layout` (with the others of its unit, when it is in one of `units`: a linked pair of Lights goes whole), and, when it is one of the page's `defaults`, hidden so that it stays removed after a reload and when the house gains a device. */
export function removedLayout(
  layout: SavedLayout,
  key: string,
  defaults: readonly Item[],
  units: readonly (readonly string[])[] = [],
): SavedLayout {
  const keys = units.find(unit => unit.includes(key)) ?? [key];
  return keys.reduce(
    (out, k) =>
      remove(
        out,
        k,
        defaults.some(d => d.key === k),
      ),
    layout,
  );
}

/**
 * What Reset this page writes for a class, from what the page shows (`pickSaved`: `wide` shows the tablet's layout until it has its own), not from the class's own key:
 * `none` when the page already shows what the panel composes (nothing is written and nothing said); `remove` when the key goes (the page then shows the panel's); `shadow` for a wide screen that
 * shows the tablet's layout, where removing its own key would change nothing: an empty layout of its own, which resolves to the panel's page, is saved, and the tablet's is left alone.
 */
export function resetPlan(saved: SavedByClass | null | undefined, cls: LayoutClass): 'none' | 'remove' | 'shadow' {
  if (!pickSaved(saved, cls)) return 'none';
  return cls === 'wide' && saved?.tablet && !saved.wide ? 'shadow' : 'remove';
}

/**
 * The items with each unit's other items moved right after its first: a layout may have put a unit's items anywhere (a linked pair of Lights is one unit of two items). A unit with an item off the list is left alone.
 * The second of a unit leaves first and the place is found after, so that taking it from before the first moves the first up.
 */
export function unitsBeside(items: readonly Item[], units: readonly (readonly string[])[]): Item[] {
  const out = [...items];
  for (const [first, ...rest] of units) {
    if (!out.some(item => item.key === first) || !rest.every(key => out.some(item => item.key === key))) continue;
    for (const key of rest) {
      const [partner] = out.splice(
        out.findIndex(item => item.key === key),
        1,
      );
      out.splice(out.findIndex(item => item.key === first) + 1 + rest.indexOf(key), 0, partner);
    }
  }
  return out;
}
