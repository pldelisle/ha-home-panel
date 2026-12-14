// The Network subject's pure modules (spec 27, Network 3): the ids, the inputs, the model, the bar and the layout, the kinds and the descriptor.
// The house is the test house's UniFi network (a gateway, a switch, two access points and a meshed one, three Wi-Fi networks, twelve clients of which nine are home) and literal houses for what it does not have.
import {describe, expect, test} from 'vitest';
import type {LayoutClass} from '../../../../src/core/layout.ts';
import {
  DEVICES_KEY,
  DNS_KEY,
  apKey,
  apOfKey,
  deviceKey,
  deviceOfKey,
  healthKey,
  healthOfKey,
  networkBar,
  MAP_KEY,
  networkLayout,
  wifiKey,
  wifiOfKey,
} from '../../../../src/features/network/dashboard.ts';
import {
  deviceIds,
  dnsIds,
  threadIds,
  equipmentIds,
  healthTileIds,
  internetIds,
  mapIds,
  networkIds,
  apIds,
  switchIds,
  tileIds,
  wifiIds,
} from '../../../../src/features/network/ids.ts';
import {networkFeature} from '../../../../src/features/network/index.ts';
import {networkOf, readNetwork} from '../../../../src/features/network/inputs.ts';
import {
  apKind,
  deviceKind,
  devicesKind,
  dnsKind,
  healthKind,
  internetKind,
  mapKind,
  networkKinds,
  wifiKind,
} from '../../../../src/features/network/kinds.ts';
import {networkBrief, networkModel, switchSheetModel} from '../../../../src/features/network/model.ts';
import {
  AP_SHEET,
  INTERNET_SHEET,
  CONNECTIONS_SHEET,
  THREAD_DEVICE_SHEET,
  THREAD_SHEET,
  SWITCH_SHEET,
  TILE_SHEET,
  apKeyOf,
  switchKeyOf,
  tileKeyOf,
} from '../../../../src/features/network/sheets.ts';
import {HEALTH_IDS} from '../../../../src/providers/home-health.ts';
import {threadRssiIds} from '../../../../src/providers/thread-rssi.ts';
import {registriesOf} from '../../../../src/core/registry.ts';
import {dashboardDefaults} from '../../../../src/shell/page-layout.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';
import {entity, type FakeHass} from '../../fake-hass.ts';
import {fullHouse, houseOf, NOW, storeOf, type Player} from '../media/support.ts';

const CLASSES: LayoutClass[] = ['phone', 'tablet', 'wide'];
const envOf = (hass: FakeHass, config: object = {}) => {
  const store = storeOf(hass, config);
  return {
    store,
    env: {store, features: [networkFeature], rooms: [], roomCards: true, room: null} as unknown as FeatureEnv,
  };
};
const inputsOf = (hass: FakeHass, config: object = {}) => {
  const {store, env} = envOf(hass, config);
  return {inputs: networkOf(store)!, store, env};
};
/** What the model's words are made with: the store's catalog and formatters, and the instant (the model reads no clock). */
const modelDeps = (store: ReturnType<typeof storeOf>, now = NOW, isAdmin = false) => ({
  t: store.t,
  fmt: store.fmt,
  now,
  isAdmin,
});
/** The bridge's five sensors the health tiles read: the four scopes and the issues. */
const TILE_IDS = Object.values(HEALTH_IDS).slice(0, 5);
/** The bridge's two sensors of DNS. */
const DNS_SENSORS = [HEALTH_IDS.network_dns_response, HEALTH_IDS.network_dns_blocked];
const inFrench = {...fullHouse, locale: {language: 'fr'}} as FakeHass;

const unifi = (device_id: string | null, translation_key: string | null, extra: object = {}) => ({
  platform: 'unifi',
  ...(device_id ? {device_id} : {}),
  ...(translation_key ? {translation_key} : {}),
  ...extra,
});
const AP = {
  id: 'ap',
  name: 'Spare AP',
  model: 'U7LR',
  connections: [['mac', 'aa:bb:cc:00:00:09']] as [string, string][],
};
/** An access point in a literal house: its state, and the devices on it when given. */
const accessPoint = (state: string, clients?: string): Player[] => [
  ['sensor.spare_state', state, {}, unifi('ap', 'device_state'), AP],
  ...(clients === undefined ? [] : [['sensor.spare_clients', clients, {}, unifi('ap', 'device_clients')] as Player]),
];
const WLAN: Player = ['sensor.spare_wifi_clients', '2', {}, unifi('wlan', 'wlan_clients'), {id: 'wlan', name: 'Spare'}];
const BARE_TRACKER: Player = ['device_tracker.lone', 'home', {}, unifi(null, null)];
const GATEWAY = {
  id: 'gw',
  name: 'Spare gateway',
  model: 'UDMPRO',
  connections: [['mac', 'aa:bb:cc:00:00:08']] as [string, string][],
};
const HOUR = 3600e3;
/** A gateway in a literal house: its state, and the readings it has (a number for each of cpu, memory, temperature and hours up) when given. */
const gateway = (
  state: string,
  have: {cpu?: number; memory?: number; temperature?: number; upHours?: number} = {},
): Player[] => [
  ['sensor.spare_gw_state', state, {}, unifi('gw', 'device_state'), GATEWAY],
  ...(have.cpu === undefined
    ? []
    : [['sensor.spare_gw_cpu', String(have.cpu), {}, unifi('gw', 'device_cpu_utilization')] as Player]),
  ...(have.memory === undefined
    ? []
    : [['sensor.spare_gw_memory', String(have.memory), {}, unifi('gw', 'device_memory_utilization')] as Player]),
  ...(have.temperature === undefined
    ? []
    : [
        [
          'sensor.spare_gw_temp',
          String(have.temperature),
          {device_class: 'temperature'},
          unifi('gw', 'device_sub_temperature'),
        ] as Player,
      ]),
  ...(have.upHours === undefined
    ? []
    : [
        [
          'sensor.spare_gw_uptime',
          new Date(NOW - have.upHours * HOUR).toISOString(),
          {device_class: 'timestamp'},
          unifi('gw', null),
        ] as Player,
      ]),
];
/** A firmware entity of the spare gateway, or of another device. */
const firmware = (id: string, state: 'on' | 'off', inProgress = false, device = 'gw'): Player => [
  `update.${id}`,
  state,
  {in_progress: inProgress},
  unifi(device, null),
];

describe('the ids', () => {
  test('the test house: every enabled entity of the integration for the bar, and a network’s count, an access point’s state and its devices for a tile', () => {
    const {store} = envOf(fullHouse);
    const all = networkIds(store);
    // the integration's 48 entities, the bridge's five sensors the tiles read, its fifteen of the internet the bar reads, its two of DNS, its two of the access points and its three of the Devices card, which the page's items read
    expect(all).toHaveLength(75);
    expect(all).toContain('device_tracker.tablet');
    expect(all).toContain('sensor.home_health_issues');
    const tiles = wifiIds(store);
    // a network's count, each piece of equipment's state (the access points' among them) and each access point's devices
    expect(tiles.sort()).toEqual([
      'sensor.garden_ap_clients',
      'sensor.garden_ap_state',
      'sensor.gateway_state',
      'sensor.hall_ap_clients',
      'sensor.hall_ap_state',
      'sensor.network_ap_airtime',
      'sensor.network_ap_retries',
      'sensor.switch_state',
      'sensor.upstairs_ap_clients',
      'sensor.upstairs_ap_state',
      'sensor.wlan_family_clients',
      'sensor.wlan_guests_clients',
      'sensor.wlan_things_clients',
    ]);
  });

  test('the test house: an equipment item reads each device’s state and its CPU, memory, temperature and uptime, and nothing of the Wi-Fi, the ports or the lines', () => {
    const {store} = envOf(fullHouse);
    expect(equipmentIds(store).sort()).toEqual([
      'sensor.garden_ap_state',
      'sensor.gateway_cpu',
      'sensor.gateway_memory',
      'sensor.gateway_state',
      'sensor.gateway_temperature',
      'sensor.gateway_uptime',
      'sensor.hall_ap_state',
      'sensor.switch_state',
      'sensor.switch_uptime',
      'sensor.upstairs_ap_state',
    ]);
  });

  test('the map reads each piece of equipment’s state and the uplink of the ones that have one', () => {
    expect(mapIds(envOf(fullHouse).store).sort()).toEqual([
      'sensor.garden_ap_state',
      'sensor.garden_ap_uplink_mac',
      'sensor.gateway_state',
      'sensor.hall_ap_state',
      'sensor.hall_ap_uplink_mac',
      'sensor.switch_state',
      'sensor.switch_uplink_mac',
      'sensor.upstairs_ap_state',
      'sensor.upstairs_ap_uplink_mac',
    ]);
  });

  test('the switch sheet reads each device’s state and every port’s link speed, and nothing else', () => {
    const {store} = envOf(fullHouse);
    expect(switchIds(store).sort()).toEqual([
      'sensor.garden_ap_state',
      'sensor.gateway_state',
      'sensor.hall_ap_state',
      'sensor.switch_port_1_link_speed',
      'sensor.switch_port_2_link_speed',
      'sensor.switch_port_3_link_speed',
      'sensor.switch_port_4_link_speed',
      'sensor.switch_port_5_link_speed',
      'sensor.switch_port_6_link_speed',
      'sensor.switch_port_7_link_speed',
      'sensor.switch_port_8_link_speed',
      'sensor.switch_sfp_1_link_speed',
      'sensor.switch_sfp_2_link_speed',
      'sensor.switch_state',
      'sensor.upstairs_ap_state',
    ]);
  });

  test('the access point’s sheet reads each device’s state, devices, CPU and memory, the sensors with no key (the uptime), the firmware and the bridge’s airtime and retries', () => {
    const {store} = envOf(fullHouse);
    const ids = apIds(store);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of [
      'sensor.hall_ap_state',
      'sensor.hall_ap_clients',
      HEALTH_IDS.network_ap_airtime,
      HEALTH_IDS.network_ap_retries,
    ])
      expect(ids).toContain(id);
    // the sheet listens to no tracker, no port and no Wi-Fi network's count
    expect(ids.filter(id => /^device_tracker\.|_link_speed$|^sensor\.wlan_/.test(id))).toEqual([]);
    expect(apIds(envOf(houseOf([])).store)).toEqual([HEALTH_IDS.network_ap_airtime, HEALTH_IDS.network_ap_retries]);
    expect(apIds({hass: undefined, config: store.config})).toEqual([]);
  });

  test('the Wi-Fi history reads the network’s own count and nothing for no network', () => {
    expect(tileIds('sensor.wlan_family_clients')).toEqual(['sensor.wlan_family_clients']);
    expect(tileIds(undefined)).toEqual([]);
    expect(tileIds('')).toEqual([]);
  });

  test('a house with no integration reads only where the bridge’s sensors would be, and a store that has not been told reads nothing', () => {
    expect(networkIds(envOf(houseOf([])).store)).toEqual(Object.values(HEALTH_IDS));
    // the bridge's two sensors of the access points need no registry: they are listened to where the config puts them, and a house without the package has none
    expect(wifiIds(envOf(houseOf([])).store)).toEqual([HEALTH_IDS.network_ap_airtime, HEALTH_IDS.network_ap_retries]);
    expect(equipmentIds(envOf(houseOf([])).store)).toEqual([]);
    expect(mapIds(envOf(houseOf([])).store)).toEqual([]);
    const silent = {hass: undefined, config: envOf(houseOf([])).store.config};
    expect(networkIds(silent)).toEqual([]);
    expect(wifiIds(silent)).toEqual([]);
    expect(equipmentIds(silent)).toEqual([]);
    expect(mapIds(silent)).toEqual([]);
    expect(switchIds(envOf(houseOf([])).store)).toEqual([]);
    expect(switchIds(silent)).toEqual([]);
  });

  test('the health tiles read the bridge’s five sensors, where the config puts them', () => {
    expect(healthTileIds(envOf(fullHouse).store)).toEqual(TILE_IDS);
    const {store} = envOf(fullHouse, {entities: {home_health_issues: 'sensor.my_issues'}});
    expect(healthTileIds(store)).toContain('sensor.my_issues');
    expect(healthTileIds(store)).not.toContain('sensor.home_health_issues');
    expect(networkIds(store)).toContain('sensor.my_issues');
  });
});

