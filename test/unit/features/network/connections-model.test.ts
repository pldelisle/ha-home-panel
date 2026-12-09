// The connection map's model (spec 54, ticket 2): connectionTree, connectionView, connectionModel, pathOf and searchOf over literal registries with made-up devices, at the registries seam.
// A small house of every kind (UniFi equipment, Thread with a named border router and one without, a Zigbee coordinator with no entity, Bluetooth, cloud, the local network), the same house
// without UniFi, the count node and its opening, the filters keeping each match's path, the search, and `known` under three devices. Every instant is fixed: nothing reads the clock.
import {describe, expect, test} from 'vitest';
import type {DeviceRegistryEntry, HassEntities, Registries} from '../../../../src/core/hass.ts';
import {
  HOME_ID,
  connectionModel,
  connectionTree,
  connectionView,
  pathOf,
  searchOf,
  type ConnectionClient,
  type ConnectionInputs,
  type ConnectionModel,
} from '../../../../src/features/network/connections/model.ts';
import {manifestMap} from '../../../../src/providers/integration-manifests.ts';
import type {UnifiDevice, UnifiInputs, UnifiKind, UnifiState} from '../../../../src/providers/unifi-network.ts';

const T0 = Date.parse('2026-12-09T12:00:00Z');
const iso = (minutesAgo: number) => new Date(T0 - minutesAgo * 60_000).toISOString();

const manifests = manifestMap([
  {domain: 'acme_tag', iotClass: 'local_push', dependencies: ['bluetooth_adapters']},
  {domain: 'acme_cloud', iotClass: 'cloud_polling', dependencies: []},
  {domain: 'acme_lamp', iotClass: 'local_polling', dependencies: []},
]);

/** An equipment device: its MAC is `aa:bb:cc:00:00:0<n>` and its uplink the MAC of the device above it. */
const equipment = (
  id: string,
  kind: UnifiKind,
  n: number,
  uplink: number | null,
  state: UnifiState = 'online',
): UnifiDevice => ({
  id,
  kind,
  name: id === 'gw' ? 'Gateway' : id === 'sw' ? 'Main switch' : id === 'ap1' ? 'Hallway AP' : 'Upstairs AP',
  controllerName: '',
  mac: `aa:bb:cc:00:00:0${n}`,
  model: null,
  state,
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
    equipment('ap2', 'ap', 4, 2, 'offline'),
  ],
  wlans: [],
  latency: [],
  clients: {connected: 0, total: 0},
  wired: [],
  updates: [],
};

interface Row {
  device: DeviceRegistryEntry;
  platform?: string;
  /** The entity states, newest first: `[state, minutes ago]`; one entity each. */
  states?: [string, number][];
}

/** The inputs of a house from its rows: each device with a platform has the entities its states list (one entity of that platform by default, online, seen now). */
function houseOf(rows: Row[], extra: Partial<ConnectionInputs> = {}): ConnectionInputs {
  const registries: Registries = {devices: {}, entities: {}};
  const states: HassEntities = {};
  for (const {device, platform, states: list = platform ? [['on', 0]] : []} of rows) {
    registries.devices![device.id] = device;
    list.forEach(([state, minutes], n) => {
      const id = `sensor.${device.id}_${n}`;
      registries.entities![id] = {entity_id: id, device_id: device.id, platform: platform ?? 'acme_lamp'};
      states[id] = {
        entity_id: id,
        state,
        attributes: {},
        last_changed: iso(minutes),
        last_updated: iso(minutes),
        context: {id: '', parent_id: null, user_id: null},
      };
    });
  }
  return {
    registries,
    states,
    manifests,
    unifi: null,
    names: {name: (id: string) => registries.devices![id]?.name ?? id},
    ...extra,
  };
}

const device = (id: string, name: string, extra: Partial<DeviceRegistryEntry> = {}): DeviceRegistryEntry => ({
  id,
  name,
  ...extra,
});

/** A Matter device the registry says is on Thread (its `thread` connection): a Thread end device, which is no border router. */
const threadDevice = (id: string, name: string, extra: Partial<DeviceRegistryEntry> = {}): DeviceRegistryEntry =>
  device(id, name, {connections: [['thread', `${id}-ext`]], ...extra});

