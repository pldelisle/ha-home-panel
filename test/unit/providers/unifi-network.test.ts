// unifiNetwork: which devices are equipment, what kind each is, how its sensors are found (by translation key, then by device class),
// how a port, a latency line, a Wi-Fi network and a tracker are read. Houses of literal entities with made-up names, at the hass seam.
import {describe, expect, test} from 'vitest';
import {houseOf, readingOf, storeOf, type Player} from '../features/media/support.ts';
import {
  unifiDeviceStateIds,
  unifiIds,
  unifiNetwork,
  unifiUpdateIds,
  unifiUpdates,
  wanLatency,
  wanLatencyIds,
} from '../../../src/providers/unifi-network.ts';

type House = ReturnType<typeof houseOf>;
type Device = {
  id: string;
  name?: string;
  name_by_user?: string;
  model?: string | null;
  connections?: [string, string][];
  parent_device_id?: string;
};

const unifi = (device_id: string | null, translation_key: string | null, extra: object = {}) => ({
  platform: 'unifi',
  ...(device_id ? {device_id} : {}),
  ...(translation_key ? {translation_key} : {}),
  ...extra,
});
/** A sensor of the platform on a device. */
const sensor = (
  id: string,
  state: string,
  key: string | null,
  device: string | null,
  attributes: Record<string, unknown> = {},
  device_row?: Device,
): Player => [`sensor.${id}`, state, attributes, unifi(device, key), device_row];

const read = (house: House) => {
  const {states, registries, names} = readingOf(house);
  return unifiNetwork(states, registries, names);
};
const deviceOf = (house: House, id: string) => read(house)?.devices.find(d => d.id === id);

const GATEWAY: Device = {id: 'gw', name: 'Hub Alpha', model: 'UDM-Pro', connections: [['mac', 'AA-BB-CC-00-00-01']]};
const SWITCH: Device = {
  id: 'sw',
  name: 'Switch Beta',
  model: 'USW-Pro-24',
  connections: [['mac', 'aa:bb:cc:00:00:02']],
};
const AP: Device = {id: 'ap', name: 'Hall AP', model: 'U6-Lite', connections: [['mac', 'aa:bb:cc:00:00:03']]};

describe('a device’s sensors, found by translation key', () => {
  const house = houseOf([
    sensor('hub_state', 'connected', 'device_state', 'gw', {}, GATEWAY),
    sensor('hub_cpu', '12.5', 'device_cpu_utilization', 'gw'),
    sensor('hub_memory', '48', 'device_memory_utilization', 'gw'),
    sensor('hub_uplink', 'AA-BB-CC-00-00-09', 'device_uplink_mac', 'gw'),
    sensor('hub_clients', '31', 'device_clients', 'gw'),
    sensor('hub_cpu_temp', '55', 'device_sub_temperature', 'gw', {device_class: 'temperature'}),
    sensor('hub_board_temp', '61.5', 'device_sub_temperature', 'gw', {device_class: 'temperature'}),
    sensor('hub_gone_temp', 'unavailable', 'device_sub_temperature', 'gw'),
    sensor('hub_uptime', '2026-12-01T08:00:00+00:00', null, 'gw', {device_class: 'timestamp'}),
  ]);

  test('read into one gateway: state, numbers, the hottest temperature, the lower-case MAC, the uplink and the uptime as a moment', () => {
    expect(read(house)).toEqual({
      devices: [
        {
          id: 'gw',
          kind: 'gateway',
          name: 'Hub Alpha',
          controllerName: 'Hub Alpha',
          mac: 'aa:bb:cc:00:00:01',
          model: 'UDM-Pro',
          state: 'online',
          upSince: Date.parse('2026-12-01T08:00:00+00:00'),
          cpu: 12.5,
          memory: 48,
          temperature: 61.5,
          clients: 31,
          uplink: 'aa:bb:cc:00:00:09',
          ports: [],
        },
      ],
      wlans: [],
      latency: [],
      clients: {connected: 0, total: 0},
      wired: [],
      updates: [],
    });
  });

  test('the ids a store subscribes to: every enabled entity, and the device states alone', () => {
    const {registries} = readingOf(house);
    expect(unifiIds(registries)).toHaveLength(9);
    expect(unifiDeviceStateIds(registries)).toEqual(['sensor.hub_state']);
  });
});

