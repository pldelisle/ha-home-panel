// The connection map's layout (spec 54, ticket 2): connectionLayout over the model of a small house, on literal numbers and on properties that must hold for any house: the equipment is #284's `mapLayout` moved
// as one piece, each branch is a column with its devices as a rail under it, nothing overlaps, no line crosses a box that is not its end, and the same model always gives the same numbers.
import {describe, expect, test} from 'vitest';
import type {DeviceRegistryEntry, HassEntities, Registries} from '../../../../src/core/hass.ts';
import {
  LAYOUT,
  connectionLayout,
  type ConnectionLayout,
  type LayoutNode,
} from '../../../../src/features/network/connections/layout.ts';
import {
  HOME_ID,
  connectionTree,
  connectionView,
  type ConnectionClient,
  type ConnectionInputs,
  type ConnectionModel,
} from '../../../../src/features/network/connections/model.ts';
import {mapLayout} from '../../../../src/features/network/map.ts';
import {manifestMap} from '../../../../src/providers/integration-manifests.ts';
import type {UnifiDevice, UnifiInputs, UnifiKind} from '../../../../src/providers/unifi-network.ts';

const manifests = manifestMap([
  {domain: 'acme_tag', iotClass: 'local_push', dependencies: ['bluetooth_adapters']},
  {domain: 'acme_cloud', iotClass: 'cloud_polling', dependencies: []},
]);

const equipment = (id: string, kind: UnifiKind, n: number, uplink: number | null): UnifiDevice => ({
  id,
  kind,
  name: id,
  controllerName: '',
  mac: `aa:bb:cc:00:00:0${n}`,
  model: null,
  state: 'online',
  upSince: null,
  cpu: null,
  memory: null,
  temperature: null,
  clients: null,
  uplink: uplink === null ? null : `aa:bb:cc:00:00:0${uplink}`,
  ports: [],
});

const unifi: UnifiInputs = {
  devices: [
    equipment('gw', 'gateway', 1, null),
    equipment('sw', 'switch', 2, 1),
    equipment('ap1', 'ap', 3, 2),
    equipment('ap2', 'ap', 4, 2),
  ],
  wlans: [],
  latency: [],
  clients: {connected: 0, total: 0},
  wired: [],
  updates: [],
};

/** Devices with one entity of a platform each; `via` is the via device. */
const houseOf = (
  list: [string, string, string, string?][],
  extra: Partial<ConnectionInputs> = {},
): ConnectionInputs => {
  const registries: Registries = {devices: {}, entities: {}};
  const states: HassEntities = {};
  for (const [id, name, platform, via] of list) {
    const row: DeviceRegistryEntry = {id, name, via_device_id: via ?? null};
    if (platform === 'thread-end') row.connections = [['thread', `${id}-ext`]];
    registries.devices![id] = row;
    registries.entities![`sensor.${id}`] = {
      entity_id: `sensor.${id}`,
      device_id: id,
      platform: platform === 'thread-end' ? 'matter' : platform,
    };
    states[`sensor.${id}`] = {
      entity_id: `sensor.${id}`,
      state: 'on',
      attributes: {},
      last_changed: '2026-12-09T12:00:00Z',
      last_updated: '2026-12-09T12:00:00Z',
      context: {id: '', parent_id: null, user_id: null},
    };
  }
  return {
    registries,
    states,
    manifests,
    unifi: null,
    names: {name: id => registries.devices![id]?.name ?? id},
    ...extra,
  };
};

const small: [string, string, string, string?][] = [
  ['den', 'Den speaker', 'otbr'],
  ['kb', 'Kitchen bulb', 'thread-end', 'den'],
  ['hm', 'Hall motion', 'thread-end', 'den'],
  ['fd', 'Front door', 'thread-end'],
  ['z0', 'Office plug', 'zha'],
  ['z1', 'Den blind', 'zha'],
  ['z2', 'Living lamp', 'zha'],
  ['z3', 'Porch lamp', 'zha'],
  ['b1', 'Plant sensor', 'acme_tag'],
  ['b2', 'Porch temp', 'acme_tag'],
  ['c1', 'Weather', 'acme_cloud'],
  ['c2', 'Car', 'acme_cloud'],
];

