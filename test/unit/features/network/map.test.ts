// The network map's pure module (spec 27, Network 5): mapLayout, which places the equipment as a tree by uplink, and mapSentence, which says the same in words for a screen reader.
// The full house is the test house's UniFi network; the other trees are literal devices, one for each case the ticket names: a missing uplink, an orphan, a cycle and a chain of two switches.
import {describe, expect, test} from 'vitest';
import {MAP_NODE, edgePath, mapLayout, mapSentence, type MapGeometry} from '../../../../src/features/network/map.ts';
import {networkOf} from '../../../../src/features/network/inputs.ts';
import type {UnifiDevice, UnifiKind, UnifiState} from '../../../../src/providers/unifi-network.ts';
import {depsOf, fullHouse, storeOf} from '../media/support.ts';

/** A device of a literal house: its id is its name, its MAC `aa:bb:cc:00:00:<n>` and its uplink the MAC of the device above it. */
const device = (
  id: string,
  kind: UnifiKind,
  n: number,
  uplink: number | string | null,
  state: UnifiState = 'online',
): UnifiDevice => ({
  id,
  kind,
  name: id,
  mac: `aa:bb:cc:00:00:0${n}`,
  model: null,
  state,
  upSince: null,
  cpu: null,
  memory: null,
  temperature: null,
  clients: null,
  uplink: typeof uplink === 'number' ? `aa:bb:cc:00:00:0${uplink}` : uplink,
  ports: [],
});

const node = (geometry: MapGeometry, id: string) => geometry.nodes.find(candidate => candidate.id === id)!;
const edge = (geometry: MapGeometry, to: string) => geometry.edges.find(candidate => candidate.to === to);
const layer = (geometry: MapGeometry, id: string) => (node(geometry, id).y - 4) / (MAP_NODE.height + 40);
const rowOf = (geometry: MapGeometry, ...ids: string[]) => ids.map(id => node(geometry, id).x);

describe('mapLayout: the full house', () => {
  const {unifi} = networkOf(storeOf(fullHouse))!;
  const geometry = mapLayout(unifi!.devices);

  test('the gateway at the top, the switch under it, the two access points under the switch and the meshed one under the first of them', () => {
    expect(geometry.nodes.map(({id, kind, label}) => [id, kind, label])).toEqual([
      ['u_gw', 'gateway', 'Gateway'],
      ['u_sw', 'switch', 'Switch'],
      ['u_ap1', 'ap', 'Hall AP'],
      ['u_ap2', 'ap', 'Upstairs AP'],
      ['u_ap3', 'ap', 'Garden AP'],
    ]);
    expect(['u_gw', 'u_sw', 'u_ap1', 'u_ap2', 'u_ap3'].map(id => layer(geometry, id))).toEqual([0, 1, 2, 2, 3]);
  });

  test('the meshed access point is on a dashed line and every other line is solid', () => {
    expect(geometry.edges).toEqual([
      {from: 'u_gw', to: 'u_sw', dashed: false},
      {from: 'u_sw', to: 'u_ap1', dashed: false},
      {from: 'u_sw', to: 'u_ap2', dashed: false},
      {from: 'u_ap1', to: 'u_ap3', dashed: true},
    ]);
  });

  test('a parent is centred over its children and nothing overlaps on a layer', () => {
    const [hall, upstairs] = rowOf(geometry, 'u_ap1', 'u_ap2');
    expect(upstairs - hall).toBe(MAP_NODE.width + 16);
    expect(node(geometry, 'u_sw').x).toBe((hall + upstairs) / 2);
    expect(node(geometry, 'u_gw').x).toBe(node(geometry, 'u_sw').x);
    // the meshed one hangs under the first access point, and the second is beside it
    expect(node(geometry, 'u_ap3').x).toBe(hall);
  });

  test('the drawing is as wide as its widest layer and as tall as its layers', () => {
    const right = Math.max(...geometry.nodes.map(({x}) => x + MAP_NODE.width));
    const bottom = Math.max(...geometry.nodes.map(({y}) => y + MAP_NODE.height));
    expect(geometry.width).toBe(right + 4);
    expect(geometry.height).toBe(bottom + 4);
  });

  test('the nodes carry the state, which the drawing marks', () => {
    expect(geometry.nodes.map(({state}) => state)).toEqual(['online', 'online', 'online', 'online', 'online']);
  });
});