describe('the switch’s two sensors with no translation key: the device class says what they are', () => {
  test('a timestamp is the uptime and a temperature the temperature; a timestamp that is not a date is none', () => {
    const house = houseOf([
      sensor('sw_state', 'connected', 'device_state', 'sw', {}, SWITCH),
      sensor('sw_uptime', 'soon', null, 'sw', {device_class: 'timestamp'}),
      sensor('sw_temp', '44', null, 'sw', {device_class: 'temperature'}),
      sensor('sw_other', '9', null, 'sw', {device_class: 'voltage'}),
      sensor('sw_plain', '9', null, 'sw'),
    ]);
    expect(deviceOf(house, 'sw')).toMatchObject({
      kind: 'switch',
      upSince: null,
      temperature: 44,
      mac: 'aa:bb:cc:00:00:02',
    });
  });

  test('recent Home Assistant gives the uptime the uptime class', () => {
    const house = houseOf([
      sensor('sw_state', 'connected', 'device_state', 'sw', {}, SWITCH),
      sensor('sw_uptime', '2026-12-01T08:00:00+00:00', null, 'sw', {device_class: 'uptime'}),
    ]);
    expect(deviceOf(house, 'sw')?.upSince).toBe(Date.parse('2026-12-01T08:00:00+00:00'));
  });

  test('an entity that is not a sensor has no role without a key', () => {
    const house = houseOf([
      sensor('sw_state', 'connected', 'device_state', 'sw', {}, SWITCH),
      ['update.sw_firmware', 'off', {device_class: 'timestamp'}, unifi('sw', null)],
    ]);
    expect(deviceOf(house, 'sw')?.upSince).toBeNull();
  });

  test('a device with no uptime or temperature reads null for both', () => {
    const house = houseOf([sensor('sw_state', 'connected', 'device_state', 'sw', {}, SWITCH)]);
    expect(deviceOf(house, 'sw')).toMatchObject({
      upSince: null,
      temperature: null,
      cpu: null,
      clients: null,
      uplink: null,
    });
  });
});

