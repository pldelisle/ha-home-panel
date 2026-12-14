// The layout model of an arrangeable page: item keys with sizes, what a page shows from its defaults and what was saved, and the edits.
// Pattern: pure functions over plain data (Bernhardt, functional core); the rules generalise `src/features/lights/order.ts` and are spec 40, "The layout model".
// Every edit returns a new value, in the style of a reducer (Redux, "Reducers"). Linked rooms move as one unit, as `order.ts` moves a pair.
// Must not: touch the DOM or a global, import outside `src/core/`, mutate its arguments, throw on a saved value of a bad shape, or return a key twice.

/**
 * The subjects whose pane is a dashboard (spec 44, ADR 0047): a page of the page grid saved under the subject's own key. `lights` and `devices` are pages of their own
 * and are in `PageId` beside them. A subject added to `FeatureKey` (`src/ui/feature.ts`) is added here too; `src/shell/dashboard-pane.ts` checks it at compile time.
 */
export type SubjectPageId =
  'climate' | 'weather' | 'car' | 'energy' | 'quebec' | 'review' | 'air' | 'media' | 'cams' | 'network' | 'auto';

/** A page: `home`, a subject (`lights`, `devices`, `climate`, `car`, ...), a room by its area id (`room:<area_id>`), or a custom page by its id (`page:<id>`, the custom pages' own namespace). */
export type PageId = 'home' | 'lights' | 'devices' | SubjectPageId | `room:${string}` | `page:${string}`;

/** The three layouts a page can be saved for. */
export type LayoutClass = 'phone' | 'tablet' | 'wide';

/** The shape of the screen a page is drawn on: a phone's (compact) or not, and a wide one's (a monitor or a television) or not. */
export interface ScreenShape {
  compact: boolean;
  wide: boolean;
}

/** The layout class of a screen: `phone` when compact (whatever `wide` says, a panel that narrow is never wide), else `wide`, else `tablet`. */
export function layoutClass({compact, wide}: ScreenShape): LayoutClass {
  return compact ? 'phone' : wide ? 'wide' : 'tablet';
}

/** How many columns a page's grid has for a layout class: 2 on a phone, 4 on a tablet, 6 on a wide screen (Home and Lights share the rule). */
export const columnsFor = (cls: LayoutClass): 2 | 4 | 6 => (cls === 'phone' ? 2 : cls === 'wide' ? 6 : 4);

/** 1 x 1, 2 x 1, 1 x 2 (tall), 2 x 2, three columns (or every one, on a phone) and every column, the last two at the height of their content. */
export type Size = 's' | 'w' | 't' | 'l' | 'x' | 'row';

/** One thing on a page: its key (a prefix and an id, such as `device:light.hall`) and its size. */
export interface Item {
  key: string;
  size: Size;
}

/** What an admin saved for a page and a class: the items in order, and the keys of default items they removed. */
export interface SavedLayout {
  items: Item[];
  hidden: string[];
}

/** What a kind of item allows: its sizes and the one it takes by default. */
export interface KindRules {
  sizes: readonly Size[];
  default: Size;
}

/** The saved layouts of one page, by class. */
export type SavedByClass = Partial<Record<LayoutClass, SavedLayout>>;

/** A saved value is parsed at the edge, but this module still never trusts its shape. */
const entries = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** The items of a list, once each by key, the first place kept. */
function dedupe(items: Item[]): Item[] {
  const seen = new Set<string>();
  return items.filter(i => !seen.has(i.key) && seen.add(i.key));
}

/**
 * What the page shows: the saved items still known, in their order (a size the kind no longer allows becomes the kind's default), then every
 * default item neither saved nor hidden, in default order. With nothing saved, the defaults.
 */
export function resolveLayout(
  defaults: Item[],
  saved: SavedLayout | null,
  known: (key: string) => KindRules | null,
): Item[] {
  if (!saved) return dedupe(defaults);
  const kept: Item[] = [];
  for (const raw of entries(saved.items)) {
    const key = (raw as {key?: unknown} | null)?.key;
    if (typeof key !== 'string') continue;
    const rules = known(key);
    if (!rules) continue;
    const size = (raw as {size?: unknown}).size;
    kept.push({key, size: rules.sizes.includes(size as Size) ? (size as Size) : rules.default});
  }
  const skip = new Set<unknown>([...kept.map(i => i.key), ...entries(saved.hidden)]);
  return dedupe([...kept, ...defaults.filter(d => !skip.has(d.key))]);
}

/**
 * `known`, widened by what was saved: a key this screen does not know (another design's room card, a tile whose entity is briefly unknown) keeps the size it was saved with, so an edit made here
 * writes it back in its place instead of dropping it. For `materialise` at a save; the page draws with the plain `known`, so such an item is saved, not shown.
 */
export function keepingSaved(
  known: (key: string) => KindRules | null,
  saved: SavedLayout | null,
): (key: string) => KindRules | null {
  return key => {
    const rules = known(key);
    if (rules) return rules;
    const size = entries(saved?.items)
      .map(raw => raw as {key?: unknown; size?: unknown} | null)
      .find(item => item?.key === key)?.size;
    return typeof size === 'string' ? {sizes: [size as Size], default: size as Size} : null;
  };
}