describe('mapLayout: the other houses', () => {
  test('a house with no gateway has no map', () => {
    expect(mapLayout([device('sw', 'switch', 2, null), device('ap', 'ap', 3, 2)])).toEqual({
      nodes: [],
      edges: [],
      width: 0,
      height: 0,
    });
    expect(mapLayout([])).toEqual({nodes: [], edges: [], width: 0, height: 0});
  });

  test('a gateway alone is one node at the top, with no line', () => {
    const geometry = mapLayout([device('gw', 'gateway', 1, null)]);
    expect(geometry.nodes).toEqual([{id: 'gw', x: 4, y: 4, kind: 'gateway', label: 'gw', state: 'online'}]);
    expect(geometry.edges).toEqual([]);
    expect(geometry.width).toBe(MAP_NODE.width + 8);
    expect(geometry.height).toBe(MAP_NODE.height + 8);
  });

  test('a device with no uplink sits under the gateway on a dashed line', () => {
    const geometry = mapLayout([device('gw', 'gateway', 1, null), device('ap', 'ap', 3, null)]);
    expect(layer(geometry, 'ap')).toBe(1);
    expect(edge(geometry, 'ap')).toEqual({from: 'gw', to: 'ap', dashed: true});
  });

  test('an orphan, whose uplink is the MAC of nothing the house lists, sits under the gateway on a dashed line, beside the wired ones', () => {
    const geometry = mapLayout([
      device('gw', 'gateway', 1, null),
      device('sw', 'switch', 2, 1),
      device('ap', 'ap', 3, 'aa:bb:cc:00:00:99'),
    ]);
    expect(edge(geometry, 'ap')).toEqual({from: 'gw', to: 'ap', dashed: true});
    expect(edge(geometry, 'sw')).toEqual({from: 'gw', to: 'sw', dashed: false});
    expect(layer(geometry, 'ap')).toBe(1);
    expect(node(geometry, 'ap').x - node(geometry, 'sw').x).toBe(MAP_NODE.width + 16);
  });

  test('the MACs are compared normalised: the case and the separators do not matter', () => {
    const geometry = mapLayout([
      device('gw', 'gateway', 1, null),
      {...device('sw', 'switch', 2, null), uplink: 'AA-BB-CC-00-00-01'},
      {...device('ap', 'ap', 3, null), uplink: 'aabbcc000002'},
    ]);
    expect(geometry.edges).toEqual([
      {from: 'gw', to: 'sw', dashed: false},
      {from: 'sw', to: 'ap', dashed: false},
    ]);
  });

  test('two switches in a chain are two layers, and an access point on the second is the third', () => {
    const geometry = mapLayout([
      device('gw', 'gateway', 1, null),
      device('sw1', 'switch', 2, 1),
      device('sw2', 'switch', 4, 2),
      device('ap', 'ap', 3, 4),
    ]);
    expect(['gw', 'sw1', 'sw2', 'ap'].map(id => layer(geometry, id))).toEqual([0, 1, 2, 3]);
    expect(geometry.edges.map(({dashed}) => dashed)).toEqual([false, false, false]);
    // a chain is a column
    expect(new Set(geometry.nodes.map(({x}) => x)).size).toBe(1);
  });

  test('an access point on an access point is meshed, and a switch on an access point is wired', () => {
    const geometry = mapLayout([
      device('gw', 'gateway', 1, null),
      device('sw', 'switch', 2, 3),
      device('ap1', 'ap', 3, 1),
      device('ap2', 'ap', 4, 3),
    ]);
    expect(edge(geometry, 'ap2')?.dashed).toBe(true);
    expect(edge(geometry, 'sw')?.dashed).toBe(false);
  });

  test('a cycle is broken at the first repeat: its first device hangs under the gateway on a dashed line, and the rest hang under it', () => {
    const geometry = mapLayout([
      device('gw', 'gateway', 1, null),
      device('swa', 'switch', 2, 4),
      device('swb', 'switch', 4, 2),
    ]);
    expect(geometry.edges).toEqual([
      {from: 'gw', to: 'swa', dashed: true},
      {from: 'swa', to: 'swb', dashed: false},
    ]);
  });

  test('a cycle that a device leads into, without being in it, is broken at the first device the walk meets twice', () => {
    const geometry = mapLayout([
      device('gw', 'gateway', 1, null),
      device('ap', 'ap', 5, 4),
      device('swa', 'switch', 2, 4),
      device('swb', 'switch', 4, 2),
    ]);
    // from the access point: swb, then swa, then swb again
    expect(edge(geometry, 'swb')).toEqual({from: 'gw', to: 'swb', dashed: true});
    expect(edge(geometry, 'ap')).toEqual({from: 'swb', to: 'ap', dashed: false});
    expect(edge(geometry, 'swa')).toEqual({from: 'swb', to: 'swa', dashed: false});
    expect([layer(geometry, 'swb'), layer(geometry, 'ap'), layer(geometry, 'swa')]).toEqual([1, 2, 2]);
  });

  test('a device that is its own uplink is an orphan', () => {
    const geometry = mapLayout([device('gw', 'gateway', 1, null), device('ap', 'ap', 3, 3)]);
    expect(edge(geometry, 'ap')).toEqual({from: 'gw', to: 'ap', dashed: true});
  });

  test('the gateway’s own uplink is ignored, and a second gateway is an orphan', () => {
    const geometry = mapLayout([device('gw', 'gateway', 1, 2), device('gw2', 'gateway', 2, null)]);
    expect(geometry.nodes.map(({id}) => id)).toEqual(['gw', 'gw2']);
    expect(edge(geometry, 'gw2')).toEqual({from: 'gw', to: 'gw2', dashed: true});
    expect(edge(geometry, 'gw')).toBeUndefined();
  });

  test('a device with no MAC cannot be an uplink', () => {
    const geometry = mapLayout([
      device('gw', 'gateway', 1, null),
      {...device('sw', 'switch', 2, 1), mac: null},
      device('ap', 'ap', 3, null),
    ]);
    expect(edge(geometry, 'sw')).toEqual({from: 'gw', to: 'sw', dashed: false});
    expect(edge(geometry, 'ap')).toEqual({from: 'gw', to: 'ap', dashed: true});
  });

  test('siblings keep the order the devices come in, and a wider layer makes the drawing wider', () => {
    const geometry = mapLayout([
      device('gw', 'gateway', 1, null),
      device('ap1', 'ap', 3, 1),
      device('ap2', 'ap', 4, 1),
      device('ap3', 'ap', 5, 1),
    ]);
    const [a, b, c] = rowOf(geometry, 'ap1', 'ap2', 'ap3');
    expect(a).toBeLessThan(b);
    expect(b).toBeLessThan(c);
    expect(node(geometry, 'gw').x).toBe(b);
    expect(geometry.width).toBe(3 * MAP_NODE.width + 2 * 16 + 8);
  });

  test('an offline device keeps its place and says so', () => {
    const geometry = mapLayout([device('gw', 'gateway', 1, null), device('ap', 'ap', 3, 1, 'offline')]);
    expect(node(geometry, 'ap').state).toBe('offline');
    expect(layer(geometry, 'ap')).toBe(1);
  });
});

