// The connection map's model (spec 54, ticket 2): the devices of the house as one tree under Home Assistant, each with the line that joins it to its parent, then the view of it (the filters, the count nodes), the path of a device and the search.
// Pattern: a pure view-model function (Fowler's humble object, the other half; the shape of `networkModel`), a layered tree (the equipment layer is #284's `mapLayout`, reused as is, with the radio branches and the clients placed under it), and a decision table
// for where a device hangs: the placement a source gives (a client's access point, a via device) first, else the group of its link. Source: spec 54 ("The layers", "What cannot be known", "Interactions") and the classifier of ticket 1 (`link.ts`).
// Where a device hangs, in order: under the equipment its tracker names (a client); a radio coordinator under Home Assistant; a cloud device under the one cloud group; under its via device when that is drawn; a Zigbee or Z-Wave device under the
// house's one coordinator of that radio; else under the group of its link (Thread, Zigbee, Z-Wave, Bluetooth, Ethernet, Wi-Fi, the local network), where only a Thread device or a client whose access point or port is unknown gets a path-unknown edge: a parent is never invented.
// The nodes carry data, never words: `words.ts` says them and `layout.ts` places them. `connectionTree` is the whole house (every device is a node); `connectionView` folds a hub of more than three children into a count node and applies the filters (a match keeps
// its path, so the picture stays connected); `connectionModel` is the two in one call. `counts` and `known` are the house's, whatever the view shows. A hub of the equipment keeps its equipment children, only its clients fold.
// The household's `hide` list (`network.map.hide`, device ids or display names) leaves devices and clients out before anything is placed, so the counts and `known` do not hold them; the equipment is never left out.
// Must not: import Lit, the DOM or the shell, read the clock (the states' own moments are the only time here) or the registries beyond the ones given, word anything a person reads, match on a name or an entity id to class a device, or draw the NAS or the
// home server (`linksOf` leaves them out), or invent a parent for a device whose via device is not drawn.
import type {HassEntities, Registries} from '../../../core/hass.ts';
import {fold} from '../../../core/fold.ts';
import type {Names} from '../../../core/i18n/names.ts';
import type {Manifests} from '../../../providers/integration-manifests.ts';
import type {ThreadInputs, ThreadRouter} from '../../../providers/thread-rssi.ts';
import type {UnifiDevice, UnifiInputs} from '../../../providers/unifi-network.ts';
import {mapLayout} from '../map.ts';
import type {Rating} from '../thread/rules.ts';
import {coordinatorsOf, hubsOf, linksOf, type Link} from './link.ts';
import {routerNodeId, threadPlacement} from './thread.ts';

/** The id of the root: Home Assistant. Registry ids are never prefixed with `@`. */
export const HOME_ID = '@home';
/** More children than this fold into a count node. */
export const MAX_CHILDREN = 3;

/** The line to a node's parent: the link, or `unknown` for a path the house does not know (drawn dotted). */
export type EdgeKind = Link | 'unknown';
export type NodeRole = 'home' | 'equipment' | 'device' | 'group' | 'count';
export type NodeState = 'online' | 'offline' | 'unknown';
/** The groups: one per link type that has devices no parent is known for. */
export type Branch = 'thread' | 'zigbee' | 'zwave' | 'bluetooth' | 'ethernet' | 'wifi' | 'network' | 'cloud';

export interface ConnectionNode {
  /** The device registry id for a device and a piece of equipment; the client's own id for a client; `@home`, `@group:<branch>` or `@count:<hub>` for the rest. */
  id: string;
  role: NodeRole;
  /** The display name of a device; null for Home Assistant, a group and a count. */
  name: string | null;
  /** The device's link (`ethernet` and `wifi` for equipment and clients); of a count node the link all it hides share, else null; null for Home Assistant and a group. */
  link: Link | null;
  /** A group's branch; null otherwise. */
  branch: Branch | null;
  /** The line to the parent; null for Home Assistant. */
  via: EdgeKind | null;
  state: NodeState;
  /** When the device was last seen, in milliseconds (the newest state of an online device; when an offline one went away); null when it has none. */
  lastSeen: number | null;
  /** A radio coordinator or a Thread border router. */
  coordinator: boolean;
  /** How well the line to the parent carries, for a Thread device whose parent the Thread RSSI integration reports (spec 56); null for every other node. */
  signal: Rating | null;
  parent: string | null;
  children: string[];
  /** How many devices hang below it, at any depth. */
  devices: number;
  depth: number;
  /** `closed` when a count node (or, for the cloud group, the node itself) hides the children, `open` when they are shown though they could fold; null when it never folds or does not need to. */
  fold: 'open' | 'closed' | null;
  /** For a count node, the hub it opens (the id to put in `open`). */
  opens: string | null;
}

