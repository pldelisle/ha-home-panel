// mapLayout, mapSentence, edgePath: the network map as geometry (the gateway at the top, what hangs off it below) and as one sentence for a screen reader (spec 27, "Geometry").
// Pattern: pure geometry, a layered tree (the tidy tree of Reingold and Tilford, 1981, simplified to layers: a leaf takes the next place on its layer, a parent is centred over its children), as sankey-layout.ts and flow-layout.ts are for the Energy
// pages; the parent of a device is the device whose MAC is its uplink, compared normalised (the provider's rule). The element draws the numbers with `svg` templates and the sentence says the same in words.
// Must not: import Lit or the DOM, read the clock or the states, hold a word a person reads (the catalog says it; a device's name is data), or use a diagramming library (Mermaid's chunk is about 700 kB for ten boxes).
import type {Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {normalMac, type UnifiDevice, type UnifiKind, type UnifiState} from '../../providers/unifi-network.ts';

/** A box of the drawing, in the drawing's own units (the element's `viewBox` repeats them). */
export const MAP_NODE = {width: 136, height: 52} as const;
/** The room between two boxes of a layer, between two layers, and round the drawing. */
const GAP_X = 16;
const GAP_Y = 40;
const MARGIN = 4;

export interface MapNode {
  /** The device's registry id. */
  id: string;
  /** The box's top-left corner. */
  x: number;
  y: number;
  kind: UnifiKind;
  /** The device's name, as the household reads it. */
  label: string;
  state: UnifiState;
}

export interface MapEdge {
  /** The device above, and the device below. */
  from: string;
  to: string;
  /** Not a cable: an access point meshed to another, or a device whose uplink the house does not know. */
  dashed: boolean;
}

export interface MapGeometry {
  nodes: MapNode[];
  edges: MapEdge[];
  width: number;
  height: number;
}

const EMPTY: MapGeometry = {nodes: [], edges: [], width: 0, height: 0};

/**
 * Where each device hangs: its index in `devices`, or null for a device under the gateway with no line to show (its uplink is unknown, or it is the gateway). A cycle is broken at the first repeat: walking up from each device in turn,
 * the first device met twice is cut loose and hangs under the gateway.
 */
function parents(devices: readonly UnifiDevice[], root: number): (number | null)[] {
  const byMac = new Map<string, number>();
  devices.forEach(({mac}, index) => {
    const key = normalMac(mac);
    if (key && !byMac.has(key)) byMac.set(key, index);
  });
  const parent = devices.map((device, index) => {
    const above = byMac.get(normalMac(device.uplink) ?? '');
    return index === root || above === undefined ? null : above;
  });
  devices.forEach((_device, start) => {
    const seen = new Set([start]);
    for (let at = parent[start]; at !== null; at = parent[at]) {
      if (seen.has(at)) {
        parent[at] = null;
        break;
      }
      seen.add(at);
    }
  });
  return parent;
}

/** The map of the equipment, as a tree by uplink under the first gateway; empty when the house has no gateway. Siblings keep the order the devices come in. */
export function mapLayout(devices: readonly UnifiDevice[]): MapGeometry {
  const root = devices.findIndex(({kind}) => kind === 'gateway');
  if (root < 0) return EMPTY;
  const parent = parents(devices, root);
  // a device with no parent but the gateway's own hangs under the gateway
  const above = parent.map((at, index) => (index === root ? null : (at ?? root)));
  const children = devices.map((_device, at) =>
    devices.flatMap((_other, index) => (above[index] === at ? [index] : [])),
  );
  const slot: number[] = [];
  const depth: number[] = [];
  const layers: number[][] = [];
  let next = 0;
  const place = (index: number, level: number): void => {
    depth[index] = level;
    (layers[level] ??= []).push(index);
    const below = children[index];
    for (const child of below) place(child, level + 1);
    // a leaf takes the next place of its layer, a parent the middle of its first and last child
    slot[index] = below.length ? (slot[below[0]] + slot[below[below.length - 1]]) / 2 : next++;
  };
  place(root, 0);
  const order = layers.flat();
  const nodes = order.map((index): MapNode => {
    const {id, kind, name, state} = devices[index];
    return {
      id,
      x: MARGIN + slot[index] * (MAP_NODE.width + GAP_X),
      y: MARGIN + depth[index] * (MAP_NODE.height + GAP_Y),
      kind,
      label: name,
      state,
    };
  });
  const edges = order.slice(1).map((index): MapEdge => {
    const from = above[index] as number;
    // an access point on an access point is wireless; a device with no known uplink is shown under the gateway, as if it were
    const dashed = parent[index] === null || (devices[index].kind === 'ap' && devices[from].kind === 'ap');
    return {from: devices[from].id, to: devices[index].id, dashed};
  });
  return {
    nodes,
    edges,
    width: Math.max(...nodes.map(({x}) => x)) + MAP_NODE.width + MARGIN,
    height: MARGIN * 2 + layers.length * MAP_NODE.height + (layers.length - 1) * GAP_Y,
  };
}

/** The line from the bottom of a box to the top of the one under it: straight when the two are in line, else an elbow that turns half way between the layers. */
export function edgePath(from: MapNode, to: MapNode): string {
  const x = from.x + MAP_NODE.width / 2;
  const y = from.y + MAP_NODE.height;
  const toX = to.x + MAP_NODE.width / 2;
  if (x === toX) return `M${x} ${y}V${to.y}`;
  return `M${x} ${y}V${y + (to.y - y) / 2}H${toX}V${to.y}`;
}

/** What a screen reader hears for the map: what each device connects, which are meshed, which have no known uplink and which are offline, in the order of the drawing; '' when there is no map. */
export function mapSentence(geometry: MapGeometry, t: Translate, fmt: Pick<Formatters, 'list'>): string {
  const {nodes, edges} = geometry;
  if (!nodes.length) return '';
  const label = (id: string): string => nodes.find(node => node.id === id)!.label;
  const kindOf = (id: string): UnifiKind => nodes.find(node => node.id === id)!.kind;
  const clauses: string[] = [];
  for (const {id, label: parent} of nodes) {
    const below = edges.filter(({from}) => from === id);
    const named = (list: readonly MapEdge[]) => fmt.list(list.map(({to}) => label(to)));
    const wired = below.filter(({dashed}) => !dashed);
    // a dashed line under an access point is a mesh; under anything else, an uplink the house does not know
    const meshed = below.filter(({dashed}) => dashed && kindOf(id) === 'ap');
    const unknown = below.filter(({dashed}) => dashed && kindOf(id) !== 'ap');
    if (wired.length) clauses.push(t('network.map.wired', {parent, children: named(wired)}));
    if (meshed.length) clauses.push(t('network.map.meshed', {parent, children: named(meshed)}));
    if (unknown.length) clauses.push(t('network.map.unknown', {parent, children: named(unknown)}));
  }
  if (!edges.length) clauses.push(t('network.map.alone', {name: nodes[0].label}));
  const offline = nodes.filter(({state}) => state === 'offline');
  if (offline.length)
    clauses.push(t('network.map.offline', {n: offline.length, names: fmt.list(offline.map(({label: name}) => name))}));
  return t('network.map.sentence', {clauses: clauses.join(' ')});
}