describe('what the registries leave out', () => {
  test('null without an enabled entity of the platform', () => {
    expect(read(houseOf([['sensor.other', '1', {}, {platform: 'mila', device_id: 'x'}]]))).toBeNull();
    expect(read(houseOf([['sensor.off', '1', {}, unifi('gw', 'device_state', {disabled_by: 'user'})]]))).toBeNull();
    expect(read(houseOf([]))).toBeNull();
    const {registries} = readingOf(houseOf([]));
    expect(unifiIds(registries)).toEqual([]);
    expect(unifiIds({})).toEqual([]);
  });

  test('empty lists for the families the house lacks', () => {
    const house = houseOf([['device_tracker.phone', 'home', {}, unifi(null, null)]]);
    expect(read(house)).toEqual({
      devices: [],
      wlans: [],
      latency: [],
      clients: {connected: 1, total: 1},
      wired: [],
      updates: [],
    });
  });

  test('a disabled sensor is not read', () => {
    const house = houseOf([
      sensor('hub_state', 'connected', 'device_state', 'gw', {}, GATEWAY),
      ['sensor.hub_cpu', '40', {}, unifi('gw', 'device_cpu_utilization', {disabled_by: 'integration'})],
    ]);
    expect(deviceOf(house, 'gw')?.cpu).toBeNull();
  });

  test('a client’s own timestamp is not equipment', () => {
    const house = houseOf([
      sensor('hub_state', 'connected', 'device_state', 'gw', {}, GATEWAY),
      sensor(
        'phone_uptime',
        '2026-12-01T08:00:00+00:00',
        null,
        'phone',
        {device_class: 'timestamp'},
        {id: 'phone', name: 'Phone'},
      ),
      sensor('phone_speed', '1000', 'wired_client_link_speed', 'phone'),
    ]);
    expect(read(house)?.devices.map(d => d.id)).toEqual(['gw']);
  });

  test('an entity with no device is not equipment', () => {
    const house = houseOf([sensor('orphan_cpu', '3', 'device_cpu_utilization', null)]);
    expect(read(house)?.devices).toEqual([]);
  });

  test('a device the registry does not list has no model and no MAC', () => {
    const house = houseOf([sensor('lost_state', 'connected', 'device_state', 'lost')]);
    expect(deviceOf(house, 'lost')).toMatchObject({model: null, mac: null, kind: 'ap'});
  });

  test('a bare MAC is given its colons, and the uplink too', () => {
    const house = houseOf([
      sensor('hub_state', 'connected', 'device_state', 'gw', {}, {...GATEWAY, connections: [['mac', 'AABBCC000001']]}),
      sensor('hub_uplink', 'aabbcc000009', 'device_uplink_mac', 'gw'),
    ]);
    expect(deviceOf(house, 'gw')).toMatchObject({mac: 'aa:bb:cc:00:00:01', uplink: 'aa:bb:cc:00:00:09'});
  });

  test('a MAC that is not twelve hex digits is none', () => {
    const house = houseOf([
      sensor('hub_state', 'connected', 'device_state', 'gw', {}, {...GATEWAY, connections: [['mac', 'aa:bb']]}),
      sensor('hub_uplink', 'none yet', 'device_uplink_mac', 'gw'),
    ]);
    expect(deviceOf(house, 'gw')).toMatchObject({mac: null, uplink: null});
  });

  test('a device whose connections hold no MAC has none', () => {
    const house = houseOf([
      sensor('hub_state', 'connected', 'device_state', 'gw', {}, {...GATEWAY, connections: [['zigbee', 'x']]}),
    ]);
    expect(deviceOf(house, 'gw')?.mac).toBeNull();
  });
});

describe('the four states', () => {
  const stateOf = (value: string | null) => {
    const players: Player[] = value === null ? [] : [sensor('hub_state', value, 'device_state', 'gw', {}, GATEWAY)];
    return deviceOf(houseOf([...players, sensor('hub_cpu', '1', 'device_cpu_utilization', 'gw', {}, GATEWAY)]), 'gw')
      ?.state;
  };

  test.each([
    ['connected', 'online'],
    ['upgrading', 'upgrading'],
    ['provisioning', 'upgrading'],
    ['adopting', 'upgrading'],
    ['disconnected', 'offline'],
    ['heartbeat_missed', 'offline'],
    ['isolated', 'offline'],
    ['inform_error', 'offline'],
    ['getting_ready', 'unknown'],
    ['unknown', 'unknown'],
    ['unavailable', 'unknown'],
    [null, 'unknown'],
  ])('%s reads as %s', (value, expected) => {
    expect(stateOf(value)).toBe(expected);
  });
});