describe('the inputs', () => {
  test('the house’s UniFi network, and the health bridge’s four healthy scopes with no issue', () => {
    const {inputs} = inputsOf(fullHouse);
    expect(Object.keys(inputs.health?.scopes ?? {}).sort()).toEqual(['dns', 'internet', 'pihole', 'unifi']);
    expect(Object.values(inputs.health?.scopes ?? {}).map(scope => scope.state)).toEqual([
      'healthy',
      'healthy',
      'healthy',
      'healthy',
    ]);
    expect(inputs.health?.issues).toEqual([]);
    expect(inputs.unifi?.devices.map(device => [device.name, device.kind])).toEqual([
      ['Gateway', 'gateway'],
      ['Switch', 'switch'],
      ['Garden AP', 'ap'],
      ['Hall AP', 'ap'],
      ['Upstairs AP', 'ap'],
    ]);
    expect(inputs.unifi?.wlans.map(wlan => [wlan.name, wlan.clients])).toEqual([
      ['Family', 4],
      ['Guests', 1],
      ['Things', 3],
    ]);
    expect(inputs.unifi?.clients).toEqual({connected: 9, total: 12});
    expect(inputs.unifi?.latency).toHaveLength(3);
    expect(inputs.unifi?.updates.filter(update => update.available)).toHaveLength(1);
    expect(inputs.unifi?.devices.find(device => device.model === 'US8P150')?.ports).toHaveLength(10);
  });

  test('a house with no integration and no bridge has none of either', () => {
    expect(inputsOf(houseOf([])).inputs).toEqual({unifi: null, health: null, thread: null, watch: []});
  });

  test('a house with the bridge alone has its health and no UniFi', () => {
    const {inputs} = inputsOf(houseOf([], [entity(HEALTH_IDS.home_health_internet, '4')]));
    expect(inputs.unifi).toBeNull();
    expect(inputs.health?.scopes.internet?.state).toBe('problem');
  });

  test('is read once for each hass and names, and again for the next', () => {
    const {store} = envOf(fullHouse);
    expect(networkOf(store)).toBe(networkOf(store));
    const next = {...fullHouse};
    store.setHass(next);
    expect(networkOf(store)).not.toBeNull();
    expect(networkOf({hass: undefined, names: store.names, config: store.config})).toBeNull();
  });

  test('is read again for other names over the same hass', () => {
    const {store} = envOf(fullHouse);
    const first = networkOf(store);
    expect(networkOf({hass: store.hass, names: {...store.names}, config: store.config})).not.toBe(first);
  });

  test('is read again for another config over the same hass: the bridge’s sensors may have other ids', () => {
    const {store} = envOf(fullHouse);
    const first = networkOf(store);
    const moved = networkOf({hass: store.hass, names: store.names, config: {...store.config}});
    expect(moved).not.toBe(first);
    expect(moved).toEqual(first);
  });

  test('readNetwork reads the states, the registries and the names it is given', () => {
    const {store} = envOf(fullHouse);
    expect(readNetwork(fullHouse.states, registriesOf(fullHouse), store.config, store.names).unifi?.clients.total).toBe(
      12,
    );
  });
});

describe('the model', () => {
  test('the line counts the devices that are home, the tiles come in the integration’s order of name', () => {
    const {inputs, store} = inputsOf(fullHouse);
    const view = networkModel(inputs, modelDeps(store));
    expect(view.line).toBe('Online · 9 devices · 12 ms');
    expect(view.wifi?.networks).toEqual([
      {
        id: 'sensor.wlan_family_clients',
        name: 'Family',
        sub: 'Wi-Fi network',
        value: '4',
        unit: '\u00a0devices',
        tone: 'ok',
        airtime: null,
      },
      {
        id: 'sensor.wlan_guests_clients',
        name: 'Guests',
        sub: 'Wi-Fi network',
        value: '1',
        unit: '\u00a0device',
        tone: 'ok',
        airtime: null,
      },
      {
        id: 'sensor.wlan_things_clients',
        name: 'Things',
        sub: 'Wi-Fi network',
        value: '3',
        unit: '\u00a0devices',
        tone: 'ok',
        airtime: null,
      },
    ]);
    // each access point says its airtime (the full house's bridge has 12, 22 and 35 percent) and draws it as a ring
    expect(view.wifi?.accessPoints.map(ap => [ap.name, ap.sub, ap.value, ap.tone, ap.airtime])).toEqual([
      ['Garden AP', 'Online · 12% airtime', '1', 'ok', 0.12],
      ['Hall AP', 'Online · 22% airtime', '4', 'ok', 0.22],
      ['Upstairs AP', 'Online · 35% airtime', '3', 'ok', 0.35],
    ]);
    expect(view.internet?.headline).toBe('Online');
    expect(view.health.map(tile => [tile.area, tile.word, tile.line])).toEqual([
      ['Internet', 'Good', ''],
      ['DNS', 'Good', ''],
      ['Network', 'Good', ''],
      ['Ad blocking', 'Good', ''],
    ]);
    // the equipment's map: the gateway, the switch, the two access points and the meshed one
    expect(view.equipment?.map?.nodes.map(node => node.label)).toEqual([
      'Gateway',
      'Switch',
      'Hall AP',
      'Upstairs AP',
      'Garden AP',
    ]);
    expect(view.equipment?.map?.edges.filter(edge => edge.dashed)).toEqual([
      {from: 'u_ap1', to: 'u_ap3', dashed: true},
    ]);
  });

  test('the equipment is the gateway, then the switch: the state, how long it has been up, the CPU and memory as rings and the temperature, and the map under them', () => {
    const {inputs, store} = inputsOf(fullHouse);
    const equipment = networkModel(inputs, modelDeps(store)).equipment;
    expect(equipment?.map?.nodes).toHaveLength(5);
    expect(equipment?.firmware).toBe(1);
    expect(equipment?.devices).toEqual([
      {
        id: 'u_gw',
        kind: 'gateway',
        name: 'Gateway',
        state: 'Online',
        tone: 'ok',
        uptime: 'Up 12 days',
        cpu: {value: 0.09, text: '9%', label: 'CPU'},
        memory: {value: 0.43, text: '43%', label: 'Memory'},
        temperature: '52.0°',
        opens: false,
      },
      {
        id: 'u_sw',
        kind: 'switch',
        name: 'Switch',
        state: 'Online',
        tone: 'ok',
        uptime: 'Up 30 days',
        cpu: null,
        memory: null,
        temperature: null,
        opens: true,
      },
    ]);
  });

  test('the equipment in French', () => {
    const {inputs, store} = inputsOf(inFrench);
    const [gatewayTile] = networkModel(inputs, modelDeps(store)).equipment?.devices ?? [];
    expect(gatewayTile).toMatchObject({
      state: 'En ligne',
      uptime: 'Actif depuis 12 jours',
      cpu: {text: '9\u202f%', label: 'Processeur'},
      memory: {text: '43\u202f%', label: 'Mémoire'},
      temperature: '52,0°',
    });
  });

  test('a device is up for days, then hours, then minutes, and one day is one day', () => {
    const at = (hours: number) => {
      const {inputs, store} = inputsOf(houseOf(gateway('connected', {upHours: hours})));
      return networkModel(inputs, modelDeps(store)).equipment?.devices[0].uptime;
    };
    expect([at(24), at(26), at(5), at(1 / 6), at(0)]).toEqual([
      'Up 1 day',
      'Up 1 day',
      'Up 5 hours',
      'Up 10 minutes',
      'Up 1 minute',
    ]);
  });

  test('a gateway with no CPU, memory, temperature or uptime sensor draws none of them', () => {
    const {inputs, store} = inputsOf(houseOf(gateway('connected')));
    expect(networkModel(inputs, modelDeps(store)).equipment?.devices).toEqual([
      {
        id: 'gw',
        kind: 'gateway',
        name: 'Spare gateway',
        state: 'Online',
        tone: 'ok',
        uptime: null,
        cpu: null,
        memory: null,
        temperature: null,
        opens: false,
      },
    ]);
  });

  test('a ring is the sensor’s percent over a hundred, whatever the value: no threshold decides its colour', () => {
    const {inputs, store} = inputsOf(houseOf(gateway('connected', {cpu: 99.6, memory: 1})));
    const [tile] = networkModel(inputs, modelDeps(store)).equipment?.devices ?? [];
    expect(tile.cpu).toEqual({value: 0.996, text: '100%', label: 'CPU'});
    expect(tile.memory).toEqual({value: 0.01, text: '1%', label: 'Memory'});
  });

  test.each([
    ['disconnected', 'Offline'],
    ['upgrading', 'Updating'],
    ['mystery', 'Unknown'],
  ])('a gateway that reads %s says %s, in the warning tone', (state, word) => {
    const {inputs, store} = inputsOf(houseOf(gateway(state, {cpu: 10})));
    expect(networkModel(inputs, modelDeps(store)).equipment?.devices[0]).toMatchObject({state: word, tone: 'bad'});
  });

  test('the access points are no equipment', () => {
    const {inputs, store} = inputsOf(houseOf(accessPoint('connected')));
    expect(networkModel(inputs, modelDeps(store)).equipment).toEqual({devices: [], firmware: 0, map: null});
  });

  test('the firmware count is the updates waiting, those of the access points too, and 0 with none', () => {
    const waiting = inputsOf(
      houseOf([
        ...gateway('connected'),
        ...accessPoint('connected'),
        firmware('gw_firmware', 'on'),
        firmware('ap_firmware', 'on', false, 'ap'),
        firmware('other_firmware', 'off'),
      ]),
    );
    expect(networkModel(waiting.inputs, modelDeps(waiting.store)).equipment?.firmware).toBe(2);
    const current = inputsOf(houseOf([...gateway('connected'), firmware('gw_firmware', 'off')]));
    expect(networkModel(current.inputs, modelDeps(current.store)).equipment?.firmware).toBe(0);
  });

  test('an update that is installing is still waiting', () => {
    const {inputs, store} = inputsOf(houseOf([...gateway('upgrading'), firmware('gw_firmware', 'on', true)]));
    expect(inputs.unifi?.updates).toEqual([
      {id: 'update.gw_firmware', device: 'gw', available: true, installing: true},
    ]);
    expect(networkModel(inputs, modelDeps(store)).equipment?.firmware).toBe(1);
  });

  test('in French', () => {
    const {inputs, store} = inputsOf(inFrench);
    const view = networkModel(inputs, modelDeps(store));
    expect(view.line).toBe('En ligne · 9 appareils · 12\u00a0ms');
    expect(view.wifi?.networks[1]).toMatchObject({sub: 'Réseau Wi-Fi', value: '1', unit: '\u00a0appareil'});
    expect(view.wifi?.accessPoints[0].sub).toBe('En ligne · 12\u202f% d’occupation');
    expect(view.health.map(tile => tile.area)).toEqual(['Internet', 'DNS', 'Réseau', 'Blocage des pubs']);
  });

  test('an access point that is not online says so, in the warning tone, with no count', () => {
    const house = houseOf([...accessPoint('disconnected', '5'), WLAN]);
    const {inputs, store} = inputsOf(house);
    expect(networkModel(inputs, modelDeps(store)).wifi?.accessPoints).toEqual([
      {id: 'ap', name: 'Spare AP', sub: 'Offline', value: undefined, unit: undefined, tone: 'bad', airtime: null},
    ]);
  });

  test.each([
    ['upgrading', 'Updating'],
    ['mystery', 'Unknown'],
  ])('an access point that reads %s says %s', (state, word) => {
    const {inputs, store} = inputsOf(houseOf(accessPoint(state)));
    expect(networkModel(inputs, modelDeps(store)).wifi?.accessPoints[0]).toMatchObject({sub: word, tone: 'bad'});
  });

  test('an online access point whose devices the integration does not count, has no count', () => {
    const {inputs, store} = inputsOf(houseOf(accessPoint('connected')));
    expect(networkModel(inputs, modelDeps(store)).wifi?.accessPoints[0]).toMatchObject({
      sub: 'Online',
      value: undefined,
      tone: 'ok',
    });
  });

  test('a house that tracks no client says nothing of its devices: "no devices known" is not "0 devices"', () => {
    const {inputs, store} = inputsOf(houseOf([...accessPoint('connected', '1'), WLAN]));
    expect(networkModel(inputs, modelDeps(store)).line).toBe('');
    expect(networkBrief(inputs, modelDeps(store))).toBeNull();
  });

  test('a house whose clients are all away has 0 devices, and one device is one device', () => {
    const away = inputsOf(houseOf([['device_tracker.lone', 'not_home', {}, unifi(null, null)]]));
    expect(networkModel(away.inputs, modelDeps(away.store)).line).toBe('0 devices');
    const one = inputsOf(houseOf([BARE_TRACKER]));
    expect(networkModel(one.inputs, modelDeps(one.store)).line).toBe('1 device');
  });

  test('a house with no integration has no Wi-Fi block and no line', () => {
    const {inputs, store} = inputsOf(houseOf([]));
    expect(networkModel(inputs, modelDeps(store))).toEqual({
      line: '',
      health: [],
      wifi: null,
      internet: null,
      dns: null,
      devices: null,
      equipment: null,
    });
  });

  test('a house with equipment and no gateway has no map', () => {
    const {inputs, store} = inputsOf(houseOf(accessPoint('connected', '2')));
    expect(networkModel(inputs, modelDeps(store)).equipment?.map).toBeNull();
  });

  test('the More word is the bar’s line without the devices', () => {
    const {inputs, store} = inputsOf(fullHouse);
    expect(networkBrief(inputs, modelDeps(store))).toBe('Online · 12 ms');
  });
});

