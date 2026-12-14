// Where the Thread devices hang on the connection map (spec 56, "The connection map"; spec 54): the parent each device and router has, from what the Thread RSSI integration reports, and how well that link carries.
// Pattern: a pure function over plain data (Bernhardt, functional core), a greedy spanning tree (Prim's algorithm) over the routers: an end device hangs off its confirmed parent; a router off the border router or router it
// has the strongest link to, taken outward from the border routers, so every router has a path to one and the tree has no cycle. Source: spec 56 ("A router has no parent; its links are its peers": the router's own is the strongest of
// them) and the rules of `thread/rules.ts`.
// A device the integration does not report, or whose parent is not drawn, is not placed here: the model keeps it under the Thread group with the dotted line. A parent is never invented.
// Must not: import Lit, the DOM or the shell, word anything (the model is given the border routers' names), read the clock, or know a registry: `drawn` says which devices the map has.
import type {ThreadInputs, ThreadLink, ThreadNode, ThreadRouter} from '../../../providers/thread-rssi.ts';
import {isRouting, parentOf, rateLink, weakestDbm, type Rating} from '../thread/rules.ts';

/** The id of the node of a border router the integration only knows by its address. Registry ids are never prefixed with `@`. */
export const routerNodeId = (address: string): string => `@thread:${address}`;

/** Where one device hangs: its parent's node id and how well the link to it carries. */
export interface ThreadParent {
  parent: string;
  signal: Rating;
}

export interface ThreadPlacement {
  /** By the node id of the device (its registry id, or a router's `routerNodeId`). */
  parents: Map<string, ThreadParent>;
  /** The routers known by an address only that a drawn device hears: each is a node of its own. */
  routers: ThreadRouter[];
  /** The registry ids of the devices that are border routers themselves. */
  borderRouters: Set<string>;
}

/** What a reading with no number is worth against one with: so low that any measured link wins. */
const UNMEASURED = Number.NEGATIVE_INFINITY;

/**
 * The parent of every drawn Thread device the integration reports. `drawn` holds the registry ids of the devices the map draws as Thread devices; a parent that is not one of those, or a router node, is not used.
 */
export function threadPlacement(thread: ThreadInputs, drawn: ReadonlySet<string>): ThreadPlacement {
  const nodeOf = new Map<string, ThreadNode>(thread.nodes.map(node => [node.id, node]));
  const routerOf = new Map<string, ThreadRouter>(thread.routers.map(router => [router.address, router]));
  const idOf = (node: ThreadNode): string | null =>
    node.deviceId !== null && drawn.has(node.deviceId) ? node.deviceId : null;

  // the peer's node: a drawn device, or a router known by its address
  const used = new Map<string, ThreadRouter>();
  const peerOf = (link: ThreadLink): string | null => {
    const peer = link.peerId !== null ? nodeOf.get(link.peerId) : undefined;
    if (peer) return idOf(peer);
    const router = link.address !== null ? routerOf.get(link.address) : undefined;
    if (!router) return null;
    used.set(router.address, router);
    return routerNodeId(router.address);
  };

  const parents = new Map<string, ThreadParent>();
  const borderRouters = new Set<string>();
  // the routers' links: each pair once, by the stronger of the two readings of it
  const edges = new Map<string, {a: string; b: string; weight: number; signal: Rating}>();
  const roots = new Set<string>();
  const routers = new Set<string>();

  for (const node of thread.nodes) {
    const id = idOf(node);
    if (id === null) continue;
    if (node.role === 'border_router') {
      borderRouters.add(id);
      roots.add(id);
    }
    if (isRouting(node.role)) {
      routers.add(id);
      for (const link of node.links) {
        const rating = rateLink(link);
        const peer = rating === 'lan' ? null : peerOf(link);
        if (peer === null || peer === id) continue;
        const key = [id, peer].sort().join('|');
        const weight = weakestDbm(link) ?? UNMEASURED;
        const seen = edges.get(key);
        if (!seen || weight > seen.weight) edges.set(key, {a: id, b: peer, weight, signal: rating});
      }
      continue;
    }
    // an end device hangs off its confirmed parent
    const link = parentOf(node);
    const parent = link ? peerOf(link) : null;
    if (link && parent !== null && parent !== id) parents.set(id, {parent, signal: rateLink(link)});
  }
  for (const address of used.keys()) roots.add(routerNodeId(address));

  // the routers, outward from the border routers: each takes the strongest link to what is already in the tree
  const inTree = new Set(roots);
  const pending = new Set([...routers].filter(id => !inTree.has(id)));
  while (pending.size) {
    let best: {id: string; to: string; weight: number; signal: Rating} | null = null;
    for (const {a, b, weight, signal} of edges.values()) {
      for (const [id, to] of [
        [a, b],
        [b, a],
      ] as const) {
        if (!pending.has(id) || !inTree.has(to)) continue;
        if (!best || weight > best.weight || (weight === best.weight && id < best.id)) best = {id, to, weight, signal};
      }
    }
    if (!best) break;
    parents.set(best.id, {parent: best.to, signal: best.signal});
    inTree.add(best.id);
    pending.delete(best.id);
  }
  return {parents, routers: [...used.values()], borderRouters};
}