describe('edgePath', () => {
  const from = {id: 'a', x: 4, y: 4, kind: 'gateway', label: 'a', state: 'online'} as const;
  const below = {id: 'b', x: 4, y: 96, kind: 'switch', label: 'b', state: 'online'} as const;
  const aside = {id: 'c', x: 156, y: 96, kind: 'ap', label: 'c', state: 'online'} as const;

  test('a child straight under its parent is a straight line from the parent’s bottom to the child’s top', () => {
    expect(edgePath(from, below)).toBe(`M${4 + MAP_NODE.width / 2} ${4 + MAP_NODE.height}V${96}`);
  });

  test('a child to the side is an elbow that turns half way between the layers', () => {
    const middle = 4 + MAP_NODE.height + (96 - 4 - MAP_NODE.height) / 2;
    expect(edgePath(from, aside)).toBe(
      `M${4 + MAP_NODE.width / 2} ${4 + MAP_NODE.height}V${middle}H${156 + MAP_NODE.width / 2}V96`,
    );
  });
});

describe('mapSentence', () => {
  const house = (language: 'en' | 'fr') => depsOf(fullHouse, language);
  const geometry = mapLayout(networkOf(storeOf(fullHouse))!.unifi!.devices);

  test('in English: what hangs off what, and the one that is meshed', () => {
    const {t, fmt} = house('en');
    expect(mapSentence(geometry, t, fmt)).toBe(
      'Network map: Gateway connects Switch. Switch connects Hall AP, Upstairs AP. Hall AP has Garden AP meshed to it, with no cable.',
    );
  });

  test('in French: the same, in the profile’s words', () => {
    const {t, fmt} = house('fr');
    expect(mapSentence(geometry, t, fmt)).toBe(
      'Carte du réseau : Gateway relie Switch. Switch relie Hall AP et Upstairs AP. Hall AP a Garden AP en maillage, sans câble.',
    );
  });

  test('an offline device is named, one or several', () => {
    const {t, fmt} = house('en');
    const one = mapLayout([
      device('Gateway', 'gateway', 1, null),
      device('Hall AP', 'ap', 3, 1, 'offline'),
      device('Spare AP', 'ap', 4, 1),
    ]);
    expect(mapSentence(one, t, fmt)).toBe('Network map: Gateway connects Hall AP, Spare AP. Hall AP is offline.');
    const two = mapLayout([
      device('Gateway', 'gateway', 1, 'aa:bb:cc:00:00:99', 'offline'),
      device('Hall AP', 'ap', 3, 1, 'offline'),
    ]);
    expect(mapSentence(two, t, fmt)).toBe('Network map: Gateway connects Hall AP. Gateway, Hall AP are offline.');
    const fr = house('fr');
    expect(mapSentence(one, fr.t, fr.fmt)).toBe(
      'Carte du réseau : Gateway relie Hall AP et Spare AP. Hall AP est hors ligne.',
    );
    expect(mapSentence(two, fr.t, fr.fmt)).toBe(
      'Carte du réseau : Gateway relie Hall AP. Gateway et Hall AP sont hors ligne.',
    );
  });

  test('a device whose uplink is unknown is said to be under the gateway', () => {
    const {t, fmt} = house('en');
    const lost = mapLayout([device('Gateway', 'gateway', 1, null), device('Spare AP', 'ap', 3, null)]);
    expect(mapSentence(lost, t, fmt)).toBe('Network map: Uplink unknown, under Gateway: Spare AP.');
    const fr = house('fr');
    expect(mapSentence(lost, fr.t, fr.fmt)).toBe('Carte du réseau : Liaison inconnue, sous Gateway : Spare AP.');
  });

  test('a gateway alone, and a house with no map', () => {
    const {t, fmt} = house('en');
    expect(mapSentence(mapLayout([device('Gateway', 'gateway', 1, null)]), t, fmt)).toBe(
      'Network map: Gateway has nothing connected to it.',
    );
    expect(mapSentence(mapLayout([]), t, fmt)).toBe('');
    const fr = house('fr');
    expect(mapSentence(mapLayout([device('Gateway', 'gateway', 1, null)]), fr.t, fr.fmt)).toBe(
      'Carte du réseau : Gateway n’a rien de branché.',
    );
  });

  test('several meshed access points on one are one clause', () => {
    const {t, fmt} = house('en');
    const mesh = mapLayout([
      device('Gateway', 'gateway', 1, null),
      device('Hall AP', 'ap', 3, 1),
      device('Garden AP', 'ap', 4, 3),
      device('Shed AP', 'ap', 5, 3),
    ]);
    expect(mapSentence(mesh, t, fmt)).toBe(
      'Network map: Gateway connects Hall AP. Hall AP has Garden AP, Shed AP meshed to it, with no cable.',
    );
  });
});
