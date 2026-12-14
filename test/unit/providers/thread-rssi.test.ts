// threadRssi: which sensors are the integration's, how a status sensor becomes a node with its links, the peers it can only name by an address, and what a missing or odd attribute becomes.
// Houses of literal entities with made-up names, at the hass seam, and the Thread test house (test/houses/thread.mjs).
import {describe, expect, test} from 'vitest';
import {fakeHass} from '../fake-hass.ts';
import {houseOf, readingOf, type Player} from '../features/media/support.ts';
import * as threadHouse from '../../houses/thread.mjs';
import {NAMEABLE_HUB, UNNAMED_HUB} from '../../houses/thread.mjs';
import {threadRssi, threadRssiIds} from '../../../src/providers/thread-rssi.ts';

const NO_NAMES = {network: {thread: {names: {}}}};

const read = (house: ReturnType<typeof houseOf>, names: Record<string, string> = {}) => {
  const {states, registries, names: displayNames} = readingOf(house);
  return threadRssi(states, registries, displayNames, {network: {thread: {names}}});
};

const row = (device_id: string | null, key: string | null = null) => ({
  platform: 'thread_rssi',
  ...(device_id ? {device_id} : {}),
  ...(key ? {translation_key: key} : {}),
});
/** A status sensor on a device. */
const status = (
  id: string,
  device: string,
  state: string,
  attributes: Record<string, unknown> = {},
  deviceName = device,
): Player => [
  `sensor.${id}_status`,
  state,
  {thread_rssi: 'node', thread_rssi_id: `n_${id}`, device: deviceName, role: 'end_device', ...attributes},
  row(device, 'status'),
  {id: device, name: deviceName},
];
const link = (peer: string, extra: Record<string, unknown> = {}) => ({
  peer,
  peer_id: `n_${peer}`,
  peer_role: 'router',
  ...extra,
});

describe('threadRssiIds', () => {
  test('is every enabled sensor of the platform, and nothing else', () => {
    const house = houseOf([
      status('bulb', 'd1', 'ok'),
      ['sensor.other', '1', {}, {platform: 'matter', device_id: 'd1'}],
      ['sensor.off', '1', {}, {...row('d1'), disabled_by: 'user'}],
      ['light.bulb', 'on', {}, row('d1')],
    ]);
    expect(threadRssiIds(readingOf(house).registries)).toEqual(['sensor.bulb_status']);
  });
});

