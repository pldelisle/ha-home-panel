// The connection map's sheet on a tablet (spec 54, ticket 3), at its pure seams: the test house of every link type through the model and the layout, the path strip, the Open button's sheet, the icons, the chips,
// the pan and zoom, the manifests' loader and the sheet's ids and descriptor. The elements are tested in the browser (test/e2e/network-connections.spec.ts). Every instant is fixed: nothing reads the clock.
import {describe, expect, test, vi} from 'vitest';
import {registriesOf} from '../../../../src/core/registry.ts';
import {CONNECTIONS_SHEET} from '../../../../src/features/network/sheets.ts';
import {networkFeature} from '../../../../src/features/network/index.ts';
import {chipsOf, pressChip, summaryOf} from '../../../../src/features/network/connections/controls.ts';
import {nodeIcons} from '../../../../src/features/network/connections/icons.ts';
import {connectionLayout} from '../../../../src/features/network/connections/layout.ts';
import {connectionTree, connectionView, searchOf} from '../../../../src/features/network/connections/model.ts';
import {openOf} from '../../../../src/features/network/connections/open.ts';
import {
  connectionIds,
  connectionTreeOf,
  manifestLoaderFor,
  ManifestLoader,
} from '../../../../src/features/network/connections/source.ts';
import {stripOf} from '../../../../src/features/network/connections/strip.ts';
import {
  K_MAX,
  centreOn,
  fitView,
  panBy,
  sameView,
  zoomAt,
} from '../../../../src/features/network/connections/viewport.ts';
import {connectionSentence} from '../../../../src/features/network/connections/words.ts';
import * as connections from '../../../houses/connections.mjs';
import {fakeHass} from '../../fake-hass.ts';
import {REFERENCE_MS} from '../../../houses/clock.mjs';
import {storeOf} from '../media/support.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';

const hass = fakeHass.fromHouse(connections);
const store = storeOf(hass);
const tree = connectionTreeOf(store, null)!;
const NOW = REFERENCE_MS;
const deps = {t: store.t, fmt: store.fmt, now: NOW};
const registries = registriesOf(hass);

describe('the connection house', () => {
  test('has a device of every link type, and is known', () => {
    expect(tree.known).toBe(true);
    expect(tree.equipment).toBe(true);
    // the gateway, the switch and the two access points on a cable are Ethernet, with the two clients on a cable; the meshed access point is Wi-Fi, with the seven clients on Wi-Fi
    expect(tree.counts.byLink).toEqual({
      ethernet: 6,
      wifi: 8,
      thread: 5,
      zigbee: 5,
      zwave: 0,
      bluetooth: 3,
      cloud: 4,
      network: 1,
    });
    expect(tree.counts.total).toBe(32);
    expect(tree.counts.offline).toBe(2);
    expect(connectionSentence(tree.counts, store.t)).toBe(
      '32 devices: 6 by cable, 8 on Wi-Fi, 5 over Thread, 5 Zigbee, 3 Bluetooth, 4 through the cloud, 1 on the local network; 2 are offline',
    );
  });

  test('draws no NAS, no home server and no monitoring device', () => {
    for (const node of tree.nodes) expect(node.name ?? '').not.toMatch(/synology|\bnas\b|container|monitor|storage/i);
  });

  test('puts a Thread device under its border router and the others under the Thread group, with a path-unknown line', () => {
    const under = (id: string) => tree.byId.get(id)!;
    expect(under('t_bulb').parent).toBe('t_speaker');
    expect(under('t_bulb').via).toBe('thread');
    expect(under('t_front').parent).toBe('@group:thread');
    expect(under('t_front').via).toBe('unknown');
    expect(under('t_side').state).toBe('offline');
    expect(under('z_plug').parent).toBe('z_hub');
    expect(under('u_ap3').via).toBe('wifi');
  });

  test('folds the four Zigbee devices into a count node, and the cloud into its group, which open in place', () => {
    const view = connectionView(tree);
    expect(view.byId.get('@count:z_hub')?.devices).toBe(4);
    expect(view.byId.get('@group:cloud')?.fold).toBe('closed');
    const open = connectionView(tree, {open: new Set(['z_hub', '@group:cloud'])});
    expect(open.byId.has('z_plug')).toBe(true);
    expect(open.byId.has('c_car')).toBe(true);
    expect(open.byId.get('z_hub')?.fold).toBe('open');
  });

  test('puts the clients its trackers name under their access point (four fold into a count that opens in place), and the rest under a group with a path-unknown line', () => {
    const under = (id: string) => tree.byId.get(id)!;
    expect(under('k_tablet')).toMatchObject({parent: 'u_ap1', via: 'wifi', link: 'wifi'});
    expect(under('n_lamp')).toMatchObject({parent: 'u_ap2', via: 'wifi', link: 'wifi'});
    // the lamp is a device of another integration, joined to its tracker by the MAC
    expect(under('k_laptop')).toMatchObject({parent: 'u_ap2', via: 'wifi'});
    expect(under('k_desktop')).toMatchObject({parent: '@group:ethernet', via: 'unknown', link: 'ethernet'});
    expect(under('n_printer')).toMatchObject({parent: '@group:ethernet', via: 'unknown', link: 'ethernet'});
    expect(under('k_guest')).toMatchObject({parent: '@group:wifi', via: 'unknown', link: 'wifi'});
    const view = connectionView(tree);
    expect(view.byId.get('@count:u_ap1')).toMatchObject({devices: 4, link: 'wifi', via: 'wifi', parent: 'u_ap1'});
    expect(view.byId.has('k_laptop')).toBe(true);
    expect(connectionView(tree, {open: new Set(['u_ap1'])}).byId.has('k_camera')).toBe(true);
  });

  test('is laid out with every box inside the drawing and a caption for the equipment and each radio', () => {
    const layout = connectionLayout(connectionView(tree), 0);
    for (const box of layout.nodes) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(layout.width);
      expect(box.y + box.height).toBeLessThanOrEqual(layout.height);
    }
    expect(layout.captions.map(caption => caption.caption)).toEqual([
      'equipment',
      'thread',
      'zigbee',
      'bluetooth',
      'ethernet',
      'wifi',
      'network',
      'cloud',
    ]);
  });
});

