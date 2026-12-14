// The connection map's partial states and the finish (spec 54, ticket 6), at their pure seams: the sheet's state while the house is read, `network.map.hide`, the test house with no UniFi, with one link type and with every
// device offline (test/houses/connections-partial.mjs) through the model, the layout, the chips, the outline and the sentence, and the words of the table in Québec French. The elements are tested in the browser
// (test/e2e/network-connections.spec.ts and network-connections-phone.spec.ts). Every instant is fixed: nothing reads the clock.
import {describe, expect, test} from 'vitest';
import {resolveConfig} from '../../../../src/core/config.ts';
import {registriesOf} from '../../../../src/core/registry.ts';
import {chipsOf, summaryOf} from '../../../../src/features/network/connections/controls.ts';
import {nodeIcons} from '../../../../src/features/network/connections/icons.ts';
import {connectionLayout} from '../../../../src/features/network/connections/layout.ts';
import {HOME_ID, connectionTree, connectionView} from '../../../../src/features/network/connections/model.ts';
import {outlineOf} from '../../../../src/features/network/connections/outline.ts';
import {connectionTreeOf} from '../../../../src/features/network/connections/source.ts';
import {sheetStateOf} from '../../../../src/features/network/connections/states.ts';
import {connectionSentence, nodeWords} from '../../../../src/features/network/connections/words.ts';
import * as connections from '../../../houses/connections.mjs';
import {variant} from '../../../houses/connections-partial.mjs';
import {fakeHass} from '../../fake-hass.ts';
import {depsOf, storeOf, type Language} from '../media/support.ts';

const house = (name: 'plain' | 'one' | 'offline') => {
  const hass = fakeHass.fromHouse(variant(name, connections.house) as Parameters<typeof fakeHass.fromHouse>[0]);
  const store = storeOf(hass);
  return {hass, store, registries: registriesOf(hass), tree: connectionTreeOf(store, null)!};
};
const whole = (() => {
  const hass = fakeHass.fromHouse(connections);
  return {hass, store: storeOf(hass), registries: registriesOf(hass)};
})();
const idsOf = (model: {nodes: {id: string}[]}) => model.nodes.map(({id}) => id);

describe('sheetStateOf: what the sheet says besides the picture', () => {
  const tree = connectionTree({registries: {}, states: {}, manifests: null, unifi: null, names: {name: id => id}});
  const full = connectionTreeOf(whole.store, null)!;

  test('before Home Assistant has answered, or before the registries have, the devices are being read: no picture', () => {
    expect(sheetStateOf({}, null, null)).toEqual({
      reading: true,
      settling: false,
      equipmentUnknown: false,
      empty: false,
    });
    // the states come first; the devices registry and the entity registry come after
    expect(sheetStateOf({}, null, tree)).toMatchObject({reading: true, equipmentUnknown: false, empty: false});
    expect(sheetStateOf({entities: {}}, null, tree).reading).toBe(true);
    expect(sheetStateOf({devices: {}}, null, tree).reading).toBe(true);
  });

  test('with the registries and no manifests yet, the picture is drawn from the tables and the rest is on its way; a failed call is the tables for good', () => {
    expect(sheetStateOf(whole.registries, undefined, full)).toEqual({
      reading: false,
      settling: true,
      equipmentUnknown: false,
      empty: false,
    });
    expect(sheetStateOf(whole.registries, null, full).settling).toBe(false);
    expect(sheetStateOf(whole.registries, new Map(), full).settling).toBe(false);
  });

  test('a house with no equipment layer says so, and one with no device to draw says that, but never while it is being read', () => {
    const plain = house('plain');
    expect(sheetStateOf(plain.registries, null, plain.tree)).toMatchObject({equipmentUnknown: true, empty: false});
    expect(sheetStateOf({devices: {}, entities: {}}, null, tree)).toMatchObject({equipmentUnknown: true, empty: true});
    expect(sheetStateOf({}, null, tree)).toMatchObject({equipmentUnknown: false, empty: false});
  });
});