export interface ConnectionCounts {
  /** Every device and piece of equipment. */
  total: number;
  offline: number;
  byLink: Record<Link, number>;
}

/** The tree, or a view of it: the nodes in pre-order, parents before children. */
export interface ConnectionModel {
  nodes: ConnectionNode[];
  byId: ReadonlyMap<string, ConnectionNode>;
  /** The house has UniFi equipment with a gateway: the equipment layer is drawn; else "Network equipment unknown". */
  equipment: boolean;
  /** The equipment the model holds, as #284's `mapLayout` takes it (the layout places the layer with it); `[]` when the layer is not drawn. */
  equipmentDevices: readonly UnifiDevice[];
  /** Three classed devices or more (the equipment, which #284's map already draws, is not counted): the Whole house button is drawn. */
  known: boolean;
  /** Of the house, not of the view. */
  counts: ConnectionCounts;
}

/**
 * A client of the UniFi equipment, from the trackers (ticket 4 gives them): `id` is the device registry id when the client is a registry device (a border router, a Bluetooth proxy, a device of the local network),
 * which is then placed under `via`; its `network` link becomes `link` (`network` itself when the tracker does not say cable or Wi-Fi), while a radio or cloud link stays its own.
 */
export interface ConnectionClient {
  id: string;
  name: string;
  link: 'ethernet' | 'wifi' | 'network';
  /** The equipment device (registry id) it hangs off; null when the tracker does not say. */
  via: string | null;
  state: NodeState;
  lastSeen: number | null;
}

export interface ConnectionInputs {
  registries: Registries;
  states: HassEntities;
  manifests: Manifests | null;
  /** The UniFi equipment; null for a house without the integration. */
  unifi: UnifiInputs | null;
  names: Pick<Names, 'name'>;
  clients?: readonly ConnectionClient[];
  /** The household's `network.map.hide` (spec 54): device registry ids or display names (case and accents aside) of the devices and clients to leave out. The equipment is never left out: it is the tree the rest hangs off. */
  hide?: readonly string[];
  /**
   * What the Thread RSSI integration reports (spec 56): the parent of each Thread device, so it hangs off it and not off the Thread group. Null or left out for a house without the integration. `routerName` says what a border router the
   * integration only knows by its address is called (the model carries no words).
   */
  thread?: {inputs: ThreadInputs; routerName: (router: ThreadRouter) => string} | null;
}

/** The filters: the link types chosen (none chosen is all) and Offline only; both must hold. */
export interface ConnectionFilter {
  links?: ReadonlySet<Link>;
  offline?: boolean;
}

export interface ConnectionViewOptions {
  filter?: ConnectionFilter;
  /** The ids of the hubs (and the cloud group) opened in place. */
  open?: ReadonlySet<string>;
}

/** One hop of a path: the node, and the line from it to the next (null at Home Assistant). */
export interface PathStep {
  id: string;
  via: EdgeKind | null;
}