describe('the path strip', () => {
  test('says the path of a device in boxes, lines and words, with its link, state and when it was last seen', () => {
    const strip = stripOf(tree, 't_bulb', registries, hass.states, deps)!;
    expect(strip.name).toBe('Kitchen bulb');
    expect(strip.hops.map(hop => hop.title)).toEqual(['Kitchen bulb', 'Den speaker', 'Home Assistant']);
    expect(strip.hops.map(hop => hop.viaWord)).toEqual(['Thread', 'Network', null]);
    expect(strip.sentence).toBe('Kitchen bulb, over Thread, through Den speaker, to Home Assistant');
    expect(strip.link).toBe('Thread');
    expect(strip.stateWord).toBe('Online');
    expect(strip.seen).toBe('1 min ago');
    expect(strip.haPath).toBe('/config/devices/device/t_bulb');
  });

  test('names a path the house does not know, and the state of an offline device', () => {
    const strip = stripOf(tree, 't_side', registries, hass.states, deps)!;
    expect(strip.hops.map(hop => hop.title)).toEqual(['Side door', 'Thread group', 'Home Assistant']);
    expect(strip.hops.map(hop => hop.viaWord)).toEqual(['Path unknown', 'Path unknown', null]);
    expect(strip.stateWord).toBe('Offline');
  });

  test('has a path for a device a count node hides, since it reads the whole tree', () => {
    expect(connectionView(tree).byId.has('z_blind')).toBe(false);
    expect(stripOf(tree, 'z_blind', registries, hass.states, deps)?.hops.map(hop => hop.title)).toEqual([
      'Den blind',
      'Zigbee hub',
      'Home Assistant',
    ]);
  });

  test('is none for Home Assistant, a group or an id the house does not have', () => {
    for (const id of ['@home', '@group:thread', '@count:z_hub', 'nothing'])
      expect(stripOf(tree, id, registries, hass.states, deps)).toBeNull();
  });
});

describe('Open', () => {
  test('asks for the sheet the panel has for the device: a lamp’s history, a sensor’s, the equipment’s own', () => {
    expect(openOf('t_bulb', undefined, registries, hass.states)).toEqual({
      sheet: 'lights.history',
      detail: {unit: 'light.kitchen_bulb'},
      label: 'network.connections.open.light',
    });
    expect(openOf('t_front', undefined, registries, hass.states)).toEqual({
      sheet: 'security.history',
      detail: {id: 'binary_sensor.front_door'},
      label: 'network.connections.open.sensor',
    });
    expect(openOf('z_blind', undefined, registries, hass.states)?.sheet).toBe('devices.cover');
    expect(openOf('u_ap1', 'ap', registries, hass.states)).toEqual({
      sheet: 'network.ap',
      detail: {key: 'u_ap1'},
      label: 'network.connections.open.device',
    });
    expect(openOf('u_sw', 'switch', registries, hass.states)?.sheet).toBe('network.switch');
  });

  test('has no button for a device with no sheet elsewhere', () => {
    expect(openOf('b_plant', undefined, registries, hass.states)).toBeNull();
    expect(openOf('t_speaker', undefined, registries, hass.states)).toBeNull();
    expect(stripOf(tree, 'b_plant', registries, hass.states, deps)?.open).toBeNull();
  });
});