describe('network.map.hide: devices the household leaves off the map', () => {
  const hidden = (hide: string[]) =>
    connectionTree({
      registries: whole.registries,
      states: whole.hass.states,
      manifests: null,
      unifi: null,
      names: whole.store.names,
      hide,
    });
  const base = hidden([]);

  test('a device registry id leaves its device out, and the counts and the sentence do not hold it', () => {
    const tree = hidden(['t_bulb']);
    expect(tree.byId.has('t_bulb')).toBe(false);
    expect(tree.counts.total).toBe(base.counts.total - 1);
    expect(tree.counts.byLink.thread).toBe(base.counts.byLink.thread - 1);
  });

  test('a display name does too, without case or accents or the spaces round it', () => {
    const tree = hidden(['  KITCHEN bulb ', 'plant SENSOR']);
    expect(tree.byId.has('t_bulb')).toBe(false);
    expect(tree.byId.has('b_plant')).toBe(false);
    expect(tree.counts.total).toBe(base.counts.total - 2);
    expect(hidden(['Kitchen']).counts.total).toBe(base.counts.total);
    expect(hidden(['', '  ']).counts.total).toBe(base.counts.total);
  });

  test('what hung off a hidden device through its via device hangs under its group, never under an invented parent', () => {
    const tree = hidden(['Den speaker']);
    expect(tree.byId.has('t_speaker')).toBe(false);
    expect(tree.byId.get('t_bulb')).toMatchObject({parent: '@group:thread', via: 'unknown'});
  });

  test('a client is hidden by its id or its name, and the equipment never is', () => {
    const tree = connectionTreeOf(
      storeOf(whole.hass, {network: {map: {hide: ['k_laptop', 'Hall camera', 'Gateway', 'u_ap1']}}}),
      null,
    )!;
    expect(tree.byId.has('k_laptop')).toBe(false);
    expect(tree.byId.has('k_camera')).toBe(false);
    expect(tree.byId.has('u_gw')).toBe(true);
    expect(tree.byId.has('u_ap1')).toBe(true);
    expect(tree.counts.total).toBe(30);
  });

  test('the Whole house button needs three devices left: a house that hides all but two is not known', () => {
    const everyone = [...base.nodes].filter(node => node.role === 'device').map(node => node.id);
    expect(hidden(everyone).known).toBe(false);
    expect(hidden(everyone.slice(2)).known).toBe(false);
    expect(hidden(everyone.slice(3)).known).toBe(true);
  });

  test('the store’s tree is read again when the list changes, and kept while it does not', () => {
    const none = connectionTreeOf(storeOf(whole.hass), null)!;
    const one = storeOf(whole.hass, {network: {map: {hide: 'Car'}}});
    expect(connectionTreeOf(one, null)!.byId.has('c_car')).toBe(false);
    expect(connectionTreeOf(one, null)).toBe(connectionTreeOf(one, null));
    expect(connectionTreeOf(storeOf(whole.hass), null)!.byId.has('c_car')).toBe(true);
    expect(none.byId.has('c_car')).toBe(true);
  });
});

describe('a house with no UniFi', () => {
  const {hass, store, registries, tree} = house('plain');

  test('has no equipment layer: the branches hang straight off Home Assistant, and the equipment is unknown', () => {
    expect(tree.equipment).toBe(false);
    expect(tree.known).toBe(true);
    expect(tree.nodes.some(node => node.role === 'equipment')).toBe(false);
    expect(tree.byId.get(HOME_ID)!.children).toEqual(
      expect.arrayContaining([
        't_speaker',
        '@group:thread',
        'z_hub',
        '@group:bluetooth',
        '@group:network',
        '@group:cloud',
      ]),
    );
    expect(tree.byId.get('t_speaker')).toMatchObject({parent: HOME_ID, via: 'network'});
  });

  test('has no client: the printer and the lamps are devices of the local network, cable or Wi-Fi not known', () => {
    expect(tree.counts.byLink).toMatchObject({ethernet: 0, wifi: 0, network: 3});
    expect(tree.byId.has('@group:ethernet')).toBe(false);
    expect(tree.byId.has('@group:wifi')).toBe(false);
  });

  test('is laid out from the left edge with a caption for each branch and none for the equipment', () => {
    const layout = connectionLayout(connectionView(tree), 0);
    expect(layout.captions.map(caption => caption.caption)).toEqual([
      'thread',
      'zigbee',
      'bluetooth',
      'network',
      'cloud',
    ]);
    expect(idsOf({nodes: layout.nodes})).toContain(HOME_ID);
  });

  test('is an outline with no equipment group', () => {
    const view = connectionView(tree, {open: new Set(tree.nodes.map(({id}) => id))});
    const outline = outlineOf(view, nodeIcons(view, registries, hass.states), store.t);
    expect(outline.groups.map(group => group.key)).not.toContain('equipment');
    expect(outline.groups.map(group => group.key)).toEqual(
      expect.arrayContaining(['thread', 'threadUnknown', 'zigbee', 'bluetooth', 'network', 'cloud']),
    );
  });
});

