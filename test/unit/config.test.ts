// resolveConfig(): panel config + the house's states → what the panel runs with
import {test, expect} from 'vitest';
import {checkConfig, resolveConfig, guessIcon, threadAddress, DEFAULT_ENTITIES} from '../../src/core/config.ts';

const st = (id: string, attrs: Record<string, unknown> = {}) =>
  [id, {entity_id: id, state: 'on', attributes: attrs}] as const;
const states = Object.fromEntries([
  st('weather.springfield_forecast'),
  st('weather.other'),
  st('sensor.springfield_temperature'),
  st('sensor.springfield_humidity'),
  st('climate.thermostat_living_room', {friendly_name: 'Thermostat Living Room'}),
  st('climate.bedroom', {friendly_name: 'Main bedroom'}),
  st('climate.heat_pump'),
  st('person.alex', {friendly_name: 'Alex Example'}),
  st('person.sam', {friendly_name: 'Sam'}),
  st('sensor.hilo_gateway_2'),
]);

test('no config and no states: generic defaults, nothing personal', () => {
  const c = resolveConfig(undefined, undefined);
  expect(c.entities.weather).toBe(null);
  expect(c.rooms).toStrictEqual([]);
  expect(c.people).toStrictEqual([]);
  expect(c.scenes).toStrictEqual([]);
  expect(c.modes).toStrictEqual([]);
  expect(c.house).toBe(null);
  expect(c.car).toStrictEqual({name: null, color: null, battery_kwh: null});
  expect(c.names).toStrictEqual({});
  expect(c.entities.sun).toBe('sun.sun');
});

test('every default entity is null or a well-formed entity id', () => {
  for (const [k, v] of Object.entries(DEFAULT_ENTITIES))
    expect(v === null || /^[a-z_]+\.[a-z0-9_]+$/.test(v), `${k}: ${v}`).toBeTruthy();
});

test('weather: a *_forecast entity wins, and its town finds the Environment Canada sensors', () => {
  const c = resolveConfig({}, states);
  expect(c.entities.weather).toBe('weather.springfield_forecast');
  expect(c.entities.outT).toBe('sensor.springfield_temperature');
  expect(c.entities.hum).toBe('sensor.springfield_humidity');
  expect(c.entities.uv, 'a sensor that does not exist stays unset').toBe(null);
});

test('entities from the config win, in snake_case or by their short key', () => {
  const c = resolveConfig(
    {
      entities: {
        weather: 'weather.other',
        grid_power: 'sensor.meter',
        whT: 'sensor.tank',
        heat_pump: 'climate.heat_pump',
        bogus: 'x.y',
      },
    },
    states,
  );
  expect(c.entities.weather).toBe('weather.other');
  expect(c.entities.outT, 'no Environment Canada sensors for weather.other').toBe(null);
  expect(c.entities.grid).toBe('sensor.meter');
  expect(c.entities.whT).toBe('sensor.tank');
  expect(c.heatPumps).toStrictEqual([{key: 'hp', climate: 'climate.heat_pump'}]);
  expect(!('bogus' in c.entities)).toBeTruthy();
});

test('weather: without a *_forecast entity, the first weather entity', () => {
  expect(resolveConfig({}, Object.fromEntries([st('weather.home'), st('sensor.x')])).entities.weather).toBe(
    'weather.home',
  );
});

test('Hilo gateway: found under its _2 name', () => {
  expect(resolveConfig({}, states).entities.gateway).toBe('sensor.hilo_gateway_2');
});

test('Charge now helper: found at input_boolean.ev_charge_now, unset without it, and the config wins', () => {
  const helper = Object.fromEntries([st('input_boolean.ev_charge_now'), st('input_boolean.mine')]);
  expect(resolveConfig({}, helper).entities.wbChargeNow).toBe('input_boolean.ev_charge_now');
  expect(resolveConfig({}, states).entities.wbChargeNow).toBe(null);
  expect(resolveConfig({entities: {ev_charge_now: 'input_boolean.mine'}}, helper).entities.wbChargeNow).toBe(
    'input_boolean.mine',
  );
});

