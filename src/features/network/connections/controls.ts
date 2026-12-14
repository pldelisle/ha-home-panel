// The controls above the connection map (spec 54, ticket 3): the header's line, the filter chips with their counts and what pressing one does to the selection.
// Pattern: a pure view-model function (Fowler's humble object, the other half): the counts are the house's (the model's `counts`, whatever the view shows, so a chip keeps its number under a filter), the selection a pair of values the element holds.
// Source: spec 54 ("Interactions: Filter by link type"): Ethernet, Wi-Fi, Thread, Zigbee, Bluetooth and Cloud as toggle buttons with counts, and Offline only; a link with no device has no chip; none pressed is all.
// Must not: import Lit or the DOM, read the clock, filter the tree itself (`connectionView` does) or hold a string a person reads (the catalog says it).
import type {Translate} from '../../../core/i18n/messages.ts';
import type {IconName} from '../../../ui/icons.ts';
import {LINK_ICONS} from './icons.ts';
import type {Link} from './link.ts';
import type {ConnectionCounts} from './model.ts';
import {linkWord} from './words.ts';

/** The order of the link chips. */
const ORDER: readonly Link[] = ['ethernet', 'wifi', 'thread', 'zigbee', 'zwave', 'bluetooth', 'cloud', 'network'];

/** What the household has chosen: the link types (none is all) and Offline only. */
export interface Selection {
  links: ReadonlySet<Link>;
  offline: boolean;
}

export interface Chip {
  /** `all`, a link, or `offline`. */
  id: 'all' | 'offline' | Link;
  label: string;
  count: number;
  icon: IconName | null;
  pressed: boolean;
}

/** The chips in the order they are drawn: All, a link type for each that has a device, then Offline only. */
export function chipsOf(counts: ConnectionCounts, selection: Selection, t: Translate): Chip[] {
  const none = selection.links.size === 0 && !selection.offline;
  return [
    {id: 'all', label: t('network.connections.filter.all'), count: counts.total, icon: null, pressed: none},
    ...ORDER.filter(link => counts.byLink[link] > 0).map((link): Chip => ({
      id: link,
      label: linkWord(link, t),
      count: counts.byLink[link],
      icon: LINK_ICONS[link],
      pressed: selection.links.has(link),
    })),
    {
      id: 'offline',
      label: t('network.connections.filter.offline'),
      count: counts.offline,
      icon: null,
      pressed: selection.offline,
    },
  ];
}

/** The selection after a chip is pressed: All clears both, a link joins or leaves the chosen ones, Offline only flips. */
export function pressChip(selection: Selection, id: Chip['id']): Selection {
  if (id === 'all') return {links: new Set(), offline: false};
  if (id === 'offline') return {...selection, offline: !selection.offline};
  const links = new Set(selection.links);
  if (!links.delete(id)) links.add(id);
  return {...selection, links};
}

/** The header's line: "42 devices · 2 offline", the second part only while a device is offline. */
export function summaryOf(counts: ConnectionCounts, t: Translate): string {
  const devices = t('network.connections.devices', {n: counts.total});
  return counts.offline
    ? t('network.connections.summary', {devices, offline: t('network.connections.offlineCount', {n: counts.offline})})
    : devices;
}

/** The link types a request for the sheet names (`{links: ['thread']}`, which the Thread card's On the map sends): those that are link types, in the order of the chips; none for any other detail. */
export function linksOf(detail: unknown): Link[] {
  const asked = (detail as {links?: unknown} | null | undefined)?.links;
  return Array.isArray(asked) ? ORDER.filter(link => asked.includes(link)) : [];
}