describe('the kind of a device', () => {
  const kindOf = (model: string | null) =>
    deviceOf(houseOf([sensor('x_state', 'connected', 'device_state', 'd', {}, {id: 'd', name: 'Box', model})]), 'd')
      ?.kind;

  test.each([
    ['UDM-Pro', 'gateway'],
    ['UDMPRO', 'gateway'],
    ['UCG-Ultra', 'gateway'],
    ['UXG-Lite', 'gateway'],
    ['UGW3', 'gateway'],
    ['USG-Pro-4', 'gateway'],
    ['USG', 'gateway'],
    ['UDR', 'gateway'],
    ['UDW', 'gateway'],
    ['UX', 'gateway'],
    ['US-8-150W', 'switch'],
    ['USW-Pro-24', 'switch'],
    ['usw-lite-8-poe', 'switch'],
    ['U6-Lite', 'ap'],
    ['U7-Pro', 'ap'],
    ['UAP-AC-Pro', 'ap'],
  ])('%s is a %s', (model, expected) => {
    expect(kindOf(model)).toBe(expected);
  });

  test('UDMB, the BeaconHD, is an access point although it starts with UDM', () => {
    expect(kindOf('UDMB')).toBe('ap');
  });

  test('the structural fallback: line latency makes a gateway, port speeds a switch, anything else an access point', () => {
    const house = houseOf([
      sensor('a_state', 'connected', 'device_state', 'a', {}, {id: 'a', name: 'Alpha', model: 'ZZ1'}),
      sensor('a_latency', '9', 'wan_latency', 'a', {friendly_name: 'Alpha Google WAN latency'}),
      sensor('b_state', 'connected', 'device_state', 'b', {}, {id: 'b', name: 'Beta', model: null}),
      sensor('b_port', '1000', 'port_link_speed', 'b', {friendly_name: 'Beta Port 1 Link speed'}),
      sensor('c_state', 'connected', 'device_state', 'c', {}, {id: 'c', name: 'Gamma'}),
    ]);
    expect(read(house)?.devices.map(d => [d.id, d.kind])).toEqual([
      ['a', 'gateway'],
      ['b', 'switch'],
      ['c', 'ap'],
    ]);
  });

  test('the model table wins over the structure: a UDMB with port speeds is still an access point', () => {
    const house = houseOf([
      sensor('b_state', 'connected', 'device_state', 'b', {}, {id: 'b', name: 'Beacon', model: 'UDMB'}),
      sensor('b_port', '1000', 'port_link_speed', 'b', {friendly_name: 'Beacon Port 1 Link speed'}),
    ]);
    expect(deviceOf(house, 'b')?.kind).toBe('ap');
  });

  test('devices come gateway first, then switches, then access points, each by name', () => {
    const house = houseOf([
      sensor('z_state', 'connected', 'device_state', 'ap', {}, {...AP, name: 'Zed AP'}),
      sensor('a_state', 'connected', 'device_state', 'ap2', {}, {...AP, id: 'ap2', name: 'Attic AP'}),
      sensor('s_state', 'connected', 'device_state', 'sw', {}, SWITCH),
      sensor('g_state', 'connected', 'device_state', 'gw', {}, GATEWAY),
    ]);
    expect(read(house)?.devices.map(d => d.name)).toEqual(['Hub Alpha', 'Switch Beta', 'Attic AP', 'Zed AP']);
  });
});

