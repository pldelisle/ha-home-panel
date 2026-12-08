// The full test house: the bare house plus thermostats, lights, sensors, scenes, people, media, a car, an EV charger, a
// water heater, Environment Canada style weather sensors, one Mila purifier with the outdoor station, three automations
// (the Hilo card stays hidden), and one of every other kind of device of spec 31 (locks, covers, a plug, a fan, vacuums, an
// alarm, a humidifier, a water heater, a valve, a timer, batteries, leak sensors, calendars and to-do lists).
// Pattern: Object Mother (Fowler, ObjectMother) written with a Test Data Builder (Meszaros; Freeman and Pryce), exported as plain data.
// Must not: hold behaviour or read a clock (times are markers from clock.mjs); nothing in it belongs to a real house.
import * as bare from './bare.mjs';
import {builder} from './build.mjs';
import {fromNow, nextAt} from './clock.mjs';

const b = builder(bare);
const {areas} = b.data;

// a second weather entity with no `_forecast` in its id, which the panel's discovery passes over for the first: a house that
// names it in its config (`entities: {weather: weather.springfield}`) shows the difference between the entity discovered and the one chosen
b.add('weather.springfield', 'sunny', {friendly_name: 'Springfield'});
// Environment Canada style sensors, found from the weather entity's name
for (const [k, v] of Object.entries({
  current_condition: 'Mainly Sunny',
  temperature: 4.2,
  high_temperature: 7,
  low_temperature: -1,
  normal_high_temperature: 6,
  normal_low_temperature: -2,
  wind_speed: 14,
  wind_direction: 'SW',
  humidity: 71,
  uv_index: 1,
  aqhi: 2,
  dew_point: -0.5,
  barometric_pressure: 101.9,
  tendency: 'rising',
  wind_gust: 25,
  observation_time: fromNow(-1800e3),
  summary: 'Sunny with cloudy periods.',
}))
  b.add(`sensor.springfield_${k}`, v, k === 'temperature' ? {unit_of_measurement: '°C'} : {});