describe('threadRssi', () => {
  test('is null for a house without the integration, and for one whose sensors are no device’s status', () => {
    expect(
      read(houseOf([['light.bulb', 'on', {}, {platform: 'matter', device_id: 'd1'}, {id: 'd1', name: 'Bulb'}]])),
    ).toBeNull();
    expect(read(houseOf([['sensor.x_signal', '-70', {thread_rssi: 'signal', metric: 'rssi'}, row('d1')]]))).toBeNull();
  });

  test('reads a status sensor as a node: its device, area, role, status, moments and links', () => {
    const house = houseOf(
      [
        [
          'sensor.bulb_status',
          'ok',
          {
            thread_rssi: 'node',
            thread_rssi_id: 'n_bulb',
            device: 'Kitchen bulb',
            role: 'sleepy',
            links: [
              link('Den speaker', {
                rssi: -61,
                reverse_rssi: -64,
                lqi: 3,
                error_rate: 0.4,
                quality: 'good',
                parent: true,
                peer_role: 'border_router',
                next_hop_for: ['Hall repeater'],
              }),
            ],
          },
          {...row('d1', 'status')},
          {id: 'd1', name: 'Kitchen bulb', area_id: 'kitchen'},
        ],
        status('den', 'd2', 'ok', {role: 'border_router'}, 'Den speaker'),
      ],
      [],
      {kitchen: 'Kitchen'},
    );
    const inputs = read(house);
    const bulb = inputs?.nodes.find(node => node.id === 'n_bulb');
    expect(bulb).toMatchObject({
      entityId: 'sensor.bulb_status',
      deviceId: 'd1',
      name: 'Kitchen bulb',
      area: 'Kitchen',
      role: 'sleepy',
      status: 'ok',
    });
    expect(typeof bulb?.readAt).toBe('number');
    expect(bulb?.links).toEqual([
      {
        peerId: 'n_Den speaker',
        peer: 'Den speaker',
        address: null,
        peerRole: 'border_router',
        rssi: -61,
        reverseRssi: -64,
        lqi: 3,
        errorRate: 0.4,
        quality: 'good',
        parent: true,
        nextHopFor: ['Hall repeater'],
      },
    ]);
  });

  test('every status the integration has is read; a word it does not know is unknown', () => {
    const statuses = [
      'ok',
      'partial',
      'empty',
      'stale',
      'unmeasured',
      'not_polled',
      'timeout',
      'error',
      'offline',
      'source_down',
    ];
    const house = houseOf([...statuses.map((s, i) => status(`s${i}`, `d${i}`, s)), status('odd', 'dx', 'sulking')]);
    expect(read(house)?.nodes.map(node => node.status)).toEqual([...statuses, 'unknown']);
  });

  test('an unavailable status sensor the registry says is the integration’s status is still a node', () => {
    const house = houseOf([
      ['sensor.gone_status', 'unavailable', {}, row('d1', 'status'), {id: 'd1', name: 'Hall motion'}],
      ['sensor.gone_other', 'unavailable', {}, row('d1', 'something_else'), {id: 'd1', name: 'Hall motion'}],
    ]);
    const nodes = read(house)?.nodes;
    expect(nodes?.map(node => [node.id, node.name, node.status])).toEqual([
      ['sensor.gone_status', 'Hall motion', 'unknown'],
    ]);
  });

  test('a peer the integration gives as an address is a router of its own, named by the household’s config', () => {
    const house = houseOf([
      status(
        'lamp',
        'd1',
        'ok',
        {
          links: [
            link('? 00124b0000003a1f', {
              peer_id: 'peer_a',
              peer_role: 'border_router',
              rssi: -70,
              reverse_rssi: -72,
              parent: true,
            }),
          ],
        },
        'Bureau lamp',
      ),
    ]);
    const unnamed = read(house);
    expect(unnamed?.routers).toEqual([{id: 'peer_a', address: '00124b0000003a1f', name: null}]);
    expect(unnamed?.nodes[0].links[0]).toMatchObject({address: '00124b0000003a1f', peer: null, peerId: 'peer_a'});
    const named = read(house, {'00124b0000003a1f': 'Hall hub'});
    expect(named?.routers).toEqual([{id: 'peer_a', address: '00124b0000003a1f', name: 'Hall hub'}]);
    expect(named?.nodes[0].links[0].peer).toBe('Hall hub');
  });

  test('a link to a device that is a node carries that device’s display name', () => {
    const house = houseOf([
      status(
        'lamp',
        'd1',
        'ok',
        {links: [link('Whatever the integration says', {peer_id: 'n_den', rssi: -70})]},
        'Bureau lamp',
      ),
      status('den', 'd2', 'ok', {role: 'border_router'}, 'Den speaker'),
    ]);
    expect(read(house)?.nodes[0].links[0].peer).toBe('Den speaker');
  });

  test('tolerates what is missing or out of range: no number is invented, and a role or quality it does not know is not an error', () => {
    const house = houseOf([
      status('odd', 'd1', 'ok', {
        role: 'wizard',
        links: [
          'not a link',
          {
            peer: 'Den speaker',
            rssi: 12,
            reverse_rssi: '-70',
            lqi: 9,
            error_rate: -3,
            quality: 'splendid',
            peer_role: 7,
          },
          {peer: 'Hall repeater', rssi: -128, reverse_rssi: 0, lqi: 0, error_rate: 100},
        ],
        radio_neighbors: 'many',
      }),
    ]);
    const node = read(house)?.nodes[0];
    expect(node?.role).toBe('unknown');
    expect(node?.radioNeighbors).toBeNull();
    expect(node?.links).toHaveLength(2);
    expect(node?.links[0]).toMatchObject({
      peerId: null,
      rssi: null,
      reverseRssi: null,
      lqi: null,
      errorRate: null,
      quality: null,
      peerRole: 'unknown',
      parent: false,
      nextHopFor: [],
    });
    expect(node?.links[1]).toMatchObject({rssi: -128, reverseRssi: 0, lqi: 0, errorRate: 100});
  });

  test('the signal sensors are kept with the node and the peer they measure', () => {
    const house = houseOf([
      status('lamp', 'd1', 'ok'),
      ['sensor.lamp_heard', '-70', {thread_rssi: 'signal', thread_rssi_id: 'n_lamp', metric: 'rssi'}, row('d1')],
      [
        'sensor.lamp_heard_by_den',
        '-72',
        {thread_rssi: 'signal', thread_rssi_id: 'n_lamp', metric: 'reverse_rssi', peer_id: 'n_den'},
        row('d1'),
      ],
      ['sensor.lamp_odd', '-1', {thread_rssi: 'signal', thread_rssi_id: 'n_lamp', metric: 'mood'}, row('d1')],
    ]);
    expect(read(house)?.signals).toEqual([
      {id: 'sensor.lamp_heard', nodeId: 'n_lamp', metric: 'rssi', peerId: null},
      {id: 'sensor.lamp_heard_by_den', nodeId: 'n_lamp', metric: 'reverse_rssi', peerId: 'n_den'},
    ]);
  });
});

