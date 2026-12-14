// The Thread signal test house (spec 56): the connection-map house (a UniFi network, and Thread devices of its own) plus the sensors of the Thread RSSI integration for ten Thread devices, with neutral names. It is written as the integration writes
// its attributes (`mesh.py` `build_mesh` and `sensor.py` `extra_state_attributes`, read at version 1.6.1): a router's `links` never hold its children, the child's own link to its parent says `parent: true` (or, while the child gave no table, is
// the parent's reading alone: no `rssi`), a link's `quality` is the weaker of the sides that were measured, and an address the integration can't name is `? <16 hex>` with the role `unknown` and no reverse reading (it has no table, and it can never be a parent).
// The mesh: the Den speaker is the leader and a router, the Bureau lamp and the Hall repeater are routers. There is no node of role `border_router`, which the integration gives only to a border router of Home Assistant's OpenThread Border Router integration
// (a device of its own, not a Matter device): the two border routers here are an Apple or Google hub the integration only knows by its address (the house names one of them in its config; the other is "Border router ·3a1f"). The Den speaker reaches the
// first by the local network (TREL), the Bureau lamp by radio, and the Hall repeater hears the second. Five end devices hang off the routers: the Kitchen bulb and the Side door off the Den speaker, the Garage door sensor and the Attic sensor off the Bureau lamp,
// the Front door and the Hall motion off the Hall repeater.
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

/** The integration's rating of a link (`quality` in `mesh.py`): the weaker of the sides that were measured, so a link only one side measured is rated by that side; unknown when neither was. */
const rate = (rssi, reverseRssi) => {
  const measured = [rssi, reverseRssi].filter(value => value !== null);
  if (!measured.length) return 'unknown';
  const worst = Math.min(...measured);
  return worst >= -75 ? 'good' : worst >= -85 ? 'fair' : 'poor';
};

/** One link of a status sensor, as the integration writes it: the peer's name, its id, its role, what each side heard. */
const link = (peer, peerId, peerRole, rssi, reverseRssi, extra = {}) => ({
  peer,
  peer_id: peerId,
  peer_role: peerRole,
  rssi,
  reverse_rssi: reverseRssi,
  lqi: 3,
  error_rate: 0.4,
  quality: rate(rssi, reverseRssi),
  parent: false,
  next_hop_for: [],
  ...extra,
});
/** A border router the integration only knows by its address: `? <16 hex>`, a role it can't know, and no reading of what it hears (it gives no table). */
const hub = (address, rssi, extra = {}) => link(`? ${address}`, `peer_${address}`, 'unknown', rssi, null, extra);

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

// The routers list the routers they hear, never their children; the two routers of a link each report it from their side (what one hears is what the other's `reverse_rssi` says).
// the Den speaker: the leader, with a TREL link to the hub that has no name (a link over the local network is not rated and has no reading)
node('t_speaker', 'Den speaker', 'leader', 'ok', [
  link('Bureau lamp', 'n_bureau_lamp', 'router', -66, -70),
  link('Hall repeater', 'n_hall_repeater', 'router', -79, -81),
  hub(UNNAMED_HUB, null, {quality: 'trel', lqi: null, error_rate: null}),
]);
// the Bureau lamp: a router that hears the Den speaker well, the hub that has no name, and the Hall repeater fairly
node('t_lamp', 'Bureau lamp', 'router', 'ok', [
  link('Den speaker', 'n_den_speaker', 'leader', -70, -66, {next_hop_for: ['Hall repeater']}),
  hub(UNNAMED_HUB, -74, {lqi: 2, error_rate: 0.8}),
  link('Hall repeater', 'n_hall_repeater', 'router', -84, -82, {error_rate: 3.1}),
]);
// the Hall repeater: a router that hears the hub the household named, and two routers
node('t_repeater', 'Hall repeater', 'router', 'ok', [
  link('Den speaker', 'n_den_speaker', 'leader', -81, -79),
  link('Bureau lamp', 'n_bureau_lamp', 'router', -82, -84, {error_rate: 3.1}),
  hub(NAMEABLE_HUB, -83, {lqi: 1}),
]);
// the end devices: each with one link, its parent
node('t_bulb', 'Kitchen bulb', 'end_device', 'ok', [
  link('Den speaker', 'n_den_speaker', 'leader', -61, -64, {parent: true, error_rate: 0.1}),
]);
node('t_front', 'Front door', 'sleepy', 'ok', [
  link('Hall repeater', 'n_hall_repeater', 'router', -70, -72, {parent: true}),
]);
node('t_motion', 'Hall motion', 'sleepy', 'ok', [
  link('Hall repeater', 'n_hall_repeater', 'router', -79, -83, {parent: true, lqi: 2, error_rate: 2}),
]);
node('t_garage', 'Garage door sensor', 'sleepy', 'ok', [
  link('Bureau lamp', 'n_bureau_lamp', 'router', -89, -86, {parent: true, lqi: 1, error_rate: 12.5}),
]);
// a device that stopped answering: its status is a timeout since three hours ago, and it gave no table, so its link is its parent's reading alone
node('t_side', 'Side door', 'sleepy', 'timeout', [
  link('Den speaker', 'n_den_speaker', 'leader', null, -74, {parent: true, lqi: null, error_rate: null}),
]);
b.data.states['sensor.side_door_thread_status'].last_changed = fromNow(-3 * 3600e3);
// a device nobody has measured yet, and a stale reading under the Bureau lamp
node('t_pantry', 'Pantry sensor', 'end_device', 'unmeasured', []);
node('t_attic', 'Attic sensor', 'end_device', 'stale', [
  link('Bureau lamp', 'n_bureau_lamp', 'router', -72, -74, {parent: true}),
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