const LINKS: readonly Link[] = ['ethernet', 'wifi', 'thread', 'zigbee', 'zwave', 'bluetooth', 'cloud', 'network'];
/** The order of the branches under Home Assistant: after the equipment, a branch's own devices come before its group. */
const RANK: Record<Link, number> = {
  ethernet: 4,
  wifi: 5,
  network: 6,
  thread: 0,
  zigbee: 1,
  zwave: 2,
  bluetooth: 3,
  cloud: 7,
};
const BRANCH_LINK: Record<Branch, Link> = {
  thread: 'thread',
  zigbee: 'zigbee',
  zwave: 'zwave',
  bluetooth: 'bluetooth',
  ethernet: 'ethernet',
  wifi: 'wifi',
  network: 'network',
  cloud: 'cloud',
};
/** The line from a group to Home Assistant: the path of the Thread network, of the clients whose access point or port is not known, is unknown; the cloud is the cloud; the rest reach it over the local network. */
const GROUP_VIA: Record<Branch, EdgeKind> = {
  thread: 'unknown',
  zigbee: 'network',
  zwave: 'network',
  bluetooth: 'network',
  ethernet: 'unknown',
  wifi: 'unknown',
  network: 'network',
  cloud: 'cloud',
};

const blank = (id: string, role: NodeRole, fields: Partial<ConnectionNode> = {}): ConnectionNode => ({
  id,
  role,
  name: null,
  link: null,
  branch: null,
  via: null,
  state: 'online',
  lastSeen: null,
  coordinator: false,
  signal: null,
  parent: null,
  children: [],
  devices: 0,
  depth: 0,
  fold: null,
  opens: null,
  ...fields,
});

const moment = (iso: string): number => {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? Number.NEGATIVE_INFINITY : ms;
};

/** A device's state and last-seen moment from its enabled entities: online while one is available, offline when every one is `unavailable`, unknown when none has a state. */
function stateOf(
  id: string,
  entitiesOf: ReadonlyMap<string, readonly string[]>,
  states: HassEntities,
): {state: NodeState; lastSeen: number | null} {
  let seen = false;
  let live = false;
  let newest = Number.NEGATIVE_INFINITY;
  let dropped = Number.NEGATIVE_INFINITY;
  for (const entityId of entitiesOf.get(id) ?? []) {
    const entity = states[entityId];
    if (!entity) continue;
    seen = true;
    if (entity.state === 'unavailable') dropped = Math.max(dropped, moment(entity.last_changed));
    else {
      live = true;
      newest = Math.max(newest, moment(entity.last_updated));
    }
  }
  const at = live ? newest : dropped;
  return {state: !seen ? 'unknown' : live ? 'online' : 'offline', lastSeen: seen && Number.isFinite(at) ? at : null};
}

/** The enabled entities of each device, by device registry id. */
function entitiesByDevice(registries: Registries): Map<string, string[]> {
  const byDevice = new Map<string, string[]>();
  for (const entity of Object.values(registries.entities ?? {})) {
    if (!entity.device_id || entity.disabled_by) continue;
    byDevice.set(entity.device_id, [...(byDevice.get(entity.device_id) ?? []), entity.entity_id]);
  }
  return byDevice;
}

/** By name, then by id, so that two devices of one name keep one order. Only devices are compared: the groups under Home Assistant differ in rank. */
const byName = (a: ConnectionNode, b: ConnectionNode): number =>
  (a.name as string).localeCompare(b.name as string) || a.id.localeCompare(b.id);

/** The order of what hangs off Home Assistant: the equipment, then by radio (a branch's own devices before its group), then by name. */
function byBranch(a: ConnectionNode, b: ConnectionNode): number {
  const rank = (node: ConnectionNode): number =>
    node.role === 'equipment' ? -1 : RANK[node.link ?? BRANCH_LINK[node.branch as Branch]];
  return rank(a) - rank(b) || Number(a.role === 'group') - Number(b.role === 'group') || byName(a, b);
}

/** Pre-order from the root, setting each node's depth and how many devices hang below it (`hidden`: the devices a folded node hides, which have no node in `nodes`). */
function ordered(
  nodes: Map<string, ConnectionNode>,
  hidden: ReadonlyMap<string, number> = new Map(),
): ConnectionNode[] {
  const out: ConnectionNode[] = [];
  const visit = (id: string, depth: number): number => {
    const node = nodes.get(id) as ConnectionNode;
    node.depth = depth;
    out.push(node);
    node.devices = node.children.reduce(
      (sum, child) => {
        const below = visit(child, depth + 1);
        return sum + below + (isDevice(nodes.get(child) as ConnectionNode) ? 1 : 0);
      },
      hidden.get(id) ?? 0,
    );
    return node.devices;
  };
  visit(HOME_ID, 0);
  return out;
}