const wifi = (id: string, name: string, via: string, link: 'wifi' | 'ethernet' = 'wifi'): ConnectionClient => ({
  id,
  name,
  link,
  via,
  state: 'online',
  lastSeen: null,
});
const phones = (via: string, n: number, link: 'wifi' | 'ethernet' = 'wifi') =>
  Array.from({length: n}, (_, i) => wifi(`${via}.${link}.${i}`, `Phone ${via}${i}`, via, link));

const house = (extra: Partial<ConnectionInputs> = {}) => connectionTree(houseOf(small, {unifi, ...extra}));
const folded = (extra: Partial<ConnectionInputs> = {}, open: string[] = []) =>
  connectionView(house(extra), {open: new Set(open)});

const at = (layout: ConnectionLayout, id: string): LayoutNode => layout.nodes.find(node => node.id === id)!;
const right = (n: LayoutNode) => n.x + n.width;
const bottom = (n: LayoutNode) => n.y + n.height;

describe('connectionLayout: Home Assistant and the equipment', () => {
  const model = folded();
  const layout = connectionLayout(model, 0);

  test('Home Assistant is at the top, centred over the drawing', () => {
    const home = at(layout, HOME_ID);
    expect(home).toMatchObject({y: LAYOUT.margin, width: LAYOUT.home.width, height: LAYOUT.home.height});
    const rest = layout.nodes.filter(node => node.id !== HOME_ID);
    const middle = (Math.min(...rest.map(n => n.x)) + Math.max(...rest.map(right))) / 2;
    expect(home.x + home.width / 2).toBe(middle);
  });

  test('the equipment is #284 layout moved as one piece: the same distances, the same layers', () => {
    const geometry = mapLayout(unifi.devices);
    const dx = at(layout, 'gw').x - geometry.nodes[0].x;
    const dy = at(layout, 'gw').y - geometry.nodes[0].y;
    for (const {id, x, y} of geometry.nodes) {
      expect(at(layout, id)).toMatchObject({
        x: x + dx,
        y: y + dy,
        width: LAYOUT.node.width,
        height: LAYOUT.node.height,
      });
    }
  });

  test('the first layer under Home Assistant is one row: the gateway and the head of every branch', () => {
    const roots = model.byId.get(HOME_ID)!.children;
    expect(new Set(roots.map(id => at(layout, id).y)).size).toBe(1);
    expect(at(layout, 'gw').y).toBeGreaterThanOrEqual(bottom(at(layout, HOME_ID)) + 1);
  });

  test('the branches are columns to the right of the equipment, in the order of the model', () => {
    const roots = model.byId
      .get(HOME_ID)!
      .children.slice(1)
      .map(id => at(layout, id));
    const equipmentRight = Math.max(...['gw', 'sw', 'ap1', 'ap2'].map(id => right(at(layout, id))));
    expect(roots[0].x).toBeGreaterThan(equipmentRight);
    roots.slice(1).forEach((root, n) => expect(root.x).toBeGreaterThan(right(roots[n])));
  });

  test('a branch is a column: its devices are a rail under its head, in the order of the model', () => {
    const head = at(layout, 'den');
    const kids = ['hm', 'kb'].map(id => at(layout, id));
    expect(kids[0]).toMatchObject({x: head.x + LAYOUT.indent, width: LAYOUT.leaf.width, height: LAYOUT.leaf.height});
    expect(kids[0].y).toBeGreaterThan(bottom(head));
    expect(kids[1].y).toBe(kids[0].y + LAYOUT.leaf.height + LAYOUT.rail);
    expect(kids[1].x).toBe(kids[0].x);
  });

  test('every node but Home Assistant has one line, from its parent, with the kind the model gives it', () => {
    const lines = layout.edges.map(edge => edge.to);
    expect(lines.sort()).toEqual(
      model.nodes
        .filter(node => node.id !== HOME_ID)
        .map(node => node.id)
        .sort(),
    );
    for (const edge of layout.edges) {
      const node = model.byId.get(edge.to)!;
      expect(edge.from).toBe(node.parent);
      expect(edge.via).toBe(node.via);
      expect(edge.path).toMatch(/^M[\d.]+ [\d.]+(?:[VH][\d.]+)+$/);
    }
  });

  test('the elbow of an equipment line turns half way between the layers, a straight one is straight', () => {
    const sw = at(layout, 'sw');
    const ap1 = at(layout, 'ap1');
    const straight = layout.edges.find(edge => edge.to === 'sw')!;
    expect(straight.path).toBe(`M${sw.x + sw.width / 2} ${bottom(at(layout, 'gw'))}V${sw.y}`);
    const elbow = layout.edges.find(edge => edge.to === 'ap1')!;
    const mid = bottom(sw) + (ap1.y - bottom(sw)) / 2;
    expect(elbow.path).toBe(`M${sw.x + sw.width / 2} ${bottom(sw)}V${mid}H${ap1.x + ap1.width / 2}V${ap1.y}`);
  });

  test('the same model gives the same layout', () => {
    expect(connectionLayout(folded(), 0)).toEqual(layout);
  });
});

