// The connection-map test house (spec 54): the bare house plus a UniFi network (a gateway, a switch, two access points on a cable and one meshed to the first) and a device of every link type the map draws: Thread (a border router with two devices under it, and two with no
// border router that is known, one of them offline), Zigbee (a coordinator with no entity of its own and four devices behind it), Bluetooth (three sensors), the cloud (four services, one offline) and the local network (two devices).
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
device('n_lamp', 'Desk lamp', 'light.desk_lamp', 'wled', 'on', {brightness: 200});
device('n_printer', 'Printer', 'sensor.printer_pages', 'ipp', '1042');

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
