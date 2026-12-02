// library: what the library sheet lists, and how its search narrows it (spec 40, "The library"): the keys the house has, grouped by kind, each with its name, a line and whether the page already has it.
// Pattern: pure functions over plain data (Bernhardt, functional core). `library` is given what the item registry says (`libraryKinds`, `itemKnown`, `itemName`), the items the page shows and the panel's words,
// and knows no page and no subject, so Lights, a room view and a custom page ask it the same way. The collation is the locale's, as the rooms' list is.
// Devices are listed by room (the rooms in the house's order, then an area no room card has by its name, the devices with no room last) and a Sensors line says its room where the others say their size; a long Sensors group is folded until it is opened or searched.
// What Home draws as a part of its own, not as an item (the sensors the config pins), has its check mark as an item the page shows has.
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
  /** The kind's group, or `room`: the room's own items, which a room view's library lists first under the room's name. */
  group: ItemGroup | 'room';
  label: string;
  entries: LibraryEntry[];
}

/** The groups in the order the library shows them (spec 40: Cards, Rooms, Devices, Scenes, Cameras, Sensors); a group that has nothing is left out. */
export const GROUP_ORDER: readonly ItemGroup[] = ['cards', 'rooms', 'devices', 'scenes', 'cameras', 'sensors'];

/** What else the library is told: the name of an area no room card has (the house's areas, in the panel's language; '' for one it cannot name), and the keys the page draws apart from its items. */
export interface LibraryOptions {
  areaName?: (areaId: string) => string;
  drawn?: ReadonlySet<string>;
}

/** The groups that are split by room, and the one that says its room as the detail line. */
const BY_ROOM: ItemGroup = 'devices';
const ROOM_AS_DETAIL: ItemGroup = 'sensors';

/**
 * The library of a page: for each group, the keys of its kinds the house has (`known` says; a key it rejects, or one given twice, is left out), each named by `names`, sorted by that name with the
 * `locale`'s collator (a key breaks a tie, so the order is stable), and marked `onPage` when `layout` (what the page shows) holds it. `detail` is the size the item is added at, worded by `t`.
 * Devices are listed room by room, in the order of `rooms` (the house's), then an area `rooms` does not list under the name `areaName` gives it (by that name), the devices with no room last; a sensor's detail is its room
 * instead of its size. A key in `drawn` is marked `onPage` too: the page draws it, though not as an item.
 */
export function library(
  kinds: readonly LibraryKind[],
  known: (key: string) => KindRules | null,
  layout: readonly Item[],
  names: (key: string) => string,
  t: Translate,
  locale: string,
  rooms: readonly LibraryRoom[] = [],
  {areaName = () => '', drawn = new Set<string>()}: LibraryOptions = {},
): LibraryGroup[] {
  const collator = collatorOf(locale);
  // a room is named by the house's list, else by the area's own name; an area with none, and a key with no area, are "No room"
  const nameOfArea = (area: string | null | undefined): string => {
    const listed = rooms.find(room => room.areaId === area);
    return listed ? listed.name : area ? areaName(area) : '';
  };
  const roomName = (area: string | null | undefined): string => nameOfArea(area) || t('devices.noRoom');
  const shown = new Set([...layout.map(item => item.key), ...drawn]);
  const seen = new Set<string>();
  const groups: LibraryGroup[] = [];
  for (const group of GROUP_ORDER) {
    const entries: LibraryEntry[] = [];
    const place = new Map<string, {listed: number; label: string; named: boolean}>();
    for (const kind of kinds) {
      if (kind.group !== group) continue;
      for (const key of kind.keys) {
        const rules = known(key);
        if (!rules || seen.has(key)) continue;
        seen.add(key);
        const area = kind.area?.(key);
        const label = roomName(area);
        place.set(key, {listed: rooms.findIndex(room => room.areaId === area), label, named: nameOfArea(area) !== ''});
        entries.push({
          key,
          name: names(key),
          detail: group === ROOM_AS_DETAIL ? label : t(`arrange.size.${rules.default}`),
          onPage: shown.has(key),
          ...(group === BY_ROOM ? {room: label} : {}),
        });
      }
    }
    if (entries.length === 0) continue;
    // the house's rooms in its order; then the other named areas by name; then no room
    const others = [...new Set([...place.values()].filter(p => p.listed < 0 && p.named).map(p => p.label))].sort(
      collator.compare,
    );
    const rank = (entry: LibraryEntry): number => {
      const {listed, label, named} = place.get(entry.key)!;
      if (group !== BY_ROOM) return 0;
      return listed >= 0 ? listed : rooms.length + (named ? others.indexOf(label) : others.length);
    };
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

/** The groups that can be folded: the Sensors. Devices is listed by room and is as long as the house, and the other groups are short. */
const FOLDABLE: ItemGroup = 'sensors';

/** Whether a group is drawn closed: it is the Sensors, it is long, it has not been opened and nothing is searched for. */
export const isFolded = (group: LibraryGroup, query: string, opened: ReadonlySet<ItemGroup>): boolean =>
  group.group === FOLDABLE && group.entries.length > FOLD_AT && !opened.has(group.group) && searchForm(query) === '';