const isDevice = ({role}: ConnectionNode): boolean => role === 'device' || role === 'equipment';

function countsOf(nodes: readonly ConnectionNode[]): ConnectionCounts {
  const byLink = Object.fromEntries(LINKS.map(link => [link, 0])) as Record<Link, number>;
  let total = 0;
  let offline = 0;
  for (const node of nodes) {
    if (!isDevice(node)) continue;
    total++;
    byLink[node.link as Link]++;
    if (node.state === 'offline') offline++;
  }
  return {total, offline, byLink};
}

function modelOf(
  nodes: ConnectionNode[],
  equipmentDevices: readonly UnifiDevice[],
  counts: ConnectionCounts,
  known: boolean,
): ConnectionModel {
  return {
    nodes,
    byId: new Map(nodes.map(node => [node.id, node])),
    equipment: equipmentDevices.length > 0,
    equipmentDevices,
    known,
    counts,
  };
}

/** The equipment layer: #284's tree by uplink under the first gateway, as nodes. A mesh between two access points is Wi-Fi; an uplink the house does not know is a path-unknown line. */
function equipmentNodes(
  unifi: UnifiInputs | null,
  entitiesOf: ReadonlyMap<string, readonly string[]>,
  states: HassEntities,
): ConnectionNode[] {
  const geometry = unifi ? mapLayout(unifi.devices) : null;
  if (!unifi || !geometry?.nodes.length) return [];
  const devices = new Map<string, UnifiDevice>(unifi.devices.map(device => [device.id, device]));
  const up = new Map(geometry.edges.map(edge => [edge.to, edge]));
  return geometry.nodes.map(({id}) => {
    const device = devices.get(id) as UnifiDevice;
    const edge = up.get(id);
    const parent = edge ? edge.from : HOME_ID;
    const mesh = !!edge?.dashed && device.kind === 'ap' && devices.get(edge.from)?.kind === 'ap';
    const via: EdgeKind = !edge ? 'network' : !edge.dashed ? 'ethernet' : mesh ? 'wifi' : 'unknown';
    return blank(id, 'equipment', {
      name: device.name,
      link: mesh ? 'wifi' : 'ethernet',
      via,
      parent,
      // an upgrading device is not an outage
      state: device.state === 'offline' ? 'offline' : device.state === 'unknown' ? 'unknown' : 'online',
      lastSeen: stateOf(id, entitiesOf, states).lastSeen,
    });
  });
}

/**
 * Whether the household left a device out: its registry id or its display name is on the list (`network.map.hide`), compared as names are, without case or accents. A device the list leaves out is not drawn and not counted,
 * and what hung off it through its via device hangs under its group instead (a parent is never invented).
 */
function hiddenBy(hide: readonly string[]): (id: string, name: string) => boolean {
  const list = new Set(hide.map(entry => fold(entry.trim())).filter(Boolean));
  return (id, name) => list.size > 0 && (list.has(fold(id)) || list.has(fold(name.trim())));
}

/**
 * Walking up each device's via chain, the first device met twice is cut loose (it hangs under its group): a cycle of via devices leaves every device with a path to Home Assistant.
 */
function cutCycles(parent: Map<string, string>): void {
  for (const start of parent.keys()) {
    const seen = new Set([start]);
    for (let at = parent.get(start); at !== undefined; at = parent.get(at)) {
      if (seen.has(at)) {
        parent.delete(at);
        break;
      }
      seen.add(at);
    }
  }
}

/**
 * The tree of the whole house: Home Assistant, the equipment layer when UniFi is known, the radio branches, the local network and the cloud, and the clients of the equipment.
 * Every device is a node, none is folded; `connectionView` folds and filters.
 */