describe('a house with one link type', () => {
  const {hass, store, registries, tree} = house('one');

  test('is one branch: no empty layer, one chip for the type', () => {
    expect(tree.known).toBe(true);
    expect(tree.counts).toMatchObject({total: 5, offline: 0});
    expect(tree.byId.get(HOME_ID)!.children).toEqual(['z_hub']);
    expect(chipsOf(tree.counts, {links: new Set(), offline: false}, store.t).map(chip => chip.id)).toEqual([
      'all',
      'zigbee',
      'offline',
    ]);
    expect(connectionSentence(tree.counts, store.t)).toBe('5 devices: 5 Zigbee');
    expect(summaryOf(tree.counts, store.t)).toBe('5 devices');
  });

  test('draws its one coordinator with its four devices (a count node, opened in place) and one caption', () => {
    const closed = connectionLayout(connectionView(tree), 0);
    expect(closed.captions.map(caption => caption.caption)).toEqual(['zigbee']);
    expect(idsOf(connectionView(tree))).toEqual([HOME_ID, 'z_hub', '@count:z_hub']);
    expect(idsOf(connectionView(tree, {open: new Set(['z_hub'])}))).toHaveLength(6);
  });

  test('is an outline of one group', () => {
    const view = connectionView(tree, {open: new Set(tree.nodes.map(({id}) => id))});
    const outline = outlineOf(view, nodeIcons(view, registries, hass.states), store.t);
    expect(outline.groups.map(group => [group.key, group.count])).toEqual([['zigbee', 5]]);
  });
});

describe('a house where every device is offline', () => {
  const {hass, store, registries, tree} = house('offline');
  const devices = tree.nodes.filter(node => node.role === 'device' || node.role === 'equipment');

  // the Zigbee coordinator has no entity of its own, so nothing says whether it is offline: it is the one device whose state is unknown
  test('keeps every device in its place, each offline: the equipment too', () => {
    expect(tree.counts.total).toBe(32);
    expect(tree.counts.offline).toBe(31);
    expect(devices.filter(node => node.state !== 'offline').map(node => node.id)).toEqual(['z_hub']);
    expect(tree.equipment).toBe(true);
    expect(tree.byId.get('u_ap1')).toMatchObject({parent: 'u_sw', state: 'offline'});
    expect(tree.byId.get('t_bulb')).toMatchObject({parent: 't_speaker', state: 'offline'});
  });

  test('says so in the header, the chips and the sentence a screen reader hears', () => {
    expect(summaryOf(tree.counts, store.t)).toBe('32 devices · 31 offline');
    expect(chipsOf(tree.counts, {links: new Set(), offline: false}, store.t).at(-1)).toMatchObject({
      id: 'offline',
      count: 31,
    });
    expect(connectionSentence(tree.counts, store.t)).toMatch(/; 31 are offline$/);
  });

  test('Offline only keeps every device (the coordinator with no state stays as the path of its devices), and every node says Offline under its name', () => {
    const open = new Set(tree.nodes.map(({id}) => id));
    const only = connectionView(tree, {filter: {offline: true}, open});
    const real = (model: {nodes: {id: string}[]}) => idsOf(model).filter(id => !id.startsWith('@'));
    expect(real(only).sort()).toEqual(real(tree).sort());
    expect(nodeWords(tree.byId.get('t_bulb')!, store.t)).toEqual({title: 'Kitchen bulb', sub: 'Offline'});
    expect(nodeWords(tree.byId.get('u_gw')!, store.t).sub).toBe('Offline');
  });

  test('is an outline whose every row says Offline', () => {
    const view = connectionView(tree, {open: new Set(tree.nodes.map(({id}) => id))});
    const outline = outlineOf(view, nodeIcons(view, registries, hass.states), store.t);
    const rows = (list: (typeof outline)['groups'][number]['rows']): string[] =>
      list.flatMap(row => [row.state, ...rows(row.rows)]);
    const states = outline.groups.flatMap(group => rows(group.rows));
    expect(states).toHaveLength(32);
    expect(states.filter(state => state !== 'offline')).toEqual(['unknown']);
  });
});