test('heat pumps: one or a list, in order, the first with the key a single one has; none, an empty one and one named twice', () => {
  const pumps = (entities: object) => resolveConfig({entities}, states).heatPumps;
  expect(pumps({heat_pump: ['climate.b', 'climate.a', 'climate.b', null]})).toStrictEqual([
    {key: 'hp', climate: 'climate.b'},
    {key: 'hp:climate.a', climate: 'climate.a'},
  ]);
  expect(pumps({hp: 'climate.b'})).toStrictEqual([{key: 'hp', climate: 'climate.b'}]);
  for (const none of [{}, {heat_pump: null}, {heat_pump: ''}, {heat_pump: []}]) expect(pumps(none)).toStrictEqual([]);
});

test('rooms: every heat pump of a list is left out of the discovered ones', () => {
  const c = resolveConfig({entities: {heat_pump: ['climate.heat_pump', 'climate.bedroom']}}, states);
  expect(c.rooms.map(r => r.climate)).toStrictEqual(['climate.thermostat_living_room']);
});

test('rooms: discovered from thermostats except the heat pump, with Hilo-style sensor names', () => {
  const c = resolveConfig({entities: {heat_pump: 'climate.heat_pump'}}, states);
  expect(c.rooms.map(r => r.climate)).toStrictEqual(['climate.bedroom', 'climate.thermostat_living_room']);
  const lr = c.rooms[1];
  expect(lr.k).toBe('living_room');
  expect(lr.temp).toBe('sensor.thermostat_living_room_temperature');
  expect(lr.target).toBe('sensor.thermostat_living_room_target_temperature');
  expect(lr.power).toBe('sensor.thermostat_living_room_power');
  expect(lr.icon).toBe('sofa');
  expect(c.rooms[0].icon).toBe('bed');
});

test('rooms: the configured list, in order, with names, icons and sensor overrides', () => {
  const c = resolveConfig(
    {
      rooms: [
        {climate: 'climate.bedroom', name: 'Kids', icon: 'bed', temperature: 'sensor.kids_temp'},
        'climate.garage',
        {climate: 'climate.x', icon: 'not-an-icon'},
      ],
    },
    states,
  );
  expect(c.rooms.map(r => [r.k, r.n, r.icon])).toStrictEqual([
    ['bedroom', 'Kids', 'bed'],
    ['garage', null, 'car'],
    ['x', null, 'therm'],
  ]);
  expect(c.rooms[0].temp).toBe('sensor.kids_temp');
});

test('rooms: an image is the room card’s picture, trimmed; none or a blank one is null', () => {
  const c = resolveConfig(
    {
      rooms: [
        {climate: 'climate.bedroom', image: ' /local/rooms/bedroom.webp '},
        'climate.garage',
        {climate: 'climate.x', image: ''},
      ],
    },
    states,
  );
  expect(c.rooms.map(r => r.image)).toStrictEqual(['/local/rooms/bedroom.webp', null, null]);
  expect(c.rooms.map(r => r.explicitIcon)).toStrictEqual([null, null, null]);
});

test('people: configured names, else person entities by first name', () => {
  expect(resolveConfig({}, states).people).toStrictEqual(['Alex', 'Sam']);
  expect(resolveConfig({people: 'Jo'}, states).people).toStrictEqual(['Jo']);
});

test('house image: one URL for both themes, or day and night', () => {
  expect(resolveConfig({house_image: '/local/h.png'}).house).toStrictEqual({
    day: '/local/h.png',
    night: '/local/h.png',
  });
  expect(resolveConfig({house_image: {night: '/local/n.png'}}).house).toStrictEqual({
    day: '/local/n.png',
    night: '/local/n.png',
  });
  expect(resolveConfig({house_image: {}}).house).toBe(null);
});

test('wallpaper: the house picture is the wallpaper unless the config says none', () => {
  expect(resolveConfig({}).wallpaper).toBe('house');
  expect(resolveConfig({house_image: '/local/h.png', wallpaper: 'house'}).wallpaper).toBe('house');
  expect(resolveConfig({house_image: '/local/h.png', wallpaper: 'none'}).wallpaper).toBe('none');
  // the picture stays on the Home card: `none` takes away the wallpaper role only
  expect(resolveConfig({house_image: '/local/h.png', wallpaper: 'none'}).house).toStrictEqual({
    day: '/local/h.png',
    night: '/local/h.png',
  });
});

test('home_sentence: Home says its sentence unless the config says false (spec 33)', () => {
  expect(resolveConfig({}).homeSentence).toBe(true);
  expect(resolveConfig({home_sentence: true}).homeSentence).toBe(true);
  expect(resolveConfig({home_sentence: false}).homeSentence).toBe(false);
  // a wrong type is a config problem (config-check.test.ts) and the default stands
  expect(resolveConfig({home_sentence: 'no'}).homeSentence).toBe(true);
});