export function connectionTree(inputs: ConnectionInputs): ConnectionModel {
  const {registries, states, manifests, unifi, names, hide = []} = inputs;
  const left = hiddenBy(hide);
  const clients = (inputs.clients ?? []).filter(client => !left(client.id, client.name));
  const entitiesOf = entitiesByDevice(registries);
  const nodes = new Map<string, ConnectionNode>([[HOME_ID, blank(HOME_ID, 'home')]]);
  const equipment = equipmentNodes(unifi, entitiesOf, states);
  const equipped = equipment.length > 0;
  for (const node of equipment) nodes.set(node.id, node);

  // the devices the map draws: the equipment is a node of its own, and a switch's port is no device
  const links = linksOf(registries, manifests);
  for (const [id, link] of coordinatorsOf(registries, manifests)) links.set(id, link);
  const equipmentIds = new Set(unifi?.devices.map(({id}) => id));
  for (const id of [...links.keys()]) {
    const parent = registries.devices?.[id]?.parent_device_id;
    if ((equipped && equipmentIds.has(id)) || (parent && equipmentIds.has(parent)) || left(id, names.name(id)))
      links.delete(id);
  }
  const coordinators = new Set([
    ...hubsOf(registries, manifests)
      .filter(hub => hub.coordinator)
      .map(({id}) => id),
  ]);
  for (const id of coordinatorsOf(registries, manifests).keys()) coordinators.add(id);

  const placement = new Map(clients.map(client => [client.id, client]));
  for (const [id, link] of links) {
    const client = placement.get(id);
    nodes.set(
      id,
      blank(id, 'device', {
        name: names.name(id),
        // a tracker says what the local network cannot (cable or Wi-Fi); a radio or cloud device keeps its own link, and its line to the equipment says the rest
        link: client && link === 'network' ? client.link : link,
        coordinator: coordinators.has(id),
        // a client its tracker says is away is offline, whatever its other entities say: it is not on the network
        ...(client?.state === 'offline'
          ? {state: 'offline' as const, lastSeen: client.lastSeen}
          : stateOf(id, entitiesOf, states)),
      }),
    );
  }
  for (const client of clients) {
    // a registry device the classifier left out (the NAS, the home server, a service) is not drawn because it is a client; equipment is a node already
    if (nodes.has(client.id) || registries.devices?.[client.id]) continue;
    nodes.set(
      client.id,
      blank(client.id, 'device', {
        name: client.name,
        link: client.link,
        state: client.state,
        lastSeen: client.lastSeen,
      }),
    );
  }

  // 1: the parent a source gives. A client is under the equipment its tracker names; a radio coordinator is under Home Assistant; a cloud device is under the cloud group (its path is the
  // cloud, whatever hub it has); else the via device the registry names, when it is drawn
  const given = new Map<string, {parent: string; via: EdgeKind}>();
  const viaParent = new Map<string, string>();
  for (const node of nodes.values()) {
    if (node.role !== 'device') continue;
    const client = placement.get(node.id);
    if (client?.via && nodes.get(client.via)?.role === 'equipment')
      given.set(node.id, {parent: client.via, via: client.link});
    else if (node.coordinator) given.set(node.id, {parent: HOME_ID, via: 'network'});
    else if (node.link !== 'cloud') {
      const via = registries.devices?.[node.id]?.via_device_id;
      if (via && via !== node.id && nodes.has(via) && nodes.get(via)?.role !== 'home') viaParent.set(node.id, via);
    }
  }
  cutCycles(viaParent);
  for (const [id, parent] of viaParent) given.set(id, {parent, via: nodes.get(id)?.link as Link});

  // the Thread devices the integration reports hang off their parent, over Thread (spec 56); a border router the integration only knows by its address is a node of its own, under the Thread group
  if (inputs.thread) {
    const threadIds = new Set(
      [...nodes.values()].filter(node => node.role === 'device' && node.link === 'thread').map(({id}) => id),
    );
    const placed = threadPlacement(inputs.thread.inputs, threadIds);
    for (const id of placed.borderRouters) (nodes.get(id) as ConnectionNode).coordinator = true;
    for (const router of placed.routers) {
      const id = routerNodeId(router.address);
      nodes.set(
        id,
        blank(id, 'device', {
          name: inputs.thread.routerName(router),
          link: 'thread',
          coordinator: true,
          state: 'unknown',
        }),
      );
    }
    const threadParent = new Map<string, string>();
    for (const [id, {parent, signal}] of placed.parents) {
      const node = nodes.get(id);
      if (!node || !nodes.has(parent) || (node.coordinator && given.has(id))) continue;
      threadParent.set(id, parent);
      node.signal = signal;
    }
    cutCycles(threadParent);
    for (const [id, parent] of threadParent) given.set(id, {parent, via: 'thread'});
    // a line cut loose says nothing of the signal
    for (const id of placed.parents.keys())
      if (!threadParent.has(id) && nodes.has(id)) (nodes.get(id) as ConnectionNode).signal = null;
  }

  // 2: the rest hang under the house's one coordinator of their radio, else under the group of their link
  const coordinatorOf = (link: Link): string | null => {
    const found = [...nodes.values()].filter(node => node.coordinator && node.link === link);
    return found.length === 1 ? found[0].id : null;
  };
  const group = (branch: Branch): string => {
    const id = `@group:${branch}`;
    if (!nodes.has(id)) nodes.set(id, blank(id, 'group', {branch, via: GROUP_VIA[branch], parent: HOME_ID}));
    return id;
  };
  for (const node of [...nodes.values()]) {
    if (node.role === 'equipment' || node.role === 'home' || node.role === 'group') continue;
    const set = given.get(node.id);
    if (set) {
      node.parent = set.parent;
      node.via = set.via;
      continue;
    }
    const link = node.link as Link;
    const coordinator = link === 'zigbee' || link === 'zwave' ? coordinatorOf(link) : null;
    if (coordinator && coordinator !== node.id) {
      node.parent = coordinator;
      node.via = link;
    } else if (link === 'thread') [node.parent, node.via] = [group('thread'), 'unknown'];
    else if (link === 'zigbee' || link === 'zwave' || link === 'bluetooth' || link === 'cloud')
      [node.parent, node.via] = [group(link), link];
    // a client whose access point or port the tracker does not say: the group of its link, a path-unknown line to the equipment
    else if (link === 'wifi' || link === 'ethernet') [node.parent, node.via] = [group(link), 'unknown'];
    else [node.parent, node.via] = [group('network'), 'network'];
  }

  for (const node of nodes.values()) {
    if (node.parent !== null && node.id !== HOME_ID) (nodes.get(node.parent) as ConnectionNode).children.push(node.id);
  }
  // the equipment keeps #284's order; what hangs off it comes after, by name
  const equipmentOrder = new Map(equipment.map((node, index) => [node.id, index]));
  for (const node of nodes.values()) {
    const kids = node.children.map(id => nodes.get(id) as ConnectionNode);
    if (node.id === HOME_ID) kids.sort(byBranch);
    else
      kids.sort(
        (a, b) => (equipmentOrder.get(a.id) ?? Infinity) - (equipmentOrder.get(b.id) ?? Infinity) || byName(a, b),
      );
    node.children = kids.map(({id}) => id);
  }
  const list = ordered(nodes);
  // the equipment alone is #284's map already: the Whole house button needs three devices the classifier (or a tracker) placed
  const classed = list.filter(({role}) => role === 'device').length;
  return modelOf(list, equipped ? (unifi as UnifiInputs).devices : [], countsOf(list), classed >= 3);
}