describe('ports', () => {
  const port = (id: string, state: string, name: string): Player =>
    sensor(id, state, 'port_link_speed', 'sw', {friendly_name: name});
  const house = houseOf([
    sensor('sw_state', 'connected', 'device_state', 'sw', {}, SWITCH),
    port('sw_p3', '2500', 'Switch Beta Port 3 Link speed'),
    port('sw_p10', '0', 'Switch Beta port 10 link speed'),
    port('sw_sfp1', '10000', 'Switch Beta SFP 1 Link speed'),
    port('sw_sfp2', 'unavailable', 'Switch Beta SFP+ 2 Link speed'),
    port('sw_nas', '1000', 'Switch Beta Back office Link speed'),
    port('sw_bare', '100', 'Link speed'),
    ['sensor.sw_nameless', '10', {}, unifi('sw', 'port_link_speed')],
  ]);

  test('numbered, SFP and custom-named ports: a key, a label and the speed (0 is down)', () => {
    expect(deviceOf(house, 'sw')?.ports).toEqual([
      {key: 'p3', label: 'Port 3', mbps: 2500, id: 'sensor.sw_p3'},
      {key: 'p10', label: 'Port 10', mbps: 0, id: 'sensor.sw_p10'},
      {key: 'sfp1', label: 'SFP 1', mbps: 10000, id: 'sensor.sw_sfp1'},
      {key: 'sfp2', label: 'SFP 2', mbps: null, id: 'sensor.sw_sfp2'},
      {key: 'n:sensor.sw_nas', label: 'Back office', mbps: 1000, id: 'sensor.sw_nas'},
      {key: 'n:sensor.sw_bare', label: 'sensor.sw_bare', mbps: 100, id: 'sensor.sw_bare'},
      {key: 'n:sensor.sw_nameless', label: 'sensor.sw_nameless', mbps: 10, id: 'sensor.sw_nameless'},
    ]);
  });

  test('the switch’s Home Assistant name is what the friendly name starts with, not the panel’s name for it', () => {
    const house = houseOf([
      sensor('sw_state', 'connected', 'device_state', 'sw', {}, SWITCH),
      port('sw_p5', '1000', 'Switch Beta Port 5 Link speed'),
    ]);
    const store = storeOf(house, {names: {sw: {en: 'Core switch', fr: 'Commutateur'}}});
    const read = unifiNetwork(house.states, readingOf(house).registries, store.names);
    expect(read?.devices[0]).toMatchObject({name: 'Core switch', ports: [{key: 'p5', label: 'Port 5'}]});
  });

  test('ports on child devices (recent Home Assistant) belong to their switch and are named by the child', () => {
    const child = (id: string, name: string, extra: Partial<Device> = {}): Device => ({
      id,
      name,
      parent_device_id: 'sw',
      ...extra,
    });
    const house = houseOf([
      sensor('sw_state', 'connected', 'device_state', 'sw', {}, {...SWITCH, model: null}),
      sensor('p3', '2500', 'port_link_speed', 'sw-p3', {friendly_name: 'Port 3 Link speed'}, child('sw-p3', 'Port 3')),
      sensor('sfp1', '10000', 'port_link_speed', 'sw-s1', {}, child('sw-s1', 'SFP+ 1')),
      sensor('p8', '1000', 'port_link_speed', 'sw-p8', {}, child('sw-p8', 'Port 8', {name_by_user: 'Back office'})),
      sensor('p9', '100', 'port_link_speed', 'sw-p9', {friendly_name: 'Port 9 Link speed'}, child('sw-p9', '')),
      sensor('p3_rx', '12', 'port_bandwidth_rx', 'sw-p3'),
    ]);
    const devices = read(house)?.devices;
    expect(devices?.map(d => [d.id, d.kind])).toEqual([['sw', 'switch']]);
    expect(devices?.[0].ports).toEqual([
      {key: 'p3', label: 'Port 3', mbps: 2500, id: 'sensor.p3'},
      {key: 'sfp1', label: 'SFP 1', mbps: 10000, id: 'sensor.sfp1'},
      {key: 'n:sensor.p8', label: 'Back office', mbps: 1000, id: 'sensor.p8'},
      {key: 'p9', label: 'Port 9', mbps: 100, id: 'sensor.p9'},
    ]);
  });

  test('a switch the registry does not list: the friendly name is read whole', () => {
    const lost = houseOf([
      sensor('sw_state', 'connected', 'device_state', 'lost'),
      sensor('lost_p2', '1000', 'port_link_speed', 'lost', {friendly_name: 'Port 2 Link speed'}),
    ]);
    expect(deviceOf(lost, 'lost')?.ports[0]).toMatchObject({key: 'p2', label: 'Port 2'});
  });

  test('a friendly name that does not start with the device’s name is read whole', () => {
    const own = houseOf([
      sensor('sw_state', 'connected', 'device_state', 'sw', {}, SWITCH),
      port('sw_p4', '1000', 'Port 4 Link speed'),
    ]);
    expect(deviceOf(own, 'sw')?.ports[0]).toMatchObject({key: 'p4', label: 'Port 4'});
  });
});

