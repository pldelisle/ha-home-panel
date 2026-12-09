// The clients of the connection map (spec 54, ticket 4): literal UniFi tracker states, joined by MAC, through the provider's `unifiClients`, `clientsOf` and the model: a client with its access point known (Wi-Fi, under that access point),
// a wired client (no switch or port in a tracker: the Ethernet group, path unknown), a client that says nothing (left as a device of the local network), a border router that is a client, the equipment's own trackers, the NAS, and the join by
// MAC rather than by name. Documentation MACs (RFC 7042) and made-up names; the equipment is the test house's.
import {describe, expect, test} from 'vitest';
import {clientsOf} from '../../../../src/features/network/connections/clients.ts';
import {
  HOME_ID,
  connectionTree,
  connectionView,
  type ConnectionModel,
} from '../../../../src/features/network/connections/model.ts';
import {manifestMap} from '../../../../src/providers/integration-manifests.ts';
import {unifiClients, unifiNetwork} from '../../../../src/providers/unifi-network.ts';
import {houseOf, readingOf, type Player} from '../media/support.ts';

const AP1 = '00:00:5e:00:53:a1';
const AP2 = '00:00:5e:00:53:a2';
const mac = (n: number) => `00:00:5e:00:53:${n.toString(16).padStart(2, '0')}`;

const manifests = manifestMap([{domain: 'acme_lamp', iotClass: 'local_polling', dependencies: []}]);

const unifi = (device_id: string, translation_key: string | null = null, extra: object = {}) => ({
  platform: 'unifi',
  device_id,
  ...(translation_key ? {translation_key} : {}),
  ...extra,
});
/** An access point or a switch: a `device_state` sensor on a device with a MAC. */
const equipment = (id: string, name: string, model: string, address: string): Player => [
  `sensor.${id}_state`,
  'connected',
  {},
  unifi(id, 'device_state'),
  {id, name, model, connections: [['mac', address]]},
];
/** A client's tracker on its device (named by the household, with its MAC in `connections`). */
const tracker = (
  id: string,
  name: string,
  address: string,
  state: string,
  attributes: Record<string, unknown> = {},
  extra: object = {},
): Player => [
  `device_tracker.${id}`,
  state,
  {mac: address, ...attributes},
  unifi(id, null, extra),
  {id, name, connections: [['mac', address]]},
];
const connected = (ap: string) => ({ap_mac: ap, essid: 'Home', ip: '192.0.2.10', radio: 'na'});

const base: Player[] = [
  equipment('gw', 'Gateway', 'UDMPRO', mac(1)),
  equipment('sw', 'Main switch', 'US8P150', mac(2)),
  equipment('ap1', 'Hallway AP', 'U7LR', AP1),
  equipment('ap2', 'Upstairs AP', 'U7LR', AP2),
  ['device_tracker.hallway_ap', 'home', {mac: AP1}, unifi('ap1')],
];

const read = (players: Player[]) => {
  const house = houseOf([...base, ...players]);
  const reading = readingOf(house);
  return {...reading, unifi: unifiNetwork(reading.states, reading.registries, reading.names)};
};
const treeOf = (players: Player[]): ConnectionModel => {
  const {registries, states, names, unifi: network} = read(players);
  const clients = clientsOf(network, registries, states, names);
  return connectionTree({registries, states, manifests, unifi: network, names, clients});
};
const node = (tree: ConnectionModel, id: string) => tree.byId.get(id);