/** The small house: every kind of link, named by what a household would call it. */
const rows = (): Row[] => [
  // UniFi's own devices: their platform, so the model must not draw them twice
  {device: device('gw', 'Gateway'), platform: 'unifi'},
  {device: device('sw', 'Main switch'), platform: 'unifi'},
  {device: device('ap1', 'Hallway AP'), platform: 'unifi'},
  {device: device('ap2', 'Upstairs AP'), platform: 'unifi', states: [['unavailable', 30]]},
  {device: device('port', 'Port 3', {parent_device_id: 'sw'}), platform: 'unifi'},
  // Thread: a named border router with two devices behind it, and two with no router known
  {device: device('den', 'Den speaker'), platform: 'otbr'},
  {device: threadDevice('kb', 'Kitchen bulb', {via_device_id: 'den'}), platform: 'matter', states: [['on', 2]]},
  {device: threadDevice('hm', 'Hall motion', {via_device_id: 'den'}), platform: 'matter'},
  {device: threadDevice('fd', 'Front door'), platform: 'matter'},
  {device: threadDevice('gd', 'Garage door'), platform: 'matter', states: [['unavailable', 45]]},
  // Zigbee: a coordinator with no entity and five devices behind it
  {device: device('zc', 'Zigbee stick')},
  ...['Office plug', 'Den blind', 'Living lamp', 'Porch lamp', 'Hall plug'].map((name, n): Row => ({
    device: device(`z${n}`, name, {via_device_id: 'zc'}),
    platform: 'zha',
  })),
  // Bluetooth, cloud, the local network
  {device: device('b1', 'Plant sensor'), platform: 'acme_tag'},
  {device: device('b2', 'Porch temp'), platform: 'acme_tag'},
  {device: device('c1', 'Weather'), platform: 'acme_cloud'},
  {device: device('c2', 'Car'), platform: 'acme_cloud'},
  {device: device('lp', 'Hall printer'), platform: 'acme_lamp'},
  // what the owner's rule leaves out
  {device: device('rack', 'Rack unit', {model: 'DiskStation DS1'}), platform: 'acme_lamp'},
];

const inputs = (extra: Partial<ConnectionInputs> = {}) => houseOf(rows(), {unifi, ...extra});
const idsOf = (model: ConnectionModel) => model.nodes.map(node => node.id);
const node = (model: ConnectionModel, id: string) => model.byId.get(id)!;
const kidsOf = (model: ConnectionModel, id: string) => node(model, id).children;