describe('line latency', () => {
  const house = houseOf([
    sensor('gw_state', 'connected', 'device_state', 'gw', {}, GATEWAY),
    sensor('l1', '11', 'wan_latency', 'gw', {friendly_name: 'Hub Alpha Cloudflare WAN latency'}),
    sensor('l2', '14.5', 'wan_latency', 'gw', {friendly_name: 'Hub Alpha Google WAN latency'}),
    sensor('l3', '30', 'wan_latency', 'gw', {friendly_name: 'Hub Alpha Microsoft WAN2 latency'}),
    sensor('l4', 'unavailable', 'wan_latency', 'gw', {friendly_name: 'Hub Alpha cloudflare wan2 latency'}),
    sensor('l5', '5', 'wan_latency', 'gw', {friendly_name: 'Hub Alpha Quad9 WAN latency'}),
    sensor('l6', '5', 'wan_latency', 'gw', {friendly_name: 7}),
  ]);

  test('the line and the target come from the friendly name; wan2 is the backup; a name that is neither is skipped', () => {
    expect(read(house)?.latency).toEqual([
      {line: 'primary', target: 'cloudflare', id: 'sensor.l1', ms: 11},
      {line: 'primary', target: 'google', id: 'sensor.l2', ms: 14.5},
      {line: 'backup', target: 'microsoft', id: 'sensor.l3', ms: 30},
      {line: 'backup', target: 'cloudflare', id: 'sensor.l4', ms: null},
    ]);
  });

  test('the header and the stack read the latency alone: its ids, and the same rows without the rest of the integration', () => {
    const {registries, states} = readingOf(house);
    expect(wanLatencyIds(registries)).toEqual([
      'sensor.l1',
      'sensor.l2',
      'sensor.l3',
      'sensor.l4',
      'sensor.l5',
      'sensor.l6',
    ]);
    expect(wanLatency(states, registries)).toEqual(read(house)?.latency);
    expect(wanLatency({}, {entities: {}})).toEqual([]);
  });
});

describe('Wi-Fi networks, wired clients, trackers and firmware', () => {
  const wlanDevice = (id: string, name: string): Device => ({id, name, model: 'UniFi WLAN'});
  const house = houseOf([
    sensor('gw_state', 'connected', 'device_state', 'gw', {}, GATEWAY),
    sensor('guest_clients', '3', 'wlan_clients', 'w2', {}, wlanDevice('w2', 'Guest Wi-Fi')),
    sensor('home_clients', '17', 'wlan_clients', 'w1', {}, wlanDevice('w1', 'Home Wi-Fi')),
    sensor('iot_clients', 'unknown', 'wlan_clients', 'w3', {}, wlanDevice('w3', 'Gadgets')),
    sensor('tv_speed', '1000', 'wired_client_link_speed', 'tv', {}, {id: 'tv', name: 'Den TV'}),
    sensor('console_speed', '100', 'wired_client_link_speed', 'console', {}, {id: 'console', name: 'Attic console'}),
    ['device_tracker.phone_a', 'home', {}, unifi('pa', null)],
    ['device_tracker.phone_b', 'not_home', {}, unifi('pb', null)],
    ['device_tracker.laptop', 'home', {}, unifi('pc', null)],
    ['device_tracker.elsewhere', 'home', {}, {platform: 'mobile_app'}],
    ['update.hub_firmware', 'on', {in_progress: false}, unifi('gw', null)],
    ['update.switch_firmware', 'on', {in_progress: true}, unifi('sw', null)],
    ['update.ap_firmware', 'off', {}, unifi('ap', null)],
    ['update.loose_firmware', 'unavailable', {in_progress: 'yes'}, unifi(null, null)],
  ]);

  test('one Wi-Fi network per wlan_clients sensor, named by its device, in name order', () => {
    expect(read(house)?.wlans).toEqual([
      {id: 'sensor.iot_clients', name: 'Gadgets', clients: null},
      {id: 'sensor.guest_clients', name: 'Guest Wi-Fi', clients: 3},
      {id: 'sensor.home_clients', name: 'Home Wi-Fi', clients: 17},
    ]);
  });

  test('wired clients by the client’s name', () => {
    expect(read(house)?.wired).toEqual([
      {id: 'sensor.console_speed', name: 'Attic console', mbps: 100},
      {id: 'sensor.tv_speed', name: 'Den TV', mbps: 1000},
    ]);
  });

  test('the unifi trackers: those home over all, another platform’s tracker not counted', () => {
    expect(read(house)?.clients).toEqual({connected: 2, total: 3});
  });

  test('firmware: available when on, installing from the attribute, the device it belongs to', () => {
    expect(read(house)?.updates).toEqual([
      {id: 'update.hub_firmware', device: 'gw', available: true, installing: false},
      {id: 'update.switch_firmware', device: 'sw', available: true, installing: true},
      {id: 'update.ap_firmware', device: 'ap', available: false, installing: false},
      {id: 'update.loose_firmware', device: '', available: false, installing: false},
    ]);
  });

  test('the firmware alone: the same rows, and the ids a reader of them follows', () => {
    const {states, registries} = readingOf(house);
    expect(unifiUpdates(states, registries)).toEqual(read(house)?.updates);
    expect(unifiUpdateIds(registries)).toEqual([
      'update.hub_firmware',
      'update.switch_firmware',
      'update.ap_firmware',
      'update.loose_firmware',
    ]);
    expect(unifiUpdates({}, {entities: {}})).toEqual([]);
    expect(unifiUpdateIds({entities: {}})).toEqual([]);
  });

  test('the equipment’s own trackers are not clients', () => {
    const tracked = houseOf([
      sensor('gw_state', 'connected', 'device_state', 'gw', {}, GATEWAY),
      ['device_tracker.hub', 'home', {}, unifi('gw', null)],
      ['device_tracker.phone_a', 'home', {}, unifi('pa', null)],
      ['device_tracker.loose', 'not_home', {}, unifi(null, null)],
    ]);
    expect(read(tracked)?.clients).toEqual({connected: 1, total: 2});
  });

  test('a registered tracker with no state is counted but not home', () => {
    const quiet = houseOf([['device_tracker.phone_a', 'home', {}, unifi('pa', null)]]);
    delete quiet.states['device_tracker.phone_a'];
    expect(read(quiet)?.clients).toEqual({connected: 0, total: 1});
  });
});

