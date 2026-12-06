// The Network subject's pure modules (spec 27, Network 3): the ids, the inputs, the model, the bar and the layout, the kinds and the descriptor.
// The house is the test house's UniFi network (a gateway, a switch, two access points and a meshed one, three Wi-Fi networks, twelve clients of which nine are home) and literal houses for what it does not have.
import {describe, expect, test} from 'vitest';
import type {LayoutClass} from '../../../../src/core/layout.ts';
import {
  apKey,
  apOfKey,
  networkBar,
  networkLayout,
  wifiKey,
  wifiOfKey,
} from '../../../../src/features/network/dashboard.ts';
import {networkIds, wifiIds} from '../../../../src/features/network/ids.ts';
import {networkFeature} from '../../../../src/features/network/index.ts';
import {networkOf, readNetwork} from '../../../../src/features/network/inputs.ts';
import {apKind, networkKinds, wifiKind} from '../../../../src/features/network/kinds.ts';
import {networkBrief, networkModel} from '../../../../src/features/network/model.ts';
import {registriesOf} from '../../../../src/core/registry.ts';
import {dashboardDefaults} from '../../../../src/shell/page-layout.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';
import type {FakeHass} from '../../fake-hass.ts';
import {fullHouse, houseOf, storeOf, type Player} from '../media/support.ts';

const CLASSES: LayoutClass[] = ['phone', 'tablet', 'wide'];
const envOf = (hass: FakeHass, config: object = {}) => {
  const store = storeOf(hass, config);
  return {
    store,
    env: {store, features: [networkFeature], rooms: [], roomCards: true, room: null} as unknown as FeatureEnv,
  };
};
const inputsOf = (hass: FakeHass) => {
  const {store, env} = envOf(hass);
  return {inputs: networkOf(store)!, store, env};
};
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

describe('the ids', () => {
  test('the test house: every enabled entity of the integration for the bar, and a network’s count, an access point’s state and its devices for a tile', () => {
    const {store} = envOf(fullHouse);
    const all = networkIds(store);
    expect(all).toHaveLength(44);
    expect(all).toContain('device_tracker.tablet');
    const tiles = wifiIds(store);
    // a network's count, each piece of equipment's state (the access points' among them) and each access point's devices
    expect(tiles.sort()).toEqual([
      'sensor.garden_ap_clients',
      'sensor.garden_ap_state',
      'sensor.gateway_state',
      'sensor.hall_ap_clients',
      'sensor.hall_ap_state',
      'sensor.switch_state',
      'sensor.upstairs_ap_clients',
      'sensor.upstairs_ap_state',
      'sensor.wlan_family_clients',
      'sensor.wlan_guests_clients',
      'sensor.wlan_things_clients',
    ]);
  });

  test('a house with no integration reads nothing, and so does a store that has not been told', () => {
    expect(networkIds(envOf(houseOf([])).store)).toEqual([]);
    expect(wifiIds(envOf(houseOf([])).store)).toEqual([]);
    const silent = {hass: undefined};
    expect(networkIds(silent)).toEqual([]);
    expect(wifiIds(silent)).toEqual([]);
  });
});

