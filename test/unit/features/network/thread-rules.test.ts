// The Thread signal rules (spec 56): how a link is rated, which link stands for a device, what needs attention, how the health tile reads. Pure functions over plain data, with made-up devices.
import {describe, expect, test} from 'vitest';
import type {ThreadLink, ThreadNode} from '../../../../src/providers/thread-rssi.ts';
import {
  countLinks,
  lastRead,
  linkTo,
  mainLink,
  needsAttention,
  rateDbm,
  rateLink,
  tailOf,
  tally,
  threadHealth,
  weakestDbm,
} from '../../../../src/features/network/thread/rules.ts';

const link = (
  peerId: string,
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
const node = (
  id: string,
  role: ThreadNode['role'],
  links: ThreadLink[],
  status: ThreadNode['status'] = 'ok',
): ThreadNode => ({
  id,
  entityId: `sensor.${id}`,
  deviceId: id,
  name: id,
  area: '',
  role,
  status,
  readAt: 1000,
  since: 1000,
  links,
  radioNeighbors: null,
  weakestRssi: null,
  weakestPeer: null,
  weakestPeerId: null,
  trelCount: null,
});

describe('rating', () => {
  test('is the weaker of the measured directions: good from -75, fair to -85, weak below', () => {
    expect(rateDbm(-75, -60)).toBe('good');
    expect(rateDbm(-60, -76)).toBe('fair');
    expect(rateDbm(-85, -85)).toBe('fair');
    expect(rateDbm(-86, -50)).toBe('weak');
    expect(rateDbm(-90, null)).toBe('weak');
    expect(rateDbm(null, -70)).toBe('good');
    expect(rateDbm(null, null)).toBe('unknown');
  });

  test('a link takes the integration’s own quality when it gives one, and a LAN link is not rated', () => {
    expect(rateLink(link('a', -90, -90, {quality: 'good'}))).toBe('good');
    expect(rateLink(link('a', -60, -60, {quality: 'poor'}))).toBe('weak');
    expect(rateLink(link('a', -60, -60, {quality: 'trel'}))).toBe('lan');
    expect(rateLink(link('a', -60, -90, {quality: 'unknown'}))).toBe('unknown');
    expect(rateLink(link('a', -60, -90))).toBe('weak');
    expect(weakestDbm(link('a', -60, -90))).toBe(-90);
    expect(weakestDbm(link('a', null, null))).toBeNull();
  });
});

describe('the link that stands for a device', () => {
  test('an end device’s is its confirmed parent, else the strongest it hears', () => {
    const parent = link('p', -80, -80, {parent: true});
    expect(mainLink(node('e', 'end_device', [link('q', -50, -50), parent]))).toBe(parent);
    const strongest = link('q', -50, -50);
    expect(mainLink(node('e', 'sleepy', [link('r', -70, -70), strongest]))).toBe(strongest);
  });

  test('a router’s is its weakest radio link that has a reading; a LAN link is never it', () => {
    const weakest = link('w', -88, -90);
    expect(
      mainLink(
        node('r', 'router', [
          link('a', -60, -60),
          weakest,
          link('t', null, null, {quality: 'trel'}),
          link('u', null, null),
        ]),
      ),
    ).toBe(weakest);
    expect(mainLink(node('r', 'router', [link('t', null, null, {quality: 'trel'})]))).toBeNull();
  });
});

describe('what needs attention', () => {
  test('a fair or weak link, an error rate of 10 % or more, or a device that does not answer; each device once, at its worst, the ones that do not answer first and then the weakest', () => {
    const inputs = {
      nodes: [
        node('good', 'end_device', [link('r', -60, -60, {parent: true})]),
        node('fair', 'end_device', [link('r', -80, -80, {parent: true})]),
        node('weak', 'end_device', [link('r', -90, -90, {parent: true})]),
        node('noisy', 'end_device', [link('r', -60, -60, {parent: true, errorRate: 12})]),
        node('mute', 'end_device', [link('r', -60, -60, {parent: true})], 'timeout'),
        node('lost', 'end_device', [], 'offline'),
        node('unmeasured', 'end_device', [], 'unmeasured'),
      ],
    };
    expect(needsAttention(inputs).map(({node: n, kind}) => [n.id, kind])).toEqual([
      ['mute', 'silent'],
      ['lost', 'silent'],
      ['weak', 'weak'],
      ['fair', 'fair'],
      ['noisy', 'errors'],
    ]);
  });

  test('a link both of its devices report is one problem, on the end device it is about', () => {
    const inputs = {
      nodes: [
        node('router', 'router', [link('sensor', -90, -88), link('border', -60, -60)]),
        node('sensor', 'sleepy', [link('router', -88, -90, {parent: true})]),
        node('border', 'border_router', [link('router', -60, -60)]),
      ],
    };
    expect(needsAttention(inputs).map(({node: n}) => n.id)).toEqual(['sensor']);
    expect(countLinks(inputs)).toEqual({good: 1, fair: 0, weak: 1, silent: 0});
  });

  test('a device that does not answer is counted there and nowhere else', () => {
    const inputs = {nodes: [node('mute', 'end_device', [link('r', -90, -90, {parent: true})], 'error')]};
    expect(countLinks(inputs)).toEqual({good: 0, fair: 0, weak: 0, silent: 1});
  });
});

describe('the health tile', () => {
  const end = (id: string, rssi: number, status: ThreadNode['status'] = 'ok') =>
    node(id, 'end_device', [link(`p_${id}`, rssi, rssi, {parent: true})], status);

  test('is good with no weak link and nothing not answering', () => {
    expect(threadHealth({nodes: [end('a', -60), end('b', -70)]})).toEqual({state: 'good', detail: null});
  });

  test('is fair with a fair link, one weak link, or a device that is not a router not answering, and says the worst', () => {
    expect(threadHealth({nodes: [end('a', -60), end('b', -80)]})).toEqual({
      state: 'fair',
      detail: {kind: 'fair', n: 1},
    });
    expect(threadHealth({nodes: [end('a', -90), end('b', -80)]})).toEqual({
      state: 'fair',
      detail: {kind: 'weak', n: 1},
    });
    expect(threadHealth({nodes: [end('a', -60, 'timeout')]})).toEqual({state: 'fair', detail: {kind: 'silent', n: 1}});
  });

  test('is poor with two weak links, or a router not answering', () => {
    expect(threadHealth({nodes: [end('a', -90), end('b', -91)]})).toEqual({
      state: 'poor',
      detail: {kind: 'weak', n: 2},
    });
    expect(threadHealth({nodes: [node('r', 'router', [], 'offline'), end('b', -60)]})).toEqual({
      state: 'poor',
      detail: {kind: 'routerSilent', n: 1},
    });
  });

  test('is unknown while every status sensor is unavailable, and with no device', () => {
    expect(threadHealth({nodes: []}).state).toBe('unknown');
    expect(threadHealth({nodes: [node('a', 'end_device', [], 'unknown')]}).state).toBe('unknown');
  });
});

describe('the counts and the small helpers', () => {
  test('the card counts the devices that are not border routers, and the border routers the integration names as one and the ones it only has an address for', () => {
    const nodes = [node('den', 'border_router', []), node('a', 'end_device', []), node('b', 'router', [])];
    expect(tally({nodes, routers: [{id: 'x', address: '0a1b2c3d4e5f3a1f', name: null}]})).toEqual({
      devices: 2,
      borderRouters: 2,
    });
  });

  test('an address ends in the four digits a border router is called by', () => {
    expect(tailOf('0a1b2c3d4e5f3a1f')).toBe('3a1f');
  });

  test('the card was read when the newest poll was written; never while none was', () => {
    expect(
      lastRead({
        nodes: [
          {...node('a', 'router', []), readAt: 5},
          {...node('b', 'router', []), readAt: 9},
          {...node('c', 'router', []), readAt: null},
        ],
      }),
    ).toBe(9);
    expect(lastRead({nodes: [{...node('a', 'router', []), readAt: null}]})).toBeNull();
  });

  test('a link is found by its peer’s id', () => {
    const entry = link('p', -70, -70);
    expect(linkTo(node('a', 'router', [entry]), 'p')).toBe(entry);
    expect(linkTo(node('a', 'router', [entry]), 'q')).toBeNull();
    expect(linkTo(node('a', 'router', [entry]), null)).toBeNull();
  });
});