describe('connectionTree: the house under Home Assistant', () => {
  const tree = connectionTree(inputs());

  test('Home Assistant is the root, and every other node has a parent that is in the tree', () => {
    expect(tree.nodes[0]).toMatchObject({id: HOME_ID, role: 'home', parent: null, via: null, depth: 0});
    for (const {id, parent} of tree.nodes.slice(1)) {
      expect(tree.byId.has(parent!), id).toBe(true);
      expect(node(tree, parent!).children).toContain(id);
    }
  });

  test('the equipment layer is #284 tree: the gateway under Home Assistant, the switch under it, the access points under the switch', () => {
    expect(tree.equipment).toBe(true);
    expect(node(tree, 'gw')).toMatchObject({role: 'equipment', parent: HOME_ID, via: 'network', link: 'ethernet'});
    expect(node(tree, 'sw')).toMatchObject({parent: 'gw', via: 'ethernet', link: 'ethernet'});
    expect(kidsOf(tree, 'sw')).toEqual(['ap1', 'ap2']);
    expect(node(tree, 'ap2')).toMatchObject({state: 'offline', via: 'ethernet'});
  });

  test('an access point meshed to another is Wi-Fi; a device whose uplink is not known is a dotted path-unknown edge', () => {
    const meshed = connectionTree(
      inputs({
        unifi: {
          ...unifi,
          devices: [
            equipment('gw', 'gateway', 1, null),
            equipment('ap1', 'ap', 3, 1),
            equipment('ap2', 'ap', 4, 3),
            {...equipment('sw', 'switch', 2, null), uplink: 'aa:bb:cc:99:99:99'},
          ],
        },
      }),
    );
    expect(node(meshed, 'ap2')).toMatchObject({parent: 'ap1', via: 'wifi', link: 'wifi'});
    expect(node(meshed, 'sw')).toMatchObject({parent: 'gw', via: 'unknown', link: 'ethernet'});
  });

  test('the equipment is not drawn twice, and a port child device of a switch is no device', () => {
    expect(idsOf(tree).filter(id => ['gw', 'sw', 'ap1', 'ap2', 'port'].includes(id))).toEqual([
      'gw',
      'sw',
      'ap1',
      'ap2',
    ]);
  });

  test('a Thread device hangs off a named border router only where its via device says so', () => {
    expect(node(tree, 'den')).toMatchObject({parent: HOME_ID, via: 'network', link: 'thread', coordinator: true});
    expect(node(tree, 'kb')).toMatchObject({parent: 'den', via: 'thread'});
    expect(node(tree, 'hm')).toMatchObject({parent: 'den', via: 'thread'});
  });

  test('a Thread device with no router known hangs under the Thread group with a path-unknown edge, never an invented parent', () => {
    expect(node(tree, '@group:thread')).toMatchObject({
      role: 'group',
      branch: 'thread',
      parent: HOME_ID,
      via: 'unknown',
    });
    expect(node(tree, 'fd')).toMatchObject({parent: '@group:thread', via: 'unknown', link: 'thread'});
    expect(node(tree, 'gd')).toMatchObject({parent: '@group:thread', via: 'unknown', state: 'offline'});
  });

  test('a Zigbee coordinator with no entity is the hub of the devices that hang off it', () => {
    expect(node(tree, 'zc')).toMatchObject({
      role: 'device',
      link: 'zigbee',
      coordinator: true,
      parent: HOME_ID,
      via: 'network',
    });
    expect(kidsOf(tree, 'zc')).toHaveLength(5);
    expect(node(tree, 'z0')).toMatchObject({parent: 'zc', via: 'zigbee', link: 'zigbee'});
    expect(tree.byId.has('@group:zigbee')).toBe(false);
  });

  test('Bluetooth devices hang off a Bluetooth group, the local network under its own, the cloud under one group', () => {
    expect(kidsOf(tree, '@group:bluetooth')).toEqual(['b1', 'b2']);
    expect(node(tree, 'b1')).toMatchObject({via: 'bluetooth', link: 'bluetooth'});
    expect(kidsOf(tree, '@group:network')).toEqual(['lp']);
    expect(node(tree, 'lp')).toMatchObject({via: 'network', link: 'network'});
    expect(node(tree, '@group:cloud')).toMatchObject({via: 'cloud', devices: 2});
    expect(kidsOf(tree, '@group:cloud')).toEqual(['c2', 'c1']);
    expect(node(tree, 'c1')).toMatchObject({via: 'cloud', link: 'cloud'});
  });

  test('nothing about the NAS is drawn', () => {
    expect(tree.byId.has('rack')).toBe(false);
  });

  test('the branches under Home Assistant are in a fixed order: the equipment, Thread, Zigbee, Bluetooth, the network, the cloud', () => {
    expect(kidsOf(tree, HOME_ID)).toEqual([
      'gw',
      'den',
      '@group:thread',
      'zc',
      '@group:bluetooth',
      '@group:network',
      '@group:cloud',
    ]);
  });

  test('a device has its state and the moment it was last seen from its entities', () => {
    expect(node(tree, 'kb')).toMatchObject({state: 'online', lastSeen: T0 - 2 * 60_000});
    // an offline one was last seen when its entities went unavailable
    expect(node(tree, 'gd')).toMatchObject({state: 'offline', lastSeen: T0 - 45 * 60_000});
    // equipment says its own state; the moment comes from its entities
    expect(node(tree, 'ap2')).toMatchObject({state: 'offline', lastSeen: T0 - 30 * 60_000});
    // a coordinator with no entity has neither
    expect(node(tree, 'zc')).toMatchObject({state: 'unknown', lastSeen: null});
  });

  test('a device is named by the resolver; a group and the root carry no name', () => {
    expect(node(tree, 'kb').name).toBe('Kitchen bulb');
    expect(node(tree, '@group:cloud').name).toBeNull();
    expect(node(tree, HOME_ID).name).toBeNull();
  });

  test('every node counts the devices below it, and the tree counts every device by link and the offline ones', () => {
    expect(node(tree, 'den').devices).toBe(2);
    expect(node(tree, 'zc').devices).toBe(5);
    expect(node(tree, 'gw').devices).toBe(3);
    expect(node(tree, HOME_ID).devices).toBe(tree.counts.total);
    expect(tree.counts).toEqual({
      total: 20,
      offline: 2,
      byLink: {ethernet: 4, wifi: 0, thread: 5, zigbee: 6, zwave: 0, bluetooth: 2, cloud: 2, network: 1},
    });
    expect(tree.known).toBe(true);
  });

  test('the tree is in pre-order, so a parent comes before its children, and the same registries give the same tree', () => {
    const order = idsOf(tree);
    for (const {id, parent} of tree.nodes.slice(1)) expect(order.indexOf(parent!)).toBeLessThan(order.indexOf(id));
    expect(connectionTree(inputs())).toEqual(tree);
  });
});

describe('connectionTree: a house with no UniFi', () => {
  const tree = connectionTree(houseOf(rows().slice(5)));

  test('the branches hang straight off Home Assistant and the equipment is unknown', () => {
    expect(tree.equipment).toBe(false);
    expect(kidsOf(tree, HOME_ID)).toEqual([
      'den',
      '@group:thread',
      'zc',
      '@group:bluetooth',
      '@group:network',
      '@group:cloud',
    ]);
    expect(node(tree, 'den').parent).toBe(HOME_ID);
  });

  test('UniFi inputs with no gateway are no equipment layer either, and the devices are then local-network devices', () => {
    const noGateway = connectionTree(
      houseOf(rows(), {unifi: {...unifi, devices: [equipment('sw', 'switch', 2, null), equipment('ap1', 'ap', 3, 2)]}}),
    );
    expect(noGateway.equipment).toBe(false);
    expect(node(noGateway, 'ap1')).toMatchObject({role: 'device', parent: '@group:network', link: 'network'});
    expect(noGateway.byId.has('port')).toBe(false);
  });

  test('a layer with no device is not drawn: one link type gives one branch', () => {
    const cloudOnly = connectionTree(
      houseOf([
        {device: device('c1', 'Weather'), platform: 'acme_cloud'},
        {device: device('c2', 'Car'), platform: 'acme_cloud'},
      ]),
    );
    expect(idsOf(cloudOnly)).toEqual([HOME_ID, '@group:cloud', 'c2', 'c1']);
  });

  test('registries with nothing in them are Home Assistant alone, and not known', () => {
    const empty = connectionTree({registries: {}, states: {}, manifests: null, unifi: null, names: {name: id => id}});
    expect(idsOf(empty)).toEqual([HOME_ID]);
    expect(empty.known).toBe(false);
    expect(empty.counts.total).toBe(0);
  });
});