// energy: a whole-house meter, a water heater and an EV charger, named in the config
b.add('sensor.house_power', 3240, {unit_of_measurement: 'W'});
// the whole-house energy total and the water heater's, which no config of the house names unless a test (the Ask sheet's total) does
b.add('sensor.house_energy', 4821.6, {unit_of_measurement: 'kWh'});
b.add('sensor.heater_energy', 612.3, {unit_of_measurement: 'kWh'});
b.add('sensor.water_heater_power', 0, {unit_of_measurement: 'W'});
b.add('sensor.water_heater_temperature', 50, {unit_of_measurement: '°C'});
b.add('sensor.charger_power', 7.1, {unit_of_measurement: 'kW'});
b.add('sensor.charger_status', 'Charging');
b.add('number.charger_max_current', 32, {min: 6, max: 40});
b.add('switch.charger_pause', 'on');
b.add('lock.charger_lock', 'unlocked');
// thermostats, named the way the room discovery expects (sensor.<name>_temperature / _target_temperature / _power)
['living_room', 'office', 'bedroom', 'garage'].forEach((k, i) => {
  b.add(
    `climate.${k}`,
    'heat',
    {
      current_temperature: 20 + i * 0.4,
      temperature: 21,
      hvac_action: i % 2 ? 'idle' : 'heating',
      min_temp: 5,
      max_temp: 30,
      friendly_name: areas[k].name,
      // spec 48: the bedroom's thermostat reads its humidity, the office's its battery (an attribute, so the batteries list is unchanged)
      ...(k === 'bedroom' && {current_humidity: 47}),
      ...(k === 'office' && {battery_level: 64}),
    },
    {area_id: k, platform: 'demo'},
  );
  b.add(`sensor.${k}_temperature`, 20 + i * 0.4, {unit_of_measurement: '°C'});
  b.add(`sensor.${k}_target_temperature`, 21, {unit_of_measurement: '°C'});
  b.add(`sensor.${k}_power`, i % 2 ? 0 : 1.2, {unit_of_measurement: 'kW'});
});
b.add(
  'light.office_1',
  'on',
  {
    brightness: 200,
    supported_color_modes: ['color_temp', 'hs'],
    color_mode: 'color_temp',
    color_temp_kelvin: 4000,
    min_color_temp_kelvin: 2000,
    max_color_temp_kelvin: 6500,
    friendly_name: 'Office ceiling',
  },
  {area_id: 'office', platform: 'hue', device_id: 'l2'},
  {id: 'l2', area_id: 'office', name: 'Office ceiling'},
);
b.add('switch.adaptive_lighting_office', 'on', {
  friendly_name: 'Adaptive Lighting: Office',
  color_temp_kelvin: 3800,
  brightness_pct: 80,
  sun_position: 0.4,
  configured_lights: ['light.office_1'],
});
b.add('switch.adaptive_lighting_office_sleep_mode', 'off', {
  friendly_name: 'Adaptive Lighting Sleep Mode: Office',
});
b.add('switch.adaptive_lighting_office_adapt_brightness', 'on', {
  friendly_name: 'Adaptive Lighting Adapt Brightness: Office',
});
b.add('switch.adaptive_lighting_office_adapt_color', 'on', {
  friendly_name: 'Adaptive Lighting Adapt Color: Office',
});
// two light groups in one area: one tile by default, one tile each with split_light_areas
const ct = {
  supported_color_modes: ['color_temp'],
  color_mode: 'color_temp',
  color_temp_kelvin: 3000,
  min_color_temp_kelvin: 2200,
  max_color_temp_kelvin: 6500,
};
['island_1', 'island_2', 'sink_1'].forEach((k, i) =>
  b.add(
    `light.kitchen_${k}`,
    i < 2 ? 'on' : 'off',
    {...ct, brightness: i < 2 ? 150 : 0},
    {platform: 'hue', hidden: true},
  ),
);
b.add(
  'light.kitchen_island',
  'on',
  {
    ...ct,
    brightness: 150,
    entity_id: ['light.kitchen_island_1', 'light.kitchen_island_2'],
    friendly_name: 'Kitchen Island',
  },
  {area_id: 'kitchen', platform: 'group'},
);
b.add(
  'light.kitchen_sink',
  'off',
  {...ct, entity_id: ['light.kitchen_sink_1'], friendly_name: 'Kitchen Sink'},
  {area_id: 'kitchen', platform: 'group'},
);
b.add('input_boolean.kitchen_lights_linked', 'on', {friendly_name: 'Kitchen lights linked'});
b.add('scene.movie_night', 'unknown', {friendly_name: 'Movie night'});
// the dinner scene sits in the living room, so that room's dashboard has a Scenes row (spec 44, Dashboards 13); the movie night is the house's
b.add('scene.dinner', fromNow(-7200e3), {friendly_name: 'Dinner'}, {area_id: 'living_room', platform: 'homeassistant'});
b.add('input_boolean.kids_bedtime', 'off', {friendly_name: 'Kids bedtime'});
// the house's Night mode (spec 46), off: a spec turns it on, and the idle clock shows as StandBy
b.add('input_boolean.night_mode', 'off', {friendly_name: 'Night mode'});
b.add(
  'binary_sensor.front_door',
  'off',
  {device_class: 'door', friendly_name: 'Front door'},
  {area_id: 'living_room', platform: 'zha', device_id: 's1'},
  {id: 's1', area_id: 'living_room', name: 'Front door'},
);
b.add(
  'binary_sensor.hall_motion',
  'on',
  {device_class: 'motion', friendly_name: 'Hall motion'},
  {area_id: 'office', platform: 'zha', device_id: 's2'},
  {id: 's2', area_id: 'office', name: 'Hall motion'},
);
b.add(
  'sensor.hall_motion_battery',
  80,
  {device_class: 'battery', unit_of_measurement: '%', friendly_name: 'Hall motion battery'},
  {area_id: 'office', platform: 'zha', device_id: 's2'},
  {id: 's2', area_id: 'office', name: 'Hall motion'},
);
b.add('person.alex', 'home', {friendly_name: 'Alex Example'});
b.add('person.sam', 'not_home', {friendly_name: 'Sam Example'});
b.add(
  'media_player.living_room_tv',
  'on',
  {
    device_class: 'tv',
    source: 'Netflix',
    // two inputs and four apps: the remote's input control and its app chips (spec 53)
    source_list: ['TV', 'HDMI', 'Netflix', 'YouTube', 'Prime Video', 'Disney+'],
    friendly_name: 'Living room TV',
    supported_features: 16 | 32 | 4 | 1 | 8 | 128 | 256 | 1024 | 2048,
  },
  {platform: 'samsungtv', area_id: 'living_room', device_id: 'tv1'},
  {id: 'tv1', area_id: 'living_room', name: 'Living room TV'},
);
// the television's remote: the remote sheet's arrows, OK, Back and Home send through it (spec 53)
b.add(
  'remote.living_room_tv',
  'on',
  {friendly_name: 'Living room TV'},
  {platform: 'samsungtv', area_id: 'living_room', device_id: 'tv1'},
  {id: 'tv1', area_id: 'living_room', name: 'Living room TV'},
);
b.add(
  'media_player.living_room_speaker',
  'playing',
  {
    friendly_name: 'Living room speaker',
    media_title: 'Test tone',
    media_artist: 'Nobody',
    volume_level: 0.35,
    // shuffle and repeat, which the player draws (spec 53)
    shuffle: false,
    repeat: 'off',
    supported_features: 16 | 32 | 4 | 1 | 16384 | 32768 | 262144,
  },
  {platform: 'cast', area_id: 'living_room'},
);
// a FordPass car (the panel finds it by sensor.fordpass_<name>_soc)
b.add('sensor.fordpass_test_soc', 64, {batteryRange: 280});
b.add('sensor.fordpass_test_elvehcharging', 'CHARGING', {globalAcTargetSoc: 90});
b.add('sensor.fordpass_test_elvehplug', 'CONNECTED');
b.add('lock.fordpass_test_doorlock', 'locked');
b.add('device_tracker.fordpass_test_tracker', 'home', {
  latitude: 43.6503,
  longitude: -79.3807,
  gps_accuracy: 12,
  source_type: 'gps',
});
b.add('sensor.fordpass_test_odometer', 12000);
b.add('sensor.fordpass_test_tirepressure', 'NORMAL_OPERATION', {
  frontLeft: 240,
  frontRight: 241,
  rearLeft: 238,
  rearRight: 239,
});
b.add('sensor.fordpass_test_lastrefresh', fromNow(-600e3));