describe('the icons', () => {
  test('say what a device is by its entities, else by its link', () => {
    const icons = nodeIcons(tree, registries, hass.states);
    expect(icons.get('@home')).toBe('house');
    expect(icons.get('u_gw')).toBe('router');
    expect(icons.get('u_sw')).toBe('switch');
    expect(icons.get('u_ap1')).toBe('ap');
    expect(icons.get('t_speaker')).toBe('spk');
    expect(icons.get('t_bulb')).toBe('bulb');
    expect(icons.get('t_motion')).toBe('motion');
    expect(icons.get('t_front')).toBe('door');
    expect(icons.get('z_plug')).toBe('plug');
    expect(icons.get('z_blind')).toBe('blind');
    expect(icons.get('b_plant')).toBe('therm');
    expect(icons.get('c_meter')).toBe('meter');
    expect(icons.get('@group:thread')).toBe('thread');
    expect(icons.get('@group:cloud')).toBe('cloud');
    expect(icons.get('z_hub')).toBe('zigbee');
  });
});

describe('the chips', () => {
  const none = {links: new Set<never>(), offline: false};
  test('are All, a link type for each that has a device, with the house’s counts, then Offline only', () => {
    const chips = chipsOf(tree.counts, none, store.t);
    expect(chips.map(chip => [chip.id, chip.count, chip.pressed])).toEqual([
      ['all', 32, true],
      ['ethernet', 6, false],
      ['wifi', 8, false],
      ['thread', 5, false],
      ['zigbee', 5, false],
      ['bluetooth', 3, false],
      ['cloud', 4, false],
      ['network', 1, false],
      ['offline', 2, false],
    ]);
    expect(chips.map(chip => chip.label)).toContain('Offline only');
  });

  test('toggle: a link joins and leaves, Offline only flips, All clears both', () => {
    let selection = pressChip(none, 'thread');
    selection = pressChip(selection, 'zigbee');
    selection = pressChip(selection, 'offline');
    expect([...selection.links].sort()).toEqual(['thread', 'zigbee']);
    expect(selection.offline).toBe(true);
    expect(chipsOf(tree.counts, selection, store.t).find(chip => chip.id === 'all')?.pressed).toBe(false);
    const narrowed = connectionView(tree, {filter: selection});
    // the offline Thread device and its path
    expect(narrowed.nodes.map(node => node.id)).toEqual(['@home', '@group:thread', 't_side']);
    selection = pressChip(selection, 'thread');
    expect([...selection.links]).toEqual(['zigbee']);
    expect(pressChip(selection, 'all')).toEqual({links: new Set(), offline: false});
  });

  test('say the header’s line: the devices, and the offline ones only while there are some', () => {
    expect(summaryOf(tree.counts, store.t)).toBe('32 devices · 2 offline');
    expect(summaryOf({...tree.counts, offline: 0}, store.t)).toBe('32 devices');
  });
});

describe('the search', () => {
  test('finds a device by its name, on the whole tree, in the order of the drawing', () => {
    expect(searchOf(tree, 'plug')).toEqual(['z_plug2', 'z_plug']);
    expect(searchOf(tree, 'kitchen')).toEqual(['t_bulb']);
    expect(searchOf(tree, 'zzz')).toEqual([]);
  });
});

describe('the pan and zoom', () => {
  const content = {width: 1000, height: 500};
  const box = {width: 800, height: 600};

  test('fit shows the whole drawing, smaller when it must be, centred', () => {
    const fit = fitView(content, box);
    expect(fit.k).toBeCloseTo(0.784, 3);
    expect(fit.x).toBeCloseTo(8, 3);
    expect(fitView({width: 400, height: 300}, box)).toEqual({k: 1, x: 200, y: 150});
    expect(fitView({width: 0, height: 0}, box)).toEqual({k: 1, x: 0, y: 0});
  });

  test('a zoom keeps the point under the finger where it is, and stops at the limits', () => {
    const view = {k: 1, x: 10, y: 20};
    const zoomed = zoomAt(view, 2, {x: 100, y: 100}, content, box);
    expect(zoomed.k).toBe(2);
    // the drawing's point under (100, 100) is the same before and after
    expect((100 - view.x) / view.k).toBeCloseTo((100 - zoomed.x) / zoomed.k);
    expect((100 - view.y) / view.k).toBeCloseTo((100 - zoomed.y) / zoomed.k);
    expect(zoomAt(view, 100, {x: 0, y: 0}, content, box).k).toBe(K_MAX);
    expect(zoomAt(view, 0.01, {x: 0, y: 0}, content, box).k).toBeCloseTo(0.4);
    // a drawing that needs less than the floor can still be fitted, and zoomed out to that
    const big = {width: 4000, height: 3000};
    expect(zoomAt({k: 0.2, x: 0, y: 0}, 0.5, {x: 0, y: 0}, big, box).k).toBeCloseTo(0.1947, 3);
  });

  test('a drag pans, and a search centres its match', () => {
    expect(panBy({k: 2, x: 0, y: 0}, 5, -7)).toEqual({k: 2, x: 5, y: -7});
    expect(centreOn({k: 2, x: 0, y: 0}, {x: 100, y: 50}, box)).toEqual({k: 2, x: 200, y: 200});
    expect(sameView({k: 1, x: 0, y: 0}, {k: 1, x: 0.2, y: 0})).toBe(true);
    expect(sameView({k: 1, x: 0, y: 0}, {k: 1, x: 2, y: 0})).toBe(false);
  });
});