describe('connectionTree: what the states say', () => {
  const lamp = (extra: Partial<Row> = {}): Row => ({device: device('d', 'Hall lamp'), platform: 'acme_lamp', ...extra});

  test('an entity with no state, a disabled one and one of no device say nothing; a device with only those is unknown', () => {
    const house = houseOf([lamp()]);
    house.registries.entities!['sensor.d_ghost'] = {entity_id: 'sensor.d_ghost', device_id: 'd', platform: 'acme_lamp'};
    house.registries.entities!['sensor.d_off'] = {
      entity_id: 'sensor.d_off',
      device_id: 'd',
      platform: 'acme_lamp',
      disabled_by: 'user',
    };
    house.registries.entities!['sensor.loose'] = {entity_id: 'sensor.loose', platform: 'acme_lamp'};
    house.states['sensor.d_off'] = {...house.states['sensor.d_0'], entity_id: 'sensor.d_off', state: 'unavailable'};
    expect(node(connectionTree(house), 'd')).toMatchObject({state: 'online', lastSeen: T0});
    delete house.states['sensor.d_0'];
    expect(node(connectionTree(house), 'd')).toMatchObject({state: 'unknown', lastSeen: null});
  });

  test('a moment that is no date is no moment seen', () => {
    const house = houseOf([lamp()]);
    house.states['sensor.d_0'] = {...house.states['sensor.d_0'], last_updated: 'not a date'};
    expect(node(connectionTree(house), 'd')).toMatchObject({state: 'online', lastSeen: null});
  });

  test('an online device was last seen at the newest of its entities, an offline one when the last of them went away', () => {
    const online = connectionTree(
      houseOf([
        lamp({
          states: [
            ['on', 20],
            ['off', 5],
            ['unavailable', 1],
          ],
        }),
      ]),
    );
    expect(node(online, 'd')).toMatchObject({state: 'online', lastSeen: T0 - 5 * 60_000});
    const offline = connectionTree(
      houseOf([
        lamp({
          states: [
            ['unavailable', 20],
            ['unavailable', 8],
          ],
        }),
      ]),
    );
    expect(node(offline, 'd')).toMatchObject({state: 'offline', lastSeen: T0 - 8 * 60_000});
  });

  test('equipment whose state is unknown is unknown, one upgrading is online', () => {
    const states = (state: UnifiState) => ({
      ...unifi,
      devices: [equipment('gw', 'gateway', 1, null), {...equipment('sw', 'switch', 2, 1), state}],
    });
    expect(node(connectionTree(houseOf([], {unifi: states('unknown')})), 'sw').state).toBe('unknown');
    expect(node(connectionTree(houseOf([], {unifi: states('upgrading')})), 'sw').state).toBe('online');
  });

  test('two devices of one name keep one order, by id', () => {
    const twins = connectionTree(
      houseOf([
        {device: device('b', 'Hall lamp'), platform: 'acme_lamp'},
        {device: device('a', 'Hall lamp'), platform: 'acme_lamp'},
      ]),
    );
    expect(kidsOf(twins, '@group:network')).toEqual(['a', 'b']);
  });
});

describe('connectionTree: where Zigbee devices with no via device go', () => {
  const zigbee = (n: number): Row => ({device: device(`z${n}`, `Lamp ${n}`), platform: 'zha'});

  test('under the one coordinator the house has, with no via device saying so', () => {
    const tree = connectionTree(
      houseOf([
        {device: device('stick', 'Den stick')},
        {device: device('z9', 'Lamp 9', {via_device_id: 'stick'}), platform: 'zha'},
        zigbee(1),
      ]),
    );
    expect(node(tree, 'z1')).toMatchObject({parent: 'stick', via: 'zigbee'});
  });

  test('under a Zigbee group when the house has no coordinator or two', () => {
    const none = connectionTree(houseOf([zigbee(1), zigbee(2)]));
    expect(node(none, '@group:zigbee')).toMatchObject({parent: HOME_ID, via: 'network', branch: 'zigbee'});
    expect(node(none, 'z1')).toMatchObject({parent: '@group:zigbee', via: 'zigbee'});
    const two = connectionTree(
      houseOf([
        {device: device('s1', 'Den stick')},
        {device: device('s2', 'Hall stick')},
        {device: device('a', 'Lamp A', {via_device_id: 's1'}), platform: 'zha'},
        {device: device('b', 'Lamp B', {via_device_id: 's2'}), platform: 'zha'},
        zigbee(1),
      ]),
    );
    expect(node(two, 'z1').parent).toBe('@group:zigbee');
  });

  test('Z-Wave has its own coordinator and group', () => {
    const tree = connectionTree(
      houseOf([
        {device: device('lock', 'Front lock'), platform: 'zwave_js'},
        {device: device('dim', 'Hall dimmer'), platform: 'zwave_js'},
      ]),
    );
    expect(node(tree, '@group:zwave')).toMatchObject({branch: 'zwave', devices: 2});
    expect(tree.counts.byLink.zwave).toBe(2);
  });
});