// air: one Mila purifier in the office (its fan, Automagic at 40 %, and its thirteen sensors found by suffix, all on the
// `mila` platform with the device id), and the account-level device with no fan that carries the outdoor station and pollen
const purifier = {area_id: 'office', platform: 'mila', device_id: 'air1'},
  station = {platform: 'mila', device_id: 'air0'};
b.add(
  'fan.office_purifier',
  'on',
  {friendly_name: 'Office purifier', preset_mode: 'Automagic', preset_modes: ['Automagic', 'Manual'], percentage: 40},
  purifier,
  {id: 'air1', area_id: 'office', name: 'Office purifier'},
);
for (const [k, [v, unit]] of Object.entries({
  pm1: [6, 'µg/m³'],
  pm2_5: [20, 'µg/m³'],
  pm10: [24, 'µg/m³'],
  co: [1, 'ppm'],
  co2: [640, 'ppm'],
  voc: [180, 'µg/m³'],
  humidity: [38, '%'],
  temperature: [21.4, '°C'],
  air_quality: [68, null],
  fan_speed: [40, '%'],
  air_changes: [2.4, null],
  mode: ['Automagic', null],
  time_to_clean: [12, 'min'],
}))
  b.add(`sensor.office_purifier_${k}`, v, unit ? {unit_of_measurement: unit} : {}, purifier);
b.add('sensor.outdoor_aqi', 42, {}, station, {id: 'air0', name: 'Outdoor air account'});
b.add('sensor.outdoor_station_pm2_5', 9, {unit_of_measurement: 'µg/m³'}, station);
b.add('sensor.outdoor_station_distance', 6, {unit_of_measurement: 'km'}, station);
for (const [k, v] of Object.entries({trees: 'low', grass: 'none', weeds: 'none', mold: 'none'}))
  b.add(`sensor.outdoor_pollen_status_${k}`, v, {}, station);

