// The connection map's layout (spec 54, ticket 2): where each node of the model is drawn on the tablet, and the line from each to its parent, as numbers in the drawing's own units.
// Pattern: pure geometry, a layered tree as `mapLayout` is (rows by depth, columns by branch): Home Assistant at the top, the equipment layer as #284's `mapLayout` gives it (moved as one piece, its distances kept), each radio, group
// and the cloud as a column to the right of it whose devices stand on a rail under its head (a vertical list, indented a step for each level, as in the approved mock-up), and the clients of the equipment in a band under its deepest layer,
// each equipment device's clients in a column of its own, left to right in the order of the equipment. Lines are elbows (`edgePath`'s shape, for any box size) or rails. A line from a switch (a device with equipment under it) to its clients
// leaves its side and runs down a lane in the gap right of its subtree (further out the higher the switch), and each owner's line turns at a height of its own over the band, so no line crosses a box and no two lines run along each other. Deterministic: the same model and width give the same numbers; the width only centres the drawing (a tablet pans and zooms it).
// Must not: import Lit or the DOM, read the clock, word anything a person reads (the captions are ids; `words.ts` says them), or draw: the element turns these numbers into SVG.
import {MAP_NODE, mapLayout} from '../map.ts';
import {HOME_ID, type Branch, type ConnectionModel, type ConnectionNode, type EdgeKind} from './model.ts';

/** The sizes and gaps of the drawing, in its own units. */
export const LAYOUT = {
  margin: 8,
  home: {width: 190, height: 46},
  /** The box of the equipment, a group and the head of a branch: #284's. */
  node: MAP_NODE,
  /** The box of a device on a rail: with its indent as wide as a head (`node`), so a rail fills its column and a name has the most room. */
  leaf: {width: 118, height: 40},
  /** Between layers. */
  gapY: 40,
  /** Between two columns. */
  columnGap: 24,
  /** Between two boxes of a rail. */
  rail: 16,
  /** Where a rail's line is, from its parent's left edge, and how far right of it its boxes are. */
  railX: 10,
  indent: 18,
  /** The room right of a switch's subtree (the gap #284 leaves between two subtrees) where the lane of its clients runs: a switch higher up runs further right, so two lanes never share a stretch. */
  lane: 16,
  /** Under the drawing: the baseline of a caption, and the room it takes. */
  caption: {baseline: 22, room: 30},
} as const;

export interface LayoutNode {
  id: string;
  /** The box's top-left corner and size. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** A box of a rail (the smaller one). */
  leaf: boolean;
}

export interface LayoutEdge {
  /** The parent and the child. */
  from: string;
  to: string;
  /** The line's kind, as the model gives it; the drawing picks the dash from it. */
  via: EdgeKind;
  /** The line joins a Thread device to a parent it hears weakly (spec 56): drawn in the critical colour, and said in the device's words. */
  weak: boolean;
  /** An SVG path (`M x y` then `V` and `H` steps). */
  path: string;
}

/** What a caption under a column names: the equipment and its clients, or a branch. */
export interface LayoutCaption {
  caption: 'equipment' | Branch;
  x: number;
  y: number;
}

export interface ConnectionLayout {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  captions: LayoutCaption[];
  width: number;
  height: number;
}

type Box = Omit<LayoutNode, 'id'>;

const right = (box: Box): number => box.x + box.width;
const bottom = (box: Box): number => box.y + box.height;

/** The line from the foot of a box to the top of the one under it: straight when they are in line, else an elbow that turns half way. */
function elbow(from: Box, to: Box): string {
  const x = from.x + from.width / 2;
  const toX = to.x + to.width / 2;
  const y = bottom(from);
  return x === toX ? `M${x} ${y}V${to.y}` : `M${x} ${y}V${y + (to.y - y) / 2}H${toX}V${to.y}`;
}