describe('names', () => {
  test('a device the household renamed shows under its name; the resolver’s override wins', () => {
    const house = houseOf([sensor('gw_state', 'connected', 'device_state', 'gw', {}, GATEWAY)]);
    const store = storeOf(house, {names: {gw: {en: 'Main router', fr: 'Routeur principal'}}});
    const named = unifiNetwork(house.states, readingOf(house).registries, store.names);
    expect(named?.devices[0].name).toBe('Main router');
  });

  test('a device renamed in Home Assistant (name_by_user) shows that name', () => {
    const house = houseOf([
      sensor('gw_state', 'connected', 'device_state', 'gw', {}, {...GATEWAY, name_by_user: 'Basement router'}),
    ]);
    expect(read(house)?.devices[0].name).toBe('Basement router');
  });

  test('the controller’s name (what the bridge’s series call a device) is Home Assistant’s `name`, never the household’s `name_by_user` nor the panel’s rename', () => {
    const house = houseOf([
      sensor('gw_state', 'connected', 'device_state', 'gw', {}, {...GATEWAY, name_by_user: 'Basement router'}),
    ]);
    const store = storeOf(house, {names: {gw: {en: 'Main router', fr: 'Routeur principal'}}});
    const [device] = unifiNetwork(house.states, readingOf(house).registries, store.names)?.devices ?? [];
    expect([device.name, device.controllerName]).toEqual(['Main router', 'Hub Alpha']);
    expect(read(house)?.devices[0].controllerName).toBe('Hub Alpha');
  });

  test('a device with no name in the registry has an empty controller name', () => {
    const house = houseOf([sensor('x_state', 'connected', 'device_state', 'gw', {}, {id: 'gw', model: 'UDM-Pro'})]);
    expect(read(house)?.devices[0].controllerName).toBe('');
  });
});
