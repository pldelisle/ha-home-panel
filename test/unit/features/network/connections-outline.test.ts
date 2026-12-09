// The connection map's outline on a phone (spec 54, ticket 5), at its pure seam: the connection test house, unfolded, as groups of rows. The element is tested in the browser (test/e2e/network-connections-phone.spec.ts).
import {describe, expect, test} from 'vitest';
import {registriesOf} from '../../../../src/core/registry.ts';
import {nodeIcons} from '../../../../src/features/network/connections/icons.ts';
import {connectionView, searchOf} from '../../../../src/features/network/connections/model.ts';
import {keptFor, outlineOf, type OutlineGroup} from '../../../../src/features/network/connections/outline.ts';
import {connectionTreeOf} from '../../../../src/features/network/connections/source.ts';
import * as connections from '../../../houses/connections.mjs';
import {fakeHass} from '../../fake-hass.ts';
import {depsOf, storeOf} from '../media/support.ts';

const hass = fakeHass.fromHouse(connections);
const store = storeOf(hass);
const {t} = store;
const tree = connectionTreeOf(store, null)!;
const registries = registriesOf(hass);
// the outline folds nothing: every node is open
const unfolded = (filter?: Parameters<typeof connectionView>[1]) =>
  connectionView(tree, {...filter, open: new Set(tree.nodes.map(({id}) => id))});
const outline = (view = unfolded(), keep?: ReadonlySet<string>) =>
  outlineOf(view, nodeIcons(view, registries, hass.states), t, keep);
const group = (key: OutlineGroup['key'], o = outline()) => o.groups.find(g => g.key === key)!;
const names = (g: OutlineGroup): string[] => {
  const walk = (rows: OutlineGroup['rows']): string[] => rows.flatMap(row => [row.name, ...walk(row.rows)]);
  return walk(g.rows);
};

describe('the outline', () => {
  test('says Home Assistant first, then a group for each branch, in the approved order, with its count', () => {
    const o = outline();
    expect(o.home).toEqual({title: 'Home Assistant', sub: 'Every path ends here'});
    expect(o.groups.map(g => [g.title, g.count])).toEqual([
      ['Thread', 3],
      ['Gateway and equipment', 11],
      ['Thread, path unknown', 2],
      ['Zigbee', 5],
      ['Bluetooth', 3],
      ['Ethernet, path unknown', 2],
      ['Wi-Fi, path unknown', 1],
      ['Local network', 1],
      ['Cloud', 4],
    ]);
  });

  test('every device of the house is in one group, once', () => {
    const all = outline().groups.flatMap(names);
    expect(all).toHaveLength(tree.counts.total);
    expect(new Set(all).size).toBe(all.length);
  });

  test('nests a border router’s devices under it, and says what it is and how many hang below it', () => {
    const [speaker] = group('thread').rows;
    expect(speaker).toMatchObject({name: 'Den speaker', sub: 'Border router · 2 devices', link: 'thread', icon: 'spk'});
    expect(speaker.rows.map(row => [row.name, row.via, row.sub, row.stateWord])).toEqual([
      ['Hall motion', 'thread', 'Thread', 'Online'],
      ['Kitchen bulb', 'thread', 'Thread', 'Online'],
    ]);
    expect(speaker.rows[1].icon).toBe('bulb');
  });

  test('keeps the equipment’s own tree, the Thread devices with no border router apart, and an offline device says so', () => {
    expect(names(group('equipment'))).toEqual([
      'Gateway',
      'Main switch',
      'Hallway AP',
      'Garage AP',
      'Den tablet',
      'Guest phone',
      'Hall camera',
      'Pantry display',
      'Upstairs AP',
      'Desk lamp',
      'Study laptop',
    ]);
    const [gateway] = group('equipment').rows;
    expect(gateway.rows[0].name).toBe('Main switch');
    const unknown = group('threadUnknown');
    expect(unknown).toMatchObject({line: 'unknown', link: 'thread'});
    expect(unknown.rows.map(row => [row.name, row.via, row.state, row.stateWord])).toEqual([
      ['Front door', 'unknown', 'online', 'Online'],
      ['Side door', 'unknown', 'offline', 'Offline'],
    ]);
  });

  test('a client of the equipment hangs under its access point; one whose access point or port is not known is in the group of its link, path unknown', () => {
    const [gateway] = group('equipment').rows;
    const upstairs = gateway.rows[0].rows.find(row => row.name === 'Upstairs AP')!;
    expect(upstairs.rows.map(row => [row.name, row.via, row.sub])).toEqual([
      ['Desk lamp', 'wifi', 'Wi-Fi'],
      ['Study laptop', 'wifi', 'Wi-Fi'],
    ]);
    expect(group('equipment').line).toBe('ethernet');
    for (const [key, rows] of [
      ['ethernet', ['Office desktop', 'Printer']],
      ['wifi', ['Guest tablet']],
    ] as const) {
      expect(group(key)).toMatchObject({line: 'unknown', link: key});
      expect(group(key).rows.map(row => [row.name, row.via])).toEqual(rows.map(name => [name, 'unknown']));
    }
  });

  test('says its words in French', async () => {
    const {fr} = await import('../../../../src/core/i18n/fr.ts');
    const view = unfolded();
    const o = outlineOf(view, nodeIcons(view, registries, hass.states), depsOf(hass, 'fr').t);
    expect(o.groups.map(g => g.title)).toEqual([
      'Thread',
      'Passerelle et équipement',
      'Thread, chemin inconnu',
      'Zigbee',
      'Bluetooth',
      'Filaire, chemin inconnu',
      'Wi-Fi, chemin inconnu',
      'Réseau local',
      'Nuage',
    ]);
    expect(o.home.sub).toBe(fr['network.connections.home.sub']);
  });
});

describe('the outline under a filter or a search', () => {
  test('a filter keeps its matches and the devices above them, and a group with none is not drawn', () => {
    const o = outline(unfolded({filter: {offline: true}}));
    expect(o.groups.map(g => [g.key, names(g)])).toEqual([
      ['threadUnknown', ['Side door']],
      ['cloud', ['Garden station']],
    ]);
    const thread = outline(unfolded({filter: {links: new Set(['thread'])}}));
    // a match keeps its hub: Hall motion's border router is there too
    expect(names(group('thread', thread))).toEqual(['Den speaker', 'Hall motion', 'Kitchen bulb']);
  });

  test('a search keeps each match and the nodes above it', () => {
    const view = unfolded();
    const matches = searchOf(tree, 'kitchen');
    expect(matches).toEqual(['t_bulb']);
    const keep = keptFor(view, matches);
    expect([...keep].sort()).toEqual(['@home', 't_bulb', 't_speaker']);
    const o = outline(view, keep);
    expect(o.groups.map(g => [g.key, names(g), g.count])).toEqual([['thread', ['Den speaker', 'Kitchen bulb'], 2]]);
    expect(outline(view, keptFor(view, searchOf(tree, 'no such device'))).groups).toEqual([]);
  });

  test('a match a count node would hide has its row: the outline folds nothing', () => {
    const view = unfolded();
    expect(view.nodes.some(node => node.role === 'count')).toBe(false);
    expect(names(group('zigbee', outline(view, keptFor(view, ['z_blind']))))).toEqual(['Zigbee hub', 'Den blind']);
  });
});