describe('connectionLayout: the width', () => {
  const model = folded();
  const natural = connectionLayout(model, 0);

  test('the drawing is as wide as it needs to be, and a narrower box does not squeeze it', () => {
    expect(natural.width).toBe(Math.max(...natural.nodes.map(right)) + LAYOUT.margin);
    expect(connectionLayout(model, 100).width).toBe(natural.width);
  });

  test('a wider box centres the drawing in it', () => {
    const wide = connectionLayout(model, natural.width + 101);
    expect(wide.width).toBe(natural.width + 101);
    const shift = at(wide, 'gw').x - at(natural, 'gw').x;
    expect(shift).toBe(50);
    for (const node of natural.nodes) expect(at(wide, node.id).x).toBe(node.x + shift);
    expect(wide.height).toBe(natural.height);
    expect(wide.edges.map(edge => edge.path)).not.toEqual(natural.edges.map(edge => edge.path));
  });
});

describe('connectionLayout: no UniFi', () => {
  const tree = connectionTree(houseOf(small));
  const model = connectionView(tree);
  const layout = connectionLayout(model, 0);

  test('the branches start at the left edge, under Home Assistant, with no equipment layer', () => {
    expect(tree.equipment).toBe(false);
    const roots = layout.nodes.filter(node => node.id !== HOME_ID && model.byId.get(node.id)!.parent === HOME_ID);
    expect(Math.min(...roots.map(node => node.x))).toBe(LAYOUT.margin);
    expect(layout.captions.map(caption => caption.caption)).not.toContain('equipment');
  });

  test('a house with only Home Assistant is one box', () => {
    const alone = connectionLayout(
      connectionTree({registries: {}, states: {}, manifests: null, unifi: null, names: {name: id => id}}),
      0,
    );
    expect(alone.nodes).toEqual([
      {
        id: HOME_ID,
        x: LAYOUT.margin,
        y: LAYOUT.margin,
        width: LAYOUT.home.width,
        height: LAYOUT.home.height,
        leaf: false,
      },
    ]);
    expect(alone.edges).toEqual([]);
    expect(alone.width).toBe(LAYOUT.home.width + 2 * LAYOUT.margin);
  });

  test('a branch narrower than Home Assistant is centred under it', () => {
    const one = connectionLayout(connectionTree(houseOf([['c1', 'Weather', 'acme_cloud']])), 0);
    const home = at(one, HOME_ID);
    const group = at(one, '@group:cloud');
    expect(group.x + group.width / 2).toBe(home.x + home.width / 2);
  });
});

describe('connectionLayout: the captions', () => {
  test('one for the equipment and clients, and one for each radio at its first column', () => {
    const layout = connectionLayout(folded(), 0);
    expect(layout.captions.map(caption => caption.caption)).toEqual([
      'equipment',
      'thread',
      'zigbee',
      'bluetooth',
      'cloud',
    ]);
    const thread = layout.captions.find(caption => caption.caption === 'thread')!;
    expect(thread.x).toBe(at(layout, 'den').x);
    expect(thread.y).toBeGreaterThan(Math.max(...layout.nodes.map(bottom)));
    expect(layout.height).toBeGreaterThan(thread.y);
  });
});