test('morning_brief: the brief is on and its sleep window starts at 22:00 unless the config says otherwise (spec 34)', () => {
  expect(resolveConfig({}).brief).toEqual({on: true, sleepFrom: 22});
  expect(resolveConfig({morning_brief: {enabled: false}}).brief).toEqual({on: false, sleepFrom: 22});
  expect(resolveConfig({morning_brief: {sleep_from: ' 23:30 '}}).brief).toEqual({on: true, sleepFrom: 23.5});
  expect(resolveConfig({morning_brief: {sleep_from: '0:45'}}).brief.sleepFrom).toBe(0.75);
  // a start that is no time of day is a config problem (below) and the default stands
  expect(resolveConfig({morning_brief: {sleep_from: '25:00'}}).brief.sleepFrom).toBe(22);
  expect(resolveConfig({morning_brief: {sleep_from: 'soon'}}).brief.sleepFrom).toBe(22);
});

test('morning_brief: a start that is not a time of day is said where it is written', () => {
  expect(checkConfig({morning_brief: {sleep_from: '25:00'}})).toEqual([
    {
      path: 'morning_brief.sleep_from',
      key: 'config.notATime',
      values: {path: 'morning_brief.sleep_from', got: '25:00'},
    },
  ]);
  expect(checkConfig({morning_brief: {sleep_from: '7:60'}})[0]).toMatchObject({key: 'config.notATime'});
  expect(checkConfig({morning_brief: {sleep_from: 'soon'}})[0]).toMatchObject({
    path: 'morning_brief.sleep_from',
    key: 'config.notATime',
  });
  expect(checkConfig({morning_brief: {enabled: 'no'}})[0]).toMatchObject({key: 'config.wrongType'});
  expect(checkConfig({morning_brief: {enabled: true, sleep_from: '21:15'}})).toEqual([]);
});

test('scenes, modes, Adaptive Lighting areas and car pass through', () => {
  const c = resolveConfig({
    scenes: ['scene.a'],
    modes: 'input_boolean.b',
    adaptive_lighting_areas: {hall: 'switch.al'},
    car: {name: 'EV', color: '#123'},
  });
  expect(c.scenes).toStrictEqual(['scene.a']);
  expect(c.modes).toStrictEqual(['input_boolean.b']);
  expect(c.alAreas).toStrictEqual({hall: 'switch.al'});
  expect(c.car).toStrictEqual({name: 'EV', color: '#123', battery_kwh: null});
  expect(resolveConfig({car: {battery_kwh: 91}}).car.battery_kwh).toBe(91);
  expect(resolveConfig({car: {battery_kwh: 'x'}}).car.battery_kwh).toBe(null);
});

test('split_light_areas: a list or one area, empty by default', () => {
  expect(resolveConfig({}).splitLightAreas).toStrictEqual([]);
  expect(resolveConfig({split_light_areas: 'living_room'}).splitLightAreas).toStrictEqual(['living_room']);
  expect(resolveConfig({split_light_areas: ['kitchen', 'den']}).splitLightAreas).toStrictEqual(['kitchen', 'den']);
});

test('climate_station: an identifier (a number too), false for none, null (look for the nearest) by default and for anything else', () => {
  expect(resolveConfig({climate_station: '7000100'}).climateStation).toBe('7000100');
  expect(resolveConfig({climate_station: false}).climateStation).toBe(false);
  expect(resolveConfig({}).climateStation).toBeNull();
  expect(resolveConfig({climate_station: true}).climateStation).toBeNull();
  // YAML reads an unquoted identifier as a number
  expect(resolveConfig({climate_station: 7000100}).climateStation).toBe('7000100');
  expect(resolveConfig({climate_station: Infinity}).climateStation).toBeNull();
  expect(resolveConfig({climate_station: ''}).climateStation).toBeNull();
});

test('names: passed through as the user wrote it, an empty record when it is not a record', () => {
  const names = {'Living room': {fr: 'Salon'}, 'light.lamp': {en: 'Lamp', fr: 'Lampe'}};
  expect(resolveConfig({names}).names).toStrictEqual(names);
  expect(resolveConfig({}).names).toStrictEqual({});
  expect(resolveConfig({names: ['Salon']}).names).toStrictEqual({});
  expect(resolveConfig({names: 'Salon'}).names).toStrictEqual({});
  expect(resolveConfig({names: null}).names).toStrictEqual({});
});

