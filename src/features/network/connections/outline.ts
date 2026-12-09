// The connection map's outline (spec 54, ticket 5): the same tree as the tablet's drawing, as the phone reads it: Home Assistant first, then one group for each branch with its count, each group an indented list of rows.
// Pattern: a pure view-model function (Fowler's humble object, the other half; the shape of `chipsOf`) over the model's view, with a decision table for the group a branch of Home Assistant belongs to; `t` is an argument.
// Source: spec 54 ("Phone and tablet": an indented list with the link icon and state on each row, groups collapsed) and the approved render's order: Thread, Gateway and equipment, Thread with its path unknown, Zigbee, Bluetooth, Cloud; the groups the
// render did not have take the drawing's order (ticket 4's clients whose access point or port is not known, by cable then on Wi-Fi, come after Bluetooth and before the local network, as their branches do under Home Assistant).
// A device keeps its hub: a border router's devices are nested under it, so the outline says what the drawing says. The view it takes is one with nothing folded (every hub opened, which the element asks `connectionView` for); a count node is passed through.
// Must not: import Lit or the DOM, read the clock, filter or fold the tree (`connectionView` does), choose which group is open (the element's state), or hold a string a person reads (the catalog says it).
import type {MessageKey} from '../../../core/i18n/en.ts';
import type {Translate} from '../../../core/i18n/messages.ts';
import type {IconName} from '../../../ui/icons.ts';
import {LINK_ICONS} from './icons.ts';
import type {Link} from './link.ts';
import {
  HOME_ID,
  type Branch,
  type ConnectionModel,
  type ConnectionNode,
  type EdgeKind,
  type NodeState,
} from './model.ts';
import {linkWord, nodeWords, roleWord, type NodeWords} from './words.ts';

/** The groups, in the order the outline lists them (the approved render's). */
export type GroupKey =
  | 'thread'
  | 'equipment'
  | 'threadUnknown'
  | 'zigbee'
  | 'zwave'
  | 'bluetooth'
  | 'ethernet'
  | 'wifi'
  | 'network'
  | 'cloud';

const ORDER: readonly GroupKey[] = [
  'thread',
  'equipment',
  'threadUnknown',
  'zigbee',
  'zwave',
  'bluetooth',
  'ethernet',
  'wifi',
  'network',
  'cloud',
];

/** The link whose line runs down the left of a group's rows, and whose icon heads it. */
const GROUP_LINK: Record<GroupKey, Link> = {
  thread: 'thread',
  equipment: 'ethernet',
  threadUnknown: 'thread',
  zigbee: 'zigbee',
  zwave: 'zwave',
  bluetooth: 'bluetooth',
  ethernet: 'ethernet',
  wifi: 'wifi',
  network: 'network',
  cloud: 'cloud',
};

/** The groups whose devices' path is not known: their rows hang on a path-unknown line, and their title says so. */
const UNKNOWN_TITLE: Partial<Record<GroupKey, MessageKey>> = {
  threadUnknown: 'network.connections.outline.threadUnknown',
  ethernet: 'network.connections.outline.ethernetUnknown',
  wifi: 'network.connections.outline.wifiUnknown',
};

export interface OutlineRow {
  id: string;
  name: string;
  icon: IconName | null;
  link: Link;
  /** The line to its parent. */
  via: EdgeKind;
  state: NodeState;
  stateWord: string;
  /** What it is, and how many devices hang below it: "Border router · 2 devices". */
  sub: string;
  /** The devices that hang off it, nested. */
  rows: OutlineRow[];
}

export interface OutlineGroup {
  key: GroupKey;
  /** The id the element keeps its open state under. */
  id: string;
  title: string;
  icon: IconName;
  link: Link;
  /** The line its rows hang on: its link's, or `unknown` for a group whose path is not known. */
  line: EdgeKind;
  /** The devices in it, at any depth. */
  count: number;
  rows: OutlineRow[];
}