// every other kind of device (spec 31), one of each with made-up names, so each kind's tile has something to draw. None shares a
// device with an entity above, so no existing reading changes (a battery beside a door sensor would show on its tile).
const dev = (id, area_id, name, platform = 'demo') => [
  {area_id, platform, device_id: id},
  {id, area_id, name},
];
// locks: the front door with a latch (`open`) and a battery, and a jammed back door
b.add(
  'lock.front_door',
  'locked',
  {friendly_name: 'Front door lock', supported_features: 1},
  ...dev('k1', 'living_room', 'Front door lock', 'zwave_js'),
);
b.add(
  'sensor.front_door_lock_battery',
  85,
  {device_class: 'battery', unit_of_measurement: '%', friendly_name: 'Front door lock battery'},
  ...dev('k1', 'living_room', 'Front door lock', 'zwave_js'),
);
b.add(
  'lock.back_door',
  'jammed',
  {friendly_name: 'Back door lock', supported_features: 0},
  ...dev('k2', 'kitchen', 'Back door lock', 'zwave_js'),
);
b.add(
  'sensor.back_door_lock_battery',
  64,
  {device_class: 'battery', unit_of_measurement: '%', friendly_name: 'Back door lock battery'},
  ...dev('k2', 'kitchen', 'Back door lock', 'zwave_js'),
);
// covers: a garage door (open, close, stop), a blind at 40 % (position), and a blind with tilt
b.add(
  'cover.garage_door',
  'closed',
  {device_class: 'garage', friendly_name: 'Garage door', supported_features: 1 | 2 | 8},
  ...dev('c1', 'garage', 'Garage door'),
);
b.add(
  'cover.living_room_blind',
  'open',
  {device_class: 'blind', current_position: 40, friendly_name: 'Living room blind', supported_features: 1 | 2 | 4 | 8},
  ...dev('c2', 'living_room', 'Living room blind'),
);
b.add(
  'cover.bedroom_blind',
  'closed',
  {
    device_class: 'blind',
    current_position: 0,
    current_tilt_position: 50,
    friendly_name: 'Bedroom blind',
    supported_features: 255,
  },
  ...dev('c3', 'bedroom', 'Bedroom blind'),
);
// a plug with its power sensor, and two switches that do not count: its child lock (a configuration entity) and the office
// ceiling light's relay (a switch on a device that has a light)
b.add(
  'switch.reading_lamp_plug',
  'on',
  {device_class: 'outlet', friendly_name: 'Reading lamp'},
  ...dev('p1', 'living_room', 'Reading lamp plug'),
);
b.add(
  'sensor.reading_lamp_plug_power',
  42,
  {device_class: 'power', unit_of_measurement: 'W', friendly_name: 'Reading lamp power'},
  ...dev('p1', 'living_room', 'Reading lamp plug'),
);
b.add(
  'switch.reading_lamp_plug_child_lock',
  'off',
  {friendly_name: 'Reading lamp child lock'},
  {...dev('p1', 'living_room', 'Reading lamp plug')[0], entity_category: 'config'},
);
b.add(
  'switch.office_ceiling_relay',
  'on',
  {friendly_name: 'Office ceiling relay'},
  {area_id: 'office', platform: 'hue', device_id: 'l2'},
);
// a helper with an area, which counts as a switch (the two above with none do not)
b.add(
  'input_boolean.guest_mode',
  'off',
  {friendly_name: 'Guest mode'},
  {area_id: 'living_room', platform: 'input_boolean'},
);
// a ceiling fan at 60 %, with presets, oscillation and direction
b.add(
  'fan.bedroom_ceiling_fan',
  'on',
  {
    friendly_name: 'Bedroom ceiling fan',
    percentage: 60,
    percentage_step: 20,
    preset_mode: null,
    preset_modes: ['breeze', 'sleep'],
    oscillating: false,
    direction: 'forward',
    supported_features: 63,
  },
  ...dev('f1', 'bedroom', 'Bedroom ceiling fan'),
);
// two vacuums: one cleaning, one stopped on an error
const vacuum = {
  fan_speed: 'standard',
  fan_speed_list: ['quiet', 'standard', 'max'],
  // pause, stop, return home, fan speed, battery, locate, state, start
  supported_features: 4 | 8 | 16 | 32 | 64 | 512 | 4096 | 8192,
};
b.add(
  'vacuum.kitchen_vacuum',
  'cleaning',
  {...vacuum, battery_level: 72, friendly_name: 'Kitchen vacuum'},
  ...dev('v1', 'kitchen', 'Kitchen vacuum'),
);
b.add(
  'vacuum.office_vacuum',
  'error',
  {...vacuum, battery_level: 31, error: 'Main brush stuck', friendly_name: 'Office vacuum'},
  ...dev('v2', 'office', 'Office vacuum'),
);
// an alarm that asks for a code to arm and to disarm: home, away and night
b.add(
  'alarm_control_panel.house_alarm',
  'disarmed',
  {
    code_format: 'number',
    code_arm_required: true,
    changed_by: null,
    friendly_name: 'House alarm',
    supported_features: 1 | 2 | 4,
  },
  ...dev('a1', 'living_room', 'House alarm'),
);
// a humidifier, a water heater and a valve
b.add(
  'humidifier.bedroom_humidifier',
  'on',
  {
    device_class: 'humidifier',
    humidity: 45,
    current_humidity: 38,
    min_humidity: 30,
    max_humidity: 70,
    mode: 'normal',
    available_modes: ['normal', 'eco', 'sleep'],
    friendly_name: 'Bedroom humidifier',
    supported_features: 1,
  },
  ...dev('h1', 'bedroom', 'Bedroom humidifier'),
);
b.add(
  'water_heater.tank',
  'eco',
  {
    temperature: 50,
    current_temperature: 49,
    min_temp: 40,
    max_temp: 60,
    operation_mode: 'eco',
    operation_list: ['eco', 'electric', 'off'],
    away_mode: 'off',
    friendly_name: 'Water heater',
    // target temperature, operation mode, away mode, on and off
    supported_features: 1 | 2 | 4 | 8,
  },
  ...dev('wh1', 'garage', 'Water heater'),
);
b.add(
  'valve.garden_valve',
  'closed',
  {device_class: 'water', reports_position: false, friendly_name: 'Garden valve', supported_features: 1 | 2},
  ...dev('vl1', 'garage', 'Garden valve'),
);
// a kitchen timer with six of its ten minutes left
b.add(
  'timer.kitchen_timer',
  'active',
  {
    duration: '0:10:00',
    remaining: '0:10:00',
    finishes_at: fromNow(6 * 60e3),
    editable: true,
    friendly_name: 'Kitchen timer',
  },
  {area_id: 'kitchen', platform: 'timer'},
);
// two leak sensors, both dry (the leak's spec and tests make one wet), each with its battery (the sink's is low: the fourth battery, with the two locks')
b.add(
  'binary_sensor.kitchen_sink_leak',
  'off',
  {device_class: 'moisture', friendly_name: 'Kitchen sink leak'},
  ...dev('w1', 'kitchen', 'Kitchen sink leak sensor', 'zha'),
);
b.add(
  'sensor.kitchen_sink_leak_battery',
  12,
  {device_class: 'battery', unit_of_measurement: '%', friendly_name: 'Kitchen sink leak battery'},
  ...dev('w1', 'kitchen', 'Kitchen sink leak sensor', 'zha'),
);
b.add(
  'binary_sensor.utility_leak',
  'off',
  {device_class: 'moisture', friendly_name: 'Utility room leak'},
  ...dev('w2', 'garage', 'Utility room leak sensor', 'zha'),
);
b.add(
  'sensor.utility_leak_battery',
  97,
  {device_class: 'battery', unit_of_measurement: '%', friendly_name: 'Utility room leak battery'},
  ...dev('w2', 'garage', 'Utility room leak sensor', 'zha'),
);
// two calendars and two to-do lists, with no area. A calendar's state holds its next event, tomorrow at the earliest, so
// Home's smart stack (today's events) stays as it was; the week is in `calendars`, the items in `todos`
b.add('calendar.family', 'off', {
  message: 'Swimming lesson',
  start_time: nextAt(0, 0, 9 * 3600e3),
  end_time: nextAt(0, 0, 10 * 3600e3),
  all_day: false,
  friendly_name: 'Family',
});
b.add('calendar.recycling', 'off', {
  message: 'Recycling pickup',
  start_time: nextAt(0, 0, 24 * 3600e3),
  end_time: nextAt(0, 0, 48 * 3600e3),
  all_day: true,
  friendly_name: 'Recycling',
});
b.add('todo.shopping_list', '3', {friendly_name: 'Shopping list', supported_features: 1 | 4 | 8});
b.add('todo.chores', '2', {friendly_name: 'Chores', supported_features: 1 | 4 | 8});

