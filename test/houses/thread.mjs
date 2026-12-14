// The Thread signal test house (spec 56): the connection-map house (a UniFi network, and Thread devices of its own) plus the sensors of the Thread RSSI integration for ten Thread devices, with neutral names.
// The mesh: the Den speaker is a border router and the leader; the Bureau lamp and the Hall repeater are routers; two more border routers are only addresses (an Apple or Google hub, which the integration can only give as `? <16 hex>`; the house names
// one of them in its config, and the other is "Border router ·3a1f"). The Kitchen bulb, the Front door and the Garage door sensor hang off the Den speaker and the Bureau lamp, the Hall motion off the Hall repeater, the Attic sensor off the named hub.
// Every kind of reading is here: good, fair and weak links, a TREL link (over the local network, not rated), a sensor that does not answer (a timeout, three hours ago), a stale reading, a device nobody measured yet, an error rate over 10 %.
// Pattern: Object Mother (Fowler, ObjectMother) written with a Test Data Builder (Meszaros; Freeman and Pryce), extending the connection-map house as the full house extends the bare one; plain data.
// Must not: hold behaviour or read a clock (times are markers from clock.mjs); nothing in it belongs to a real house: the names, ids and addresses are made up (the addresses are not from any real radio).
import * as base from './connections.mjs';
import {builder} from './build.mjs';
import {fromNow} from './clock.mjs';

const b = builder(base);

/** The addresses of the two border routers the integration only knows by their address; the last four digits are what an unnamed one is called by. */
export const UNNAMED_HUB = '0a1b2c3d4e5f3a1f';
export const NAMEABLE_HUB = '0a1b2c3d4e5f90b2';

const slug = name => name.toLowerCase().replaceAll(' ', '_');

/** A Matter device of the house with one entity of its own (so it is a device the panel knows) in an area. */
const matter = (id, name, entity, area, state = 'on', attributes = {}) =>
  b.add(
    entity,
    state,
    {friendly_name: name, ...attributes},
    {platform: 'matter', device_id: id},
    {id, name, manufacturer: 'Acme', area_id: area},
  );

// devices that are not in the connection-map house yet
matter('t_lamp', 'Bureau lamp', 'light.bureau_lamp', 'office', 'on', {brightness: 140});
matter('t_repeater', 'Hall repeater', 'switch.hall_repeater', 'living_room', 'on');
matter('t_garage', 'Garage door sensor', 'binary_sensor.garage_door_sensor', 'garage', 'off', {device_class: 'door'});
matter('t_pantry', 'Pantry sensor', 'binary_sensor.pantry_sensor', 'kitchen', 'off', {device_class: 'door'});
matter('t_attic', 'Attic sensor', 'sensor.attic_sensor_temperature', 'bedroom', '17.5', {
  device_class: 'temperature',
  unit_of_measurement: '°C',
});
// the devices of the connection-map house get their rooms
for (const [id, area] of [
  ['t_speaker', 'office'],
  ['t_bulb', 'kitchen'],
  ['t_motion', 'living_room'],
  ['t_front', 'living_room'],
  ['t_side', 'garage'],
])
  b.data.devices[id].area_id = area;

/** One link of a status sensor, as the integration writes it: the peer's name, its id, its role, what each side heard. */
const link = (peer, peerId, peerRole, rssi, reverseRssi, extra = {}) => ({
  peer,
  peer_id: peerId,
  peer_role: peerRole,
  rssi,
  reverse_rssi: reverseRssi,
  lqi: 3,
  error_rate: 0.4,
  quality:
    rssi === null || reverseRssi === null
      ? 'unknown'
      : Math.min(rssi, reverseRssi) >= -75
        ? 'good'
        : Math.min(rssi, reverseRssi) >= -85
          ? 'fair'
          : 'poor',
  parent: false,
  next_hop_for: [],
  ...extra,
});
const hub = (address, extra = {}) => link(`? ${address}`, `peer_${address}`, 'border_router', null, null, extra);

/** The status sensor of a device: its state is the integration's status, its attributes the node. */
const node = (deviceId, name, role, status, links, extra = {}) => {
  const id = `n_${slug(name)}`;
  b.add(
    `sensor.${slug(name)}_thread_status`,
    status,
    {
      friendly_name: `${name} Thread status`,
      thread_rssi: 'node',
      thread_rssi_id: id,
      device: name,
      role,
      links,
      ...extra,
    },
    {platform: 'thread_rssi', device_id: deviceId, translation_key: 'status'},
  );
  return id;
};

/** A signal sensor: one reading of one side of a link (`peerId` null on an end device's parent). */
const signal = (deviceId, name, metric, peerId, peerName = '') =>
  b.add(
    `sensor.${slug(name)}_thread_${metric === 'rssi' ? 'heard' : 'heard_by'}${peerName ? `_${slug(peerName)}` : ''}`,
    metric === 'rssi' ? '-70' : '-72',
    {
      friendly_name: `${name} ${metric}`,
      thread_rssi: 'signal',
      thread_rssi_id: `n_${slug(name)}`,
      metric,
      ...(peerId ? {peer_id: peerId} : {}),
      unit_of_measurement: 'dBm',
      device_class: 'signal_strength',
      state_class: 'measurement',
    },
    {platform: 'thread_rssi', device_id: deviceId},
  );