describe('the Thread test house', () => {
  const hass = fakeHass.fromHouse(threadHouse);
  const {states, registries, names} = readingOf(hass);
  const inputs = threadRssi(states, registries, names, NO_NAMES);

  test('has its ten devices, with the rooms the registry gives them', () => {
    expect(inputs?.nodes.map(node => node.name).sort()).toEqual([
      'Attic sensor',
      'Bureau lamp',
      'Den speaker',
      'Front door',
      'Garage door sensor',
      'Hall motion',
      'Hall repeater',
      'Kitchen bulb',
      'Pantry sensor',
      'Side door',
    ]);
    expect(inputs?.nodes.find(node => node.name === 'Garage door sensor')).toMatchObject({
      role: 'sleepy',
      area: 'Garage',
      status: 'ok',
    });
  });

  test('has two border routers it only knows by address, and a TREL link', () => {
    expect(inputs?.routers.map(router => router.address).sort()).toEqual([NAMEABLE_HUB, UNNAMED_HUB].sort());
    const den = inputs?.nodes.find(node => node.name === 'Den speaker');
    expect(den?.links.find(entry => entry.address === UNNAMED_HUB)).toMatchObject({quality: 'trel', rssi: null});
  });

  test('has signal sensors for the end devices’ parents and a router’s two peers', () => {
    expect(inputs?.signals.filter(signal => signal.nodeId === 'n_hall_repeater').map(signal => signal.peerId)).toEqual([
      'n_bureau_lamp',
      'n_bureau_lamp',
      'n_den_speaker',
      'n_den_speaker',
    ]);
    expect(
      inputs?.signals
        .filter(signal => signal.nodeId === 'n_garage_door_sensor')
        .every(signal => signal.peerId === null),
    ).toBe(true);
  });
});

describe('threadRssi without a state', () => {
  test('a registry entry whose state is not here yet is no node', () => {
    const {states, registries, names} = readingOf(houseOf([status('bulb', 'd1', 'ok'), status('plug', 'd2', 'ok')]));
    const rest = Object.fromEntries(Object.entries(states).filter(([id]) => id !== 'sensor.plug_status'));
    expect(threadRssi(rest, registries, names, NO_NAMES)?.nodes.map(node => node.id)).toEqual(['n_bulb']);
  });
});
