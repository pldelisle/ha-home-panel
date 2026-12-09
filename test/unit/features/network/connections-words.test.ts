// The connection map's words (spec 54, ticket 2): nodeWords, pathWords and connectionSentence, in English and Québec French, over nodes built by hand and a small house's counts.
// Pure: the catalog is the store's `t`, and nothing reads the clock.
import {describe, expect, test} from 'vitest';
import type {Link} from '../../../../src/features/network/connections/link.ts';
import {
  HOME_ID,
  type ConnectionCounts,
  type ConnectionNode,
  type PathStep,
} from '../../../../src/features/network/connections/model.ts';
import {
  captionWord,
  connectionSentence,
  linkWord,
  nodeWords,
  pathWords,
} from '../../../../src/features/network/connections/words.ts';
import {depsOf, fullHouse, type Language} from '../media/support.ts';

const node = (fields: Partial<ConnectionNode>): ConnectionNode => ({
  id: 'x',
  role: 'device',
  name: 'Kitchen bulb',
  link: 'thread',
  branch: null,
  via: 'thread',
  state: 'online',
  lastSeen: null,
  coordinator: false,
  parent: HOME_ID,
  children: [],
  devices: 0,
  depth: 1,
  fold: null,
  opens: null,
  ...fields,
});

const counts = (total: number, offline: number, byLink: Partial<Record<Link, number>>): ConnectionCounts => ({
  total,
  offline,
  byLink: {ethernet: 0, wifi: 0, thread: 0, zigbee: 0, zwave: 0, bluetooth: 0, cloud: 0, network: 0, ...byLink},
});