describe('connectionTree: parents the registry gives', () => {
  test('a device whose via device is not drawn has no known parent: it goes to its group, with a path-unknown edge only for Thread', () => {
    const tree = connectionTree(
      houseOf([
        {device: device('lamp', 'Hall lamp', {via_device_id: 'ghost'}), platform: 'acme_lamp'},
        {device: device('rack', 'Rack unit', {model: 'ReadyNAS 100'}), platform: 'acme_lamp'},
        {device: device('backup', 'Rack plug', {via_device_id: 'rack'}), platform: 'acme_lamp'},
      ]),
    );
    expect(node(tree, 'lamp')).toMatchObject({parent: '@group:network', via: 'network'});
    expect(node(tree, 'backup')).toMatchObject({parent: '@group:network'});
  });

  test('a hub of the local network keeps the devices that hang off it, and a cycle of via devices is cut', () => {
    const tree = connectionTree(
      houseOf([
        {device: device('hub', 'Hall hub', {via_device_id: 'lamp'}), platform: 'acme_lamp'},
        {device: device('lamp', 'Hall lamp', {via_device_id: 'hub'}), platform: 'acme_lamp'},
        {device: device('self', 'Loop plug', {via_device_id: 'self'}), platform: 'acme_lamp'},
        {device: device('bridge', 'Den bridge'), platform: 'acme_lamp'},
        {device: device('bulb', 'Den bulb', {via_device_id: 'bridge'}), platform: 'acme_lamp'},
      ]),
    );
    expect(node(tree, 'bulb')).toMatchObject({parent: 'bridge', via: 'network'});
    expect(node(tree, 'bridge').parent).toBe('@group:network');
    expect(node(tree, 'hub').parent).toBe('@group:network');
    expect(node(tree, 'lamp')).toMatchObject({parent: 'hub', via: 'network'});
    expect(node(tree, 'self').parent).toBe('@group:network');
    // every node still reaches Home Assistant
    for (const {id} of tree.nodes) expect(pathOf(tree, id).at(-1)?.id).toBe(HOME_ID);
  });

  test('a cloud device is under the cloud group whatever its via device says', () => {
    const tree = connectionTree(
      houseOf([
        {device: device('base', 'Porch base'), platform: 'acme_lamp'},
        {device: device('cam', 'Porch camera', {via_device_id: 'base'}), platform: 'acme_cloud'},
      ]),
    );
    expect(node(tree, 'cam')).toMatchObject({parent: '@group:cloud', via: 'cloud'});
  });

  test('a device hangs off an equipment device its via device names', () => {
    const tree = connectionTree(
      houseOf([...rows(), {device: device('cam', 'Porch camera', {via_device_id: 'ap1'}), platform: 'acme_lamp'}], {
        unifi,
      }),
    );
    expect(node(tree, 'cam')).toMatchObject({parent: 'ap1', via: 'network'});
  });
});

