// Where the Thread devices hang on the connection map (spec 56, "The connection map"): `threadPlacement` over literal nodes, and the connection tree of the Thread test house with and without the integration's parents.
import {describe, expect, test} from 'vitest';
import {fakeHass} from '../../fake-hass.ts';
import {readingOf, depsOf, NOW} from '../media/support.ts';
import * as threadHouse from '../../../houses/thread.mjs';
import {NAMEABLE_HUB, UNNAMED_HUB} from '../../../houses/thread.mjs';
import {HOME_ID, connectionTree, pathOf} from '../../../../src/features/network/connections/model.ts';
import {routerNodeId, threadPlacement} from '../../../../src/features/network/connections/thread.ts';
import {layoutEdgesOf} from './connections-layout-support.ts';
import {pathWords} from '../../../../src/features/network/connections/words.ts';
import {stripOf} from '../../../../src/features/network/connections/strip.ts';
import {nodeWords} from '../../../../src/features/network/connections/words.ts';
import {routerName} from '../../../../src/features/network/thread/model.ts';
import {
  threadRssi,
  type ThreadInputs,
  type ThreadLink,
  type ThreadNode,
} from '../../../../src/providers/thread-rssi.ts';

const link = (
  peerId: string | null,
  rssi: number | null,
  reverseRssi: number | null,
  extra: Partial<ThreadLink> = {},
): ThreadLink => ({
  peerId,
  peer: peerId,
  address: null,
  peerRole: 'router',
  rssi,
  reverseRssi,
  lqi: 3,
  errorRate: 0,
  quality: null,
  parent: false,
  nextHopFor: [],
  ...extra,
});
const node = (id: string, role: ThreadNode['role'], links: ThreadLink[]): ThreadNode => ({
  id,
  entityId: `sensor.${id}`,
  deviceId: `d_${id}`,
  name: id,
  area: '',
  role,
  status: 'ok',
  readAt: null,
  since: null,
  links,
  radioNeighbors: null,
  weakestRssi: null,
  weakestPeer: null,
  weakestPeerId: null,
  trelCount: null,
});
const inputs = (nodes: ThreadNode[], routers: ThreadInputs['routers'] = []): ThreadInputs => ({
  nodes,
  routers,
  signals: [],
});
const drawn = (nodes: ThreadNode[]) => new Set(nodes.map(entry => entry.deviceId as string));
const hub = (address: string, rssi: number, reverseRssi: number) =>
  link(null, rssi, reverseRssi, {address, peerRole: 'border_router'});

describe('threadPlacement', () => {
  test('an end device hangs off its confirmed parent, rated by that link', () => {
    const nodes = [
      node('bulb', 'end_device', [link('lamp', -80, -80), link('den', -60, -60, {parent: true})]),
      node('lamp', 'router', []),
      node('den', 'border_router', []),
    ];
    expect(threadPlacement(inputs(nodes), drawn(nodes)).parents.get('d_bulb')).toEqual({
      parent: 'd_den',
      signal: 'good',
    });
  });

  test('a router hangs off the border router or router it has the strongest link to, outward from the border routers, so no router is left without a path', () => {
    const nodes = [
      node('den', 'border_router', [link('a', -70, -70)]),
      node('a', 'router', [link('den', -70, -70), link('b', -60, -60)]),
      node('b', 'router', [link('a', -60, -60), link('c', -55, -55)]),
      node('c', 'router', [link('b', -55, -55), link('den', -88, -88)]),
    ];
    const {parents} = threadPlacement(inputs(nodes), drawn(nodes));
    expect([...parents].map(([id, {parent}]) => [id, parent])).toEqual([
      ['d_a', 'd_den'],
      ['d_b', 'd_a'],
      ['d_c', 'd_b'],
    ]);
  });

  test('a router that hears two border routers takes the stronger, and the weaker of the two readings of a link is its strength', () => {
    const nodes = [
      node('den', 'border_router', []),
      node('r', 'router', [link('den', -60, -90), link(null, -70, -72, {address: UNNAMED_HUB})]),
    ];
    const placement = threadPlacement(inputs(nodes, [{id: 'x', address: UNNAMED_HUB, name: null}]), drawn(nodes));
    expect(placement.parents.get('d_r')).toEqual({parent: routerNodeId(UNNAMED_HUB), signal: 'good'});
  });

  test('a border router the integration only knows by its address is a node of its own, once, with the devices that hear it under it', () => {
    const nodes = [
      node('r', 'router', [hub(UNNAMED_HUB, -70, -72)]),
      node('e', 'sleepy', [link(null, -70, -72, {address: UNNAMED_HUB, parent: true})]),
    ];
    const placement = threadPlacement(inputs(nodes, [{id: 'x', address: UNNAMED_HUB, name: null}]), drawn(nodes));
    expect(placement.routers.map(router => router.address)).toEqual([UNNAMED_HUB]);
    expect(placement.parents.get('d_e')?.parent).toBe(routerNodeId(UNNAMED_HUB));
    expect(placement.parents.get('d_r')?.parent).toBe(routerNodeId(UNNAMED_HUB));
  });

  test('a link over the local network (TREL) places nothing, and a parent that is not drawn is never invented', () => {
    const nodes = [
      node('den', 'border_router', [hub(UNNAMED_HUB, -70, -70)]),
      node('r', 'router', [link('den', null, null, {quality: 'trel'})]),
      node('e', 'end_device', [link('hidden', -60, -60, {parent: true})]),
    ];
    const placement = threadPlacement(inputs(nodes), drawn(nodes));
    expect(placement.parents.has('d_r')).toBe(false);
    expect(placement.parents.has('d_e')).toBe(false);
  });

  test('a router with no way to a border router is left where it is, and a cycle of two routers is never made', () => {
    const nodes = [node('a', 'router', [link('b', -60, -60)]), node('b', 'router', [link('a', -60, -60)])];
    expect(threadPlacement(inputs(nodes), drawn(nodes)).parents.size).toBe(0);
  });
});

