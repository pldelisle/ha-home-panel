// The connection-map test house (spec 54): the bare house plus a UniFi network (a gateway, a switch, two access points on a cable and one meshed to the first) and a device of every link type the map draws: Thread (a border router with two devices under it, and two with no
// border router that is known, one of them offline), Zigbee (a coordinator with no entity of its own and four devices behind it), Bluetooth (three sensors), the cloud (four services, one offline) and the local network (two devices), and nine UniFi clients (spec 54, ticket 4): four on the Hallway AP, two on the Upstairs AP (one of them the lamp), two on a cable (one of them the printer) and one whose access point the house does not have.
// Pattern: Object Mother (Fowler, ObjectMother) written with a Test Data Builder (Meszaros; Freeman and Pryce), exported as plain data, the bare house extended as the full house extends it.
// Must not: hold behaviour or read a clock (times are markers from clock.mjs); nothing in it belongs to a real house: the names, the ids and the addresses are made up, and no device of it is a NAS or a home server.
import * as bare from './bare.mjs';
import {builder} from './build.mjs';

const b = builder(bare);

// the UniFi rows are the integration's own shape (`platform: 'unifi'`, a `translation_key` for each role, `model`, `connections` and `via_device_id` on the devices)
const unifi = (device_id, translation_key) => ({platform: 'unifi', device_id, translation_key});
const unifiDevice = (id, name, model, mac) => ({id, name, model, connections: [['mac', mac]]});
[
  ['u_gw', 'Gateway', 'UDMPRO', 'aa:bb:cc:00:00:01', null],
  ['u_sw', 'Main switch', 'US8P150', 'aa:bb:cc:00:00:02', 'aa:bb:cc:00:00:01'],
  ['u_ap1', 'Hallway AP', 'U7LR', 'aa:bb:cc:00:00:03', 'aa:bb:cc:00:00:02'],
  ['u_ap2', 'Upstairs AP', 'U7LR', 'aa:bb:cc:00:00:04', 'aa:bb:cc:00:00:02'],
  // meshed to the first: no cable, so its line is Wi-Fi
  ['u_ap3', 'Garage AP', 'UDMB', 'aa:bb:cc:00:00:05', 'aa:bb:cc:00:00:03'],
].forEach(([id, name, model, mac, uplink]) => {
  const slug = name.toLowerCase().replaceAll(' ', '_');
  b.add(
    `sensor.${slug}_state`,
    'connected',
    {friendly_name: `${name} State`},
    unifi(id, 'device_state'),
    unifiDevice(id, name, model, mac),
  );
  if (uplink)
    b.add(`sensor.${slug}_uplink_mac`, uplink, {friendly_name: `${name} Uplink MAC`}, unifi(id, 'device_uplink_mac'));
});

/** A documentation MAC (RFC 7042: 00-00-5E-00-53-xx). */
const DOC_MAC = n => `00:00:5e:00:53:${n.toString(16).padStart(2, '0')}`;

/** A device of the house with one entity: `[device id, name, entity id, platform, state, attributes, device row]`. */
const device = (id, name, entity, platform, state = 'on', attributes = {}, row = {}) =>
  b.add(
    entity,
    state,
    {friendly_name: name, ...attributes},
    {platform, device_id: id},
    {id, name, manufacturer: 'Acme', ...row},
  );

// Thread: a border router (a speaker that has a Thread entity of its own) with two Matter devices under it, and two that name no border router (they hang off the Thread group, "path unknown")
device('t_speaker', 'Den speaker', 'media_player.den_speaker', 'cast', 'idle');
b.add(
  'sensor.den_speaker_thread',
  'leader',
  {friendly_name: 'Den speaker Thread'},
  {platform: 'thread', device_id: 't_speaker'},
);
device('t_bulb', 'Kitchen bulb', 'light.kitchen_bulb', 'matter', 'on', {brightness: 150}, {via_device_id: 't_speaker'});
device(
  't_motion',
  'Hall motion',
  'binary_sensor.hall_motion',
  'matter',
  'off',
  {device_class: 'motion'},
  {via_device_id: 't_speaker'},
);
device(
  't_front',
  'Front door',
  'binary_sensor.front_door',
  'matter',
  'off',
  {device_class: 'door'},
  {connections: [['thread', 'f1']]},
);
device(
  't_side',
  'Side door',
  'binary_sensor.side_door',
  'matter',
  'unavailable',
  {device_class: 'door'},
  {connections: [['thread', 'f2']]},
);