// a UniFi Network house (spec 27): a gateway, a switch (eight ports and two SFP), two access points and a meshed one, three Wi-Fi networks, twelve clients (nine home, one of them wired at a gigabit), the lines' latency and one firmware update.
// The rows are the integration's own shape: `platform: 'unifi'`, a `translation_key` for each role and, on the devices, `model`, `connections` and `via_device_id`; the names and the addresses are made up and nothing here has an area.
const unifi = (device_id, translation_key) => ({
  platform: 'unifi',
  ...(device_id && {device_id}),
  ...(translation_key && {translation_key}),
});
const unifiDevice = (id, name, model, mac, via = null) => ({
  id,
  name,
  model,
  connections: [['mac', mac]],
  ...(via && {via_device_id: via}),
});
const GATEWAY = unifiDevice('u_gw', 'Gateway', 'UDMPRO', 'aa:bb:cc:00:00:01');
const SWITCH = unifiDevice('u_sw', 'Switch', 'US8P150', 'aa:bb:cc:00:00:02', 'u_gw');
const APS = [
  unifiDevice('u_ap1', 'Hall AP', 'U7LR', 'aa:bb:cc:00:00:03', 'u_sw'),
  unifiDevice('u_ap2', 'Upstairs AP', 'U7LR', 'aa:bb:cc:00:00:04', 'u_sw'),
  unifiDevice('u_ap3', 'Garden AP', 'UDMB', 'aa:bb:cc:00:00:05', 'u_ap1'),
];
b.add('sensor.gateway_state', 'connected', {friendly_name: 'Gateway State'}, unifi('u_gw', 'device_state'), GATEWAY);
b.add(
  'sensor.gateway_cpu',
  9,
  {unit_of_measurement: '%', friendly_name: 'Gateway CPU utilization'},
  unifi('u_gw', 'device_cpu_utilization'),
);
b.add(
  'sensor.gateway_memory',
  43,
  {unit_of_measurement: '%', friendly_name: 'Gateway Memory utilization'},
  unifi('u_gw', 'device_memory_utilization'),
);
b.add(
  'sensor.gateway_uptime',
  fromNow(-12 * 86400e3),
  {device_class: 'timestamp', friendly_name: 'Gateway Uptime'},
  {...unifi('u_gw', null), entity_category: 'diagnostic'},
);
b.add(
  'sensor.gateway_temperature',
  52,
  {device_class: 'temperature', unit_of_measurement: '°C', friendly_name: 'Gateway Temperature'},
  unifi('u_gw', 'device_sub_temperature'),
);
// the latency to three targets on each line: the primary (WAN) and the backup (WAN2)
for (const [id, name, ms] of [
  ['wan_cloudflare', 'Cloudflare WAN latency', 11],
  ['wan_google', 'Google WAN latency', 13],
  ['wan2_cloudflare', 'Cloudflare WAN2 latency', 38],
])
  b.add(
    `sensor.gateway_${id}`,
    ms,
    {unit_of_measurement: 'ms', friendly_name: `Gateway ${name}`},
    unifi('u_gw', 'wan_latency'),
  );