describe('connectionLayout: the count node and the opening in place', () => {
  test('a folded hub is its head and one count node on the rail; opened it is its devices', () => {
    const closed = connectionLayout(folded(), 0);
    const count = at(closed, '@count:@group:zigbee');
    const head = at(closed, '@group:zigbee');
    expect(count).toMatchObject({x: head.x + LAYOUT.indent, leaf: true});
    expect(count.y).toBe(bottom(head) + LAYOUT.rail);
    const open = connectionLayout(folded({}, ['@group:zigbee']), 0);
    expect(open.nodes.some(node => node.id.startsWith('@count:@group:zigbee'))).toBe(false);
    expect(open.nodes.length).toBeGreaterThan(closed.nodes.length);
    expect(open.height).toBeGreaterThan(closed.height);
  });

  test('a rail of devices that have devices of their own indents each level and widens its column', () => {
    const model = connectionTree(
      houseOf([
        ['bridge', 'Den bridge', 'acme_tag'],
        ['bulb', 'Den bulb', 'acme_tag', 'bridge'],
        ['strip', 'Den strip', 'acme_tag', 'bulb'],
      ]),
    );
    const layout = connectionLayout(model, 0);
    const [bridge, bulb, strip] = ['bridge', 'bulb', 'strip'].map(id => at(layout, id));
    expect(bulb.x).toBe(bridge.x + LAYOUT.indent);
    expect(strip.x).toBe(bulb.x + LAYOUT.indent);
    expect(strip.y).toBeGreaterThan(bottom(bulb));
    const edge = layout.edges.find(line => line.to === 'strip')!;
    expect(edge.path).toBe(`M${bulb.x + LAYOUT.railX} ${bottom(bulb)}V${strip.y + strip.height / 2}H${strip.x}`);
    const group = at(layout, '@group:bluetooth');
    expect(layout.width).toBeGreaterThanOrEqual(right(strip) + LAYOUT.margin);
    expect(group.x).toBeLessThanOrEqual(bridge.x);
  });
});

describe('connectionLayout: the clients of the equipment', () => {
  const clients = [...phones('ap1', 2), ...phones('ap2', 5), ...phones('sw', 2, 'ethernet')];
  const model = folded({clients});
  const layout = connectionLayout(model, 0);

  test('the clients are in a band under the deepest layer of the equipment, side by side, each under its own equipment', () => {
    const lowest = Math.max(...['gw', 'sw', 'ap1', 'ap2'].map(id => bottom(at(layout, id))));
    const first = at(layout, 'ap1.wifi.0');
    expect(first.y).toBeGreaterThan(lowest);
    expect(at(layout, '@count:ap2').y).toBe(first.y);
    expect(at(layout, 'sw.ethernet.0').y).toBe(first.y);
    // in the order the equipment is drawn left to right (a switch is centred over its access points), never overlapping
    const blocks = ['ap1', 'sw', 'ap2'].map(id =>
      at(
        layout,
        model.byId.get(id)!.children.find(kid => !['ap1', 'ap2'].includes(kid))!,
      ),
    );
    const xs = blocks.map(block => block.x);
    expect(xs[1]).toBeGreaterThan(xs[0]);
    expect(xs[2]).toBeGreaterThan(xs[1]);
  });

  test("the line of a client of a leaf is an elbow from the equipment's foot to the rail; that of a client of a switch leaves its side", () => {
    const ap1 = at(layout, 'ap1');
    const phone = at(layout, 'ap1.wifi.0');
    const line = layout.edges.find(edge => edge.to === 'ap1.wifi.0')!;
    expect(line.path.startsWith(`M${ap1.x + ap1.width / 2} ${bottom(ap1)}V`)).toBe(true);
    expect(line.path.endsWith(`H${phone.x}`)).toBe(true);
    const sw = at(layout, 'sw');
    const wired = layout.edges.find(edge => edge.to === 'sw.ethernet.0')!;
    expect(wired.path.startsWith(`M${right(sw)} ${sw.y + sw.height / 2}H`)).toBe(true);
    const lane = Number(/^M[\d.]+ [\d.]+H([\d.]+)/.exec(wired.path)![1]);
    expect(lane).toBeGreaterThan(Math.max(...['sw', 'ap1', 'ap2'].map(id => right(at(layout, id)))));
  });

  test('the branches start to the right of the clients', () => {
    const farthest = Math.max(
      ...layout.nodes.filter(node => /\./.test(node.id) || node.id.startsWith('@count:ap')).map(right),
    );
    expect(at(layout, 'den').x).toBeGreaterThan(farthest);
  });
});