test('HA adds _panel_custom to the config; it is ignored', () => {
  expect(() => resolveConfig({_panel_custom: {name: 'home-panel', module_url: '/local/x.js'}}, states)).not.toThrow();
});

test('room icons from names, English and French', () => {
  expect(guessIcon('Chambre des maîtres')).toBe('bed');
  expect(guessIcon('Salle de bain')).toBe('bath');
  expect(guessIcon('Bureau')).toBe('desk');
  expect(guessIcon('Salon')).toBe('sofa');
  expect(guessIcon('Attic')).toBe('therm');
});

test('light_links: pairs as a list or with a switch; anything else is dropped', () => {
  expect(resolveConfig({}).lightLinks).toStrictEqual([]);
  expect(
    resolveConfig({
      light_links: [['a', 'b'], {lights: ['light.x', 'light.y'], switch: 'input_boolean.l'}, ['only-one'], 'nonsense'],
    }).lightLinks,
  ).toStrictEqual([
    {keys: ['a', 'b'], sw: null},
    {keys: ['light.x', 'light.y'], sw: 'input_boolean.l'},
  ]);
});

test('night_mode: the alias of night, beside away_mode, and unset by default (spec 46)', () => {
  expect(resolveConfig({}, {}).entities.night).toBeNull();
  expect(resolveConfig({entities: {night_mode: 'input_boolean.night_mode'}}, {}).entities.night).toBe(
    'input_boolean.night_mode',
  );
});

test('idle_stack: on by default, reminders need an HH:MM time, away_mode alias', () => {
  expect(resolveConfig({}, {}).stack).toStrictEqual({on: true, sunriseOff: false, reminders: []});
  const c = resolveConfig(
    {
      entities: {away_mode: 'input_boolean.away'},
      idle_stack: {
        enabled: false,
        sunrise_lights_off: true,
        reminders: [{at: '20:00', title: 'Bedtime', text: 'Lamp to night', lead: 20}, {at: 'later'}, null],
      },
    },
    {},
  );
  expect(c.entities.away).toBe('input_boolean.away');
  expect(c.stack).toStrictEqual({
    on: false,
    sunriseOff: true,
    reminders: [{at: '20:00', title: 'Bedtime', text: 'Lamp to night', lead: 20}],
  });
});

test('ask.cheat_sheet: the https page as it is, null when absent or not https', () => {
  const entity = 'ai_task.local_model';
  expect(resolveConfig({ask: {entity, cheat_sheet: 'https://example.com/ask-cheat-sheet'}}, {}).ask?.cheatSheet).toBe(
    'https://example.com/ask-cheat-sheet',
  );
  expect(resolveConfig({ask: {entity}}, {}).ask?.cheatSheet).toBeNull();
  expect(
    resolveConfig({ask: {entity, cheat_sheet: 'http://example.com/ask-cheat-sheet'}}, {}).ask?.cheatSheet,
  ).toBeNull();
});

test('ask: off without the block, the entity and the exclusions as a list, a refused entity drops the block', () => {
  expect(resolveConfig({}, {}).ask).toBeNull();
  expect(resolveConfig({ask: {entity: 'ai_task.local_model'}}, {}).ask).toStrictEqual({
    entity: 'ai_task.local_model',
    exclude: [],
    cheatSheet: null,
  });
  expect(resolveConfig({ask: {entity: 'ai_task.local_model', exclude: 'sensor.a'}}, {}).ask?.exclude).toStrictEqual([
    'sensor.a',
  ]);
  expect(resolveConfig({ask: {entity: 'ai_task.m', exclude: ['sensor.a', 'sensor.b']}}, {}).ask?.exclude).toStrictEqual(
    ['sensor.a', 'sensor.b'],
  );
  expect(resolveConfig({ask: {entity: 'conversation.assistant'}}, {}).ask).toBeNull();
});