describe('what a UniFi client tracker gives: unifiClients', () => {
  const clients = (players: Player[]) => {
    const {registries, states, unifi: network} = read(players);
    return unifiClients(states, registries, network?.devices ?? []);
  };

  test('a connected client with an access point (ap_mac) is on Wi-Fi under that access point, joined by its MAC to the equipment', () => {
    expect(clients([tracker('phone', 'Cell phone', mac(10), 'home', connected(AP2))])).toEqual([
      {
        id: 'phone',
        mac: mac(10),
        link: 'wifi',
        accessPoint: 'ap2',
        connected: true,
        lastSeen: Date.parse('2026-01-01T00:00:00Z'),
      },
    ]);
  });

  test('the access point’s MAC is read in any form (dashes, upper case)', () => {
    const [client] = clients([tracker('phone', 'Cell phone', mac(10), 'home', connected('00-00-5E-00-53-A1'))]);
    expect(client.accessPoint).toBe('ap1');
  });

  test('a connected client with no access point and no network name is on a cable, and nothing says which switch or port', () => {
    expect(clients([tracker('desk', 'Office desktop', mac(11), 'home', {ip: '192.0.2.11', vlan: 1})])).toEqual([
      expect.objectContaining({id: 'desk', link: 'ethernet', accessPoint: null, connected: true}),
    ]);
  });

  test('an access point that is no equipment of the house is no access point: the client is on Wi-Fi, its path unknown', () => {
    expect(clients([tracker('tab', 'Guest tablet', mac(12), 'home', connected('00:00:5e:00:53:ff'))])).toEqual([
      expect.objectContaining({id: 'tab', link: 'wifi', accessPoint: null}),
    ]);
  });

  test('a client that is not connected says only its MAC and name: it is wired only when the wired link speed sensor is there, else its link is not known', () => {
    const gone: Player[] = [
      tracker('away', 'Spare phone', mac(13), 'not_home'),
      tracker('cable', 'Hall printer', mac(14), 'not_home'),
      ['sensor.hall_printer_speed', '1000', {}, unifi('cable', 'wired_client_link_speed')],
    ];
    expect(clients(gone)).toEqual([
      expect.objectContaining({id: 'away', link: null, connected: false}),
      expect.objectContaining({id: 'cable', link: 'ethernet', connected: false}),
    ]);
  });

  test('the equipment’s own trackers and the trackers of another integration are not clients, and a disabled tracker says nothing', () => {
    const others: Player[] = [
      ['device_tracker.phone', 'home', {mac: mac(15), ...connected(AP1)}, {platform: 'mobile_app', device_id: 'x'}],
      tracker('off', 'Old phone', mac(16), 'home', connected(AP1), {disabled_by: 'integration'}),
    ];
    expect(clients(others)).toEqual([]);
  });

  test('a client is the device that has its MAC: the speaker whose device Home Assistant did not merge with the tracker’s is found by the MAC, never by name', () => {
    const players: Player[] = [
      // the tracker is on a device of its own, named otherwise; a speaker's device has the same MAC
      [
        'device_tracker.living',
        'home',
        {mac: mac(17), ...connected(AP1)},
        unifi('t1'),
        {id: 't1', name: 'Anything', connections: [['mac', 'aa:aa:aa:00:00:01']]},
      ],
      [
        'media_player.den',
        'idle',
        {},
        {platform: 'cast', device_id: 'spk'},
        {id: 'spk', name: 'Den speaker', connections: [['mac', mac(17).toUpperCase()]]},
      ],
    ];
    expect(clients(players)).toEqual([expect.objectContaining({id: 'spk', mac: mac(17)})]);
  });

  test('a tracker with no MAC anywhere is no client, and two trackers of one device make one client', () => {
    const players: Player[] = [
      ['device_tracker.nomac', 'home', {...connected(AP1)}, unifi('nm'), {id: 'nm', name: 'Mystery'}],
      tracker('tab', 'Tablet', mac(18), 'home', connected(AP1)),
      ['device_tracker.tab_again', 'home', {mac: mac(18), ...connected(AP1)}, unifi('tab')],
    ];
    expect(clients(players)).toEqual([expect.objectContaining({id: 'tab', mac: mac(18)})]);
  });
});