describe('the switch sheet', () => {
  const sheetOf = (hass: FakeHass, id: string, isAdmin = false) => {
    const {inputs, store} = inputsOf(hass);
    return switchSheetModel(inputs, id, modelDeps(store, NOW, isAdmin));
  };
  /** A switch in a literal house with these ports (a name for each, and the speed it reads), and no other sensor. */
  const switchOf = (...ports: [name: string, mbps: string][]): Player[] =>
    ports.map(([name, mbps], i) => [
      `sensor.lone_port_${i}`,
      mbps,
      {friendly_name: `Lone ${name} Link speed`},
      unifi('lone', 'port_link_speed'),
      {id: 'lone', name: 'Lone', model: 'USW8'},
    ]);

  test('the test house’s switch: its name and state, its eight ports and two SFP ports as on its front panel, each with the words a screen reader reads', () => {
    const view = sheetOf(fullHouse, 'u_sw');
    expect(view).toMatchObject({id: 'u_sw', name: 'Switch', icon: 'switch', sub: 'Online · 10 ports', hint: null});
    expect(view?.panel).toMatchObject({cols: 4, sfpCols: 1});
    expect(view?.panel?.ports.map(port => port.aria)).toEqual([
      'Port 1, 1 Gb/s',
      'Port 2, 1 Gb/s',
      'Port 3, 2.5 Gb/s',
      'Port 4, 100 Mb/s',
      'Port 5, No link',
      'Port 6, 1 Gb/s',
      'Port 7, No link',
      'Port 8, 1 Gb/s',
      'SFP 1, 10 Gb/s',
      'SFP 2, No link',
    ]);
    expect(view?.panel?.ports[3]).toMatchObject({text: '4', speed: '100 Mb/s', color: 'var(--warn)', down: false});
    expect(view?.panel?.ports[4]).toMatchObject({text: '5', speed: 'No link', color: 'var(--fg3)', down: true});
    expect(view?.panel?.ports[8]).toMatchObject({text: '1', sfp: true, color: 'var(--m-blue)'});
  });

  test('the legend names the four colours, in the order of the speeds', () => {
    expect(sheetOf(fullHouse, 'u_sw')?.legend).toEqual([
      {speed: 'down', color: 'var(--fg3)', label: 'No link'},
      {speed: 'slow', color: 'var(--warn)', label: '10 or 100 Mb/s'},
      {speed: 'full', color: 'var(--ok)', label: '1 Gb/s'},
      {speed: 'fast', color: 'var(--m-blue)', label: '2.5 Gb/s or more'},
    ]);
  });

  test('a port the household named says its name and nothing of a number, and a port with no reading says so', () => {
    const view = sheetOf(houseOf(switchOf(['Office desk', '1000'], ['Port 2', 'unavailable'])), 'lone');
    const [desk, second] = view?.panel?.ports ?? [];
    expect(desk).toMatchObject({label: 'Office desk', aria: 'Office desk, 1 Gb/s', text: ''});
    expect(second).toMatchObject({label: 'Port 2', aria: 'Port 2, No reading', speed: 'No reading', down: true});
  });

  test('a speed is whole megabits below a gigabit and gigabits above, with the locale’s separator', () => {
    const view = sheetOf(houseOf(switchOf(['Port 1', '10'], ['Port 2', '5000'], ['Port 3', '1500'])), 'lone');
    expect(view?.panel?.ports.map(port => port.speed)).toEqual(['10 Mb/s', '5 Gb/s', '1.5 Gb/s']);
  });

  test('in French: the words, the decimal comma and the no-break space before the unit', () => {
    const view = sheetOf(inFrench, 'u_sw');
    expect(view).toMatchObject({sub: 'En ligne · 10 ports'});
    expect(view?.panel?.ports.map(port => port.aria).slice(2, 5)).toEqual([
      'Port 3, 2,5\u00a0Gb/s',
      'Port 4, 100\u00a0Mb/s',
      'Port 5, Aucun lien',
    ]);
    expect(view?.panel?.ports[8].label).toBe('SFP 1');
    expect(view?.legend.map(entry => entry.label)).toEqual([
      'Aucun lien',
      '10 ou 100\u00a0Mb/s',
      '1\u00a0Gb/s',
      '2,5\u00a0Gb/s ou plus',
    ]);
  });

  test('a device with no port sensors has no panel, and only an admin is told what to turn on', () => {
    expect(sheetOf(fullHouse, 'u_gw')).toMatchObject({panel: null, hint: null, sub: 'Online'});
    expect(sheetOf(fullHouse, 'u_gw', true)?.hint).toBe('Turn on the port sensors in Home Assistant to see the ports');
    expect(sheetOf(inFrench, 'u_gw', true)?.hint).toBe(
      'Activez les capteurs de port dans Home Assistant pour voir les ports',
    );
  });

  test('a device with ports has no hint, even for an admin', () => {
    expect(sheetOf(fullHouse, 'u_sw', true)?.hint).toBeNull();
  });

  test('an access point, a device the house does not have and a house with no integration have no sheet', () => {
    expect(sheetOf(fullHouse, 'u_ap1')).toBeNull();
    expect(sheetOf(fullHouse, 'u_nothing')).toBeNull();
    expect(switchSheetModel({unifi: null, health: null}, 'u_sw', modelDeps(inputsOf(fullHouse).store))).toBeNull();
  });

  test('a card opens its sheet when its device has ports or the person is an admin (to read the hint)', () => {
    const opens = (hass: FakeHass, isAdmin: boolean) => {
      const {inputs, store} = inputsOf(hass);
      return networkModel(inputs, modelDeps(store, NOW, isAdmin)).equipment?.devices.map(tile => tile.opens);
    };
    expect(opens(fullHouse, false)).toEqual([false, true]);
    expect(opens(fullHouse, true)).toEqual([true, true]);
  });
});