describe('connectionTree: clients of the UniFi equipment (ticket 4 gives them)', () => {
  const clients: ConnectionClient[] = [
    {id: 'den', name: 'Den speaker', link: 'wifi', via: 'ap1', state: 'online', lastSeen: null},
    {id: 'lp', name: 'Hall printer', link: 'ethernet', via: 'sw', state: 'online', lastSeen: null},
    {id: 'tracker.phone', name: 'Cell phone', link: 'wifi', via: 'ap1', state: 'online', lastSeen: T0},
    {id: 'tracker.tv', name: 'Den TV', link: 'ethernet', via: 'sw', state: 'offline', lastSeen: T0 - 60_000},
    {id: 'tracker.lost', name: 'Old tablet', link: 'wifi', via: null, state: 'online', lastSeen: null},
    {id: 'tracker.away', name: 'Guest laptop', link: 'wifi', via: 'nowhere', state: 'unknown', lastSeen: null},
  ];
  const tree = connectionTree(inputs({clients}));

  test('a border router the tracker knows is drawn under its access point, over Wi-Fi, and stays a Thread device with its Thread devices behind it', () => {
    expect(node(tree, 'den')).toMatchObject({parent: 'ap1', via: 'wifi', link: 'thread', coordinator: true});
    expect(node(tree, 'kb').parent).toBe('den');
    expect(tree.counts.byLink.thread).toBe(5);
  });

  test('a device of the local network the tracker knows is a cable or a Wi-Fi device, and no longer a network one', () => {
    expect(node(tree, 'lp')).toMatchObject({parent: 'sw', via: 'ethernet', link: 'ethernet'});
    expect(tree.counts.byLink.network).toBe(0);
    expect(tree.byId.has('@group:network')).toBe(false);
  });

  test('a client with no registry device is a device of its own under its equipment', () => {
    expect(node(tree, 'tracker.phone')).toMatchObject({
      role: 'device',
      parent: 'ap1',
      via: 'wifi',
      link: 'wifi',
      lastSeen: T0,
    });
    expect(node(tree, 'tracker.tv')).toMatchObject({parent: 'sw', via: 'ethernet', link: 'ethernet', state: 'offline'});
    expect(tree.counts.byLink.wifi).toBe(3);
    expect(tree.counts.byLink.ethernet).toBe(6);
  });

  test('a client whose access point or port is not known goes to the Wi-Fi or Ethernet group with a path-unknown edge, and the group is path unknown too', () => {
    expect(node(tree, 'tracker.lost')).toMatchObject({parent: '@group:wifi', via: 'unknown', link: 'wifi'});
    expect(node(tree, 'tracker.away')).toMatchObject({parent: '@group:wifi', via: 'unknown'});
    expect(node(tree, '@group:wifi')).toMatchObject({role: 'group', branch: 'wifi', via: 'unknown', parent: HOME_ID});
    const wired = connectionTree(
      inputs({
        clients: [
          {id: 'tracker.desktop', name: 'Spare desktop', link: 'ethernet', via: null, state: 'online', lastSeen: null},
        ],
      }),
    );
    expect(node(wired, 'tracker.desktop')).toMatchObject({parent: '@group:ethernet', via: 'unknown', link: 'ethernet'});
    expect(node(wired, '@group:ethernet')).toMatchObject({branch: 'ethernet', via: 'unknown', parent: HOME_ID});
    // the groups come after the equipment and the radios, Ethernet before Wi-Fi before the local network
    expect(kidsOf(tree, HOME_ID).filter(id => id.startsWith('@group:'))).toEqual([
      '@group:thread',
      '@group:bluetooth',
      '@group:wifi',
      '@group:cloud',
    ]);
  });

  test('a client is a node of the house only when the classifier draws its device: the NAS that is a client is not drawn', () => {
    const house = houseOf(rows());
    const left = connectionTree({
      ...house,
      unifi,
      clients: [{id: 'rack', name: 'Rack unit', link: 'ethernet', via: 'sw', state: 'online', lastSeen: null}],
    });
    expect(left.byId.has('rack')).toBe(false);
    expect(left.nodes.map(({name}) => name)).not.toContain('Rack unit');
  });

  test('the clients are placed under their equipment after its equipment children, by name', () => {
    expect(kidsOf(tree, 'ap1')).toEqual(['tracker.phone', 'den']);
    expect(kidsOf(tree, 'sw')).toEqual(['ap1', 'ap2', 'tracker.tv', 'lp']);
  });

  test('clients with no equipment layer are all path unknown', () => {
    const lone = connectionTree(houseOf(rows(), {clients}));
    expect(node(lone, 'tracker.phone')).toMatchObject({parent: '@group:wifi', via: 'unknown'});
    // a border router with no equipment to hang under is straight under Home Assistant
    expect(node(lone, 'den')).toMatchObject({parent: HOME_ID, via: 'network', link: 'thread'});
  });
});

describe('pathOf: the chain from a device to Home Assistant', () => {
  const tree = connectionTree(inputs());

  test('a Thread bulb: over Thread to its router, over the network to Home Assistant', () => {
    expect(pathOf(tree, 'kb')).toEqual([
      {id: 'kb', via: 'thread'},
      {id: 'den', via: 'network'},
      {id: HOME_ID, via: null},
    ]);
  });

  test('a device in a group goes through the group; an unknown path says so', () => {
    expect(pathOf(tree, 'fd')).toEqual([
      {id: 'fd', via: 'unknown'},
      {id: '@group:thread', via: 'unknown'},
      {id: HOME_ID, via: null},
    ]);
  });

  test('an access point goes through the switch and the gateway', () => {
    expect(pathOf(tree, 'ap1').map(step => step.id)).toEqual(['ap1', 'sw', 'gw', HOME_ID]);
    expect(pathOf(tree, 'ap1').map(step => step.via)).toEqual(['ethernet', 'ethernet', 'network', null]);
  });

  test('Home Assistant is its own path, and an id the model does not have is none', () => {
    expect(pathOf(tree, HOME_ID)).toEqual([{id: HOME_ID, via: null}]);
    expect(pathOf(tree, 'nothing')).toEqual([]);
  });
});