// spec 54's table of words, as the household reads them
describe('the words of the table in Québec French', () => {
  const words = (language: Language) => depsOf(whole.hass, language).t;
  test.each([
    ['network.connections.whole', 'Whole house', 'Toute la maison'],
    ['network.connections.title', 'Connection map', 'Carte des connexions'],
    ['network.connections.link.ethernet', 'Ethernet', 'Filaire'],
    ['network.connections.link.wifi', 'Wi-Fi', 'Wi-Fi'],
    ['network.connections.link.cloud', 'Cloud', 'Nuage'],
    ['network.connections.filter.offline', 'Offline only', 'Hors ligne seulement'],
    ['network.connections.search', 'Search a device', 'Rechercher un appareil'],
    ['network.connections.pathUnknown', 'Path unknown', 'Chemin inconnu'],
    ['network.connections.role.borderRouter', 'Border router', 'Routeur de périphérie'],
    ['network.connections.equipmentUnknown', 'Network equipment unknown', 'Équipement réseau inconnu'],
    ['network.connections.loading', 'Reading the devices…', 'Lecture des appareils…'],
  ] as const)('%s', (key, english, french) => {
    expect(words('en')(key)).toBe(english);
    expect(words('fr')(key)).toBe(french);
  });

  test('11 appareils, and Vu il y a 2 min, with the narrow no-break space before a unit', () => {
    expect(words('fr')('network.connections.devices', {n: 11})).toBe('11 appareils');
    expect(words('fr')('network.connections.devices', {n: 1})).toBe('1 appareil');
    expect(words('fr')('network.connections.ago', {kind: 'minutes', n: 2})).toBe('il y a 2 min');
    expect(
      `${words('fr')('network.connections.strip.seen')} ${words('fr')('network.connections.ago', {kind: 'hours', n: 3})}`,
    ).toBe('Vu il y a 3 h');
  });

  test('a button that opens a device’s own sheet says Voir, not Ouvrir: “Ouvrir la lumière” would read as turning it on', () => {
    for (const kind of ['light', 'lock', 'cover', 'fan', 'vacuum', 'sensor', 'device'] as const)
      expect(words('fr')(`network.connections.open.${kind}`)).toMatch(/^Voir /);
  });

  test('the config’s hide option is worded in both languages', () => {
    expect(words('en')('houseSettings.network.map.hide.label')).toBe('Devices left off the connection map');
    expect(words('fr')('houseSettings.network.map.hide.label')).toBe('Appareils absents de la carte des connexions');
  });
});

// resolveConfig stays what the store reads
describe('the config’s network block', () => {
  test('reads the hidden devices as the config’s order, each once and trimmed, one name or a list', () => {
    expect(resolveConfig({network: {map: {hide: 'Den speaker'}}}).network).toEqual({
      watch: [],
      hide: ['Den speaker'],
      thread: {names: {}},
    });
    expect(
      resolveConfig({network: {map: {hide: [' Den speaker', 't_bulb', 'Den speaker ', '']}}}).network.hide,
    ).toEqual(['Den speaker', 't_bulb']);
    expect(resolveConfig({}).network.hide).toEqual([]);
  });
});
