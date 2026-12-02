// library: what the library sheet lists, and how its search narrows it (spec 40, "The library"): the keys the house has, grouped by kind, each with its name, a line and whether the page already has it.
// Pattern: pure functions over plain data (Bernhardt, functional core). `library` is given what the item registry says (`libraryKinds`, `itemKnown`, `itemName`), the items the page shows and the panel's words,
// and knows no page and no subject, so Lights, a room view and a custom page ask it the same way. The collation is the locale's, as the rooms' list is.
// Devices are listed by room (the rooms in the house's order, the devices with no room last) and a Sensors line says its room where the others say their size; a group of many entries is folded until it is opened or searched.
// Must not: touch the DOM or a global, read an entity, know what an item is drawn as, mutate its arguments, or add an item (the page does).
import type {Translate} from '../core/i18n/messages.ts';
import type {Item, KindRules} from '../core/layout.ts';
import type {ItemGroup} from '../ui/feature.ts';
import {collatorOf} from './collator.ts';

/** The keys one kind of item offers the house, and the library group they are listed in. */
export interface LibraryKind {
  group: ItemGroup;
  keys: readonly string[];
  /** The area a key sits in, or null for none: what the Devices group is split by and the Sensors group says. Absent for a kind that has no area. */
  area?: (key: string) => string | null;
}

/** A room of the house: its area and its name. */
export interface LibraryRoom {
  areaId: string;
  name: string;
}

/** One line of the library: an item that can be put on the page. `detail` says what it is added as (its size), `onPage` that the page has it already. */
export interface LibraryEntry {
  key: string;
  name: string;
  detail: string;
  onPage: boolean;
  /** The room the entry is listed under, in a group that is split by room (Devices): the room's name, or "No room". Absent in the other groups. */
  room?: string;
}

/** A group of the library, headed by `label`. */
export interface LibraryGroup {
  group: ItemGroup;
  label: string;
  entries: LibraryEntry[];
}

/** The groups in the order the library shows them (spec 40: Cards, Rooms, Devices, Scenes, Cameras, Sensors); a group that has nothing is left out. */
export const GROUP_ORDER: readonly ItemGroup[] = ['cards', 'rooms', 'devices', 'scenes', 'cameras', 'sensors'];

/** The groups that are split by room, and the one that says its room as the detail line. */
const BY_ROOM: ItemGroup = 'devices';
const ROOM_AS_DETAIL: ItemGroup = 'sensors';

/**
 * The library of a page: for each group, the keys of its kinds the house has (`known` says; a key it rejects, or one given twice, is left out), each named by `names`, sorted by that name with the
 * `locale`'s collator (a key breaks a tie, so the order is stable), and marked `onPage` when `layout` (what the page shows) holds it. `detail` is the size the item is added at, worded by `t`.
 * Devices are listed room by room, in the order of `rooms` (the house's), the devices with no room, or in an area `rooms` does not list, last; a sensor's detail is its room instead of its size.
 */
export function library(
  kinds: readonly LibraryKind[],
  known: (key: string) => KindRules | null,
  layout: readonly Item[],
  names: (key: string) => string,
  t: Translate,
  locale: string,
  rooms: readonly LibraryRoom[] = [],
): LibraryGroup[] {
  const collator = collatorOf(locale);
  const roomOf = (area: string | null | undefined): number => rooms.findIndex(room => room.areaId === area);
  const roomName = (index: number): string => (index < 0 ? t('devices.noRoom') : rooms[index].name);
  const shown = new Set(layout.map(item => item.key));
  const seen = new Set<string>();
  const groups: LibraryGroup[] = [];
  for (const group of GROUP_ORDER) {
    const entries: LibraryEntry[] = [];
    const placed = new Map<string, number>();
    for (const kind of kinds) {
      if (kind.group !== group) continue;
      for (const key of kind.keys) {
        const rules = known(key);
        if (!rules || seen.has(key)) continue;
        seen.add(key);
        const room = roomOf(kind.area?.(key));
        placed.set(key, room < 0 ? rooms.length : room);
        entries.push({
          key,
          name: names(key),
          detail: group === ROOM_AS_DETAIL ? roomName(room) : t(`arrange.size.${rules.default}`),
          onPage: shown.has(key),
          ...(group === BY_ROOM ? {room: roomName(room)} : {}),
        });
      }
    }
    if (entries.length === 0) continue;
    const rank = (entry: LibraryEntry): number => (group === BY_ROOM ? placed.get(entry.key)! : 0);
    entries.sort((a, b) => rank(a) - rank(b) || collator.compare(a.name, b.name) || collator.compare(a.key, b.key));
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

/** A group of more entries than this is drawn closed, its heading a button, until it is opened or the search is typed in: a house has hundreds of sensors, and a sheet draws what is open only. */
export const FOLD_AT = 24;

/** Whether a group is drawn closed: it is long, it has not been opened and nothing is searched for. */
export const isFolded = (group: LibraryGroup, query: string, opened: ReadonlySet<ItemGroup>): boolean =>
  group.entries.length > FOLD_AT && !opened.has(group.group) && searchForm(query) === '';