/** The radio a branch's head belongs to, for its caption: a group's branch, or the link of the coordinator (the only device that hangs straight off Home Assistant). */
const radioOf = (node: ConnectionNode): Branch => node.branch ?? (node.link as Branch);

/** Where everything goes, `shift` to the right of its natural place and Home Assistant at `homeX`. */
function build(model: ConnectionModel, shift: number, homeX: number): ConnectionLayout {
  const boxes = new Map<string, LayoutNode>();
  const edges: LayoutEdge[] = [];
  const captions: LayoutCaption[] = [];
  const node = (id: string) => model.byId.get(id) as ConnectionNode;
  const put = (id: string, box: Box): LayoutNode => {
    const placed = {id, ...box};
    boxes.set(id, placed);
    return placed;
  };
  const line = (from: string, to: string, path: string): void => {
    edges.push({from, to, via: node(to).via as EdgeKind, weak: node(to).signal === 'weak', path});
  };
  const x0 = LAYOUT.margin + shift;
  const home = put(HOME_ID, {x: homeX, y: LAYOUT.margin, ...LAYOUT.home, leaf: false});
  const rowY = bottom(home) + LAYOUT.gapY;
  let bottomMost = bottom(home);
  const grow = (box: Box): void => {
    bottomMost = Math.max(bottomMost, bottom(box));
  };

  /**
   * The devices of a rail under `parentId` (its children, or `kids`), one row each from `y`, in order, a step further right for each level, with `lead` as the start of each line (it ends where the rail starts);
   * returns the next free row and the widest right edge.
   */
  const rail = (
    parentId: string,
    lead: string,
    left: number,
    y: number,
    kids: readonly string[] = node(parentId).children,
  ): {y: number; right: number} => {
    let next = y;
    let farthest = left;
    for (const id of kids) {
      const box = put(id, {x: left, y: next, ...LAYOUT.leaf, leaf: true});
      grow(box);
      line(parentId, id, `${lead}V${next + box.height / 2}H${left}`);
      farthest = Math.max(farthest, right(box));
      next = bottom(box) + LAYOUT.rail;
      const below = rail(id, `M${left + LAYOUT.railX} ${bottom(box)}`, left + LAYOUT.indent, next);
      next = below.y;
      farthest = Math.max(farthest, below.right);
    }
    return {y: next, right: farthest};
  };

  // the equipment layer: #284's tree, moved as one piece
  const geometry = mapLayout(model.equipmentDevices);
  let cursor = x0;
  const equipmentIds: string[] = [];
  if (geometry.nodes.length) {
    const dx = x0 - Math.min(...geometry.nodes.map(({x}) => x));
    const dy = rowY - geometry.nodes[0].y;
    for (const {id, x, y} of geometry.nodes) {
      grow(put(id, {x: x + dx, y: y + dy, ...LAYOUT.node, leaf: false}));
      equipmentIds.push(id);
    }
    for (const id of equipmentIds) {
      const parent = node(id).parent as string;
      line(parent, id, elbow(boxes.get(parent) as Box, boxes.get(id) as Box));
    }
    captions.push({caption: 'equipment', x: x0, y: 0});
    cursor = Math.max(...equipmentIds.map(id => right(boxes.get(id) as Box))) + LAYOUT.columnGap;

    // the clients: a band under the deepest layer, a column for each equipment device that has some, left to right in the order of the equipment
    const bandTop = bottomMost + LAYOUT.gapY;
    const deepest = Math.max(...equipmentIds.map(id => node(id).depth));
    /** How far right of its subtree a switch's lane is: inside the gap, further out the higher the switch, so the lanes of a switch and of the one above it never share a stretch. */
    const laneOf = (id: string): number => (LAYOUT.lane * (deepest + 1 - node(id).depth)) / (deepest + 1);
    const subtreeRight = (id: string): number =>
      Math.max(
        right(boxes.get(id) as Box),
        ...node(id)
          .children.filter(kid => node(kid).role === 'equipment')
          .map(subtreeRight),
      );
    let blockX = x0;
    const owners = equipmentIds
      .filter(id => node(id).children.some(kid => node(kid).role !== 'equipment'))
      .sort((a, b) => (boxes.get(a) as Box).x - (boxes.get(b) as Box).x);
    let farthest = cursor - LAYOUT.columnGap;
    owners.forEach((id, index) => {
      const owner = boxes.get(id) as Box;
      // each owner's line turns at a height of its own in the gap over the band, so the lines of two owners never run along each other
      const turn = bandTop - LAYOUT.gapY + (LAYOUT.gapY * (index + 1)) / (owners.length + 1);
      const left = Math.max(owner.x, blockX);
      const railX = left + LAYOUT.railX;
      const hasEquipmentBelow = node(id).children.some(kid => node(kid).role === 'equipment');
      const leaving = hasEquipmentBelow
        ? `M${right(owner)} ${owner.y + owner.height / 2}H${subtreeRight(id) + laneOf(id)}V${turn}H${railX}`
        : `M${owner.x + owner.width / 2} ${bottom(owner)}V${turn}H${railX}`;
      // the clients are the owner's children that are no equipment, on a rail of their own
      const clients = node(id).children.filter(kid => node(kid).role !== 'equipment');
      const extent = rail(id, leaving, left + LAYOUT.indent, bandTop, clients).right;
      blockX = extent + LAYOUT.columnGap;
      farthest = Math.max(farthest, extent);
    });
    cursor = Math.max(cursor, farthest + LAYOUT.columnGap);
  }

  // the branches: a column each, in the order of the model
  const seen = new Set<Branch>();
  for (const id of node(HOME_ID).children) {
    if (node(id).role === 'equipment') continue;
    const head = put(id, {x: cursor, y: rowY, ...LAYOUT.node, leaf: false});
    grow(head);
    line(HOME_ID, id, elbow(home, head));
    const radio = radioOf(node(id));
    if (!seen.has(radio)) captions.push({caption: radio, x: head.x, y: 0});
    seen.add(radio);
    const below = rail(
      id,
      `M${head.x + LAYOUT.railX} ${bottom(head)}`,
      head.x + LAYOUT.indent,
      bottom(head) + LAYOUT.rail,
    );
    cursor = Math.max(right(head), below.right) + LAYOUT.columnGap;
  }

  const all = [...boxes.values()];
  const captionY = bottomMost + LAYOUT.caption.baseline;
  for (const caption of captions) caption.y = captionY;
  // the nodes in the model's order, the lines in the order they were laid
  const order = new Map(model.nodes.map((n, index) => [n.id, index]));
  all.sort((a, b) => (order.get(a.id) as number) - (order.get(b.id) as number));
  return {
    nodes: all,
    edges,
    captions,
    width: Math.max(...all.map(right)) + LAYOUT.margin,
    height: bottomMost + LAYOUT.caption.room + LAYOUT.margin,
  };
}

/**
 * The drawing of the model for a box `width` units wide: positions and lines, Home Assistant centred over the rest. The drawing is as wide as it needs to be; in a wider box it is centred, in a narrower one it keeps its size (the tablet pans
 * and zooms it). Deterministic.
 */
export function connectionLayout(model: ConnectionModel, width: number): ConnectionLayout {
  const rest = build(model, 0, 0).nodes.filter(({id}) => id !== HOME_ID);
  const content = rest.length ? Math.max(...rest.map(right)) - Math.min(...rest.map(({x}) => x)) : 0;
  const total = Math.max(content, LAYOUT.home.width);
  const outer = Math.max(0, Math.floor((width - total - 2 * LAYOUT.margin) / 2));
  const shift = outer + (total - content) / 2;
  const built = build(model, shift, LAYOUT.margin + outer + (total - LAYOUT.home.width) / 2);
  return {...built, width: Math.max(built.width, width)};
}