/** The segments of a path `M x y` followed by `V y` and `H x` steps. */
function segments(path: string): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  const [, mx, my, rest] = /^M([\d.]+) ([\d.]+)(.*)$/.exec(path)!;
  let x = Number(mx);
  let y = Number(my);
  for (const [, kind, value] of rest.matchAll(/([VH])([\d.]+)/g)) {
    const next: [number, number] = kind === 'V' ? [x, Number(value)] : [Number(value), y];
    out.push([x, y, next[0], next[1]]);
    [x, y] = next;
  }
  return out;
}

/** Whether a segment passes through the inside of a box (touching its edge is allowed). */
const crosses = ([x1, y1, x2, y2]: [number, number, number, number], box: LayoutNode): boolean =>
  Math.max(x1, x2) > box.x &&
  Math.min(x1, x2) < right(box) &&
  Math.max(y1, y2) > box.y &&
  Math.min(y1, y2) < bottom(box);

describe.each<[string, () => ConnectionModel]>([
  ['the small house', () => folded()],
  ['the small house with its branches opened', () => folded({}, ['@group:zigbee', '@group:cloud', 'den'])],
  [
    'with clients',
    () =>
      folded({
        clients: [
          ...phones('ap1', 2),
          ...phones('ap2', 5),
          ...phones('sw', 5, 'ethernet'),
          ...phones('gw', 1, 'ethernet'),
        ],
      }),
  ],
  [
    'with clients opened',
    () => folded({clients: [...phones('ap2', 6), ...phones('sw', 4, 'ethernet')]}, ['ap2', 'sw']),
  ],
  ['without UniFi', () => connectionView(connectionTree(houseOf(small)))],
  ['a filtered view', () => connectionView(house(), {filter: {links: new Set(['thread', 'ethernet'])}})],
])('connectionLayout properties: %s', (_name, make) => {
  const model = make();
  const layout = connectionLayout(model, 0);

  test('every node of the model is placed, once', () => {
    expect(layout.nodes.map(node => node.id).sort()).toEqual(model.nodes.map(node => node.id).sort());
  });

  test('no two boxes overlap', () => {
    layout.nodes.forEach((a, n) =>
      layout.nodes.slice(n + 1).forEach(b => {
        const apart = right(a) <= b.x || right(b) <= a.x || bottom(a) <= b.y || bottom(b) <= a.y;
        expect(apart, `${a.id} and ${b.id}`).toBe(true);
      }),
    );
  });

  test('everything is inside the drawing', () => {
    for (const node of layout.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(LAYOUT.margin);
      expect(node.y).toBeGreaterThanOrEqual(LAYOUT.margin);
      expect(right(node)).toBeLessThanOrEqual(layout.width - LAYOUT.margin);
      expect(bottom(node)).toBeLessThanOrEqual(layout.height);
    }
  });

  test('no line passes through a box that is not one of its ends', () => {
    for (const edge of layout.edges) {
      for (const box of layout.nodes.filter(node => node.id !== edge.from && node.id !== edge.to)) {
        for (const segment of segments(edge.path))
          expect(crosses(segment, box), `${edge.to} through ${box.id}`).toBe(false);
      }
    }
  });

  test('the lines of two parents never run along each other (two lines on one stretch could not be told apart)', () => {
    const runs = layout.edges.flatMap(edge =>
      segments(edge.path).map(segment => ({from: edge.from, to: edge.to, segment})),
    );
    runs.forEach((a, n) =>
      runs.slice(n + 1).forEach(b => {
        if (a.from === b.from) return;
        const [ax1, ay1, ax2, ay2] = a.segment;
        const [bx1, by1, bx2, by2] = b.segment;
        const alongY = ay1 === ay2 && by1 === by2 && ay1 === by1;
        const alongX = ax1 === ax2 && bx1 === bx2 && ax1 === bx1;
        const shared = alongY
          ? Math.min(Math.max(ax1, ax2), Math.max(bx1, bx2)) - Math.max(Math.min(ax1, ax2), Math.min(bx1, bx2))
          : alongX
            ? Math.min(Math.max(ay1, ay2), Math.max(by1, by2)) - Math.max(Math.min(ay1, ay2), Math.min(by1, by2))
            : 0;
        expect(shared > 0, `${a.to} along ${b.to}`).toBe(false);
      }),
    );
  });
});