b.add('sensor.switch_state', 'connected', {friendly_name: 'Switch State'}, unifi('u_sw', 'device_state'), SWITCH);
b.add(
  'sensor.switch_uptime',
  fromNow(-30 * 86400e3),
  {device_class: 'timestamp', friendly_name: 'Switch Uptime'},
  {...unifi('u_sw', null), entity_category: 'diagnostic'},
);
// each port's link speed, 0 for a port with nothing plugged in
[1000, 1000, 2500, 100, 0, 1000, 0, 1000].forEach((mbps, i) =>
  b.add(
    `sensor.switch_port_${i + 1}_link_speed`,
    mbps,
    {unit_of_measurement: 'Mbit/s', friendly_name: `Switch Port ${i + 1} Link speed`},
    unifi('u_sw', 'port_link_speed'),
  ),
);
[10000, 0].forEach((mbps, i) =>
  b.add(
    `sensor.switch_sfp_${i + 1}_link_speed`,
    mbps,
    {unit_of_measurement: 'Mbit/s', friendly_name: `Switch SFP ${i + 1} Link speed`},
    unifi('u_sw', 'port_link_speed'),
  ),
);
APS.forEach((device, i) => {
  const slug = device.name.toLowerCase().replace(' ', '_');
  b.add(
    `sensor.${slug}_state`,
    'connected',
    {friendly_name: `${device.name} State`},
    unifi(device.id, 'device_state'),
    device,
  );
  b.add(
    `sensor.${slug}_clients`,
    [4, 3, 1][i],
    {friendly_name: `${device.name} Clients`},
    unifi(device.id, 'device_clients'),
  );
});
// the uplinks: the switch hangs off the gateway, the first two access points off the switch, and the meshed access point off the first one
[
  ['switch', 'u_sw', 'Switch', 'aa:bb:cc:00:00:01'],
  ['hall_ap', 'u_ap1', 'Hall AP', 'aa:bb:cc:00:00:02'],
  ['upstairs_ap', 'u_ap2', 'Upstairs AP', 'aa:bb:cc:00:00:02'],
  ['garden_ap', 'u_ap3', 'Garden AP', 'aa:bb:cc:00:00:03'],
].forEach(([slug, id, name, mac]) =>
  b.add(`sensor.${slug}_uplink_mac`, mac, {friendly_name: `${name} Uplink MAC`}, unifi(id, 'device_uplink_mac')),
);
// the Wi-Fi networks, each a device of its own with the count of the devices on it
[
  ['wlan_family', 'Family', 4],
  ['wlan_things', 'Things', 3],
  ['wlan_guests', 'Guests', 1],
].forEach(([id, name, clients]) =>
  b.add(`sensor.${id}_clients`, clients, {friendly_name: `${name} Clients`}, unifi(`u_${id}`, 'wlan_clients'), {
    id: `u_${id}`,
    name,
  }),
);
// twelve clients, nine of them home
[
  'Laptop One',
  'Laptop Two',
  'Tablet',
  'Streaming stick',
  'Printer',
  'Speaker',
  'Thermostat bridge',
  'Game console',
  'Desktop',
  'Phone One',
  'Phone Two',
  'Phone Three',
].forEach((name, i) =>
  b.add(
    `device_tracker.${name.toLowerCase().replaceAll(' ', '_')}`,
    i < 9 ? 'home' : 'not_home',
    {friendly_name: name, source_type: 'router'},
    unifi(null, null),
  ),
);
// the desktop is wired: the integration's link-speed sensor sits on the client's own device, which takes the client's name (the Network tab's watched devices join the speed to the tracker by that name)
b.add(
  'sensor.desktop_link_speed',
  1000,
  {unit_of_measurement: 'Mbit/s', friendly_name: 'Desktop Link speed'},
  {...unifi('u_desktop', 'wired_client_link_speed'), entity_category: 'diagnostic'},
  {id: 'u_desktop', name: 'Desktop'},
);
// the firmware: one waiting on the gateway, the switch up to date
b.add('update.gateway_firmware', 'on', {friendly_name: 'Gateway Firmware', in_progress: false}, unifi('u_gw', null));
b.add('update.switch_firmware', 'off', {friendly_name: 'Switch Firmware', in_progress: false}, unifi('u_sw', null));

// the home health bridge (spec 27, Network 9; ADR 0068): the four scopes the panel shows, each at 0 (healthy), and the issues sensor with no issue; the package's `rest` sensors, which are in no registry here
for (const scope of ['internet', 'dns', 'pihole', 'unifi'])
  b.add(`sensor.home_health_${scope}`, 0, {friendly_name: `Home health ${scope}`});
b.add('sensor.home_health_issues', 0, {friendly_name: 'Home health issues', result: []});