describe('the tree of the Thread test house', () => {
  const hass = fakeHass.fromHouse(threadHouse);
  const {states, registries, names} = readingOf(hass);
  const thread = threadRssi(states, registries, names, {network: {thread: {names: {}}}}) as ThreadInputs;
  const {t, fmt} = depsOf(hass, 'en');
  const withThread = connectionTree({
    registries,
    states,
    manifests: null,
    unifi: null,
    names,
    thread: {inputs: thread, routerName: router => routerName(router, t)},
  });
  const without = connectionTree({registries, states, manifests: null, unifi: null, names});
  const parentOf = (tree: typeof withThread, id: string) => tree.byId.get(id)?.parent;

  test('a device the integration reports hangs off its parent, over Thread, rated by that link', () => {
    expect(parentOf(withThread, 't_garage')).toBe('t_lamp');
    expect(withThread.byId.get('t_garage')).toMatchObject({via: 'thread', signal: 'weak', link: 'thread'});
    expect(parentOf(withThread, 't_bulb')).toBe('t_speaker');
    expect(withThread.byId.get('t_bulb')?.signal).toBe('good');
  });

  test('a router hangs off the border router or router it hears best, outward from the border routers, and an end device off its parent', () => {
    expect(parentOf(withThread, 't_lamp')).toBe(routerNodeId(UNNAMED_HUB));
    // the connection-map house has the Den speaker as a radio coordinator, which keeps its place under Home Assistant
    expect(parentOf(withThread, 't_speaker')).toBe(HOME_ID);
    expect(parentOf(withThread, 't_repeater')).toBe('t_speaker');
    expect(parentOf(withThread, 't_front')).toBe('t_repeater');
    expect(parentOf(withThread, 't_motion')).toBe('t_repeater');
    expect(parentOf(withThread, 't_attic')).toBe('t_lamp');
  });

  test('a border router known by its address is a node of its own under the Thread group, called by the last four digits', () => {
    const unnamed = withThread.byId.get(routerNodeId(UNNAMED_HUB));
    expect(unnamed).toMatchObject({
      role: 'device',
      name: 'Border router ·3a1f',
      coordinator: true,
      parent: '@group:thread',
      link: 'thread',
    });
    expect(withThread.byId.get(routerNodeId(NAMEABLE_HUB))?.name).toBe('Border router ·90b2');
  });

  test('a Matter device the integration calls a border router is drawn as a coordinator', () => {
    const otbr: ThreadInputs = {
      ...thread,
      nodes: thread.nodes.map(entry => (entry.deviceId === 't_speaker' ? {...entry, role: 'border_router'} : entry)),
    };
    const tree = connectionTree({
      registries,
      states,
      manifests: null,
      unifi: null,
      names,
      thread: {inputs: otbr, routerName: router => routerName(router, t)},
    });
    expect(tree.byId.get('t_speaker')?.coordinator).toBe(true);
  });

  test('a device the integration does not report keeps the Thread group and the line that says the path is unknown', () => {
    expect(without.byId.get('t_garage')).toMatchObject({parent: '@group:thread', via: 'unknown', signal: null});
    expect(withThread.byId.get('t_bulb')).toMatchObject({parent: 't_speaker'});
    const outside = connectionTree({
      registries,
      states,
      manifests: null,
      unifi: null,
      names,
      thread: {
        inputs: {...thread, nodes: thread.nodes.filter(entry => entry.deviceId !== 't_garage')},
        routerName: router => routerName(router, t),
      },
    });
    expect(outside.byId.get('t_garage')).toMatchObject({parent: '@group:thread', via: 'unknown'});
  });

  test('a house without the integration is the tree it was', () => {
    expect(withThread.nodes.filter(entry => !entry.id.startsWith('@thread:')).length).toBeGreaterThanOrEqual(
      without.nodes.length,
    );
    expect(without.nodes.some(entry => entry.id.startsWith('@thread:'))).toBe(false);
    expect(without.nodes.every(entry => entry.signal === null)).toBe(true);
  });

  test('the path of a device says the routers it goes through, and a weak link is a word of its own', () => {
    expect(pathWords(pathOf(withThread, 't_garage'), withThread.byId, t)).toBe(
      'Garage door sensor, over Thread, through Bureau lamp, through Border router ·3a1f, path unknown, to Home Assistant',
    );
    expect(nodeWords(withThread.byId.get('t_garage')!, t).sub).toBe('Weak signal');
    expect(nodeWords(withThread.byId.get('t_bulb')!, t).sub).toBe('Thread');
    const strip = stripOf(withThread, 't_garage', registries, states, {t, fmt, now: NOW});
    expect(strip?.signal).toBe('Weak signal');
    expect(stripOf(withThread, 't_speaker', registries, states, {t, fmt, now: NOW})?.signal).toBeNull();
  });
});

describe('the lines of the drawing', () => {
  test('a line to a device that hears its parent weakly is marked weak, and no other is', () => {
    const hass = fakeHass.fromHouse(threadHouse);
    const {states, registries, names} = readingOf(hass);
    const {t} = depsOf(hass, 'en');
    const thread = threadRssi(states, registries, names, {network: {thread: {names: {}}}}) as ThreadInputs;
    const tree = connectionTree({
      registries,
      states,
      manifests: null,
      unifi: null,
      names,
      thread: {inputs: thread, routerName: router => routerName(router, t)},
    });
    const weak = layoutEdgesOf(tree)
      .filter(edge => edge.weak)
      .map(edge => edge.to);
    expect(weak).toEqual(['t_garage']);
  });
});