// the Den speaker: the leader and a border router, with a TREL link to the hub that has no name
node(
  't_speaker',
  'Den speaker',
  'border_router',
  'ok',
  [
    link('Bureau lamp', 'n_bureau_lamp', 'router', -66, -70),
    link('Hall repeater', 'n_hall_repeater', 'router', -79, -81, {quality: 'fair'}),
    hub(UNNAMED_HUB, {quality: 'trel', lqi: null, error_rate: null}),
  ],
  {
    radio_neighbors: 2,
    weakest_rssi: -81,
    weakest_peer: 'Hall repeater',
    weakest_peer_id: 'n_hall_repeater',
    trel_count: 1,
  },
);
// the Bureau lamp: a router, with a good link to the Den speaker and two end devices it is the parent of
node('t_lamp', 'Bureau lamp', 'router', 'ok', [
  link('Den speaker', 'n_den_speaker', 'border_router', -66, -70, {next_hop_for: ['Hall repeater']}),
  link('Hall repeater', 'n_hall_repeater', 'router', -82, -84, {quality: 'fair', error_rate: 3.1}),
  link('Garage door sensor', 'n_garage_door_sensor', 'sleepy', -86, -89, {quality: 'poor', error_rate: 12.5}),
]);
// the Hall repeater: a router that hears two border routers; its strongest link is to the Bureau lamp
node('t_repeater', 'Hall repeater', 'router', 'ok', [
  link('Bureau lamp', 'n_bureau_lamp', 'router', -82, -84, {quality: 'fair', error_rate: 3.1}),
  hub(NAMEABLE_HUB, {rssi: -83, reverse_rssi: -85, quality: 'fair', lqi: 1}),
  link('Den speaker', 'n_den_speaker', 'border_router', -79, -81, {quality: 'fair'}),
]);
// the end devices: each with one link, its parent
node('t_bulb', 'Kitchen bulb', 'end_device', 'ok', [
  link('Den speaker', 'n_den_speaker', 'border_router', -61, -64, {parent: true, error_rate: 0.1}),
]);
// the Front door hears the hub that has no name: its parent is that address
node('t_front', 'Front door', 'sleepy', 'ok', [
  hub(UNNAMED_HUB, {rssi: -70, reverse_rssi: -72, quality: 'good', parent: true}),
]);
node('t_motion', 'Hall motion', 'sleepy', 'ok', [
  link('Hall repeater', 'n_hall_repeater', 'router', -79, -83, {parent: true, quality: 'fair', lqi: 2, error_rate: 2}),
]);
node('t_garage', 'Garage door sensor', 'sleepy', 'ok', [
  link('Bureau lamp', 'n_bureau_lamp', 'router', -89, -86, {parent: true, quality: 'poor', lqi: 1, error_rate: 12.5}),
]);
// a device that stopped answering: its status is a timeout since three hours ago
node('t_side', 'Side door', 'sleepy', 'timeout', [
  link('Den speaker', 'n_den_speaker', 'border_router', -72, -74, {parent: true}),
]);
b.data.states['sensor.side_door_thread_status'].last_changed = fromNow(-3 * 3600e3);
// a device nobody has measured yet, and a stale reading under the named hub
node('t_pantry', 'Pantry sensor', 'end_device', 'unmeasured', []);
node('t_attic', 'Attic sensor', 'end_device', 'stale', [
  hub(NAMEABLE_HUB, {rssi: -72, reverse_rssi: -74, quality: 'good', parent: true}),
]);

// the signal sensors the chart reads: the end devices' parents (no peer) and one router's two peers
signal('t_garage', 'Garage door sensor', 'rssi', null);
signal('t_garage', 'Garage door sensor', 'reverse_rssi', null);
signal('t_bulb', 'Kitchen bulb', 'rssi', null);
signal('t_bulb', 'Kitchen bulb', 'reverse_rssi', null);
signal('t_repeater', 'Hall repeater', 'rssi', 'n_bureau_lamp', 'Bureau lamp');
signal('t_repeater', 'Hall repeater', 'reverse_rssi', 'n_bureau_lamp', 'Bureau lamp');
signal('t_repeater', 'Hall repeater', 'rssi', 'n_den_speaker', 'Den speaker');
signal('t_repeater', 'Hall repeater', 'reverse_rssi', 'n_den_speaker', 'Den speaker');

export const {states, entities, devices, areas} = b.data;
export const {config, user, users, services, automations, calendars, todos, repairs} = base;
export const house = {
  states,
  entities,
  devices,
  areas,
  automations,
  calendars,
  todos,
  repairs,
  config,
  user,
  users,
  services,
};