// the bridge's sensors of the internet (spec 27, Network 11): both web checks up, the response time to two targets, the line's speed now in bit/s, the primary line up and the backup unconnected (a vector row each, joined by the group),
// the last speed test two hours old at 612 of a 1000 plan, and three drops this month
const vector = rows => ({
  result: rows.map(([group, value]) => ({metric: {wan_networkgroup: group}, value: [1_700_000_000, String(value)]})),
});
b.add('sensor.network_web_v4', 1, {friendly_name: 'Network web v4'});
b.add('sensor.network_web_v6', 1, {friendly_name: 'Network web v6'});
b.add('sensor.network_rtt_cloudflare', 12, {friendly_name: 'Network rtt Cloudflare', unit_of_measurement: 'ms'});
b.add('sensor.network_rtt_google', 14, {friendly_name: 'Network rtt Google', unit_of_measurement: 'ms'});
b.add('sensor.network_download', 38_000_000, {friendly_name: 'Network download', unit_of_measurement: 'bit/s'});
b.add('sensor.network_upload', 4_000_000, {friendly_name: 'Network upload', unit_of_measurement: 'bit/s'});
b.add('sensor.network_lines', 1, {
  friendly_name: 'Network lines',
  ...vector([
    ['WAN', 1],
    ['WAN2', 0],
  ]),
});
b.add('sensor.network_lines_priority', 2, {
  friendly_name: 'Network lines priority',
  ...vector([
    ['WAN', 1],
    ['WAN2', 2],
  ]),
});
b.add('sensor.network_speedtest_download', 612, {
  friendly_name: 'Network speedtest download',
  unit_of_measurement: 'Mb/s',
});
b.add('sensor.network_speedtest_upload', 41, {friendly_name: 'Network speedtest upload', unit_of_measurement: 'Mb/s'});
b.add('sensor.network_speedtest_ping', 9, {friendly_name: 'Network speedtest ping', unit_of_measurement: 'ms'});
b.add('sensor.network_speedtest_at', fromNow(-2 * 3600e3), {
  friendly_name: 'Network speedtest at',
  device_class: 'timestamp',
});
b.add('sensor.network_plan_download', 1000, {friendly_name: 'Network plan download', unit_of_measurement: 'Mb/s'});
b.add('sensor.network_plan_upload', 100, {friendly_name: 'Network plan upload', unit_of_measurement: 'Mb/s'});
b.add('sensor.network_drops_month', 3, {friendly_name: 'Network drops month'});
// and DNS (Network 12): 18 percent of the last 24 hours' lookups blocked, and DNS answering in 9 ms
b.add('sensor.network_dns_blocked', 18, {friendly_name: 'Network DNS blocked', unit_of_measurement: '%'});
b.add('sensor.network_dns_response', 9, {friendly_name: 'Network DNS response', unit_of_measurement: 'ms'});
// and the Wi-Fi's health (Network 13): the airtime of the three access points (22, 35 and 12 percent, by their name and MAC, the series the controller names), their retries per 100 packets (by name alone, as the
// user networks' radios have no MAC), four devices with a weak signal, no one on the VPN and two DHCP pools with room (under 80 percent)
const apRows = rows =>
  rows.map(([name, mac, value]) => ({
    metric: mac ? {name, mac} : {name},
    value: [1_700_000_000, String(value)],
  }));
b.add('sensor.network_ap_airtime', 35, {
  friendly_name: 'Network AP airtime',
  unit_of_measurement: '%',
  result: apRows([
    ['Hall AP', 'aa:bb:cc:00:00:03', 22],
    ['Upstairs AP', 'aa:bb:cc:00:00:04', 35],
    ['Garden AP', 'aa:bb:cc:00:00:05', 12],
  ]),
});
b.add('sensor.network_ap_retries', 17, {
  friendly_name: 'Network AP retries',
  result: apRows([
    ['Hall AP', null, 9],
    ['Upstairs AP', null, 17],
    ['Garden AP', null, 4],
  ]),
});
b.add('sensor.network_weak_signal', 4, {friendly_name: 'Network weak signal'});
b.add('sensor.network_vpn_users', 0, {friendly_name: 'Network VPN users'});
b.add('sensor.network_dhcp', 46, {
  friendly_name: 'Network DHCP',
  unit_of_measurement: '%',
  result: [
    {metric: {network: 'Home'}, value: [1_700_000_000, '46']},
    {metric: {network: 'Guests'}, value: [1_700_000_000, '12']},
  ],
});

