// library: what the library sheet lists, and how its search narrows it (spec 40, "The library"): the keys the house has, grouped by kind, each with its name, a line and whether the page already has it.
// Pattern: pure functions over plain data (Bernhardt, functional core). `library` is given what the item registry says (`libraryKinds`, `itemKnown`, `itemName`), the items the page shows and the panel's words,
// and knows no page and no subject, so Lights, a room view and a custom page ask it the same way. The collation is the locale's, as the rooms' list is.
// Must not: touch the DOM or a global, read an entity, know what an item is drawn as, mutate its arguments, or add an item (the page does).
import type {Translate} from '../core/i18n/messages.ts';
import type {Item, KindRules} from '../core/layout.ts';
import type {ItemGroup} from '../ui/feature.ts';
import {collatorOf} from './collator.ts';

/** The keys one kind of item offers the house, and the library group they are listed in. */
export interface LibraryKind {
  group: ItemGroup;
  keys: readonly string[];
}

/** One line of the library: an item that can be put on the page. `detail` says what it is added as (its size), `onPage` that the page has it already. */
export interface LibraryEntry {
  key: string;
  name: string;
  detail: string;
  onPage: boolean;
}

/** A group of the library, headed by `label`. */
export interface LibraryGroup {
  /** The kind's group, or `room`: the room's own items, which a room view's library lists first under the room's name. */
  group: ItemGroup | 'room';
  label: string;
  entries: LibraryEntry[];
}

/** The groups in the order the library shows them (spec 40: Cards, Rooms, Devices, Scenes, Cameras, Sensors); a group that has nothing is left out. */
export const GROUP_ORDER: readonly ItemGroup[] = ['cards', 'rooms', 'devices', 'scenes', 'cameras', 'sensors'];

/**
 * The library of a page: for each group, the keys of its kinds the house has (`known` says; a key it rejects, or one given twice, is left out), each named by `names`, sorted by that name with the
 * `locale`'s collator (a key breaks a tie, so the order is stable), and marked `onPage` when `layout` (what the page shows) holds it. `detail` is the size the item is added at, worded by `t`.
 */
export function library(
  kinds: readonly LibraryKind[],
  known: (key: string) => KindRules | null,
  layout: readonly Item[],
  names: (key: string) => string,
  t: Translate,
  locale: string,
): LibraryGroup[] {
  const collator = collatorOf(locale);
  const shown = new Set(layout.map(item => item.key));
  const seen = new Set<string>();
  const groups: LibraryGroup[] = [];
  for (const group of GROUP_ORDER) {
    const entries: LibraryEntry[] = [];
    for (const kind of kinds) {
      if (kind.group !== group) continue;
      for (const key of kind.keys) {
        const rules = known(key);
        if (!rules || seen.has(key)) continue;
        seen.add(key);
        entries.push({key, name: names(key), detail: t(`arrange.size.${rules.default}`), onPage: shown.has(key)});
      }
    }
    if (entries.length === 0) continue;
    entries.sort((a, b) => collator.compare(a.name, b.name) || collator.compare(a.key, b.key));
    groups.push({group, label: t(`library.group.${group}`), entries});
  }
  return groups;
}

/** Case, accents and runs of spaces do not matter to a search. */
export const searchForm = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** The groups with only the entries whose display name contains `query` (case and accent insensitive), and no group that is left with none; an empty query keeps all. */
export function filterLibrary(groups: readonly LibraryGroup[], query: string): LibraryGroup[] {
  const wanted = searchForm(query);
  if (!wanted) return [...groups];
  return groups
    .map(group => ({...group, entries: group.entries.filter(entry => searchForm(entry.name).includes(wanted))}))
    .filter(group => group.entries.length > 0);
}