/** A copy of the nodes with only what `keep` holds: the children of each kept node that are kept. */
function pruned(tree: ConnectionModel, keep: ReadonlySet<string>): Map<string, ConnectionNode> {
  const copy = new Map<string, ConnectionNode>();
  for (const node of tree.nodes) {
    if (keep.has(node.id)) copy.set(node.id, {...node, children: node.children.filter(id => keep.has(id))});
  }
  return copy;
}

function matches(node: ConnectionNode, filter: ConnectionFilter): boolean {
  if (!isDevice(node)) return false;
  if (filter.links?.size && !filter.links.has(node.link as Link)) return false;
  return !filter.offline || node.state === 'offline';
}

/** The tree with only the filter's matches and the nodes above them (every node when there is no filter). */
function filtered(tree: ConnectionModel, filter: ConnectionFilter | undefined): Map<string, ConnectionNode> {
  if (!filter || (!filter.links?.size && !filter.offline)) return pruned(tree, new Set(tree.nodes.map(({id}) => id)));
  const keep = new Set<string>([HOME_ID]);
  for (const node of tree.nodes) {
    if (!matches(node, filter)) continue;
    for (
      let at: string | null = node.id;
      at !== null && !keep.has(at);
      at = (tree.byId.get(at) as ConnectionNode).parent
    )
      keep.add(at);
  }
  return pruned(tree, keep);
}