describe.each<[Language]>([['en'], ['fr']])('words in %s', language => {
  const {t} = depsOf(fullHouse, language);
  const fr = language === 'fr';

  test('Home Assistant and its sub-line', () => {
    expect(nodeWords(node({role: 'home', name: null, link: null}), t)).toEqual({
      title: 'Home Assistant',
      sub: fr ? 'Tous les chemins aboutissent ici' : 'Every path ends here',
    });
  });

  test('a device: its name, and under it the link, the offline word or what it is', () => {
    expect(nodeWords(node({}), t)).toEqual({title: 'Kitchen bulb', sub: 'Thread'});
    expect(nodeWords(node({link: 'ethernet', name: 'Main switch'}), t).sub).toBe(fr ? 'Filaire' : 'Ethernet');
    expect(nodeWords(node({state: 'offline'}), t).sub).toBe(fr ? 'Hors ligne' : 'Offline');
    expect(nodeWords(node({coordinator: true}), t).sub).toBe(fr ? 'Routeur de périphérie' : 'Border router');
    expect(nodeWords(node({coordinator: true, link: 'zigbee'}), t).sub).toBe(fr ? 'Coordonnateur' : 'Coordinator');
    expect(nodeWords(node({role: 'equipment', link: 'wifi', name: 'Garage AP'}), t)).toEqual({
      title: 'Garage AP',
      sub: 'Wi-Fi',
    });
  });

  test('a group: its name and how many devices; the Thread group says its path is unknown; the cloud counts services', () => {
    expect(nodeWords(node({role: 'group', name: null, link: null, branch: 'zigbee', devices: 7}), t)).toEqual({
      title: 'Zigbee',
      sub: fr ? '7 appareils' : '7 devices',
    });
    expect(nodeWords(node({role: 'group', name: null, link: null, branch: 'thread', devices: 2}), t)).toEqual({
      title: fr ? 'Groupe Thread' : 'Thread group',
      sub: fr ? 'Chemin inconnu' : 'Path unknown',
    });
    expect(nodeWords(node({role: 'group', name: null, link: null, branch: 'cloud', devices: 4}), t)).toEqual({
      title: fr ? 'Nuage' : 'Cloud',
      sub: fr ? '4 services' : '4 services',
    });
    expect(nodeWords(node({role: 'group', name: null, link: null, branch: 'network', devices: 1}), t)).toEqual({
      title: fr ? 'Réseau local' : 'Local network',
      sub: fr ? '1 appareil' : '1 device',
    });
  });

  test('a count node: how many devices and, under it, how they connect', () => {
    const count = (link: Link | null, n: number) => nodeWords(node({role: 'count', name: null, link, devices: n}), t);
    expect(count('wifi', 11)).toEqual({title: fr ? '11 appareils' : '11 devices', sub: fr ? 'en Wi-Fi' : 'on Wi-Fi'});
    expect(count('ethernet', 5)).toEqual({title: fr ? '5 appareils' : '5 devices', sub: fr ? 'filaires' : 'wired'});
    expect(count('zigbee', 1)).toEqual({title: fr ? '1 appareil' : '1 device', sub: 'Zigbee'});
    expect(count(null, 3).sub).toBe('');
  });

  test('the word of a link', () => {
    expect(linkWord('cloud', t)).toBe(fr ? 'Nuage' : 'Cloud');
    expect(linkWord('network', t)).toBe(fr ? 'Réseau local' : 'Local network');
  });

  test('the caption of a column', () => {
    expect(captionWord('equipment', t)).toBe(fr ? 'Équipement et clients' : 'Equipment and clients');
    expect(captionWord('thread', t)).toBe('Thread');
    expect(captionWord('cloud', t)).toBe(fr ? 'Nuage' : 'Cloud');
  });

  const home: PathStep = {id: HOME_ID, via: null};
  const byId = new Map<string, ConnectionNode>([
    ['kb', node({id: 'kb', name: 'Kitchen bulb'})],
    ['den', node({id: 'den', name: 'Den speaker', role: 'device'})],
    ['sw', node({id: 'sw', name: 'Main switch', role: 'equipment'})],
    ['gw', node({id: 'gw', name: 'Gateway', role: 'equipment'})],
    ['@group:thread', node({id: '@group:thread', role: 'group', name: null, branch: 'thread'})],
    ['@group:cloud', node({id: '@group:cloud', role: 'group', name: null, branch: 'cloud'})],
    ['fd', node({id: 'fd', name: 'Front door'})],
    ['ca', node({id: 'ca', name: 'Car'})],
    [HOME_ID, node({id: HOME_ID, role: 'home', name: null})],
  ]);

  test('the path in words: the device, over its link, through the router, to Home Assistant', () => {
    const path: PathStep[] = [{id: 'kb', via: 'thread'}, {id: 'den', via: 'network'}, home];
    expect(pathWords(path, byId, t)).toBe(
      fr
        ? 'Kitchen bulb, sur Thread, en passant par Den speaker, jusqu’à Home Assistant'
        : 'Kitchen bulb, over Thread, through Den speaker, to Home Assistant',
    );
  });

  test('every hop says its link but the local network, which says nothing', () => {
    const path: PathStep[] = [{id: 'kb', via: 'wifi'}, {id: 'sw', via: 'ethernet'}, {id: 'gw', via: 'network'}, home];
    expect(pathWords(path, byId, t)).toBe(
      fr
        ? 'Kitchen bulb, en Wi-Fi, en passant par Main switch, par câble, en passant par Gateway, jusqu’à Home Assistant'
        : 'Kitchen bulb, over Wi-Fi, through Main switch, over Ethernet, through Gateway, to Home Assistant',
    );
  });

  test('a path the house does not know says so, and a group is no hop to name', () => {
    const path: PathStep[] = [{id: 'fd', via: 'unknown'}, {id: '@group:thread', via: 'unknown'}, home];
    expect(pathWords(path, byId, t)).toBe(
      fr ? 'Front door, chemin inconnu, jusqu’à Home Assistant' : 'Front door, path unknown, to Home Assistant',
    );
    const cloud: PathStep[] = [{id: 'ca', via: 'cloud'}, {id: '@group:cloud', via: 'cloud'}, home];
    expect(pathWords(cloud, byId, t)).toBe(
      fr ? 'Car, par le nuage, jusqu’à Home Assistant' : 'Car, through the cloud, to Home Assistant',
    );
  });

  test('Home Assistant alone, and no path, say nothing', () => {
    expect(pathWords([home], byId, t)).toBe('');
    expect(pathWords([], byId, t)).toBe('');
  });

  test('the sentence a screen reader hears: the count of every link that has devices, then the offline ones', () => {
    const house = counts(42, 2, {ethernet: 6, wifi: 14, thread: 9, zigbee: 7, bluetooth: 3, cloud: 4});
    expect(connectionSentence(house, t)).toBe(
      fr
        ? '42 appareils : 6 par câble, 14 en Wi-Fi, 9 sur Thread, 7 Zigbee, 3 Bluetooth, 4 par le nuage ; 2 sont hors ligne'
        : '42 devices: 6 by cable, 14 on Wi-Fi, 9 over Thread, 7 Zigbee, 3 Bluetooth, 4 through the cloud; 2 are offline',
    );
  });

  test('a link with no device is left out, one offline device is one, and no offline device adds nothing', () => {
    expect(connectionSentence(counts(3, 1, {zwave: 2, network: 1}), t)).toBe(
      fr
        ? '3 appareils : 2 Z-Wave, 1 sur le réseau local ; 1 est hors ligne'
        : '3 devices: 2 Z-Wave, 1 on the local network; 1 is offline',
    );
    expect(connectionSentence(counts(1, 0, {cloud: 1}), t)).toBe(
      fr ? '1 appareil : 1 par le nuage' : '1 device: 1 through the cloud',
    );
  });

  test('a house with no device has nothing to say but that', () => {
    expect(connectionSentence(counts(0, 0, {}), t)).toBe(fr ? 'Aucun appareil à afficher' : 'No device to show');
  });
});