describe('the inputs', () => {
  test('the house’s UniFi network, and no health bridge yet', () => {
    const {inputs} = inputsOf(fullHouse);
    expect(inputs.health).toBeNull();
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

  test('a house with no integration has none', () => {
    expect(inputsOf(houseOf([])).inputs).toEqual({unifi: null, health: null});
  });

  test('is read once for each hass and names, and again for the next', () => {
    const {store} = envOf(fullHouse);
    expect(networkOf(store)).toBe(networkOf(store));
    const next = {...fullHouse};
    store.setHass(next);
    expect(networkOf(store)).not.toBeNull();
    expect(networkOf({hass: undefined, names: store.names})).toBeNull();
  });

  test('is read again for other names over the same hass', () => {
    const {store} = envOf(fullHouse);
    const first = networkOf(store);
    expect(networkOf({hass: store.hass, names: {...store.names}})).not.toBe(first);
  });

  test('readNetwork reads the states, the registries and the names it is given', () => {
    const {store} = envOf(fullHouse);
    expect(readNetwork(fullHouse.states, registriesOf(fullHouse), store.names).unifi?.clients.total).toBe(12);
  });
});

describe('the model', () => {
  test('the line counts the devices that are home, the tiles come in the integration’s order of name', () => {
    const {inputs, store} = inputsOf(fullHouse);
    const view = networkModel(inputs, store);
    expect(view.line).toBe('9 devices');
    expect(view.wifi?.networks).toEqual([
      {
        id: 'sensor.wlan_family_clients',
        name: 'Family',
        sub: 'Wi-Fi network',
        value: '4',
        unit: '\u00a0devices',
        tone: 'ok',
      },
      {
        id: 'sensor.wlan_guests_clients',
        name: 'Guests',
        sub: 'Wi-Fi network',
        value: '1',
        unit: '\u00a0device',
        tone: 'ok',
      },
      {
        id: 'sensor.wlan_things_clients',
        name: 'Things',
        sub: 'Wi-Fi network',
        value: '3',
        unit: '\u00a0devices',
        tone: 'ok',
      },
    ]);
    expect(view.wifi?.accessPoints.map(ap => [ap.name, ap.sub, ap.value, ap.tone])).toEqual([
      ['Garden AP', 'Online', '1', 'ok'],
      ['Hall AP', 'Online', '4', 'ok'],
      ['Upstairs AP', 'Online', '3', 'ok'],
    ]);
    expect([view.internet, view.devices, view.equipment]).toEqual([null, null, null]);
  });

  test('in French', () => {
    const {inputs, store} = inputsOf(inFrench);
    const view = networkModel(inputs, store);
    expect(view.line).toBe('9 appareils');
    expect(view.wifi?.networks[1]).toMatchObject({sub: 'Réseau Wi-Fi', value: '1', unit: '\u00a0appareil'});
    expect(view.wifi?.accessPoints[0].sub).toBe('En ligne');
  });

  test('an access point that is not online says so, in the warning tone, with no count', () => {
    const house = houseOf([...accessPoint('disconnected', '5'), WLAN]);
    const {inputs, store} = inputsOf(house);
    expect(networkModel(inputs, store).wifi?.accessPoints).toEqual([
      {id: 'ap', name: 'Spare AP', sub: 'Offline', value: undefined, unit: undefined, tone: 'bad'},
    ]);
  });

  test.each([
    ['upgrading', 'Updating'],
    ['mystery', 'Unknown'],
  ])('an access point that reads %s says %s', (state, word) => {
    const {inputs, store} = inputsOf(houseOf(accessPoint(state)));
    expect(networkModel(inputs, store).wifi?.accessPoints[0]).toMatchObject({sub: word, tone: 'bad'});
  });

  test('an online access point whose devices the integration does not count, has no count', () => {
    const {inputs, store} = inputsOf(houseOf(accessPoint('connected')));
    expect(networkModel(inputs, store).wifi?.accessPoints[0]).toMatchObject({
      sub: 'Online',
      value: undefined,
      tone: 'ok',
    });
  });

  test('a house that tracks no client says nothing of its devices: "no devices known" is not "0 devices"', () => {
    const {inputs, store} = inputsOf(houseOf([...accessPoint('connected', '1'), WLAN]));
    expect(networkModel(inputs, store).line).toBe('');
    expect(networkBrief(inputs, store.t)).toBeNull();
  });

  test('a house whose clients are all away has 0 devices, and one device is one device', () => {
    const away = inputsOf(houseOf([['device_tracker.lone', 'not_home', {}, unifi(null, null)]]));
    expect(networkModel(away.inputs, away.store).line).toBe('0 devices');
    const one = inputsOf(houseOf([BARE_TRACKER]));
    expect(networkModel(one.inputs, one.store).line).toBe('1 device');
  });

  test('a house with no integration has no Wi-Fi block and no line', () => {
    const {inputs, store} = inputsOf(houseOf([]));
    expect(networkModel(inputs, store)).toEqual({line: '', wifi: null, internet: null, devices: null, equipment: null});
  });

  test('the More word is the bar’s line', () => {
    const {inputs, store} = inputsOf(fullHouse);
    expect(networkBrief(inputs, store.t)).toBe('9 devices');
  });
});

describe('the bar', () => {
  test('says Network and, under it, how many devices are on it; no chip yet', () => {
    const {inputs, store} = inputsOf(fullHouse);
    expect(networkBar(inputs, store)).toEqual({
      icon: 'wifi',
      color: 'var(--m-teal)',
      heading: 'Network',
      sub: '9 devices',
      chips: [],
    });
  });

  test('says Réseau in French', () => {
    const {inputs, store} = inputsOf(inFrench);
    expect(networkBar(inputs, store)).toMatchObject({heading: 'Réseau', sub: '9 appareils'});
  });

  test('says Network alone when nothing is known', () => {
    const {inputs, store} = inputsOf(houseOf([]));
    const bar = networkBar(inputs, store);
    expect(bar.heading).toBe('Network');
    expect(bar).not.toHaveProperty('sub');
  });
});

describe('the keys', () => {
  test('a key names its network or access point and back', () => {
    expect(wifiKey('sensor.home_clients')).toBe('network:wifi:sensor.home_clients');
    expect(wifiOfKey(wifiKey('sensor.home_clients'))).toBe('sensor.home_clients');
    expect(apKey('abc123')).toBe('network:ap:abc123');
    expect(apOfKey(apKey('abc123'))).toBe('abc123');
  });
});

describe('the layout', () => {
  test('each Wi-Fi network, then each access point, each small', () => {
    const {inputs} = inputsOf(fullHouse);
    expect(networkLayout(inputs)).toEqual([
      {key: 'network:wifi:sensor.wlan_family_clients', size: 's'},
      {key: 'network:wifi:sensor.wlan_guests_clients', size: 's'},
      {key: 'network:wifi:sensor.wlan_things_clients', size: 's'},
      {key: 'network:ap:u_ap3', size: 's'},
      {key: 'network:ap:u_ap1', size: 's'},
      {key: 'network:ap:u_ap2', size: 's'},
    ]);
  });

  test('a house with no integration has no item', () => {
    expect(networkLayout(inputsOf(houseOf([])).inputs)).toEqual([]);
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
    expect(all).toHaveLength(6);
    for (const kind of networkKinds)
      for (const key of kind.keys(env, 'tablet')) {
        expect(key.startsWith(kind.prefix), key).toBe(true);
        expect(kind.known(key, env, 'tablet'), key).toBe(true);
        expect(kind.name(key, env), key).not.toBe(key);
      }
    expect(wifiKind.name(wifiKey('sensor.wlan_family_clients'), env)).toBe('Wi-Fi: Family');
    expect(apKind.name(apKey('u_ap1'), env)).toBe('Hall AP');
  });

  test('the library lists the Wi-Fi networks under Sensors and the access points under Devices, each small by default', () => {
    expect([wifiKind.group, apKind.group]).toEqual(['sensors', 'devices']);
    for (const kind of networkKinds) expect([kind.default, kind.sizes]).toEqual(['s', ['s', 'w']]);
  });

  test('a key the house does not have is unknown, and a gateway is no access point', () => {
    const {env} = inputsOf(fullHouse);
    expect(wifiKind.known(wifiKey('sensor.gone'), env, 'tablet')).toBe(false);
    expect(apKind.known(apKey('u_ap9'), env, 'tablet')).toBe(false);
    expect(apKind.known(apKey('u_gw'), env, 'tablet')).toBe(false);
    expect(wifiKind.name(wifiKey('sensor.gone'), env)).toBe('network:wifi:sensor.gone');
    expect(apKind.name(apKey('u_ap9'), env)).toBe('network:ap:u_ap9');
  });

  test('a house with no integration has no key', () => {
    const {env} = inputsOf(houseOf([]));
    expect(networkKinds.flatMap(kind => kind.keys(env, 'tablet'))).toEqual([]);
  });

  test('each kind draws one element, told which part it is, which network or access point, and whether the page is on screen', () => {
    const {env} = inputsOf(fullHouse);
    const ctx = {compact: false, active: true, empty: () => false, setEmpty: () => {}};
    const wifi = wifiKind.template(wifiKey('sensor.wlan_family_clients'), 's', env, ctx);
    const ap = apKind.template(apKey('u_ap1'), 'w', env, ctx);
    expect(wifi.strings.join('')).toContain('<hp-network-item');
    expect(wifi.values).toEqual([
      'network:wifi:sensor.wlan_family_clients',
      's',
      'wifi',
      'sensor.wlan_family_clients',
      true,
    ]);
    expect(ap.values).toEqual(['network:ap:u_ap1', 'w', 'ap', 'u_ap1', true]);
  });
});

describe('the descriptor', () => {
  test('is the thirteenth subject: a teal Wi-Fi button under More on a phone, with the bar and the page of a dashboard and no sheet', () => {
    expect(networkFeature).toMatchObject({
      key: 'network',
      title: 'network.title',
      icon: 'wifi',
      color: 'var(--m-teal)',
      phoneBar: false,
    });
    expect(networkFeature.overSheets).toBeUndefined();
    expect(networkFeature.pane(inputsOf(fullHouse).env).strings.join('')).toBe('');
  });

  test('is shown for a house that has the integration, and not for one that has not; until Home Assistant answers it is shown', () => {
    expect(networkFeature.available?.(inputsOf(fullHouse).env)).toBe(true);
    expect(networkFeature.available?.(inputsOf(houseOf([])).env)).toBe(false);
    const {env} = inputsOf(fullHouse);
    expect(networkFeature.available?.({...env, store: {...env.store, hass: undefined}} as unknown as FeatureEnv)).toBe(
      true,
    );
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

  test('has the bar’s line for its More word, and nothing before Home Assistant has answered', () => {
    expect(networkFeature.summary?.(inputsOf(fullHouse).env)).toBe('9 devices');
    const {env} = inputsOf(fullHouse);
    const silent = {...env, store: {...env.store, hass: undefined}} as unknown as FeatureEnv;
    expect(networkFeature.summary?.(silent)).toBeNull();
  });

  test('the shell has the descriptor’s ids and bar, and before Home Assistant answers the page has a bar with no sub-line and no item', () => {
    const {env} = inputsOf(fullHouse);
    expect(networkFeature.dashboard?.ids?.(env.store)).toContain('sensor.hall_ap_state');
    expect(networkFeature.dashboard?.header(env).sub).toBe('9 devices');
    const silent = {
      ...env,
      store: {...env.store, hass: undefined, t: env.store.t, fmt: env.store.fmt},
    } as unknown as FeatureEnv;
    expect(networkFeature.dashboard?.header(silent)).toMatchObject({heading: 'Network', chips: []});
    expect(networkFeature.dashboard?.defaultLayout('tablet', silent)).toEqual([]);
  });
});