export interface Outline {
  home: NodeWords;
  groups: OutlineGroup[];
}

/** The group a child of Home Assistant belongs to: the equipment's, a group node's own branch (Thread's is the one with its path unknown), else its link's, a device of the local network that hangs right under Home Assistant in the local network's. */
function groupOf(node: ConnectionNode): GroupKey {
  if (node.role === 'equipment') return 'equipment';
  if (node.role === 'group') {
    const branch = node.branch as Branch;
    return branch === 'thread' ? 'threadUnknown' : branch;
  }
  const link = node.link as Link;
  return link === 'ethernet' || link === 'wifi' ? 'network' : link;
}

const titleOf = (key: GroupKey, t: Translate): string => {
  const unknown = UNKNOWN_TITLE[key];
  if (unknown) return t(unknown);
  return key === 'equipment' ? t('network.connections.outline.equipment') : linkWord(GROUP_LINK[key], t);
};

const isDevice = ({role}: ConnectionNode): boolean => role === 'device' || role === 'equipment';

/**
 * The outline of a view, as groups of rows. `icons` is the model's icon for each node (`nodeIcons`). `keep` limits it to some of the nodes (a search keeps the matches and the nodes above them); a group with no row left is not drawn.
 * A group has its devices nested as the tree has them; the group nodes of the tree (Thread, path unknown; the cloud) are the groups themselves, not a row.
 */
export function outlineOf(
  view: Pick<ConnectionModel, 'nodes' | 'byId'>,
  icons: ReadonlyMap<string, IconName>,
  t: Translate,
  keep?: ReadonlySet<string>,
): Outline {
  const home = view.byId.get(HOME_ID);
  const rowsOf = (ids: readonly string[]): OutlineRow[] =>
    ids.flatMap(id => {
      const node = view.byId.get(id);
      if (!node || (keep && !keep.has(id))) return [];
      // a count node hides devices the view does not show: it has no row
      if (!isDevice(node)) return rowsOf(node.children);
      const rows = rowsOf(node.children);
      const role = roleWord(node, t);
      return [
        {
          id,
          name: node.name as string,
          icon: icons.get(id) ?? null,
          link: node.link as Link,
          via: node.via as EdgeKind,
          state: node.state,
          stateWord: t(`network.connections.state.${node.state}`),
          sub: node.devices ? `${role} · ${t('network.connections.devices', {n: node.devices})}` : role,
          rows,
        },
      ];
    });
  const byKey = new Map<GroupKey, string[]>();
  for (const id of home?.children ?? []) {
    const key = groupOf(view.byId.get(id) as ConnectionNode);
    byKey.set(key, [...(byKey.get(key) ?? []), id]);
  }
  const groups = ORDER.flatMap((key): OutlineGroup[] => {
    const rows = rowsOf(byKey.get(key) ?? []);
    if (!rows.length) return [];
    const link = GROUP_LINK[key];
    return [
      {
        key,
        id: `@outline:${key}`,
        title: titleOf(key, t),
        icon: key === 'equipment' ? 'router' : LINK_ICONS[link],
        link,
        line: UNKNOWN_TITLE[key] ? 'unknown' : link,
        count: countOf(rows),
        rows,
      },
    ];
  });
  return {home: home ? nodeWords(home, t) : {title: '', sub: ''}, groups};
}

const countOf = (rows: readonly OutlineRow[]): number => rows.reduce((sum, row) => sum + 1 + countOf(row.rows), 0);

/** The nodes a search keeps: each match and every node above it, so a match is shown in its place. */
export function keptFor(view: Pick<ConnectionModel, 'byId'>, matches: readonly string[]): Set<string> {
  const keep = new Set<string>();
  for (const match of matches)
    for (
      let at = view.byId.get(match);
      at && !keep.has(at.id);
      at = at.parent === null ? undefined : view.byId.get(at.parent)
    )
      keep.add(at.id);
  return keep;
}
