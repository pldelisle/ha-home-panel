// The room view's page rules (spec 40, ticket C12): which items a room opens with, what a subject with no items of its own is on the page, when the page draws one grid and not the subjects, and the library's first group.
// Pattern: pure functions over plain data (Bernhardt, functional core) on the descriptors' `room` parts (ADR 0039): the shell asks each subject, in registry order, for the keys of its tiles in the room (`room.items`, the
// kinds a feature contributes, ADR 0017), and a subject that lists none is one block, `card:part.<key>`, so that a saved layout never loses the tiles of a subject that has no item kinds yet. The key is spec 40's `card:` family.
// Must not: touch the DOM or a global, read an entity, know what a key is drawn as, or mutate its arguments.
import type {Item, LayoutClass, SavedLayout} from '../core/layout.ts';
import type {FeatureDescriptor, FeatureEnv} from '../ui/feature.ts';
import type {LibraryGroup} from './library.ts';
import {subjectsOf} from './room.ts';

const PART = 'card:part.';

/** The key of a subject's room part as one item: the block its tiles are drawn as when it lists none of its own. */
export const partKey = (feature: string): string => `${PART}${feature}`;

/** Whether a key is a subject's room part (the prefix and a subject after it). */
export const isPartKey = (key: string): boolean => key.startsWith(PART) && key.length > PART.length;

/** The subject a part key names, or null for any other key. */
export const partSubject = (key: string): string | null => (isPartKey(key) ? key.slice(PART.length) : null);

/** The subjects of a room drawn as one block each: those with tiles in it that list no items of their own, in registry order. */
export const blocksOf = (
  features: readonly FeatureDescriptor[],
  env: FeatureEnv,
  areaId: string,
): FeatureDescriptor[] => subjectsOf(features, env, areaId).filter(f => !f.room?.items);

/**
 * The items a room opens with: its subjects in registry order (those with tiles in it, `subjectsOf`), each the items it lists for the room (`room.items`) or, listing none, one block as a full row. A key
 * comes once, the first place kept; a size is the subject's own (the registry's `known` clamps it to what its kind allows).
 */
export function roomItemsOf(
  features: readonly FeatureDescriptor[],
  env: FeatureEnv,
  areaId: string,
  cls: LayoutClass,
): Item[] {
  const seen = new Set<string>();
  const items: Item[] = [];
  for (const f of subjectsOf(features, env, areaId)) {
    const own = f.room?.items?.(env, areaId, cls);
    for (const item of own ?? [{key: partKey(f.key), size: 'row' as const}]) {
      if (seen.has(item.key)) continue;
      seen.add(item.key);
      items.push({key: item.key, size: item.size});
    }
  }
  return items;
}

/** The units of a room's items (`room.units`): the keys of items its subjects say are one block, as a linked pair of lights is, each unit's first key first, in registry order. */
export const roomUnitsOf = (
  features: readonly FeatureDescriptor[],
  env: FeatureEnv,
  areaId: string,
  cls: LayoutClass,
): string[][] =>
  subjectsOf(features, env, areaId).flatMap(f => (f.room?.units?.(env, areaId, cls) ?? []).map(unit => [...unit]));

/** The keys of `roomItemsOf`: what the library calls the room's own. */
export const roomItemKeys = (
  features: readonly FeatureDescriptor[],
  env: FeatureEnv,
  areaId: string,
  cls: LayoutClass,
): string[] => roomItemsOf(features, env, areaId, cls).map(item => item.key);

/**
 * Whether the page draws one grid for what was saved: a layout with something in it (an item, or a key hidden). With none, or an empty one (what a wide screen that was reset saves, to show the panel's page),
 * the room is drawn as ADR 0039 has it, one section per subject under its heading.
 */
export const hasLayout = (saved: SavedLayout | null): boolean =>
  saved !== null && (saved.items.length > 0 || saved.hidden.length > 0);

/**
 * The library of a room's page: the entries whose key is one of `keys` move out of their groups into a first group named by the room (`label`), in the order of `keys`; the other groups follow as they were,
 * without the entries that moved. A room none of whose keys the library lists has no first group. The groups it is given are not changed.
 */
export function leadWithRoom(groups: readonly LibraryGroup[], keys: readonly string[], label: string): LibraryGroup[] {
  const wanted = new Set(keys);
  const entries = groups.flatMap(g => g.entries).filter(entry => wanted.has(entry.key));
  if (entries.length === 0) return [...groups];
  const order = new Map(keys.map((key, i) => [key, i]));
  const lead: LibraryGroup = {
    group: 'room',
    label,
    // the group is the room's, so an entry carries no room of its own: the sheet draws no heading for each room in it
    entries: entries
      .sort((a, b) => order.get(a.key)! - order.get(b.key)!)
      .map(entry => ({key: entry.key, name: entry.name, detail: entry.detail, onPage: entry.onPage})),
  };
  const rest = groups
    .map(g => ({...g, entries: g.entries.filter(entry => !wanted.has(entry.key))}))
    .filter(g => g.entries.length > 0);
  return [lead, ...rest];
}