describe('the bar', () => {
  test('says Network and, under it, how many devices are on it, with a chip for the firmware waiting', () => {
    const {inputs, store} = inputsOf(fullHouse);
    expect(networkBar(inputs, modelDeps(store))).toEqual({
      icon: 'wifi',
      color: 'var(--m-teal)',
      heading: 'Network',
      sub: 'Online · 9 devices · 12 ms',
      chips: [{icon: 'download', text: '1 update', label: '1 firmware update waiting'}],
    });
  });

  test('the chip counts the updates and is in French too', () => {
    const house = houseOf([
      ...gateway('connected'),
      ...accessPoint('connected'),
      firmware('gw_firmware', 'on'),
      firmware('ap_firmware', 'on', false, 'ap'),
    ]);
    const {inputs, store} = inputsOf(house);
    expect(networkBar(inputs, modelDeps(store)).chips).toEqual([
      {icon: 'download', text: '2 updates', label: '2 firmware updates waiting'},
    ]);
    const french = inputsOf({...house, locale: {language: 'fr'}});
    expect(networkBar(french.inputs, modelDeps(french.store)).chips).toEqual([
      {icon: 'download', text: '2 mises à jour', label: '2 mises à jour du micrologiciel en attente'},
    ]);
  });

  test('has no chip when every device is up to date or the house has no update entity', () => {
    const none = inputsOf(houseOf(gateway('connected')));
    expect(networkBar(none.inputs, modelDeps(none.store)).chips).toEqual([]);
    const current = inputsOf(houseOf([...gateway('connected'), firmware('gw_firmware', 'off')]));
    expect(networkBar(current.inputs, modelDeps(current.store)).chips).toEqual([]);
  });

  test('has no chip for a house that has no UniFi', () => {
    const {inputs, store} = inputsOf(houseOf([]));
    expect(networkBar(inputs, modelDeps(store)).chips).toEqual([]);
  });

  test('says Réseau in French', () => {
    const {inputs, store} = inputsOf(inFrench);
    expect(networkBar(inputs, modelDeps(store))).toMatchObject({
      heading: 'Réseau',
      sub: 'En ligne · 9 appareils · 12\u00a0ms',
    });
  });

  test('says it can’t check when every area of the bridge is unknown, in the bar and in the More word', () => {
    const house = houseOf(
      [],
      ['internet', 'dns', 'pihole', 'unifi'].map(scope => entity(`sensor.home_health_${scope}`, 'unknown')),
    );
    const {inputs, store} = inputsOf(house);
    expect(networkBar(inputs, modelDeps(store)).sub).toBe("Can't check the network right now");
    expect(networkBrief(inputs, modelDeps(store))).toBe("Can't check the network right now");
    expect(networkModel(inputs, modelDeps(store)).health.map(tile => tile.word)).toEqual(Array(4).fill("Can't check"));
  });

  test('says it can’t check even when the integration has its devices to count, and counts them again when one area answers', () => {
    const {store} = envOf(fullHouse);
    const states = ['internet', 'dns', 'pihole', 'unifi'].map(scope => ({
      id: `sensor.home_health_${scope}`,
      state: 'unknown',
    }));
    const unknown = {
      ...fullHouse,
      states: {...fullHouse.states, ...Object.fromEntries(states.map(({id, state}) => [id, entity(id, state)]))},
    } as FakeHass;
    const {inputs} = inputsOf(unknown);
    expect(networkBar(inputs, modelDeps(store)).sub).toBe("Can't check the network right now");
    const {inputs: answered} = inputsOf({
      ...unknown,
      states: {...unknown.states, 'sensor.home_health_dns': entity('sensor.home_health_dns', '0')},
    });
    expect(networkBar(answered, modelDeps(store)).sub).toBe('Online · 9 devices · 12 ms');
  });

  test('says Network alone when nothing is known', () => {
    const {inputs, store} = inputsOf(houseOf([]));
    const bar = networkBar(inputs, modelDeps(store));
    expect(bar.heading).toBe('Network');
    expect(bar).not.toHaveProperty('sub');
  });
});

describe('the keys', () => {
  test('a key names its network or access point and back', () => {
    expect(wifiKey('sensor.home_clients')).toBe('network:wifi:sensor.home_clients');
    expect(wifiOfKey(wifiKey('sensor.home_clients'))).toBe('sensor.home_clients');
    expect(healthKey('pihole')).toBe('network:health:pihole');
    expect(healthOfKey(healthKey('pihole'))).toBe('pihole');
    expect(apKey('abc123')).toBe('network:ap:abc123');
    expect(apOfKey(apKey('abc123'))).toBe('abc123');
    expect(deviceKey('abc123')).toBe('network:device:abc123');
    expect(deviceOfKey(deviceKey('abc123'))).toBe('abc123');
  });
});

describe('the layout', () => {
  test('the four health tiles first, then each Wi-Fi network, then each access point, each small, then the gateway and the switch, each wide', () => {
    const {inputs} = inputsOf(fullHouse);
    expect(networkLayout(inputs)).toEqual([
      {key: 'network:health:internet', size: 's'},
      {key: 'network:health:dns', size: 's'},
      {key: 'network:health:unifi', size: 's'},
      {key: 'network:health:pihole', size: 's'},
      {key: 'network:internet', size: 'l'},
      {key: 'network:dns', size: 'w'},
      {key: 'network:wifi:sensor.wlan_family_clients', size: 's'},
      {key: 'network:wifi:sensor.wlan_guests_clients', size: 's'},
      {key: 'network:wifi:sensor.wlan_things_clients', size: 's'},
      {key: 'network:ap:u_ap3', size: 's'},
      {key: 'network:ap:u_ap1', size: 's'},
      {key: 'network:ap:u_ap2', size: 's'},
      {key: 'network:device:u_gw', size: 'w'},
      {key: 'network:device:u_sw', size: 'w'},
      {key: 'network:devices', size: 'w'},
      {key: 'network:map', size: 'row'},
    ]);
  });

  test('the map is left out of a house with no gateway', () => {
    const {inputs} = inputsOf(houseOf(accessPoint('connected', '2')));
    expect(networkLayout(inputs)).toEqual([{key: 'network:ap:ap', size: 's'}]);
  });

  test('a house with a tracker or a watched device has the Devices card, and one with neither has none', () => {
    const keys = (house: FakeHass, config?: object) =>
      networkLayout(inputsOf(house, config).inputs).map(item => item.key);
    expect(keys(houseOf([BARE_TRACKER]))).toEqual([DEVICES_KEY]);
    expect(keys(houseOf([...accessPoint('connected'), WLAN]))).not.toContain(DEVICES_KEY);
    expect(keys(houseOf([...accessPoint('connected'), WLAN]), {network: {watch: ['sensor.spare_state']}})).toContain(
      DEVICES_KEY,
    );
  });

  test('a house with no integration and no bridge has no item', () => {
    expect(networkLayout(inputsOf(houseOf([])).inputs)).toEqual([]);
  });

  test('a house with the bridge alone has the tiles of the areas its rules have, and an absent scope has none', () => {
    const house = houseOf(
      [],
      [entity(HEALTH_IDS.home_health_internet, '0'), entity(HEALTH_IDS.home_health_pihole, '0')],
    );
    expect(networkLayout(inputsOf(house).inputs)).toEqual([
      {key: 'network:health:internet', size: 's'},
      {key: 'network:health:pihole', size: 's'},
      {key: 'network:internet', size: 'l'},
    ]);
  });

  test('a house with the integration and no bridge has no health tile', () => {
    expect(networkLayout(inputsOf(houseOf(accessPoint('connected'))).inputs)).toEqual([
      {key: 'network:ap:ap', size: 's'},
    ]);
  });

  test.each(CLASSES)('the descriptor gives the same page on a %s', cls => {
    const {env, inputs} = inputsOf(fullHouse);
    expect(dashboardDefaults(networkFeature, env, cls)).toEqual(networkLayout(inputs));
  });
});

describe('the kinds', () => {
  test('each key the test house has is known by the kind that lists it, and is named', () => {
    const {env} = inputsOf(fullHouse);
    expect(networkFeature.items).toBe(networkKinds);
    const all = networkKinds.flatMap(kind => kind.keys(env, 'tablet'));
    expect(all).toHaveLength(16);
    for (const kind of networkKinds)
      for (const key of kind.keys(env, 'tablet')) {
        expect(key.startsWith(kind.prefix), key).toBe(true);
        expect(kind.known(key, env, 'tablet'), key).toBe(true);
        expect(kind.name(key, env), key).not.toBe(key);
      }
    expect(healthKind.name('network:health:unifi', env)).toBe('Health: Network');
    expect(wifiKind.name(wifiKey('sensor.wlan_family_clients'), env)).toBe('Wi-Fi: Family');
    expect(apKind.name(apKey('u_ap1'), env)).toBe('Hall AP');
    expect(devicesKind.name(DEVICES_KEY, env)).toBe('Devices on the network');
    expect(deviceKind.keys(env, 'tablet')).toEqual(['network:device:u_gw', 'network:device:u_sw']);
    expect(deviceKind.name(deviceKey('u_sw'), env)).toBe('Switch');
  });

  test('the library lists the health tiles and the Wi-Fi networks under Sensors and the access points and the equipment under Devices, the tiles small and the equipment wide by default', () => {
    expect([healthKind.group, wifiKind.group, apKind.group, deviceKind.group]).toEqual([
      'sensors',
      'sensors',
      'devices',
      'devices',
    ]);
    for (const kind of [healthKind, wifiKind, apKind]) expect([kind.default, kind.sizes]).toEqual(['s', ['s', 'w']]);
    expect([deviceKind.default, deviceKind.sizes]).toEqual(['w', ['w']]);
  });

  test('the map is a card, the full width and no other size, known while the house has a gateway', () => {
    const {env} = inputsOf(fullHouse);
    expect([mapKind.group, mapKind.default, mapKind.sizes]).toEqual(['cards', 'row', ['row']]);
    expect(mapKind.keys(env, 'tablet')).toEqual([MAP_KEY]);
    expect(mapKind.known(MAP_KEY, env, 'tablet')).toBe(true);
    expect(mapKind.name(MAP_KEY, env)).toBe('Network map');
    // an access point and nothing above it: no gateway, no map
    const {env: spare} = inputsOf(houseOf(accessPoint('connected', '2')));
    expect(mapKind.keys(spare, 'tablet')).toEqual([]);
    expect(mapKind.known(MAP_KEY, spare, 'tablet')).toBe(false);
    expect(inputsOf(houseOf([])).inputs.unifi).toBeNull();
    expect(mapKind.known(MAP_KEY, inputsOf(houseOf([])).env, 'tablet')).toBe(false);
  });

  test('the Internet card is listed under Cards, large by default, known where the house has any sign of the internet and not for another key', () => {
    const {env} = inputsOf(fullHouse);
    expect([internetKind.group, internetKind.default, internetKind.sizes]).toEqual(['cards', 'l', ['w', 'l', 'row']]);
    expect(internetKind.keys(env, 'tablet')).toEqual(['network:internet']);
    expect(internetKind.known('network:internet', env, 'tablet')).toBe(true);
    expect(internetKind.known('network:internet:other', env, 'tablet')).toBe(false);
    expect(internetKind.name('network:internet', env)).toBe('Internet');
    const bare = inputsOf(houseOf([BARE_TRACKER])).env;
    expect(internetKind.keys(bare, 'tablet')).toEqual([]);
    expect(internetKind.known('network:internet', bare, 'tablet')).toBe(false);
  });

  test('the DNS card is listed under Cards, a wide one by default and a full row at most, known while the bridge has a DNS sensor and not for another key', () => {
    const {env} = inputsOf(fullHouse);
    expect([dnsKind.group, dnsKind.default, dnsKind.sizes]).toEqual(['cards', 'w', ['w', 'row']]);
    expect(dnsKind.keys(env, 'tablet')).toEqual([DNS_KEY]);
    expect(dnsKind.known(DNS_KEY, env, 'tablet')).toBe(true);
    expect(dnsKind.known('network:dns:other', env, 'tablet')).toBe(false);
    expect(dnsKind.name(DNS_KEY, env)).toBe('DNS');
    for (const bare of [inputsOf(houseOf([BARE_TRACKER])).env, inputsOf(fakeHassWithout(fullHouse, DNS_SENSORS)).env]) {
      expect(dnsKind.keys(bare, 'tablet')).toEqual([]);
      expect(dnsKind.known(DNS_KEY, bare, 'tablet')).toBe(false);
    }
    const one = inputsOf(fakeHassWithout(fullHouse, [HEALTH_IDS.network_dns_response])).env;
    expect(dnsKind.known(DNS_KEY, one, 'tablet')).toBe(true);
  });

  test('the Devices card is listed under Cards, a wide one by default and a full row at most', () => {
    expect(devicesKind.group).toBe('cards');
    expect([devicesKind.default, devicesKind.sizes]).toEqual(['w', ['w', 'row']]);
  });

  test('the Devices card is known where the house has one, and not for another key', () => {
    const {env} = inputsOf(fullHouse);
    expect(devicesKind.known(DEVICES_KEY, env, 'tablet')).toBe(true);
    expect(devicesKind.known('network:devices:other', env, 'tablet')).toBe(false);
    const bare = inputsOf(houseOf([])).env;
    expect(devicesKind.known(DEVICES_KEY, bare, 'tablet')).toBe(false);
    expect(devicesKind.keys(bare, 'tablet')).toEqual([]);
  });

  test('a key the house does not have is unknown, and a gateway is no access point', () => {
    const {env} = inputsOf(fullHouse);
    expect(wifiKind.known(wifiKey('sensor.gone'), env, 'tablet')).toBe(false);
    expect(healthKind.known('network:health:synology', env, 'tablet')).toBe(false);
    expect(healthKind.name('network:health:synology', env)).toBe('network:health:synology');
    expect(apKind.known(apKey('u_ap9'), env, 'tablet')).toBe(false);
    expect(apKind.known(apKey('u_gw'), env, 'tablet')).toBe(false);
    expect(wifiKind.name(wifiKey('sensor.gone'), env)).toBe('network:wifi:sensor.gone');
    expect(apKind.name(apKey('u_ap9'), env)).toBe('network:ap:u_ap9');
  });

  test('an equipment item is hidden when its device is gone, and an access point is no equipment', () => {
    const {env} = inputsOf(fullHouse);
    expect(deviceKind.known(deviceKey('u_gw'), env, 'tablet')).toBe(true);
    expect(deviceKind.known(deviceKey('u_gone'), env, 'tablet')).toBe(false);
    expect(deviceKind.known(deviceKey('u_ap1'), env, 'tablet')).toBe(false);
    expect(deviceKind.name(deviceKey('u_gone'), env)).toBe('network:device:u_gone');
    const bare = inputsOf(houseOf(gateway('connected')));
    expect(deviceKind.known(deviceKey('gw'), bare.env, 'tablet')).toBe(true);
    const away = inputsOf(houseOf([...accessPoint('connected')]));
    expect(deviceKind.known(deviceKey('gw'), away.env, 'tablet')).toBe(false);
  });

  test('a health tile is known while its scope sensor exists, and not for an area the house’s rules lack', () => {
    const house = houseOf([], [entity(HEALTH_IDS.home_health_dns, '2')]);
    const {env} = inputsOf(house);
    expect(healthKind.keys(env, 'tablet')).toEqual(['network:health:dns']);
    expect(healthKind.known('network:health:dns', env, 'tablet')).toBe(true);
    expect(healthKind.known('network:health:internet', env, 'tablet')).toBe(false);
    expect(healthKind.name('network:health:dns', env)).toBe('Health: DNS');
  });

  test('a house with no integration has no key', () => {
    const {env} = inputsOf(houseOf([]));
    expect(networkKinds.flatMap(kind => kind.keys(env, 'tablet'))).toEqual([]);
    expect(deviceKind.known(deviceKey('u_gw'), env, 'tablet')).toBe(false);
  });

  test('each kind draws one element, told which part it is, which network or access point, and whether the page is on screen', () => {
    const {env} = inputsOf(fullHouse);
    const ctx = {compact: false, active: true, empty: () => false, setEmpty: () => {}};
    const wifi = wifiKind.template(wifiKey('sensor.wlan_family_clients'), 's', env, ctx);
    const ap = apKind.template(apKey('u_ap1'), 'w', env, ctx);
    expect(healthKind.template('network:health:dns', 's', env, ctx).values).toEqual([
      'network:health:dns',
      's',
      'health',
      'dns',
      true,
    ]);
    expect(wifi.strings.join('')).toContain('<hp-network-item');
    expect(wifi.values).toEqual([
      'network:wifi:sensor.wlan_family_clients',
      's',
      'wifi',
      'sensor.wlan_family_clients',
      true,
    ]);
    expect(ap.values).toEqual(['network:ap:u_ap1', 'w', 'ap', 'u_ap1', true]);
    const device = deviceKind.template(deviceKey('u_gw'), 'w', env, ctx);
    expect(device.strings.join('')).toContain('<hp-equipment-card');
    expect(device.values).toEqual(['network:device:u_gw', 'w', 'u_gw', true]);
    const dns = dnsKind.template(DNS_KEY, 'w', env, ctx);
    expect(dns.strings.join('')).toContain('<hp-dns-card');
    expect(dns.values).toEqual([DNS_KEY, 'w', true]);
    const map = mapKind.template(MAP_KEY, 'row', env, ctx);
    expect(map.strings.join('')).toContain('<hp-network-map');
    expect(map.values).toEqual([MAP_KEY, 'row', true]);
  });
});