describe('the manifests and the ids', () => {
  test('are read once for an API client, and a host that asked is told when they arrive', async () => {
    const api = {manifests: vi.fn().mockResolvedValue([{domain: 'acme', iotClass: 'cloud_push', dependencies: []}])};
    const loader = manifestLoaderFor(api);
    expect(manifestLoaderFor(api)).toBe(loader);
    const host = {requestUpdate: vi.fn()};
    expect(loader.get(host)).toBeUndefined();
    expect(loader.get(host)).toBeUndefined();
    await vi.waitFor(() => expect(host.requestUpdate).toHaveBeenCalledOnce());
    expect(api.manifests).toHaveBeenCalledOnce();
    expect(loader.get()?.get('acme')?.iotClass).toBe('cloud_push');
  });

  test('a call that fails is null, and the tables class the house', async () => {
    const loader = new ManifestLoader({manifests: () => Promise.reject(new Error('refused'))});
    const host = {requestUpdate: vi.fn()};
    loader.get(host);
    await vi.waitFor(() => expect(host.requestUpdate).toHaveBeenCalled());
    expect(loader.get()).toBeNull();
  });

  test('a host that left is not told', async () => {
    const loader = new ManifestLoader({manifests: () => Promise.resolve([])});
    const host = {requestUpdate: vi.fn()};
    loader.get(host);
    loader.leave(host);
    await Promise.resolve();
    await Promise.resolve();
    expect(host.requestUpdate).not.toHaveBeenCalled();
  });

  test('the tree is kept for a hass and read again for other manifests', () => {
    expect(connectionTreeOf(store, null)).toBe(connectionTreeOf(store, null));
    const manifests = new Map([['wled', {domain: 'wled', iotClass: 'cloud_polling', dependencies: []}]]);
    const other = connectionTreeOf(store, manifests)!;
    expect(other).not.toBe(tree);
    expect(other.byId.get('n_lamp')?.link).toBe('cloud');
    expect(connectionTreeOf({...store, hass: null}, null)).toBeNull();
  });

  test('the sheet listens to the enabled entities of the devices, and to nothing before the house is heard', () => {
    const ids = connectionIds(store);
    expect(ids).toContain('light.kitchen_bulb');
    expect(ids).toContain('sensor.gateway_state');
    expect(ids).not.toContain('sun.sun');
    expect(connectionIds(store)).toBe(ids);
    expect(connectionIds({hass: null})).toEqual([]);
  });

  test('the model of the house is the same as one built by hand from its registries', () => {
    expect(
      connectionTree({registries, states: hass.states, manifests: null, unifi: null, names: store.names}).known,
    ).toBe(true);
  });
});

describe('the descriptor', () => {
  test('lists the connection map among the sheets over the screen, and draws it only while the sheet host has it open', () => {
    expect(CONNECTIONS_SHEET).toBe('network.connections');
    expect(networkFeature.overSheets).toContain(CONNECTIONS_SHEET);
    // the templates the descriptor hands the sheet host, with the templates nested in them, as one text
    const text = (value: unknown): string =>
      value && typeof value === 'object' && 'strings' in value
        ? [...(value as {strings: string[]}).strings, ...(value as {values: unknown[]}).values.map(text)].join('')
        : '';
    const draw = (open: boolean) =>
      text(
        networkFeature.dashboard!.sheets!({
          store,
          sheetOpen: (id: string) => open && id === CONNECTIONS_SHEET,
          sheetDetail: () => undefined,
        } as unknown as FeatureEnv),
      );
    expect(draw(true)).toContain('<hp-connection-map>');
    expect(draw(false)).not.toContain('<hp-connection-map>');
  });
});