// Home Assistant's own health (spec 49): the backup integration's four sensors and three updates of its own software, all healthy; the UniFi gateway's firmware above is `on` and must not count.
// The rows are the integrations' own shape: `platform: 'backup'` with a `translation_key` for each sensor, and `platform: 'hassio'` or `'marketplace'` for the updates.
const BACKUP = {id: 'ha_backup', name: 'Backup'};
const backup = translation_key => ({platform: 'backup', device_id: 'ha_backup', translation_key});
b.add(
  'sensor.backup_backup_manager_state',
  'idle',
  {device_class: 'enum', friendly_name: 'Backup Backup Manager state'},
  backup('backup_manager_state'),
  BACKUP,
);
b.add(
  'sensor.backup_last_successful_automatic_backup',
  fromNow(-20 * 3600e3),
  {device_class: 'timestamp', friendly_name: 'Backup Last successful automatic backup'},
  backup('last_successful_automatic_backup'),
);
b.add(
  'sensor.backup_last_attempted_automatic_backup',
  fromNow(-20 * 3600e3),
  {device_class: 'timestamp', friendly_name: 'Backup Last attempted automatic backup'},
  backup('last_attempted_automatic_backup'),
);
b.add(
  'sensor.backup_next_scheduled_automatic_backup',
  nextAt(4, 45),
  {device_class: 'timestamp', friendly_name: 'Backup Next scheduled automatic backup'},
  backup('next_scheduled_automatic_backup'),
);
const own = (platform, title, installed, latest) => [
  {
    title,
    installed_version: installed,
    latest_version: latest,
    skipped_version: null,
    in_progress: false,
    friendly_name: `${title} Update`,
  },
  {platform},
];
b.add('update.home_assistant_core_update', 'off', ...own('hassio', 'Home Assistant Core', '2026.12.0', '2026.12.0'));
b.add('update.studio_code_server_update', 'off', ...own('hassio', 'Studio Code Server', '6.0.1', '6.0.1'));
b.add('update.home_panel_update', 'off', ...own('marketplace', 'Home panel', '3.3.1', '3.3.1'));

export const {states, entities, devices} = b.data;
export {areas};
export const {config, user, users, services} = bare;
/**
 * The calendars' events, by calendar: `day` is days from today (local), `at` the local start and `hours` the length, or
 * `allDay`. The reader turns them into what `calendar/event/subscribe` sends. None is today (see the calendar states above).
 */
export const calendars = {
  'calendar.family': [
    {summary: 'Swimming lesson', day: 1, at: [9, 0], hours: 1},
    {summary: 'Dentist', day: 2, at: [15, 30], hours: 1},
    {summary: 'Parent-teacher meeting', day: 3, at: [18, 0], hours: 1.5},
    {summary: 'Soccer practice', day: 4, at: [17, 0], hours: 1.5},
    {summary: 'Dinner with friends', day: 6, at: [19, 0], hours: 3},
  ],
  'calendar.recycling': [
    {summary: 'Recycling pickup', day: 2, allDay: true},
    {summary: 'Garbage pickup', day: 5, allDay: true},
  ],
};
/** The to-do lists' items, by list, as `todo/item/subscribe` sends them; `dueDay` is days from today (local), read into `due`. */
export const todos = {
  'todo.shopping_list': [
    {uid: 'shop-1', summary: 'Milk', status: 'needs_action'},
    {uid: 'shop-2', summary: 'Eggs', status: 'needs_action'},
    {uid: 'shop-3', summary: 'Coffee beans', status: 'needs_action', dueDay: 1},
    {uid: 'shop-4', summary: 'Bread', status: 'completed'},
  ],
  'todo.chores': [
    {uid: 'chore-1', summary: 'Water the plants', status: 'needs_action'},
    {uid: 'chore-2', summary: 'Take out the bins', status: 'needs_action', dueDay: 2},
    {uid: 'chore-3', summary: 'Change the furnace filter', status: 'completed'},
  ],
};
/**
 * The automations the Automations tab lists, each `{entity_id, config}` (`noRun: true` for one with no run stored). The
 * reader adds their entities to the states and gives each one finished run today, so a test that serves other
 * automations changes the states and the traces with them.
 */
export const automations = [
  {
    entity_id: 'automation.lights_off_at_sunrise',
    config: {
      id: 'lights_off_at_sunrise',
      alias: 'Lights - off at sunrise',
      description: 'Every light goes off when the sun rises.',
      triggers: [{trigger: 'sun', event: 'sunrise'}],
      conditions: [],
      actions: [{action: 'light.turn_off', target: {entity_id: 'all'}}],
      mode: 'single',
    },
  },
  {
    entity_id: 'automation.heating_evening',
    config: {
      id: 'heating_evening',
      alias: 'Heating - evening setpoints',
      triggers: [{trigger: 'time', at: '18:00:00'}],
      conditions: [{condition: 'state', entity_id: 'input_boolean.heating_away', state: 'off'}],
      actions: [
        {action: 'climate.set_temperature', target: {entity_id: 'climate.living_room'}, data: {temperature: 21}},
      ],
      mode: 'single',
    },
  },
  {
    entity_id: 'automation.front_door_light',
    config: {
      id: 'front_door_light',
      alias: 'Entrance - light when the door opens after dark',
      triggers: [{trigger: 'state', entity_id: 'binary_sensor.front_door', to: 'on'}],
      conditions: [{condition: 'state', entity_id: 'sun.sun', state: 'below_horizon'}],
      actions: [
        {action: 'light.turn_on', target: {entity_id: 'light.living_room_1'}},
        {delay: {minutes: 5}},
        {action: 'light.turn_off', target: {entity_id: 'light.living_room_1'}},
      ],
      mode: 'restart',
    },
  },
];
/** The repairs Home Assistant has waiting (`repairs/list_issues`, spec 49): none in a healthy house. */
export const repairs = [];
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