describe('the clients in the model', () => {
  const players: Player[] = [
    tracker('phone', 'Cell phone', mac(10), 'home', connected(AP1)),
    tracker('watch', 'Fitness band', mac(18), 'home', connected(AP1)),
    tracker('desk', 'Office desktop', mac(11), 'home', {ip: '192.0.2.11'}),
    tracker('tab', 'Guest tablet', mac(12), 'home', connected('00:00:5e:00:53:ff')),
    tracker('away', 'Spare phone', mac(13), 'not_home'),
  ];
  const tree = treeOf(players);

  test('AP known: the client hangs under its access point over Wi-Fi', () => {
    expect(node(tree, 'phone')).toMatchObject({parent: 'ap1', via: 'wifi', link: 'wifi', state: 'online'});
    expect(node(tree, 'watch')).toMatchObject({parent: 'ap1', via: 'wifi'});
    expect(node(tree, 'ap1')?.children).toEqual(['phone', 'watch']);
  });

  test('wired, no switch or port exposed: the client is in the Ethernet group, path unknown, never under a switch it was not told', () => {
    expect(node(tree, 'desk')).toMatchObject({parent: '@group:ethernet', via: 'unknown', link: 'ethernet'});
    expect(node(tree, '@group:ethernet')).toMatchObject({role: 'group', via: 'unknown', parent: HOME_ID, devices: 1});
    expect(node(tree, 'sw')?.children).not.toContain('desk');
  });

  test('an access point the house does not have: the Wi-Fi group, path unknown', () => {
    expect(node(tree, 'tab')).toMatchObject({parent: '@group:wifi', via: 'unknown', link: 'wifi'});
  });

  test('nothing known: a client that is not connected stays a device of the local network, and its tracker says it is offline', () => {
    expect(node(tree, 'away')).toMatchObject({
      parent: '@group:network',
      via: 'network',
      link: 'network',
      state: 'offline',
      lastSeen: Date.parse('2026-01-01T00:00:00Z'),
    });
  });

  test('a border router that is a client keeps its Thread link and sits under its access point; its Thread devices stay behind it', () => {
    const house = treeOf([
      [
        'media_player.den',
        'idle',
        {},
        {platform: 'cast', device_id: 'spk'},
        {id: 'spk', name: 'Den speaker', connections: [['mac', mac(20)]]},
      ],
      ['sensor.den_thread', 'leader', {}, {platform: 'otbr', device_id: 'spk'}],
      ['device_tracker.den', 'home', {mac: mac(20), ...connected(AP2)}, unifi('spk')],
      [
        'light.bulb',
        'on',
        {},
        {platform: 'matter', device_id: 'kb'},
        {id: 'kb', name: 'Kitchen bulb', via_device_id: 'spk', connections: [['thread', 'f1']]},
      ],
    ]);
    expect(node(house, 'spk')).toMatchObject({parent: 'ap2', via: 'wifi', link: 'thread', coordinator: true});
    expect(node(house, 'kb')).toMatchObject({parent: 'spk', link: 'thread'});
    expect(house.counts.byLink.thread).toBe(2);
  });

  test('a client is named by the display-name resolver, and its state and last-seen moment are the tracker’s', () => {
    const {registries, states, names, unifi: network} = read(players);
    expect(clientsOf(network, registries, states, names)[0]).toEqual({
      id: 'phone',
      name: 'Cell phone',
      link: 'wifi',
      via: 'ap1',
      state: 'online',
      lastSeen: Date.parse('2026-01-01T00:00:00Z'),
    });
    expect(clientsOf(null, registries, states, names)).toEqual([]);
  });

  test('the NAS that is a UniFi client is not drawn', () => {
    const nas = treeOf([
      tracker('rack', 'Rack unit', mac(30), 'home', connected(AP1)),
      ['sensor.rack_volume', '1', {}, {platform: 'synology_dsm', device_id: 'rack'}],
    ]);
    expect(nas.byId.has('rack')).toBe(false);
    expect(nas.nodes.map(n => n.name)).not.toContain('Rack unit');
  });

  test('more than three clients on an access point fold into one count node that says how they connect, and it opens in place', () => {
    const many = treeOf([10, 11, 12, 13].map(n => tracker(`c${n}`, `Client ${n}`, mac(n), 'home', connected(AP1))));
    const view = connectionView(many);
    expect(node(view, 'ap1')?.children).toEqual(['@count:ap1']);
    expect(node(view, '@count:ap1')).toMatchObject({
      role: 'count',
      link: 'wifi',
      via: 'wifi',
      devices: 4,
      opens: 'ap1',
    });
    expect(connectionView(many, {open: new Set(['ap1'])}).byId.has('c13')).toBe(true);
  });
});