/**
 * The saved layout for a class: its own, else for `wide` the `tablet` one, else none. `phone` never falls back.
 * With the wide `defaults`, the tablet layout lent to a wide screen keeps its order and what it hid, but an item that is one of the defaults takes the size the wide defaults give it (the
 * tablet's sizes fill four columns, not six); an item that is not a default keeps the size it was saved with.
 */
export function pickSaved(
  byClass: SavedByClass | null | undefined,
  cls: LayoutClass,
  defaults?: Item[],
): SavedLayout | null {
  const own = byClass?.[cls];
  if (own) return own;
  const tablet = cls === 'wide' ? (byClass?.tablet ?? null) : null;
  if (!tablet || !defaults) return tablet;
  const sizes = new Map(defaults.map(d => [d.key, d.size]));
  const items = entries(tablet.items).map(raw => {
    const key = (raw as {key?: unknown} | null)?.key;
    return typeof key === 'string' && sizes.has(key) ? {...(raw as Item), size: sizes.get(key)!} : (raw as Item);
  });
  return {...tablet, items};
}

/** Whose saved layouts a page is arranged in (spec 41, D10): the house's (the system data, for everyone) or the signed-in person's own (their user data, just them). */
export type LayoutOwner = 'house' | 'person';

/**
 * The saved layout a person sees on a page for a class (spec 41, D10): their own when they saved one for it (with `pickSaved`'s `wide` fallback within their own first), else the
 * house's (with the same fallback), else none. `person` and `house` are the saved layouts of each owner, by page.
 */
export function layoutFor(
  page: PageId,
  cls: LayoutClass,
  person: Readonly<Record<string, SavedByClass>> | null | undefined,
  house: Readonly<Record<string, SavedByClass>> | null | undefined,
  defaults?: Item[],
): {owner: LayoutOwner; saved: SavedLayout | null} {
  const own = pickSaved(person?.[page], cls, defaults);
  return own ? {owner: 'person', saved: own} : {owner: 'house', saved: pickSaved(house?.[page], cls, defaults)};
}

/**
 * The saved layout an edit starts from: what the page shows now, with the keys already hidden kept hidden (none when nothing was saved).
 * A key `known` rejects is dropped for good, so call it only once `hass` and the registries have loaded, not while an entity is briefly unknown.
 */
export function materialise(
  defaults: Item[],
  saved: SavedLayout | null,
  known: (key: string) => KindRules | null,
): SavedLayout {
  const hidden = entries(saved?.hidden).filter((k): k is string => typeof k === 'string');
  return {items: resolveLayout(defaults, saved, known), hidden};
}

/**
 * The layout with `key` placed before `beforeKey` (null, or a key not on the page, means the end). A key in one of the `units` moves with the
 * others of its unit, in their order on the page, and a place inside a unit is the place before that unit, so a unit is never split.
 */
export function move(layout: SavedLayout, key: string, beforeKey: string | null, units: string[][] = []): SavedLayout {
  const unitOf = (k: string) => units.find(u => u.includes(k)) ?? [k];
  const moving = new Set(unitOf(key));
  const moved = layout.items.filter(i => moving.has(i.key));
  if (!moved.length || (beforeKey !== null && moving.has(beforeKey))) return {...layout, items: [...layout.items]};
  const rest = layout.items.filter(i => !moving.has(i.key));
  const before = beforeKey === null ? [] : unitOf(beforeKey);
  const found = rest.findIndex(i => before.includes(i.key));
  const at = found < 0 ? rest.length : found;
  return {...layout, items: [...rest.slice(0, at), ...moved, ...rest.slice(at)]};
}

/** The sizes in the order a tap on the size handle goes through them. */
const SIZE_ORDER: readonly Size[] = ['s', 'w', 't', 'l', 'x', 'row'];

/**
 * The size a tap on the size handle gives: the next of the `allowed` sizes after `current`, in the order s, w, l, row, and the first again after the last. A `current` the kind does not allow
 * goes to the next allowed one after it (the first, past the end); a kind with one size, or none, keeps what it has.
 */
export function nextSize(allowed: readonly Size[], current: Size): Size {
  const sizes = SIZE_ORDER.filter(s => allowed.includes(s));
  if (sizes.length === 0) return current;
  const after = SIZE_ORDER.indexOf(current);
  return sizes.find(s => SIZE_ORDER.indexOf(s) > after) ?? sizes[0];
}

/** The layout with `key` at another size; a key not on the page changes nothing. */
export function resize(layout: SavedLayout, key: string, size: Size): SavedLayout {
  return {...layout, items: layout.items.map(i => (i.key === key ? {...i, size} : i))};
}

/** The layout without `key`: a default item's key also goes to `hidden`, so it stays removed; any other is only taken out of the items. */
export function remove(layout: SavedLayout, key: string, isDefault: boolean): SavedLayout {
  const hidden = isDefault && !layout.hidden.includes(key) ? [...layout.hidden, key] : [...layout.hidden];
  return {items: layout.items.filter(i => i.key !== key), hidden};
}

/** The layout with `key` appended at `size` (where it already is, it stays), and no longer hidden. */
export function add(layout: SavedLayout, key: string, size: Size): SavedLayout {
  const present = layout.items.some(i => i.key === key);
  return {
    items: present ? [...layout.items] : [...layout.items, {key, size}],
    hidden: layout.hidden.filter(k => k !== key),
  };
}