const shared = <T>(values: readonly T[]): T | null => (values.every(value => value === values[0]) ? values[0] : null);

/**
 * The tree as it is drawn: filtered (a match keeps its path; no link chosen and not Offline only is no filter), then every hub with more than three children (more than three clients for equipment) folded into
 * a count node that opens in place when the hub's id is in `open`, and the cloud group folded into itself. The counts and `known` stay the house's.
 */
export function connectionView(
  tree: ConnectionModel,
  {filter, open = new Set()}: ConnectionViewOptions = {},
): ConnectionModel {
  const nodes = filtered(tree, filter);
  // the devices below a node, in what is kept
  const out = new Map<string, ConnectionNode>();
  const hidden = new Map<string, number>();
  const visit = (id: string): void => {
    const node = nodes.get(id) as ConnectionNode;
    out.set(id, node);
    const kids = node.children.map(child => nodes.get(child) as ConnectionNode);
    // the equipment tree is always shown; only what hangs off it folds
    const foldable = kids.filter(kid => kid.role !== 'equipment');
    const isOpen = open.has(id);
    const cloud = node.branch === 'cloud';
    const tooMany = node.role !== 'home' && foldable.length > MAX_CHILDREN;
    if ((cloud || tooMany) && foldable.length && !isOpen) {
      node.fold = 'closed';
      node.children = kids.filter(kid => kid.role === 'equipment').map(({id: kept}) => kept);
      const below = foldable.flatMap(kid => [kid, ...descendants(nodes, kid)]).filter(isDevice);
      if (cloud) hidden.set(id, below.length);
      else {
        const count = blank(`@count:${id}`, 'count', {
          link: shared(below.map(kid => kid.link)),
          via: shared(foldable.map(kid => kid.via)) ?? 'network',
          parent: id,
          opens: id,
        });
        hidden.set(count.id, below.length);
        out.set(count.id, count);
        node.children.push(count.id);
      }
    } else if ((cloud || tooMany) && foldable.length) node.fold = 'open';
    for (const kid of node.children) if (!out.has(kid)) visit(kid);
  };
  visit(HOME_ID);
  const list = ordered(out, hidden);
  return {
    ...modelOf(
      list,
      tree.equipmentDevices.filter(({id}) => out.has(id)),
      tree.counts,
      tree.known,
    ),
    equipment: tree.equipment,
  };
}

function descendants(nodes: ReadonlyMap<string, ConnectionNode>, node: ConnectionNode): ConnectionNode[] {
  return node.children.flatMap(id => {
    const kid = nodes.get(id) as ConnectionNode;
    return [kid, ...descendants(nodes, kid)];
  });
}

/** The tree of the house and its view in one call. */
export function connectionModel(inputs: ConnectionInputs, view: ConnectionViewOptions = {}): ConnectionModel {
  return connectionView(connectionTree(inputs), view);
}

/**
 * The chain from a node to Home Assistant, each step with the line to the next: for a device that is in the model given (the whole tree for a device a count node hides); `[]` for an id it does not have.
 * The chain of Home Assistant is itself.
 */
export function pathOf(model: Pick<ConnectionModel, 'byId'>, id: string): PathStep[] {
  const steps: PathStep[] = [];
  for (let node = model.byId.get(id); node; node = node.parent === null ? undefined : model.byId.get(node.parent)) {
    steps.push({id: node.id, via: node.via});
  }
  return steps;
}

/** The devices whose display name holds the words (case, accents and the spaces round them do not matter), in the order of the drawing; the first is the one to centre. A group is no match. */
export function searchOf(model: Pick<ConnectionModel, 'nodes'>, query: string): string[] {
  const words = fold(query).trim();
  if (!words) return [];
  return model.nodes.filter(node => isDevice(node) && fold(node.name as string).includes(words)).map(({id}) => id);
}