describe('the descriptor', () => {
  test('is the thirteenth subject: a teal Wi-Fi button under More on a phone, with the bar and the page of a dashboard and the switch sheet and the Internet detail over the screen', () => {
    expect(networkFeature).toMatchObject({
      key: 'network',
      title: 'network.title',
      icon: 'wifi',
      color: 'var(--m-teal)',
      phoneBar: false,
    });
    expect(networkFeature.overSheets).toEqual([
      SWITCH_SHEET,
      AP_SHEET,
      TILE_SHEET,
      INTERNET_SHEET,
      CONNECTIONS_SHEET,
      THREAD_SHEET,
      THREAD_DEVICE_SHEET,
    ]);
    expect([SWITCH_SHEET, AP_SHEET, TILE_SHEET, INTERNET_SHEET, CONNECTIONS_SHEET]).toEqual([
      'network.switch',
      'network.ap',
      'network.tile',
      'network.internet',
      'network.connections',
    ]);
    expect(networkFeature.detailSheet).toBeUndefined();
  });

  test('draws its sheets with what the sheet host has open, and each of them only while it is open', () => {
    const {env} = inputsOf(fullHouse);
    const hosted = (open: Record<string, string>) =>
      ({
        ...env,
        sheetOpen: (sheet: string) => sheet in open,
        sheetDetail: (sheet: string) => ({key: open[sheet]}),
      }) as unknown as FeatureEnv;
    // the switch sheet is always there, told which device (or none); the access point's sheet and the history are there only while open
    const values = (open: Record<string, string>) => {
      const [sw, ap, tile, internet] = networkFeature.dashboard!.sheets!(hosted(open)).values;
      const inner = (value: unknown) => (value as {values?: unknown[]}).values?.[0];
      return [
        sw,
        ap === undefined || typeof ap === 'symbol' ? null : inner(ap),
        tile === undefined || typeof tile === 'symbol' ? null : inner(tile),
        internet,
      ];
    };
    expect(values({[SWITCH_SHEET]: 'u_sw'})).toEqual(['u_sw', null, null, false]);
    expect(values({})).toEqual([undefined, null, null, false]);
    expect(values({[AP_SHEET]: 'u_ap1'})).toEqual([undefined, 'u_ap1', null, false]);
    expect(values({[TILE_SHEET]: 'sensor.wlan_family_clients'})).toEqual([
      undefined,
      null,
      'sensor.wlan_family_clients',
      false,
    ]);
    // the Internet detail is open only when asked for
    expect(values({[INTERNET_SHEET]: ''})).toEqual([undefined, null, null, true]);
    // a request with no key draws nothing of its own
    expect(values({[AP_SHEET]: ''})).toEqual([undefined, null, null, false]);
    // the pane is the same sheets
    expect(networkFeature.pane(hosted({[SWITCH_SHEET]: 'u_sw'})).values?.[0]).toBe('u_sw');
  });

  test('reads the key a sheet request names, and nothing from any other detail', () => {
    for (const read of [switchKeyOf, apKeyOf, tileKeyOf]) {
      expect(read({key: 'u_sw'})).toBe('u_sw');
      for (const detail of [undefined, null, {}, {key: 3}, {key: ''}, 'u_sw']) expect(read(detail)).toBeUndefined();
    }
  });

  test('is shown for a house that has the integration, and not for one that has not; until Home Assistant answers it is shown', () => {
    expect(networkFeature.available?.(inputsOf(fullHouse).env)).toBe(true);
    expect(networkFeature.available?.(inputsOf(houseOf([])).env)).toBe(false);
    const {env} = inputsOf(fullHouse);
    expect(networkFeature.available?.({...env, store: {...env.store, hass: undefined}} as unknown as FeatureEnv)).toBe(
      true,
    );
  });

  test('is shown for a house that has the bridge and no UniFi', () => {
    const house = houseOf([], [entity(HEALTH_IDS.home_health_internet, '0')]);
    expect(networkFeature.available?.(inputsOf(house).env)).toBe(true);
  });

  test('says what the welcome sheet found: a network and its access points', () => {
    const {env} = inputsOf(fullHouse);
    expect(networkFeature.found?.(env)).toBe('A network with 3 access points');
    expect(networkFeature.found?.(inputsOf(inFrench).env)).toBe('Un réseau avec 3 points d’accès');
    expect(networkFeature.found?.(inputsOf(houseOf(accessPoint('connected'))).env)).toBe(
      'A network with 1 access point',
    );
    expect(networkFeature.found?.(inputsOf(houseOf([BARE_TRACKER])).env)).toBe('A network');
    expect(networkFeature.found?.(inputsOf(houseOf([])).env)).toBeNull();
  });

  test('has the bar’s line without the devices for its More word, and nothing before Home Assistant has answered', () => {
    expect(networkFeature.summary?.(inputsOf(fullHouse).env)).toBe('Online · 12 ms');
    const {env} = inputsOf(fullHouse);
    const silent = {...env, store: {...env.store, hass: undefined}} as unknown as FeatureEnv;
    expect(networkFeature.summary?.(silent)).toBeNull();
  });

  test('the shell has the descriptor’s ids and bar, and before Home Assistant answers the page has a bar with no sub-line and no item', () => {
    const {env} = inputsOf(fullHouse);
    expect(networkFeature.dashboard?.ids?.(env.store)).toContain('sensor.hall_ap_state');
    expect(networkFeature.dashboard?.header(env).sub).toBe('Online · 9 devices · 12 ms');
    const silent = {
      ...env,
      store: {...env.store, hass: undefined, t: env.store.t, fmt: env.store.fmt},
    } as unknown as FeatureEnv;
    expect(networkFeature.dashboard?.header(silent)).toMatchObject({heading: 'Network', chips: []});
    expect(networkFeature.dashboard?.defaultLayout('tablet', silent)).toEqual([]);
  });
});