test('door_cameras: empty without the block, one pairing or a list, 60 seconds by default, the first pairing of a door kept', () => {
  const door = 'binary_sensor.front_door';
  expect(resolveConfig({}, {}).doorCameras).toStrictEqual([]);
  expect(resolveConfig({door_cameras: {door, camera: 'camera.porch'}}, {}).doorCameras).toStrictEqual([
    {door, camera: 'camera.porch', ms: 60_000},
  ]);
  expect(
    resolveConfig(
      {
        door_cameras: [
          {door, camera: 'camera.porch', seconds: 30},
          {door: 'binary_sensor.garage', camera: 'camera.drive', seconds: 120},
          {door, camera: 'camera.hall'},
        ],
      },
      {},
    ).doorCameras,
  ).toStrictEqual([
    {door, camera: 'camera.porch', ms: 30_000},
    {door: 'binary_sensor.garage', camera: 'camera.drive', ms: 120_000},
  ]);
  // a bad duration takes the default, a bad id drops its pairing
  expect(
    resolveConfig(
      {
        door_cameras: [
          {door, camera: 'camera.porch', seconds: 500},
          {door: 'sensor.x', camera: 'camera.y'},
        ],
      },
      {},
    ).doorCameras,
  ).toStrictEqual([{door, camera: 'camera.porch', ms: 60_000}]);
});

test('discovery reads a friendly name as the old resolver did: through String(), a falsy value as no name', () => {
  const named = (name: unknown) =>
    resolveConfig({}, Object.fromEntries([st('person.x', {friendly_name: name})])).people;
  expect(named(['Bob'])).toStrictEqual(['Bob']);
  expect(named(7)).toStrictEqual(['7']);
  expect(named(0)).toStrictEqual([]);
  expect(named('')).toStrictEqual([]);
  expect(named(null)).toStrictEqual([]);
  expect(named({a: 1})).toStrictEqual(['[object']);
  expect(guessIcon(['Bedroom'])).toBe('bed');
  expect(guessIcon(0)).toBe('therm');
  expect(guessIcon(null)).toBe('therm');
  const room = resolveConfig({}, Object.fromEntries([st('climate.z', {friendly_name: ['Bedroom']})])).rooms;
  expect(room.map(r => r.icon)).toStrictEqual(['bed']);
});

test('devices.battery_low is the percent a battery is low at: 20 by default, and 0 or 100 fall back to it', () => {
  expect(resolveConfig({}).devices.batteryLow).toBe(20);
  expect(resolveConfig({devices: {battery_low: 35}}).devices.batteryLow).toBe(35);
  expect(resolveConfig({devices: {battery_low: 1}}).devices.batteryLow).toBe(1);
  expect(resolveConfig({devices: {battery_low: 99}}).devices.batteryLow).toBe(99);
  expect(resolveConfig({devices: {battery_low: 0}}).devices.batteryLow).toBe(20);
  expect(resolveConfig({devices: {battery_low: 100}}).devices.batteryLow).toBe(20);
});

test("network.watch (spec 27): a single id or a list, in the config's order; empty without the block", () => {
  expect(resolveConfig({}, {}).network).toStrictEqual({watch: [], hide: [], thread: {names: {}}});
  expect(resolveConfig({network: {}}, {}).network).toStrictEqual({watch: [], hide: [], thread: {names: {}}});
  expect(resolveConfig({network: {watch: 'device_tracker.printer'}}, {}).network).toStrictEqual({
    watch: ['device_tracker.printer'],
    hide: [],
    thread: {names: {}},
  });
  expect(
    resolveConfig({network: {watch: ['device_tracker.printer', 'binary_sensor.gateway_link']}}, {}).network,
  ).toStrictEqual({
    watch: ['device_tracker.printer', 'binary_sensor.gateway_link'],
    hide: [],
    thread: {names: {}},
  });
});

test("network.map.hide (spec 54): a device id or a display name, or a list, in the config's order, each once and trimmed; empty without the option", () => {
  expect(resolveConfig({network: {map: {}}}, {}).network.hide).toStrictEqual([]);
  expect(resolveConfig({network: {map: {hide: 'Den speaker'}}}, {}).network).toStrictEqual({
    watch: [],
    hide: ['Den speaker'],
    thread: {names: {}},
  });
  expect(
    resolveConfig(
      {network: {watch: 'device_tracker.printer', map: {hide: [' Den speaker', 'a1b2c3', 'Den speaker ', '']}}},
      {},
    ).network,
  ).toStrictEqual({
    watch: ['device_tracker.printer'],
    hide: ['Den speaker', 'a1b2c3'],
    thread: {names: {}},
  });
});