// Zigbee: the coordinator has no entity, and is known by the devices that hang off it
b.data.devices.z_hub = {id: 'z_hub', name: 'Zigbee hub', manufacturer: 'Acme'};
device('z_plug', 'Office plug', 'switch.office_plug', 'zha', 'on', {}, {via_device_id: 'z_hub'});
device('z_blind', 'Den blind', 'cover.den_blind', 'zha', 'open', {}, {via_device_id: 'z_hub'});
device('z_lamp', 'Living lamp', 'light.living_lamp', 'zha', 'on', {brightness: 120}, {via_device_id: 'z_hub'});
device('z_plug2', 'Hall plug', 'switch.hall_plug', 'zha', 'off', {}, {via_device_id: 'z_hub'});

// Bluetooth
for (const [id, name, entity] of [
  ['b_plant', 'Plant sensor', 'sensor.plant_sensor_temperature'],
  ['b_porch', 'Porch temp', 'sensor.porch_temp_temperature'],
  ['b_den', 'Den temp', 'sensor.den_temp_temperature'],
])
  device(id, name, entity, 'xiaomi_ble', '19.5', {device_class: 'temperature', unit_of_measurement: '°C'});

// the cloud: four services, one of them offline
device('c_station', 'Garden station', 'sensor.garden_station_temperature', 'netatmo', 'unavailable', {
  device_class: 'temperature',
});
device('c_car', 'Car', 'sensor.car_battery', 'tesla_fleet', '80', {device_class: 'battery'});
device('c_meter', 'Power meter', 'sensor.power_meter_power', 'wallbox', '1200', {device_class: 'power'});
device('c_weather', 'Weather', 'sensor.weather_temperature', 'ecobee', '4.2', {device_class: 'temperature'});

// the local network, cable or Wi-Fi not known
device(
  'n_lamp',
  'Desk lamp',
  'light.desk_lamp',
  'wled',
  'on',
  {brightness: 200},
  {connections: [['mac', DOC_MAC(40)]]},
);
device('n_printer', 'Printer', 'sensor.printer_pages', 'ipp', '1042', {}, {connections: [['mac', DOC_MAC(41)]]});

// The UniFi clients (spec 54, ticket 4): a `device_tracker` of the integration on the client's device (a client of another integration is the device that has its MAC: the lamp and the printer above), with what the tracker gives. A connected
// client on Wi-Fi says its access point (`ap_mac`, joined to the equipment by MAC); one on a cable says nothing of its switch or port; one away says only its MAC. Four clients on the Hallway AP fold into a count node.
const client = (id, name, mac, state, attributes = {}, row = {}) =>
  b.add(`device_tracker.${id}`, state, {friendly_name: name, mac, ...attributes}, unifi(id, null), {
    id,
    name,
    connections: [['mac', mac]],
    ...row,
  });
const onWifi = ap => ({ap_mac: ap, essid: 'Home', radio: 'na', ip: '192.0.2.20', vlan: 1});
const HALLWAY = 'aa:bb:cc:00:00:03';
const UPSTAIRS = 'aa:bb:cc:00:00:04';
client('k_tablet', 'Den tablet', DOC_MAC(42), 'home', onWifi(HALLWAY));
client('k_display', 'Pantry display', DOC_MAC(43), 'home', onWifi(HALLWAY));
client('k_phone', 'Guest phone', DOC_MAC(44), 'home', onWifi(HALLWAY));
client('k_camera', 'Hall camera', DOC_MAC(45), 'home', onWifi(HALLWAY));
client('k_laptop', 'Study laptop', DOC_MAC(46), 'home', onWifi(UPSTAIRS));
// the lamp is on Wi-Fi through the Upstairs AP, and has an entity of its own integration besides
b.add(
  'device_tracker.desk_lamp',
  'home',
  {friendly_name: 'Desk lamp', mac: DOC_MAC(40), ...onWifi(UPSTAIRS)},
  unifi('n_lamp', null),
);
// on a cable: no access point, and no switch or port in what the tracker gives, so the Ethernet group, path unknown
client('k_desktop', 'Office desktop', DOC_MAC(47), 'home', {ip: '192.0.2.21', vlan: 1});
b.add(
  'device_tracker.printer',
  'home',
  {friendly_name: 'Printer', mac: DOC_MAC(41), ip: '192.0.2.22'},
  unifi('n_printer', null),
);
// an access point the house does not have: the Wi-Fi group, path unknown
client('k_guest', 'Guest tablet', DOC_MAC(48), 'home', onWifi('aa:bb:cc:00:00:99'));

export const {states, entities, devices, areas} = b.data;
export const {config, user, users, services, automations, calendars, todos, repairs} = bare;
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