describe('connectionView: the count node', () => {
  const tree = connectionTree(inputs());

  test('a hub with more than three children shows a count node, which opens in place', () => {
    const view = connectionView(tree, {});
    expect(node(view, 'zc')).toMatchObject({fold: 'closed', children: ['@count:zc'], devices: 5});
    expect(node(view, '@count:zc')).toMatchObject({
      role: 'count',
      parent: 'zc',
      via: 'zigbee',
      link: 'zigbee',
      devices: 5,
      opens: 'zc',
      name: null,
    });
    expect(view.byId.has('z0')).toBe(false);
    const open = connectionView(tree, {open: new Set(['zc'])});
    expect(node(open, 'zc')).toMatchObject({fold: 'open', children: ['z1', 'z4', 'z2', 'z0', 'z3']});
    expect(open.byId.has('@count:zc')).toBe(false);
  });

  test('three children or fewer are drawn, and the root and the equipment are never folded', () => {
    const view = connectionView(tree, {});
    expect(node(view, 'den')).toMatchObject({fold: null, children: ['hm', 'kb']});
    expect(node(view, HOME_ID).fold).toBeNull();
    expect(node(view, 'sw').children).toEqual(['ap1', 'ap2']);
  });

  test('equipment keeps its equipment children, and its clients fold into a count node when there are more than three', () => {
    const many: ConnectionClient[] = ['a', 'b', 'c', 'd', 'e'].map(name => ({
      id: `tracker.${name}`,
      name: `Phone ${name}`,
      link: 'wifi',
      via: 'ap1',
      state: 'online',
      lastSeen: null,
    }));
    const full = connectionTree(inputs({clients: many}));
    const view = connectionView(full, {});
    expect(node(view, 'ap1')).toMatchObject({fold: 'closed', children: ['@count:ap1']});
    expect(node(view, '@count:ap1')).toMatchObject({devices: 5, link: 'wifi', via: 'wifi'});
    const mixed = connectionTree(
      inputs({
        clients: [
          ...many,
          {id: 'tracker.tv', name: 'Den TV', link: 'ethernet', via: 'ap1', state: 'online', lastSeen: null},
        ],
      }),
    );
    expect(node(connectionView(mixed, {}), '@count:ap1')).toMatchObject({devices: 6, link: null, via: 'network'});
    // under a switch: its access points stay, its clients fold
    const wired = connectionTree(
      inputs({
        clients: ['a', 'b', 'c', 'd'].map(n => ({
          id: `tracker.${n}`,
          name: n,
          link: 'ethernet' as const,
          via: 'sw',
          state: 'online' as const,
          lastSeen: null,
        })),
      }),
    );
    expect(node(connectionView(wired, {}), 'sw').children).toEqual(['ap1', 'ap2', '@count:sw']);
  });

  test('a count node counts every device below what it folds, at any depth', () => {
    const tree = connectionTree(
      houseOf([
        {device: device('bridge', 'Den bridge'), platform: 'acme_lamp'},
        {device: device('b1', 'Den bulb', {via_device_id: 'bridge'}), platform: 'acme_lamp'},
        {device: device('b2', 'Den strip', {via_device_id: 'bridge'}), platform: 'acme_lamp'},
        {device: device('p1', 'Hall printer'), platform: 'acme_lamp'},
        {device: device('p2', 'Hall tv'), platform: 'acme_lamp'},
        {device: device('p3', 'Hall plug'), platform: 'acme_lamp'},
      ]),
    );
    const view = connectionView(tree, {});
    expect(node(view, '@group:network')).toMatchObject({
      fold: 'closed',
      children: ['@count:@group:network'],
      devices: 6,
    });
    expect(node(view, '@count:@group:network')).toMatchObject({devices: 6, link: 'network', via: 'network'});
    const open = connectionView(tree, {open: new Set(['@group:network'])});
    expect(node(open, 'bridge').devices).toBe(2);
  });

  test('the cloud is one collapsed group that opens in place', () => {
    const view = connectionView(tree, {});
    expect(node(view, '@group:cloud')).toMatchObject({fold: 'closed', children: [], devices: 2});
    const open = connectionView(tree, {open: new Set(['@group:cloud'])});
    expect(node(open, '@group:cloud')).toMatchObject({fold: 'open', children: ['c2', 'c1']});
  });

  test('connectionModel is the tree and the view in one call; counts and `known` are the house, not the view', () => {
    const view = connectionModel(inputs(), {open: new Set(['zc'])});
    expect(view).toEqual(connectionView(tree, {open: new Set(['zc'])}));
    expect(view.counts).toEqual(tree.counts);
    expect(connectionModel(inputs()).nodes.length).toBeLessThan(tree.nodes.length);
  });
});