describe('the Devices card', () => {
  const WATCH = {network: {watch: ['device_tracker.desktop', 'device_tracker.printer', 'device_tracker.gone']}};

  test('the ids are the trackers, the wired link speeds and the watched ids, and nothing else', () => {
    const {store} = envOf(fullHouse, WATCH);
    const ids = deviceIds(store);
    expect(ids.filter(id => id.startsWith('device_tracker.'))).toHaveLength(13);
    expect(ids).toContain('sensor.desktop_link_speed');
    // the watched id the house does not have is still listened to, so the row appears when it does
    expect(ids).toContain('device_tracker.gone');
    // and the bridge's three counts: the devices with a weak signal, the people on the VPN and the DHCP pools
    expect(ids.filter(id => !id.startsWith('device_tracker.'))).toEqual([
      'sensor.desktop_link_speed',
      'sensor.network_weak_signal',
      'sensor.network_vpn_users',
      'sensor.network_dhcp',
    ]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(deviceIds({hass: undefined, config: store.config})).toEqual([]);
  });

  test('a house watching a binary sensor listens to it, once', () => {
    const house = houseOf([BARE_TRACKER], [entity('binary_sensor.gateway_link', 'on')]);
    const {store} = envOf(house, {network: {watch: ['binary_sensor.gateway_link', 'device_tracker.lone']}});
    expect(deviceIds(store)).toEqual([
      'device_tracker.lone',
      'binary_sensor.gateway_link',
      'sensor.network_weak_signal',
      'sensor.network_vpn_users',
      'sensor.network_dhcp',
    ]);
  });

  test('says how many are connected, then each watched device with its state and link speed', () => {
    const {inputs, store} = inputsOf(fullHouse, WATCH);
    expect(networkModel(inputs, modelDeps(store)).devices).toEqual({
      title: 'Devices',
      figure: '9',
      unit: 'connected',
      // the full house's bridge: four devices with a weak signal, no one on the VPN, and pools with room
      counts: [
        {id: 'weak', text: '4 with a weak signal'},
        {id: 'vpn', text: 'No one on the VPN'},
      ],
      dhcp: [],
      rows: [
        {id: 'device_tracker.desktop', name: 'Desktop', state: 'online', word: 'Online', tone: 'ok', speed: '1 Gb/s'},
        {id: 'device_tracker.printer', name: 'Printer', state: 'online', word: 'Online', tone: 'ok', speed: undefined},
      ],
    });
  });

  test('a watched tracker that is away reads offline, in the warning tone, with no speed', () => {
    const away = {
      ...fullHouse,
      states: {...fullHouse.states, 'device_tracker.desktop': entity('device_tracker.desktop', 'not_home')},
    } as FakeHass;
    const {inputs, store} = inputsOf(away, WATCH);
    const view = networkModel(inputs, modelDeps(store)).devices;
    expect(view?.figure).toBe('8');
    expect(view?.rows[0]).toMatchObject({state: 'offline', word: 'Offline', tone: 'bad', speed: undefined});
  });

  test('a house with no watched device has the count and no row; one that counts nothing has the rows alone', () => {
    const none = inputsOf(fullHouse);
    expect(networkModel(none.inputs, modelDeps(none.store)).devices).toMatchObject({
      figure: '9',
      unit: 'connected',
      rows: [],
    });
    const house = houseOf([...accessPoint('connected'), WLAN], [entity('binary_sensor.gateway_link', 'off')]);
    const only = inputsOf(house, {network: {watch: 'binary_sensor.gateway_link'}});
    expect(networkModel(only.inputs, modelDeps(only.store)).devices).toEqual({
      title: 'Devices',
      figure: undefined,
      unit: undefined,
      counts: [],
      dhcp: [],
      rows: [
        {
          id: 'binary_sensor.gateway_link',
          name: 'binary_sensor.gateway_link',
          state: 'offline',
          word: 'Offline',
          tone: 'bad',
          speed: undefined,
        },
      ],
    });
  });

  test('the link speed is in megabits below a gigabit and in gigabits from there', () => {
    const wired = (mbps: number) => {
      const house = houseOf(
        [
          ['device_tracker.nas_like', 'home', {friendly_name: 'Box'}, unifi(null, null)],
          ['sensor.box_speed', String(mbps), {}, unifi('box', 'wired_client_link_speed'), {id: 'box', name: 'Box'}],
        ],
        [],
      );
      const {inputs, store} = inputsOf(house, {network: {watch: 'device_tracker.nas_like'}});
      return networkModel(inputs, modelDeps(store)).devices?.rows[0].speed;
    };
    expect([wired(100), wired(940), wired(1000), wired(2500), wired(10000)]).toEqual([
      '100 Mb/s',
      '940 Mb/s',
      '1 Gb/s',
      '2.5 Gb/s',
      '10 Gb/s',
    ]);
  });

  test('in French', () => {
    const {inputs, store} = inputsOf(inFrench, WATCH);
    expect(networkModel(inputs, modelDeps(store)).devices).toMatchObject({
      title: 'Appareils',
      figure: '9',
      unit: 'connectés',
      rows: [{word: 'En ligne', speed: '1\u00a0Gb/s'}, {word: 'En ligne'}],
    });
  });

  test('an unknown id is a config problem the store holds, and a known one is not', () => {
    const {store} = envOf(fullHouse, WATCH);
    expect(store.configProblems.map(({path, key}) => [path, key])).toEqual([
      ['network.watch[2]', 'config.networkWatchMissing'],
    ]);
  });
});

describe('the Internet card (Network 11)', () => {
  const MINUTE = 60e3;
  /** The test house with these states changed, each as a sensor with its own `last_changed` when one is given. */
  const edited = (patch: Record<string, string | [string, number]>, locale = 'en', base: FakeHass = fullHouse) => {
    const states = Object.fromEntries(
      Object.entries(patch).map(([id, value]) => {
        const [state, ago] = Array.isArray(value) ? value : [value, null];
        const old = base.states[id];
        const next = {
          ...entity(id, state, old?.attributes ?? {}),
          ...(ago === null ? {} : {last_changed: new Date(NOW - ago).toISOString()}),
        };
        return [id, next];
      }),
    );
    return {...base, locale: {language: locale}, states: {...base.states, ...states}} as FakeHass;
  };
  const cardOf = (hass: FakeHass) => {
    const {inputs, store} = inputsOf(hass);
    const deps = modelDeps(store);
    return {
      view: networkModel(inputs, deps).internet,
      line: networkModel(inputs, deps).line,
      brief: networkBrief(inputs, deps),
      bar: networkBar(inputs, deps).sub,
    };
  };
  const WEB = [HEALTH_IDS.network_web_v4, HEALTH_IDS.network_web_v6];
  const NO_WEB = Object.fromEntries(WEB.map(id => [id, ['0', 4 * MINUTE] as [string, number]]));

  test('the healthy test house is online: the line in use, the response time, the speed now, the last speed test against the plan and the drops', () => {
    const {view, line, brief} = cardOf(fullHouse);
    expect(view).toEqual({
      title: 'Internet',
      state: 'online',
      headline: 'Online',
      tone: 'ok',
      response: {figure: '12', unit: 'ms', label: 'Response time'},
      rows: [
        {id: 'line', label: 'Line in use', value: 'Main line'},
        {id: 'download', label: 'Download', value: '38\u00a0Mb/s'},
        {id: 'upload', label: 'Upload', value: '4\u00a0Mb/s'},
        {id: 'speedTest', label: 'Last speed test', value: '612 of 1,000 Mb/s · 2 h ago'},
        {id: 'drops', label: 'Drops', value: '3 this month'},
      ],
      aria: 'Internet: Online',
    });
    expect(line).toBe('Online · 9 devices · 12 ms');
    expect(brief).toBe('Online · 12 ms');
  });

  test('says the same in French, the units and the figures through the formatters', () => {
    const {view, line, brief} = cardOf(edited({}, 'fr'));
    expect(view).toMatchObject({
      headline: 'En ligne',
      response: {figure: '12', unit: 'ms', label: 'Temps de réponse'},
      aria: 'Internet : En ligne',
    });
    expect(view?.rows).toEqual([
      {id: 'line', label: 'Ligne utilisée', value: 'Ligne principale'},
      {id: 'download', label: 'Téléchargement', value: '38\u00a0Mb/s'},
      {id: 'upload', label: 'Téléversement', value: '4\u00a0Mb/s'},
      {id: 'speedTest', label: 'Dernier test de vitesse', value: '612 sur 1 000 Mb/s · il y a 2 h'},
      {id: 'drops', label: 'Coupures', value: '3 ce mois-ci'},
    ]);
    expect(line).toBe('En ligne · 9 appareils · 12 ms');
    expect(brief).toBe('En ligne · 12 ms');
  });

  test('both web checks false is down, for as long as the checks have read so: the bar and the card say it, the More word too', () => {
    const {view, bar, brief} = cardOf(edited(NO_WEB));
    expect(view).toMatchObject({
      state: 'down',
      headline: 'Down for 4 min',
      tone: 'bad',
      aria: 'Internet: Down for 4 min',
    });
    expect(bar).toBe('Internet down for 4 min');
    expect(brief).toBe('Internet down for 4 min');
    const french = cardOf(edited(NO_WEB, 'fr'));
    expect(french.view?.headline).toBe('En panne depuis 4 min');
    expect(french.bar).toBe('Internet en panne depuis 4 min');
  });

  test('a down internet with no time to count from says only that it is down', () => {
    const noTime = edited(Object.fromEntries(WEB.map(id => [id, '0'])));
    const states = {...noTime.states};
    for (const id of WEB) states[id] = {...states[id], last_changed: 'never'};
    const {view, bar} = cardOf({...noTime, states});
    expect(view?.headline).toBe('Down');
    expect(bar).toBe('Internet down');
  });

  test('the primary line down with the backup up is the backup line, in the bar, on the card and under More', () => {
    const lines = {
      result: [
        {metric: {wan_networkgroup: 'WAN'}, value: [1, '0']},
        {metric: {wan_networkgroup: 'WAN2'}, value: [1, '1']},
      ],
    };
    const house = edited({[HEALTH_IDS.network_lines]: '1'});
    const states = {...house.states, [HEALTH_IDS.network_lines]: entity(HEALTH_IDS.network_lines, '1', lines)};
    const {view, bar, brief} = cardOf({...house, states});
    expect(view).toMatchObject({state: 'backup', headline: 'On the backup line', tone: 'warn'});
    expect(view?.rows[0]).toEqual({id: 'line', label: 'Line in use', value: 'Backup line'});
    expect(bar).toBe('On the backup line');
    expect(brief).toBe('On the backup line');
  });

  test('a warning on the Internet scope is slow, and the bar keeps the devices and the response time', () => {
    const {view, bar} = cardOf(edited({[HEALTH_IDS.home_health_internet]: '2'}));
    expect(view).toMatchObject({state: 'degraded', headline: 'Slow', tone: 'warn'});
    expect(bar).toBe('Slow · 9 devices · 12 ms');
  });

  test('an Internet scope that is unknown can’t be checked, and says so in the bar and under More', () => {
    const {view, bar, brief} = cardOf(edited({[HEALTH_IDS.home_health_internet]: '3'}));
    expect(view).toMatchObject({state: 'unknown', headline: "Can't check right now", tone: 'warn'});
    expect(bar).toBe("Can't check the internet right now");
    expect(brief).toBe("Can't check the internet right now");
    expect(cardOf(edited({[HEALTH_IDS.home_health_internet]: '3'}, 'fr')).bar).toBe(
      'Impossible de vérifier Internet pour le moment',
    );
  });

  test('every line of the card is absent when its sensor is: no speed, no test, no drops, no line', () => {
    const house = fakeHassWithout(fullHouse, [
      HEALTH_IDS.network_download,
      HEALTH_IDS.network_upload,
      HEALTH_IDS.network_speedtest_at,
      HEALTH_IDS.network_drops_month,
      HEALTH_IDS.network_lines,
      HEALTH_IDS.network_lines_priority,
    ]);
    const {view} = cardOf(house);
    expect(view?.rows).toEqual([]);
    expect(view).toMatchObject({headline: 'Online', response: {figure: '12'}});
  });

  test('a speed test with no plan reads its download alone, and an unavailable sensor reads as absent', () => {
    const house = fakeHassWithout(fullHouse, [HEALTH_IDS.network_plan_download, HEALTH_IDS.network_plan_upload]);
    expect(cardOf(house).view?.rows.find(row => row.id === 'speedTest')?.value).toBe('612 Mb/s · 2 h ago');
    const unavailable = edited({
      [HEALTH_IDS.network_drops_month]: 'unavailable',
      [HEALTH_IDS.network_download]: 'unknown',
    });
    expect(cardOf(unavailable).view?.rows.map(row => row.id)).toEqual(['line', 'upload', 'speedTest']);
  });

  test('no drop this month reads none, and a speed test from another day reads its date', () => {
    const old = edited({
      [HEALTH_IDS.network_drops_month]: '0',
      [HEALTH_IDS.network_speedtest_at]: new Date(NOW - 5 * 86400e3).toISOString(),
    });
    const rows = cardOf(old).view?.rows;
    expect(rows?.find(row => row.id === 'drops')?.value).toBe('None this month');
    expect(rows?.find(row => row.id === 'speedTest')?.value).toMatch(/^612 of 1,000 Mb\/s · \w+/);
    expect(rows?.find(row => row.id === 'speedTest')?.value).not.toContain('ago');
  });

  test('without the bridge the card has the latency it has and nothing else', () => {
    const house = fakeHassWithout(fullHouse, Object.values(HEALTH_IDS));
    const {view, line, brief} = cardOf(house);
    expect(view).toEqual({
      title: 'Internet',
      state: 'online',
      headline: 'Online',
      tone: 'ok',
      response: {figure: '11', unit: 'ms', label: 'Response time'},
      rows: [],
      aria: 'Internet: Online',
    });
    expect(line).toBe('Online · 9 devices · 11 ms');
    expect(brief).toBe('Online · 11 ms');
  });

  test('a house with no sign of the internet has no card and its bar says only the devices', () => {
    const {view, line, brief} = cardOf(houseOf([BARE_TRACKER]));
    expect(view).toBeNull();
    expect(line).toBe('1 device');
    expect(brief).toBe('1 device');
  });

  test('a bridge that has the other areas and not the internet has no card either', () => {
    const house = houseOf([], [entity(HEALTH_IDS.home_health_dns, '0')]);
    expect(cardOf(house).view).toBeNull();
  });

  test('the ids the card listens to are the internet’s sensors, the Internet scope, the issues and the line latency: no tracker and no port', () => {
    const {store} = envOf(fullHouse);
    const ids = internetIds(store);
    expect(ids).toEqual(
      expect.arrayContaining([
        HEALTH_IDS.home_health_internet,
        HEALTH_IDS.home_health_issues,
        HEALTH_IDS.network_rtt_cloudflare,
        HEALTH_IDS.network_drops_month,
        'sensor.gateway_wan_cloudflare',
      ]),
    );
    expect(ids).not.toContain(HEALTH_IDS.home_health_dns);
    expect(ids.some(id => id.startsWith('device_tracker.'))).toBe(false);
    expect(new Set(ids).size).toBe(ids.length);
    expect(internetIds({...store, hass: undefined} as unknown as typeof store)).toEqual([]);
  });

  test('a sensor of the internet that the config renames is read where the config puts it', () => {
    const house = edited({'sensor.my_drops': '7'});
    const {inputs, store} = inputsOf(house, {entities: {network_drops_month: 'sensor.my_drops'}});
    expect(networkModel(inputs, modelDeps(store)).internet?.rows.at(-1)).toEqual({
      id: 'drops',
      label: 'Drops',
      value: '7 this month',
    });
    expect(internetIds(store)).toContain('sensor.my_drops');
  });
});

describe('the DNS card (Network 12)', () => {
  const dnsOf = (hass: FakeHass) => {
    const {inputs, store} = inputsOf(hass);
    return networkModel(inputs, modelDeps(store)).dns;
  };
  const withDns = (blocked: string | null, response: string | null, language = 'en'): FakeHass => ({
    ...fakeHassWithout(fullHouse, DNS_SENSORS),
    locale: {language},
    states: {
      ...fakeHassWithout(fullHouse, DNS_SENSORS).states,
      ...(blocked === null ? {} : {[HEALTH_IDS.network_dns_blocked]: entity(HEALTH_IDS.network_dns_blocked, blocked)}),
      ...(response === null
        ? {}
        : {[HEALTH_IDS.network_dns_response]: entity(HEALTH_IDS.network_dns_response, response)}),
    },
  });
  test('the healthy test house blocks 18 percent and answers in 9 ms: one line each', () => {
    expect(dnsOf(fullHouse)).toEqual({
      title: 'DNS',
      rows: [
        {id: 'blocked', label: 'Lookups blocked, last 24 hours', value: '18%'},
        {id: 'response', label: 'Response time', value: '9 ms'},
      ],
      note: null,
    });
  });

  test('says the same in French, the percent and the unit after a no-break space', () => {
    expect(dnsOf(withDns('18', '9', 'fr'))).toEqual({
      title: 'DNS',
      rows: [
        {id: 'blocked', label: 'Recherches bloquées, dernières 24\u00a0heures', value: '18\u202f%'},
        {id: 'response', label: 'Temps de réponse', value: '9\u00a0ms'},
      ],
      note: null,
    });
  });

  test('a missing sensor takes its line with it', () => {
    expect(dnsOf(withDns('18', null))?.rows.map(row => row.id)).toEqual(['blocked']);
    expect(dnsOf(withDns(null, '9'))?.rows.map(row => row.id)).toEqual(['response']);
    expect(dnsOf(withDns(null, '9'))?.note).toBeNull();
  });

  test('a sensor that is no number takes its line with it too', () => {
    expect(dnsOf(withDns('unknown', '9'))?.rows.map(row => row.id)).toEqual(['response']);
    expect(dnsOf(withDns('18', 'unavailable'))?.rows.map(row => row.id)).toEqual(['blocked']);
    expect(dnsOf(withDns('NaN', '9'))?.rows.map(row => row.id)).toEqual(['response']);
  });

  test('no blocked lookup is a reading ("0%"), not a missing one', () => {
    expect(dnsOf(withDns('0', '9'))?.rows[0]).toMatchObject({id: 'blocked', value: '0%'});
  });

  test('figures are whole, through the formatters', () => {
    expect(dnsOf(withDns('18.6', '9.4'))?.rows.map(row => row.value)).toEqual(['19%', '9 ms']);
    expect(dnsOf(withDns('1234.5', '1234.5'))?.rows.at(-1)?.value).toBe('1,235 ms');
  });

  test('with sensors that all read nothing, the card says it can’t check, in both languages', () => {
    expect(dnsOf(withDns('unknown', 'unavailable'))).toEqual({title: 'DNS', rows: [], note: "Can't check right now"});
    expect(dnsOf(withDns('unknown', 'unavailable', 'fr'))?.note).toBe('Impossible de vérifier pour le moment');
  });

  test('with neither sensor there is no card, and a DNS scope alone is no card either', () => {
    expect(dnsOf(fakeHassWithout(fullHouse, DNS_SENSORS))).toBeNull();
    expect(dnsOf(houseOf([], [entity(HEALTH_IDS.home_health_dns, '0')]))).toBeNull();
    expect(dnsOf(houseOf([BARE_TRACKER]))).toBeNull();
  });

  test('the card is the page’s only draw of DNS: the Internet card and the bar do not change when it is gone', () => {
    const {inputs, store} = inputsOf(fullHouse);
    const bare = inputsOf(fakeHassWithout(fullHouse, DNS_SENSORS));
    const [a, b] = [networkModel(inputs, modelDeps(store)), networkModel(bare.inputs, modelDeps(bare.store))];
    expect(a.internet).toEqual(b.internet);
    expect(a.line).toBe(b.line);
  });

  test('the Thread ids are the Thread RSSI sensors the registries hold, and none without a hass', () => {
    const {store} = envOf(fullHouse);
    expect(threadIds(store)).toEqual(threadRssiIds(registriesOf(store.hass!)));
    expect(threadIds({hass: undefined})).toEqual([]);
  });

  test('the ids the card listens to are the two DNS sensors where the config puts them, and nothing else', () => {
    const {store} = envOf(fullHouse);
    expect(dnsIds(store)).toEqual(DNS_SENSORS);
    expect(networkIds(store)).toEqual(expect.arrayContaining(DNS_SENSORS));
    expect(internetIds(store)).not.toEqual(expect.arrayContaining(DNS_SENSORS));
    expect(dnsIds({...store, hass: undefined} as unknown as typeof store)).toEqual([]);
    const mine = envOf(fullHouse, {entities: {network_dns_blocked: 'sensor.my_blocked'}}).store;
    expect(dnsIds(mine)).toEqual([HEALTH_IDS.network_dns_response, 'sensor.my_blocked']);
  });

  test('a sensor that the config renames is read where the config puts it', () => {
    const house = {
      ...fullHouse,
      states: {...fullHouse.states, 'sensor.my_blocked': entity('sensor.my_blocked', '42')},
    } as FakeHass;
    const {inputs, store} = inputsOf(house, {entities: {network_dns_blocked: 'sensor.my_blocked'}});
    expect(networkModel(inputs, modelDeps(store)).dns?.rows[0]).toMatchObject({id: 'blocked', value: '42%'});
  });

  test('a DNS sensor alone gives a bridge and a DNS card, and no Internet card', () => {
    const house = houseOf([], [entity(HEALTH_IDS.network_dns_response, '9')]);
    const {inputs, store} = inputsOf(house);
    const model = networkModel(inputs, modelDeps(store));
    expect(model.dns?.rows).toEqual([{id: 'response', label: 'Response time', value: '9 ms'}]);
    expect(model.internet).toBeNull();
    expect(networkLayout(inputs)).toEqual([{key: DNS_KEY, size: 'w'}]);
  });
});

describe('Wi-Fi health from the bridge (Network 13)', () => {
  const row = (metric: Record<string, string>, value: string | number) => ({
    metric,
    value: [1_700_000_000, String(value)],
  });
  const airtime = (...rows: unknown[]) => entity(HEALTH_IDS.network_ap_airtime, '20', {result: rows});
  const modelOf = (hass: FakeHass, config: object = {}) => {
    const {inputs, store} = inputsOf(hass, config);
    return networkModel(inputs, modelDeps(store));
  };
  const spare = (state = 'connected', ...bridge: ReturnType<typeof entity>[]) =>
    houseOf([...accessPoint(state, '5'), WLAN], bridge);
  const apTile = (hass: FakeHass, config: object = {}) => modelOf(hass, config).wifi?.accessPoints[0];

  describe('the access point’s ring', () => {
    test('is the airtime over a hundred, and the line says it after the state', () => {
      const tile = apTile(spare('connected', airtime(row({name: 'Spare AP', mac: 'AA:BB:CC:00:00:09'}, '63.4'))));
      expect(tile).toMatchObject({sub: 'Online · 63% airtime', airtime: 0.634, tone: 'ok', value: '5'});
    });

    test('has no threshold: a nearly full airtime is the same ring, with no tone of its own', () => {
      expect(apTile(spare('connected', airtime(row({name: 'Spare AP'}, 99))))).toMatchObject({
        airtime: 0.99,
        tone: 'ok',
      });
    });

    test('is kept between 0 and 1 whatever the bridge says', () => {
      expect(apTile(spare('connected', airtime(row({name: 'Spare AP'}, 140))))?.airtime).toBe(1);
      expect(apTile(spare('connected', airtime(row({name: 'Spare AP'}, 0))))).toMatchObject({
        airtime: 0,
        sub: 'Online · 0% airtime',
      });
    });

    test('joins by MAC when both have one, whatever the access point is called', () => {
      const tile = apTile(spare('connected', airtime(row({name: 'Another name', mac: 'aa-bb-cc-00-00-09'}, 41))));
      expect(tile?.airtime).toBe(0.41);
    });

    test('joins by the controller’s name when the series carry no MAC, never by the name the household gave', () => {
      const bySeries = airtime(row({name: 'Spare AP'}, 41));
      expect(apTile(spare('connected', bySeries))?.airtime).toBe(0.41);
      // the household renamed the device in Home Assistant (name_by_user) and in the panel's names: the controller's name is still the join
      const renamed = houseOf(
        [['sensor.spare_state', 'connected', {}, unifi('ap', 'device_state'), {...AP, name_by_user: 'Study AP'}]],
        [bySeries],
      );
      const tile = apTile(renamed, {names: {ap: {en: 'The attic AP', fr: 'La borne du grenier'}}});
      expect([tile?.name, tile?.airtime]).toEqual(['The attic AP', 0.41]);
      const byHousehold = airtime(row({name: 'Study AP'}, 41));
      expect(
        apTile(
          houseOf(
            [['sensor.spare_state', 'connected', {}, unifi('ap', 'device_state'), {...AP, name_by_user: 'Study AP'}]],
            [byHousehold],
          ),
        )?.airtime,
      ).toBeNull();
    });

    test('is absent for an access point the bridge does not see, and for a house with no airtime sensor', () => {
      expect(apTile(spare('connected', airtime(row({name: 'Roof AP'}, 41))))).toMatchObject({
        sub: 'Online',
        airtime: null,
      });
      expect(apTile(spare('connected'))).toMatchObject({sub: 'Online', airtime: null});
    });

    test('is absent for an access point that is not online, whatever the last airtime was', () => {
      expect(apTile(spare('disconnected', airtime(row({name: 'Spare AP'}, 41))))).toMatchObject({
        sub: 'Offline',
        airtime: null,
        tone: 'bad',
      });
    });

    test('is absent when the bridge’s row is no number', () => {
      expect(apTile(spare('connected', airtime(row({name: 'Spare AP'}, 'NaN'))))).toMatchObject({
        sub: 'Online',
        airtime: null,
      });
    });

    test('is drawn for each of the full house’s three access points: 22, 35 and 12 percent', () => {
      const tiles = modelOf(fullHouse).wifi?.accessPoints;
      expect(tiles?.map(tile => [tile.name, tile.airtime])).toEqual([
        ['Garden AP', 0.12],
        ['Hall AP', 0.22],
        ['Upstairs AP', 0.35],
      ]);
    });

    test('says it in French, the percent through the catalog’s own', () => {
      const tiles = modelOf(inFrench).wifi?.accessPoints;
      expect(tiles?.map(tile => tile.sub)).toEqual([
        'En ligne · 12 % d’occupation',
        'En ligne · 22 % d’occupation',
        'En ligne · 35 % d’occupation',
      ]);
    });

    test('a Wi-Fi network has no ring', () => {
      expect(modelOf(fullHouse).wifi?.networks.map(tile => tile.airtime)).toEqual([null, null, null]);
    });
  });

  describe('the Devices card’s counts', () => {
    const counts = (hass: FakeHass) => modelOf(hass).devices?.counts.map(count => count.text);
    const withBridge = (weak: string | null, vpn: string | null, language = 'en'): FakeHass => ({
      ...fakeHassWithout(fullHouse, [HEALTH_IDS.network_weak_signal, HEALTH_IDS.network_vpn_users]),
      locale: {language},
      states: {
        ...fakeHassWithout(fullHouse, [HEALTH_IDS.network_weak_signal, HEALTH_IDS.network_vpn_users]).states,
        ...(weak === null ? {} : {[HEALTH_IDS.network_weak_signal]: entity(HEALTH_IDS.network_weak_signal, weak)}),
        ...(vpn === null ? {} : {[HEALTH_IDS.network_vpn_users]: entity(HEALTH_IDS.network_vpn_users, vpn)}),
      },
    });

    test('say how many devices have a weak signal and how many people are on the VPN', () => {
      expect(counts(withBridge('4', '1'))).toEqual(['4 with a weak signal', '1 on the VPN']);
      expect(counts(withBridge('2', '3'))).toEqual(['2 with a weak signal', '3 on the VPN']);
    });

    test('say it in the singular, and say none in words', () => {
      expect(counts(withBridge('1', '1'))).toEqual(['1 with a weak signal', '1 on the VPN']);
      expect(counts(withBridge('0', '0'))).toEqual(['None with a weak signal', 'No one on the VPN']);
    });

    test('say it in French', () => {
      expect(counts(withBridge('4', '2', 'fr'))).toEqual([
        '4 appareils avec un signal faible',
        '2 personnes sur le VPN',
      ]);
      expect(counts(withBridge('1', '1', 'fr'))).toEqual(['1 appareil avec un signal faible', '1 personne sur le VPN']);
      expect(counts(withBridge('0', '0', 'fr'))).toEqual([
        'Aucun appareil avec un signal faible',
        'Personne sur le VPN',
      ]);
    });

    test('lose a line with its sensor, or with a sensor that reads no number', () => {
      expect(counts(withBridge('4', null))).toEqual(['4 with a weak signal']);
      expect(counts(withBridge(null, '1'))).toEqual(['1 on the VPN']);
      expect(counts(withBridge('unknown', 'unavailable'))).toEqual([]);
    });

    test('are absent in a house with no bridge: the card has its count and watched devices alone', () => {
      const bare = fakeHassWithout(fullHouse, Object.values(HEALTH_IDS));
      expect(modelOf(bare).devices).toMatchObject({figure: '9', counts: [], dhcp: []});
    });

    test('a house with the bridge’s counts and no UniFi has the card with them alone', () => {
      const house = houseOf([], [entity(HEALTH_IDS.network_weak_signal, '3')]);
      const {inputs, store} = inputsOf(house);
      expect(networkModel(inputs, modelDeps(store)).devices).toEqual({
        title: 'Devices',
        figure: undefined,
        unit: undefined,
        counts: [{id: 'weak', text: '3 with a weak signal'}],
        dhcp: [],
        rows: [],
      });
      expect(networkLayout(inputs)).toEqual([{key: DEVICES_KEY, size: 'w'}]);
      expect(devicesKind.known(DEVICES_KEY, envOf(house).env)).toBe(true);
    });
  });

  describe('the DHCP pool that is filling up', () => {
    const pools = (...rows: [string, number][]): FakeHass => ({
      ...fullHouse,
      states: {
        ...fullHouse.states,
        [HEALTH_IDS.network_dhcp]: entity(HEALTH_IDS.network_dhcp, '85', {
          result: rows.map(([network, pct]) => row({network}, pct)),
        }),
      },
    });
    const lines = (hass: FakeHass) => modelOf(hass).devices?.dhcp.map(line => line.text);

    test('says which network is running out of addresses, at 85 percent', () => {
      expect(modelOf(pools(['Home', 46], ['Guests', 85])).devices?.dhcp).toEqual([
        {network: 'Guests', text: 'Guests is running out of addresses (85% used)'},
      ]);
    });

    test('has no line for the full house’s pools, which have room', () => {
      expect(modelOf(fullHouse).devices?.dhcp).toEqual([]);
    });

    test('begins at 80 percent', () => {
      expect(lines(pools(['Home', 80]))).toHaveLength(1);
      expect(lines(pools(['Home', 79.9]))).toEqual([]);
    });

    test('has a line for each pool that is full, the fullest first, the figures whole', () => {
      expect(lines(pools(['Home', 91.4], ['Guests', 99.6], ['Cameras', 12]))).toEqual([
        'Guests is running out of addresses (100% used)',
        'Home is running out of addresses (91% used)',
      ]);
    });

    test('says it in French', () => {
      const french = {...pools(['Invités', 85]), locale: {language: 'fr'}} as FakeHass;
      expect(lines(french)).toEqual(['Invités est presque à court d’adresses (85 % utilisées)']);
    });

    test('is a card of its own even with no other count: a pool at 90 percent and nothing else', () => {
      const house = houseOf([], [entity(HEALTH_IDS.network_dhcp, '90', {result: [row({network: 'Home'}, 90)]})]);
      const model = modelOf(house);
      expect(model.devices?.dhcp).toHaveLength(1);
      expect(model.devices?.counts).toEqual([]);
      const quiet = houseOf([], [entity(HEALTH_IDS.network_dhcp, '30', {result: [row({network: 'Home'}, 30)]})]);
      expect(modelOf(quiet).devices).toBeNull();
    });
  });

  test('the sensors a config renames are read where it puts them', () => {
    const house = {
      ...fullHouse,
      states: {
        ...fullHouse.states,
        'sensor.my_weak': entity('sensor.my_weak', '7'),
        'sensor.my_airtime': entity('sensor.my_airtime', '50', {result: [row({name: 'Hall AP'}, 50)]}),
      },
    } as FakeHass;
    const config = {entities: {network_weak_signal: 'sensor.my_weak', network_ap_airtime: 'sensor.my_airtime'}};
    const model = modelOf(house, config);
    expect(model.devices?.counts[0].text).toBe('7 with a weak signal');
    expect(model.wifi?.accessPoints.map(tile => tile.airtime)).toEqual([null, 0.5, null]);
    const {store} = envOf(house, config);
    expect(wifiIds(store)).toEqual(expect.arrayContaining(['sensor.my_airtime']));
    expect(deviceIds(store)).toEqual(expect.arrayContaining(['sensor.my_weak']));
    expect(wifiIds(store)).not.toContain(HEALTH_IDS.network_ap_airtime);
  });

  test('none of the new sensors is the Internet card’s: with only them there is no Internet card', () => {
    const house = houseOf([], [entity(HEALTH_IDS.network_weak_signal, '3'), airtime(row({name: 'Hall AP'}, 20))]);
    expect(modelOf(house).internet).toBeNull();
  });
});

/** A house without these states, as one where the integration or the package never created them. */
function fakeHassWithout(hass: FakeHass, ids: string[]): FakeHass {
  return {
    ...hass,
    states: Object.fromEntries(Object.entries(hass.states).filter(([id]) => !ids.includes(id))),
  };
}