test('network.thread.names (spec 56): a name for each border router, by the last 16 hex digits of its address, trimmed and lower case; what has no name or no address is dropped', () => {
  const names = (raw: Record<string, string>) =>
    resolveConfig({network: {thread: {names: raw}}}, {}).network.thread.names;
  expect(names({'AA:BB:CC:DD:EE:FF:00:11:22': ' Hall hub '})).toStrictEqual({bbccddeeff001122: 'Hall hub'});
  expect(names({'3a1f2b4c5d6e7f80': 'Den speaker hub', abc: 'Too short', '0123456789abcdef': '  '})).toStrictEqual({
    '3a1f2b4c5d6e7f80': 'Den speaker hub',
  });
  expect(resolveConfig({network: {thread: {}}}, {}).network.thread.names).toStrictEqual({});
  expect(threadAddress('? 3A1F2B4C5D6E7F80')).toBe('3a1f2b4c5d6e7f80');
  expect(threadAddress('3a1f')).toBeNull();
  expect(checkConfig({network: {thread: {names: {'3a1f2b4c5d6e7f80': 'Hub'}}}})).toStrictEqual([]);
});

test('lights_key: the defaults, a configured set and scenes by time of day, and what is wrong with them', () => {
  expect(resolveConfig({}).lightsKey).toStrictEqual({
    bringBack: 'last',
    lights: [],
    rememberMs: 86_400_000,
    scenes: [],
  });
  const c = resolveConfig({
    lights_key: {
      bring_back: 'set',
      lights: 'light.a',
      remember_hours: 6,
      scenes: [
        {at: '18:00', scene: 'scene.evening'},
        {at: '6:30', scene: 'scene.morning'},
      ],
    },
  });
  expect(c.lightsKey).toStrictEqual({
    bringBack: 'set',
    lights: ['light.a'],
    rememberMs: 6 * 3_600_000,
    scenes: [
      {at: 390, scene: 'scene.morning'},
      {at: 1080, scene: 'scene.evening'},
    ],
  });
  expect(checkConfig({lights_key: {bring_back: 'last', lights: ['light.a'], remember_hours: 168}})).toEqual([]);
  expect(checkConfig({lights_key: {bring_back: 'always'}})[0]).toMatchObject({
    key: 'config.notOneOf',
    values: {options: 'last, set'},
  });
  expect(checkConfig({lights_key: {lights: ['switch.a']}})).toHaveLength(1);
  expect(checkConfig({lights_key: {remember_hours: 0}})).toHaveLength(1);
  expect(checkConfig({lights_key: {remember_hours: 200}})).toHaveLength(1);
  expect(checkConfig({lights_key: {scenes: [{at: 'dusk', scene: 'scene.a'}]}})[0]).toMatchObject({
    key: 'config.notATime',
  });
  expect(checkConfig({lights_key: {scenes: [{at: '25:00', scene: 'scene.a'}]}})[0]).toMatchObject({
    key: 'config.notATime',
  });
  expect(checkConfig({lights_key: {scenes: [{at: '18:00', scene: 'light.a'}]}})).toHaveLength(1);
  // a time that is no time is dropped from what resolves
  expect(resolveConfig({lights_key: {scenes: [{at: '25:00', scene: 'scene.a'}]}}).lightsKey.scenes).toStrictEqual([]);
});

test('upkeep (spec 49): on by default, a backup overdue after 7 days, the platforms hassio, marketplace and hacs', () => {
  expect(resolveConfig({}).upkeep).toStrictEqual({
    enabled: true,
    backupOverdueDays: 7,
    updatePlatforms: ['hassio', 'marketplace', 'hacs'],
  });
  expect(resolveConfig({upkeep: {}}).upkeep.enabled).toBe(true);
  expect(resolveConfig({upkeep: {enabled: false}}).upkeep.enabled).toBe(false);
});

test('upkeep.backup_overdue_days is a whole number of days from 1 to 60; 0, 61 and a fraction fall back to 7', () => {
  const days = (n: number) => resolveConfig({upkeep: {backup_overdue_days: n}}).upkeep.backupOverdueDays;
  expect(days(3)).toBe(3);
  expect(days(1)).toBe(1);
  expect(days(60)).toBe(60);
  expect(days(0)).toBe(7);
  expect(days(61)).toBe(7);
  expect(days(2.5)).toBe(7);
});

test('upkeep.update_platforms is a list, or one platform written as text', () => {
  expect(resolveConfig({upkeep: {update_platforms: 'hassio'}}).upkeep.updatePlatforms).toStrictEqual(['hassio']);
  expect(resolveConfig({upkeep: {update_platforms: ['hassio', 'hacs']}}).upkeep.updatePlatforms).toStrictEqual([
    'hassio',
    'hacs',
  ]);
});