describe('connectionView: the filters keep each match path', () => {
  const tree = connectionTree(inputs());

  test('by link type: the matches, and every node above them up to Home Assistant, and nothing else', () => {
    const view = connectionView(tree, {filter: {links: new Set(['thread'])}});
    expect(idsOf(view)).toEqual([HOME_ID, 'den', 'hm', 'kb', '@group:thread', 'fd', 'gd']);
    // the border router is a Thread device itself; its path stays connected
    expect(node(view, 'kb').parent).toBe('den');
  });

  test('a match inside a hub keeps the hub and the branch above it', () => {
    const view = connectionView(tree, {filter: {links: new Set(['ethernet'])}});
    expect(idsOf(view)).toEqual([HOME_ID, 'gw', 'sw', 'ap1', 'ap2']);
    const zigbee = connectionView(tree, {filter: {links: new Set(['zigbee'])}});
    expect(node(zigbee, 'zc')).toMatchObject({fold: 'closed', devices: 5});
    expect(idsOf(zigbee)).toEqual([HOME_ID, 'zc', '@count:zc']);
  });

  test('two link types are two matches of one filter', () => {
    const view = connectionView(tree, {filter: {links: new Set(['bluetooth', 'network'])}});
    expect(idsOf(view)).toEqual([HOME_ID, '@group:bluetooth', 'b1', 'b2', '@group:network', 'lp']);
  });

  test('Offline only keeps the offline devices and their paths, with each group counting what is left', () => {
    const view = connectionView(tree, {filter: {offline: true}});
    expect(idsOf(view)).toEqual([HOME_ID, 'gw', 'sw', 'ap2', '@group:thread', 'gd']);
    expect(node(view, '@group:thread').devices).toBe(1);
    expect(node(view, HOME_ID).devices).toBe(4);
  });

  test('both filters together keep what matches both', () => {
    expect(idsOf(connectionView(tree, {filter: {links: new Set(['thread']), offline: true}}))).toEqual([
      HOME_ID,
      '@group:thread',
      'gd',
    ]);
    expect(idsOf(connectionView(tree, {filter: {links: new Set(['cloud']), offline: true}}))).toEqual([HOME_ID]);
  });

  test('no link chosen and not offline only is no filter; the counts stay the house', () => {
    expect(connectionView(tree, {filter: {links: new Set(), offline: false}})).toEqual(connectionView(tree, {}));
    expect(connectionView(tree, {filter: {offline: true}}).counts).toEqual(tree.counts);
  });

  test('what is left after a filter folds by its own size: four Zigbee matches fold, three do not', () => {
    const few = connectionView(tree, {filter: {links: new Set(['zigbee']), offline: true}});
    expect(idsOf(few)).toEqual([HOME_ID]);
    const open = connectionView(tree, {filter: {links: new Set(['zigbee'])}, open: new Set(['zc'])});
    expect(kidsOf(open, 'zc')).toHaveLength(5);
  });
});

describe('searchOf: by display name', () => {
  const tree = connectionTree(inputs());

  test('the devices whose name holds the words, in the order of the drawing, the first of them first', () => {
    expect(searchOf(tree, 'den')).toEqual(['den', 'z1']);
    expect(searchOf(tree, 'PLUG')).toEqual(['z4', 'z0']);
  });

  test('case, accents and the spaces round the words do not matter', () => {
    const accented = connectionTree(houseOf([{device: device('d', 'Salle à manger'), platform: 'acme_lamp'}]));
    expect(searchOf(accented, '  A MANGER ')).toEqual(['d']);
  });

  test('nothing is found for an empty search or a name no device has; a group is no match', () => {
    expect(searchOf(tree, '')).toEqual([]);
    expect(searchOf(tree, '   ')).toEqual([]);
    expect(searchOf(tree, 'unobtainium')).toEqual([]);
    expect(searchOf(tree, 'cloud')).toEqual([]);
  });

  test('a device inside a folded hub is found in the tree, and the equipment too', () => {
    expect(searchOf(tree, 'porch lamp')).toEqual(['z3']);
    expect(searchOf(tree, 'upstairs')).toEqual(['ap2']);
  });
});

describe('known: fewer than three classed devices', () => {
  const rowsOf = (n: number) =>
    Array.from({length: n}, (_, i): Row => ({device: device(`d${i}`, `Lamp ${i}`), platform: 'acme_lamp'}));
  const house = (n: number) => houseOf(rowsOf(n));

  test.each([
    [0, false],
    [2, false],
    [3, true],
    [5, true],
  ])('%i devices: known is %s', (n, known) => {
    expect(connectionTree(house(n)).known).toBe(known);
  });

  test('the equipment counts in the sentence but not towards known: alone it is the map the page already draws', () => {
    const tree = connectionTree(houseOf([], {unifi}));
    expect(tree.counts.total).toBe(4);
    expect(tree.known).toBe(false);
    expect(connectionTree(houseOf(rowsOf(2), {unifi})).known).toBe(false);
    expect(connectionTree(houseOf(rowsOf(3), {unifi})).known).toBe(true);
  });
});
