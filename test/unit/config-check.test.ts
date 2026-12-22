// checkConfig(): what is wrong with a panel config, as values. Every kind of the spec's table, with the path, the message
// key and the values written out; then what resolveConfig keeps of a config that has problems. Expected values are literals.
import {readFileSync} from 'node:fs';
import {parse} from 'yaml';
import {describe, expect, test} from 'vitest';
import {
  checkConfig,
  checkHouse,
  panelConfig,
  pruneConfig,
  resolveConfig,
  ROOM_ICONS,
  type PanelConfig,
} from '../../src/core/config.ts';
import {en} from '../../src/core/i18n/en.ts';
import {fr} from '../../src/core/i18n/fr.ts';
import {createMessages} from '../../src/core/i18n/messages.ts';

describe('what is valid', () => {
  test('the config block of examples/configuration.yaml has no problem', () => {
    const example = parse(readFileSync('examples/configuration.yaml', 'utf8')) as {
      panel_custom: {config: unknown}[];
    };
    expect(checkConfig(example.panel_custom[0].config)).toEqual([]);
  });

  test('nothing, an empty block, and what is not a block of settings have no problem', () => {
    for (const raw of [undefined, null, {}, [], 'rooms', 5, true]) expect(checkConfig(raw)).toEqual([]);
  });

  test('Home Assistant adds _panel_custom to the config, and it is not a setting of ours', () => {
    expect(checkConfig({_panel_custom: {name: 'home-panel', module_url: '/local/x.js'}})).toEqual([]);
  });

  test('both spellings of an entity, the shorthand and the long form of a room, one value or a list', () => {
    expect(
      checkConfig({
        people: 'Jo',
        scenes: 'scene.a',
        entities: {grid_power: 'sensor.a', whT: 'sensor.b', weather: null},
        rooms: 'climate.a',
        light_links: {lights: ['a', 'b']},
        idle_stack: {reminders: {at: '8:05', lead: 10}},
        house_image: '/local/h.png',
      }),
    ).toEqual([]);
    expect(
      checkConfig({
        rooms: [
          'climate.a',
          {
            climate: 'climate.b',
            name: 'B',
            icon: 'bed',
            key: 'b',
            image: '/local/b.webp',
            temperature: 's.t',
            target: 's.u',
            power: 's.p',
          },
        ],
        light_links: [['a', 'b'], {lights: ['c', 'd'], switch: 'input_boolean.l'}],
        names: {Salon: {en: 'Living room', fr: 'Salon'}},
      }),
    ).toEqual([]);
  });

  test('names parses as a record of records of text', () => {
    expect(panelConfig.is({names: {'light.lamp': {en: 'Lamp', fr: 'Lampe'}}})).toBe(true);
    expect(panelConfig.is({names: {'light.lamp': 'Lamp'}})).toBe(false);
    const typed: PanelConfig = {names: {Salon: {en: 'Living room'}}};
    expect(typed.names?.Salon.en).toBe('Living room');
  });
});

describe('config.unknownKey and config.unknownKeyHint', () => {
  test('a key that is far from every key is unknown, at the top and one level down', () => {
    expect(checkConfig({frobnicate: 1})).toEqual([
      {path: 'frobnicate', key: 'config.unknownKey', values: {path: 'frobnicate'}},
    ]);
    expect(checkConfig({car: {paint: 'red'}})).toEqual([
      {path: 'car.paint', key: 'config.unknownKey', values: {path: 'car.paint'}},
    ]);
  });

  test('peoples is people with one letter too many', () => {
    expect(checkConfig({peoples: ['Alex']})).toEqual([
      {path: 'peoples', key: 'config.unknownKeyHint', values: {path: 'peoples', hint: 'people'}},
    ]);
  });

  test('climat in a room is climate, and the room has no climate', () => {
    expect(checkConfig({rooms: [{climat: 'climate.office'}]})).toEqual([
      {path: 'rooms[0]', key: 'config.missingKey', values: {path: 'rooms[0]', missing: 'climate'}},
      {
        path: 'rooms[0].climat',
        key: 'config.unknownKeyHint',
        values: {path: 'rooms[0].climat', hint: 'climate'},
      },
    ]);
  });

  test('grid_powr under entities is grid_power', () => {
    expect(checkConfig({entities: {grid_powr: 'sensor.house_power'}})).toEqual([
      {
        path: 'entities.grid_powr',
        key: 'config.unknownKeyHint',
        values: {path: 'entities.grid_powr', hint: 'grid_power'},
      },
    ]);
  });

  test('a swapped pair of letters, and a key under a list element or a reminder, get a hint too', () => {
    expect(checkConfig({sceens: ['scene.a']})[0].values).toEqual({path: 'sceens', hint: 'scenes'});
    expect(checkConfig({idle_stack: {reminders: [{att: '20:00'}]}}).map(p => p.values)).toEqual([
      {path: 'idle_stack.reminders[0]', missing: 'at'},
      {path: 'idle_stack.reminders[0].att', hint: 'at'},
    ]);
    expect(checkConfig({light_links: [{lights: ['a', 'b'], swich: 'input_boolean.x'}]})[0].values).toEqual({
      path: 'light_links[0].swich',
      hint: 'switch',
    });
  });

  test('the hint comes from the keys valid at that level, not from the top', () => {
    // `name` is a key of a room and of the car, not of the top level
    expect(checkConfig({nam: 'x'})).toEqual([{path: 'nam', key: 'config.unknownKey', values: {path: 'nam'}}]);
    expect(checkConfig({house_image: {dya: '/a.png'}})[0].values).toEqual({path: 'house_image.dya', hint: 'day'});
  });

  test('the nearest key wins', () => {
    expect(checkConfig({mode: ['x']})[0].values).toEqual({path: 'mode', hint: 'modes'});
  });

  // a hint needs a plausible match: two edits at most, and no more than a third of the longer word, one edit at least
  test('a short key is not matched to another short key two edits away', () => {
    const entity = (key: string) => checkConfig({entities: {[key]: 'sensor.x'}}).map(p => [p.key, p.values]);
    // foo is two edits from lo and low, temp from tend, ac from hi: each would be a false hint
    expect(entity('foo')).toEqual([['config.unknownEntity', {path: 'entities.foo'}]]);
    expect(entity('temp')).toEqual([['config.unknownEntity', {path: 'entities.temp'}]]);
    expect(entity('ac')).toEqual([['config.unknownEntity', {path: 'entities.ac'}]]);
    expect(entity('far_away_key')).toEqual([['config.unknownEntity', {path: 'entities.far_away_key'}]]);
    expect(checkConfig({foo: 1})).toEqual([{path: 'foo', key: 'config.unknownKey', values: {path: 'foo'}}]);
  });

  test('one edit is a hint at any length, two edits from six letters up', () => {
    const entity = (key: string) => checkConfig({entities: {[key]: 'sensor.x'}})[0].values;
    expect(entity('hii')).toEqual({path: 'entities.hii', hint: 'hi'});
    expect(entity('windd')).toEqual({path: 'entities.windd', hint: 'wind'});
    expect(entity('grid_pwr')).toEqual({path: 'entities.grid_pwr', hint: 'grid_power'});
    expect(entity('humidty')).toEqual({path: 'entities.humidty', hint: 'humidity'});
    expect(checkConfig({sceenss: ['a']})[0].values).toEqual({path: 'sceenss', hint: 'scenes'});
  });

  test('only the heat pumps are a list of entities', () => {
    expect(checkConfig({entities: {heat_pump: ['climate.a', 'climate.b'], grid_power: 'sensor.x'}})).toEqual([]);
    expect(checkConfig({entities: {grid_power: ['sensor.x', 'sensor.y']}})).toEqual([
      {
        path: 'entities.grid_power',
        key: 'config.wrongType',
        values: {path: 'entities.grid_power', expected: 'text', got: 'list'},
      },
    ]);
    expect(checkConfig({entities: {heat_pump: ['climate.a', 3]}}).map(p => p.path)).toEqual(['entities.heat_pump[1]']);
  });

  test('_panel_custom is accepted but never suggested: panel_custom is just unknown', () => {
    expect(checkConfig({panel_custom: {}})).toEqual([
      {path: 'panel_custom', key: 'config.unknownKey', values: {path: 'panel_custom'}},
    ]);
    expect(checkConfig({_panel_custom: {}})).toEqual([]);
  });
});

describe('config.unknownEntity', () => {
  test('a key under entities that no card reads, and is not near one that is', () => {
    expect(checkConfig({entities: {frobnicate: 'sensor.x'}})).toEqual([
      {path: 'entities.frobnicate', key: 'config.unknownEntity', values: {path: 'entities.frobnicate'}},
    ]);
  });

  test('Object.prototype members are not entities', () => {
    expect(checkConfig({entities: {constructor: 'sensor.x'}}).map(p => p.key)).toEqual(['config.unknownEntity']);
  });
});

describe('config.wrongType', () => {
  test('a text where a number is expected', () => {
    expect(checkConfig({idle_stack: {reminders: [{at: '20:00', lead: 'thirty'}]}})).toEqual([
      {
        path: 'idle_stack.reminders[0].lead',
        key: 'config.wrongType',
        values: {path: 'idle_stack.reminders[0].lead', expected: 'number', got: 'text'},
      },
    ]);
  });

  // the values name a plain word (the message chooses its wording in each language), never a type name
  test('each plain word: text, number, yesno, list, block, nothing', () => {
    const wrong = (raw: unknown) => checkConfig(raw).map(p => [p.path, p.key, p.values.expected, p.values.got]);
    expect(wrong({people: 3})).toEqual([['people', 'config.wrongType', 'text', 'number']]);
    expect(wrong({idle_stack: {enabled: 'yes'}})).toEqual([
      ['idle_stack.enabled', 'config.wrongType', 'yesno', 'text'],
    ]);
    // the Home sentence's switch (spec 33): "no" is a text, not a yes or a no
    expect(wrong({home_sentence: 'no'})).toEqual([['home_sentence', 'config.wrongType', 'yesno', 'text']]);
    expect(wrong({car: {battery_kwh: true}})).toEqual([['car.battery_kwh', 'config.wrongType', 'number', 'yesno']]);
    expect(wrong({car: 'red'})).toEqual([['car', 'config.wrongType', 'block', 'text']]);
    expect(wrong({car: ['red']})).toEqual([['car', 'config.wrongType', 'block', 'list']]);
    expect(wrong({names: {Salon: 'Living room'}})).toEqual([['names.Salon', 'config.wrongType', 'block', 'text']]);
    expect(wrong({names: ['Salon']})).toEqual([['names', 'config.wrongType', 'block', 'list']]);
    expect(wrong({scenes: {a: 1}})).toEqual([['scenes', 'config.wrongType', 'text', 'block']]);
    expect(wrong({modes: [['x']]})).toEqual([['modes[0]', 'config.wrongType', 'text', 'list']]);
    expect(wrong({rooms: [null]})).toEqual([['rooms[0]', 'config.wrongType', 'text', 'nothing']]);
    expect(wrong({adaptive_lighting_areas: {hall: 4}})).toEqual([
      ['adaptive_lighting_areas.hall', 'config.wrongType', 'text', 'number'],
    ]);
    expect(wrong({entities: {grid_power: 4}})).toEqual([['entities.grid_power', 'config.wrongType', 'text', 'number']]);
  });

  test('a value that no YAML holds is a value, not a type name', () => {
    expect(checkConfig({car: {battery_kwh: 10n}}).map(p => p.values)).toEqual([
      {path: 'car.battery_kwh', expected: 'number', got: 'other'},
    ]);
  });

  test('an unquoted time that YAML read as a number is a wrong type, not a time', () => {
    // YAML 1.1 reads 20:00 as the sexagesimal number 1200
    expect(checkConfig({idle_stack: {reminders: [{at: 1200}]}})).toEqual([
      {
        path: 'idle_stack.reminders[0].at',
        key: 'config.wrongType',
        values: {path: 'idle_stack.reminders[0].at', expected: 'text', got: 'number'},
      },
    ]);
  });
});

describe('config.notOneOf', () => {
  test('an icon outside the list names the list', () => {
    expect(checkConfig({rooms: [{climate: 'climate.a', icon: 'couch'}]})).toEqual([
      {
        path: 'rooms[0].icon',
        key: 'config.notOneOf',
        values: {
          path: 'rooms[0].icon',
          got: 'couch',
          options: 'sofa, door, desk, bed, bath, drop, car, house, therm',
        },
      },
    ]);
    expect(ROOM_ICONS.join(', ')).toBe('sofa, door, desk, bed, bath, drop, car, house, therm');
  });

  test('a wallpaper other than house or none names those two', () => {
    expect(checkConfig({wallpaper: 'none'})).toEqual([]);
    expect(checkConfig({wallpaper: 'sky'})).toEqual([
      {
        path: 'wallpaper',
        key: 'config.notOneOf',
        values: {path: 'wallpaper', got: 'sky', options: 'house, none'},
      },
    ]);
  });

  test('the anomaly notes are on unless `anomaly_notes: false`; anything but yes or no is a wrong type, and leaves them on', () => {
    expect(resolveConfig({}).anomalyNotes).toBe(true);
    expect(resolveConfig({anomaly_notes: true}).anomalyNotes).toBe(true);
    expect(resolveConfig({anomaly_notes: false}).anomalyNotes).toBe(false);
    expect(checkConfig({anomaly_notes: 'off'})).toEqual([
      {
        path: 'anomaly_notes',
        key: 'config.wrongType',
        values: {path: 'anomaly_notes', expected: 'yesno', got: 'text'},
      },
    ]);
    expect(resolveConfig({anomaly_notes: 'off'}).anomalyNotes).toBe(true);
  });

  test('a number outside the list is named, and what is not text or a number is a wrong type, not a word in the list', () => {
    expect(checkConfig({rooms: [{climate: 'climate.a', icon: 5}]})[0].values).toEqual({
      path: 'rooms[0].icon',
      got: '5',
      options: 'sofa, door, desk, bed, bath, drop, car, house, therm',
    });
    expect(checkConfig({rooms: [{climate: 'climate.a', icon: ['bed']}]})).toEqual([
      {
        path: 'rooms[0].icon',
        key: 'config.wrongType',
        values: {path: 'rooms[0].icon', expected: 'text', got: 'list'},
      },
    ]);
  });
});

describe('the ask block', () => {
  test('an AI Task entity, with or without the exclusions, has no problem', () => {
    expect(checkConfig({ask: {entity: 'ai_task.local_model'}})).toEqual([]);
    expect(checkConfig({ask: {entity: 'ai_task.local_model', exclude: ['sensor.a', 'sensor.b']}})).toEqual([]);
    expect(checkConfig({ask: {entity: 'ai_task.local_model', exclude: 'sensor.a'}})).toEqual([]);
  });

  test('an entity outside the ai_task domain is refused, naming it', () => {
    expect(checkConfig({ask: {entity: 'conversation.assistant'}})).toEqual([
      {
        path: 'ask.entity',
        key: 'config.askNotAiTask',
        values: {path: 'ask.entity', got: 'conversation.assistant'},
      },
    ]);
    expect(checkConfig({ask: {entity: 'sensor.ai_task.x'}})).toHaveLength(1);
  });

  test('a cheat sheet page is an https address, and nothing else is accepted', () => {
    expect(checkConfig({ask: {entity: 'ai_task.a', cheat_sheet: 'https://example.com/ask-cheat-sheet'}})).toEqual([]);
    expect(checkConfig({ask: {entity: 'ai_task.a'}})).toEqual([]);
    for (const got of ['http://example.com/ask-cheat-sheet', 'example.com/ask-cheat-sheet', '']) {
      expect(checkConfig({ask: {entity: 'ai_task.a', cheat_sheet: got}})).toEqual([
        {path: 'ask.cheat_sheet', key: 'config.askCheatSheetNotHttps', values: {path: 'ask.cheat_sheet', got}},
      ]);
    }
    expect(checkConfig({ask: {entity: 'ai_task.a', cheat_sheet: 5}})[0]).toMatchObject({
      path: 'ask.cheat_sheet',
      key: 'config.wrongType',
    });
  });

  test('the entity is required, and must be text', () => {
    expect(checkConfig({ask: {}})).toEqual([
      {path: 'ask', key: 'config.missingKey', values: {path: 'ask', missing: 'entity'}},
    ]);
    expect(checkConfig({ask: {entity: 5}})[0]).toMatchObject({
      path: 'ask.entity',
      key: 'config.wrongType',
      values: {expected: 'text', got: 'number'},
    });
  });

  test('a misspelt key is near the one meant', () => {
    expect(checkConfig({ask: {entity: 'ai_task.a', exclud: []}})).toEqual([
      {path: 'ask.exclud', key: 'config.unknownKeyHint', values: {path: 'ask.exclud', hint: 'exclude'}},
    ]);
  });

  test('the messages exist in both languages and say what to do', () => {
    expect(en['config.askNotAiTask']).toBe('{path}: {got} is not an AI Task entity. Its id starts with ai_task.');
    expect(en['config.askCheatSheetNotHttps']).toBe('{path}: {got} is not an https address. It starts with https://.');
    for (const key of [
      'config.askCheatSheetNotHttps',
      'config.askMissingEntity',
      'config.askUnknownExclude',
      'config.askOverCap',
    ] as const) {
      expect(en[key]).toContain('{path}');
      expect(fr[key]).toContain('{path}');
    }
  });
});

describe('the door_cameras block (spec 32)', () => {
  const PAIR = {door: 'binary_sensor.front_door', camera: 'camera.porch'};

  test('one pairing or a list, with or without seconds, has no problem', () => {
    expect(checkConfig({door_cameras: PAIR})).toEqual([]);
    expect(
      checkConfig({
        door_cameras: [
          {...PAIR, seconds: 10},
          {door: 'binary_sensor.garage', camera: 'camera.drive', seconds: 120},
        ],
      }),
    ).toEqual([]);
  });

  test('a door that is not a binary sensor and a camera that is not a camera are named where they are written', () => {
    expect(checkConfig({door_cameras: {door: 'sensor.front_door', camera: 'camera.porch'}})).toEqual([
      {
        path: 'door_cameras.door',
        key: 'config.doorCameraNotDoor',
        values: {path: 'door_cameras.door', got: 'sensor.front_door'},
      },
    ]);
    expect(checkConfig({door_cameras: [PAIR, {door: 'binary_sensor.garage', camera: 'image.drive'}]})).toEqual([
      {
        path: 'door_cameras[1].camera',
        key: 'config.doorCameraNotCamera',
        values: {path: 'door_cameras[1].camera', got: 'image.drive'},
      },
    ]);
  });

  test('seconds is a number from 10 to 120', () => {
    for (const seconds of [9, 121, 0, -5])
      expect(checkConfig({door_cameras: {...PAIR, seconds}})).toEqual([
        {
          path: 'door_cameras.seconds',
          key: 'config.doorCameraSeconds',
          values: {path: 'door_cameras.seconds', got: String(seconds)},
        },
      ]);
    expect(checkConfig({door_cameras: [PAIR, {...PAIR, door: 'binary_sensor.b', seconds: 200}]})[0]).toMatchObject({
      path: 'door_cameras[1].seconds',
      key: 'config.doorCameraSeconds',
    });
    expect(checkConfig({door_cameras: {...PAIR, seconds: 'sixty'}})[0]).toMatchObject({
      path: 'door_cameras.seconds',
      key: 'config.wrongType',
    });
  });

  test('a door paired twice keeps its first pairing, and the second is named', () => {
    expect(checkConfig({door_cameras: [PAIR, {...PAIR, camera: 'camera.hall'}]})).toEqual([
      {
        path: 'door_cameras[1].door',
        key: 'config.doorCameraDuplicate',
        values: {path: 'door_cameras[1].door', got: 'binary_sensor.front_door'},
      },
    ]);
  });

  test('both keys are required', () => {
    expect(checkConfig({door_cameras: {door: 'binary_sensor.front_door'}})).toEqual([
      {path: 'door_cameras', key: 'config.missingKey', values: {path: 'door_cameras', missing: 'camera'}},
    ]);
  });

  test('a pairing that is not a block is named once, as the wrong type', () => {
    const problems = checkConfig({door_cameras: [PAIR, 'binary_sensor.garage']});
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({path: 'door_cameras[1]', key: 'config.wrongType'});
  });

  test('the messages exist in both languages and say what to do', () => {
    expect(en['config.doorCameraNotDoor']).toBe(
      '{path}: {got} is not a door sensor. Its id starts with binary_sensor.',
    );
    expect(en['config.doorCameraNotCamera']).toBe('{path}: {got} is not a camera. Its id starts with camera.');
    expect(en['config.doorCameraSeconds']).toBe('{path}: {got} is not a number of seconds from 10 to 120.');
    expect(en['config.doorCameraDuplicate']).toBe('{path}: {got} is already paired above; the first pairing is kept.');
    for (const key of [
      'config.doorCameraNotDoor',
      'config.doorCameraNotCamera',
      'config.doorCameraSeconds',
      'config.doorCameraDuplicate',
      'config.doorCameraMissingEntity',
    ] as const) {
      expect(en[key]).toContain('{path}');
      expect(fr[key]).toContain('{path}');
    }
  });
});

describe('comfort (spec 48)', () => {
  test('is resolved with nulls and no ignored contact when left out', () => {
    expect(resolveConfig({}).comfort).toEqual({
      temperatureLow: null,
      temperatureHigh: null,
      humidityLow: null,
      humidityHigh: null,
      openMinutes: null,
      ignore: [],
    });
  });

  test('is resolved as written, one ignored contact or a list without repeats', () => {
    const comfort = resolveConfig({
      comfort: {temperature_low: 18, temperature_high: 24, humidity_low: 30, humidity_high: 55, open_minutes: 4},
    }).comfort;
    expect(comfort).toMatchObject({
      temperatureLow: 18,
      temperatureHigh: 24,
      humidityLow: 30,
      humidityHigh: 55,
      openMinutes: 4,
    });
    expect(resolveConfig({comfort: {ignore: 'binary_sensor.a'}}).comfort.ignore).toEqual(['binary_sensor.a']);
    expect(resolveConfig({comfort: {ignore: ['binary_sensor.a', 'binary_sensor.a']}}).comfort.ignore).toEqual([
      'binary_sensor.a',
    ]);
  });

  test('a pair whose low is not under its high is named at the high, and the default stands', () => {
    expect(checkConfig({comfort: {temperature_low: 25, temperature_high: 20}})).toEqual([
      {
        path: 'comfort.temperature_high',
        key: 'config.comfortPair',
        values: {path: 'comfort.temperature_high', low: '25', high: '20'},
      },
    ]);
    expect(resolveConfig({comfort: {humidity_low: 50, humidity_high: 40}}).comfort).toMatchObject({
      humidityLow: 50,
      humidityHigh: null,
    });
  });

  test('a humidity outside 0 to 100 is named and dropped', () => {
    expect(checkConfig({comfort: {humidity_high: 120}})[0]).toMatchObject({
      path: 'comfort.humidity_high',
      key: 'config.comfortHumidity',
      values: {path: 'comfort.humidity_high', got: '120'},
    });
    expect(checkConfig({comfort: {humidity_low: -1}})[0]).toMatchObject({key: 'config.comfortHumidity'});
    expect(resolveConfig({comfort: {humidity_high: 120}}).comfort.humidityHigh).toBeNull();
  });

  test('an open time outside 1 to 60 minutes is named and dropped', () => {
    for (const open_minutes of [0, 61])
      expect(checkConfig({comfort: {open_minutes}})).toEqual([
        {
          path: 'comfort.open_minutes',
          key: 'config.comfortMinutes',
          values: {path: 'comfort.open_minutes', got: String(open_minutes)},
        },
      ]);
    expect(resolveConfig({comfort: {open_minutes: 90}}).comfort.openMinutes).toBeNull();
    expect(checkConfig({comfort: {open_minutes: 60}})).toEqual([]);
  });

  test('an ignored contact must be a binary sensor, and the messages exist in both languages', () => {
    expect(checkConfig({comfort: {ignore: 'light.a'}})[0]).toMatchObject({path: 'comfort.ignore'});
    for (const key of ['config.comfortPair', 'config.comfortHumidity', 'config.comfortMinutes'] as const) {
      expect(en[key]).toBeTruthy();
      expect(fr[key]).toBeTruthy();
    }
  });
});

describe('checkHouse: what the house says against the settings that name its entities', () => {
  const states = {'ai_task.model': {}, 'sensor.office_temperature': {}};
  const house = (ask: unknown, inHouse: Record<string, unknown> = states) => checkHouse(resolveConfig({ask}), inHouse);

  test('a house with no ask block has nothing to check', () => {
    expect(checkHouse(resolveConfig({}), {})).toEqual([]);
  });

  test('an entity in the house and exclusions in the house are fine', () => {
    expect(house({entity: 'ai_task.model', exclude: ['sensor.office_temperature']})).toEqual([]);
  });

  test('an AI Task entity that is not in the house is named, where it is written', () => {
    expect(house({entity: 'ai_task.gone'})).toEqual([
      {path: 'ask.entity', key: 'config.askMissingEntity', values: {path: 'ask.entity', entity: 'ai_task.gone'}},
    ]);
  });

  test('each excluded id the house does not have is named by its place in the list', () => {
    const exclude = ['sensor.office_temperature', 'sensor.gone', 'constructor'];
    expect(house({entity: 'ai_task.model', exclude})).toEqual([
      {
        path: 'ask.exclude[1]',
        key: 'config.askUnknownExclude',
        values: {path: 'ask.exclude[1]', entity: 'sensor.gone'},
      },
      {
        path: 'ask.exclude[2]',
        key: 'config.askUnknownExclude',
        values: {path: 'ask.exclude[2]', entity: 'constructor'},
      },
    ]);
  });

  test('a paired door or camera the house does not have is named, and a config without an ask block is checked too', () => {
    const config = resolveConfig({
      door_cameras: [
        {door: 'binary_sensor.front_door', camera: 'camera.porch'},
        {door: 'binary_sensor.gone', camera: 'camera.gone'},
      ],
    });
    expect(checkHouse(config, {'binary_sensor.front_door': {}, 'camera.porch': {}})).toEqual([
      {
        path: 'door_cameras[1].door',
        key: 'config.doorCameraMissingEntity',
        values: {path: 'door_cameras[1].door', entity: 'binary_sensor.gone'},
      },
      {
        path: 'door_cameras[1].camera',
        key: 'config.doorCameraMissingEntity',
        values: {path: 'door_cameras[1].camera', entity: 'camera.gone'},
      },
    ]);
    // a lone pairing is the list's first
    expect(
      checkHouse(resolveConfig({door_cameras: {door: 'binary_sensor.front_door', camera: 'camera.gone'}}), {
        'binary_sensor.front_door': {},
      }),
    ).toEqual([
      {
        path: 'door_cameras[0].camera',
        key: 'config.doorCameraMissingEntity',
        values: {path: 'door_cameras[0].camera', entity: 'camera.gone'},
      },
    ]);
    const {t} = createMessages({language: 'en', tag: 'en'});
    expect(t('config.doorCameraMissingEntity', {path: 'door_cameras.camera', entity: 'camera.gone'})).toBe(
      'door_cameras.camera: camera.gone is not in this house, so this door shows no camera.',
    );
  });

  test('every message fills, in both languages, and names the entity', () => {
    const problems = house({entity: 'ai_task.gone', exclude: ['sensor.gone']}, {});
    expect(problems).toHaveLength(2);
    for (const language of ['en', 'fr']) {
      const {t} = createMessages({language, tag: language});
      expect(problems.map(p => t(p.key, p.values).includes(String(p.values.entity)))).toEqual([true, true]);
    }
  });
});

describe('the network block (spec 27, Network 7)', () => {
  test('a single id and a list are both valid, and so is a block with no watch', () => {
    expect(checkConfig({network: {watch: 'device_tracker.printer'}})).toEqual([]);
    expect(checkConfig({network: {watch: ['device_tracker.printer', 'binary_sensor.gateway_link']}})).toEqual([]);
    expect(checkConfig({network: {}})).toEqual([]);
  });

  test('a watch that is not text is a wrong type, where it is written, and is dropped', () => {
    expect(checkConfig({network: {watch: ['device_tracker.printer', 7]}})).toMatchObject([
      {path: 'network.watch[1]', key: 'config.wrongType'},
    ]);
    expect(resolveConfig({network: {watch: ['device_tracker.printer', 7]}}).network).toEqual({
      watch: ['device_tracker.printer'],
      hide: [],
      thread: {names: {}},
    });
    expect(checkConfig({network: {watch: 'device_tracker.printer', extra: 1}})).toMatchObject([
      {path: 'network.extra'},
    ]);
  });

  test('map.hide (spec 54) is a name or a list of them, and what is not text is a wrong type, where it is written, and is dropped', () => {
    expect(checkConfig({network: {map: {hide: 'Den speaker'}}})).toEqual([]);
    expect(checkConfig({network: {map: {hide: ['Den speaker', 'abc123']}}})).toEqual([]);
    expect(checkConfig({network: {map: {}}})).toEqual([]);
    expect(checkConfig({network: {map: {hide: ['Den speaker', 7]}}})).toMatchObject([
      {path: 'network.map.hide[1]', key: 'config.wrongType'},
    ]);
    expect(resolveConfig({network: {map: {hide: ['Den speaker', 7]}}}).network.hide).toEqual(['Den speaker']);
    expect(checkConfig({network: {map: {hide: 'Den speaker', extra: 1}}})).toMatchObject([{path: 'network.map.extra'}]);
  });

  test('checkHouse names a watched id the house does not have, by its place in the list', () => {
    const config = resolveConfig({network: {watch: ['device_tracker.printer', 'device_tracker.gone', 'constructor']}});
    expect(checkHouse(config, {'device_tracker.printer': {}})).toEqual([
      {
        path: 'network.watch[1]',
        key: 'config.networkWatchMissing',
        values: {path: 'network.watch[1]', entity: 'device_tracker.gone'},
      },
      {
        path: 'network.watch[2]',
        key: 'config.networkWatchMissing',
        values: {path: 'network.watch[2]', entity: 'constructor'},
      },
    ]);
    // a lone id is the list's first
    expect(checkHouse(resolveConfig({network: {watch: 'device_tracker.gone'}}), {})).toEqual([
      {
        path: 'network.watch[0]',
        key: 'config.networkWatchMissing',
        values: {path: 'network.watch[0]', entity: 'device_tracker.gone'},
      },
    ]);
    expect(checkHouse(resolveConfig({}), {})).toEqual([]);
  });

  test('the message fills in both languages and names the entity', () => {
    for (const language of ['en', 'fr']) {
      const {t} = createMessages({language, tag: language});
      expect(t('config.networkWatchMissing', {path: 'network.watch[1]', entity: 'device_tracker.gone'})).toContain(
        'device_tracker.gone',
      );
    }
    expect(en['config.networkWatchMissing']).toContain('{path}');
    expect(fr['config.networkWatchMissing']).toContain('{path}');
  });
});

describe('config.notAPair', () => {
  test('a link of one card, of three, or of something else', () => {
    const at = (path: string) => ({path, key: 'config.notAPair', values: {path}});
    expect(checkConfig({light_links: [['office']]})).toEqual([at('light_links[0]')]);
    expect(checkConfig({light_links: [['a', 'b', 'c']]})).toEqual([at('light_links[0]')]);
    expect(checkConfig({light_links: [['a', 3]]})).toEqual([at('light_links[0]')]);
    expect(checkConfig({light_links: ['nonsense']})).toEqual([at('light_links[0]')]);
    expect(checkConfig({light_links: 5})).toEqual([at('light_links')]);
  });

  test('a pair written bare, not in a list, is a list of two texts', () => {
    expect(checkConfig({light_links: ['office', 'hallway']}).map(p => p.path)).toEqual([
      'light_links[0]',
      'light_links[1]',
    ]);
  });

  test('the lights of a link with a switch are a pair too, and a lights key is required', () => {
    expect(checkConfig({light_links: [{lights: ['a'], switch: 'input_boolean.x'}]})).toEqual([
      {path: 'light_links[0].lights', key: 'config.notAPair', values: {path: 'light_links[0].lights'}},
    ]);
    expect(checkConfig({light_links: [{switch: 'input_boolean.x'}]})).toEqual([
      {path: 'light_links[0]', key: 'config.missingKey', values: {path: 'light_links[0]', missing: 'lights'}},
    ]);
  });
});

describe('config.notATime', () => {
  test('a reminder time that is not HH:MM', () => {
    expect(checkConfig({idle_stack: {reminders: [{at: '8pm'}]}})).toEqual([
      {
        path: 'idle_stack.reminders[0].at',
        key: 'config.notATime',
        values: {path: 'idle_stack.reminders[0].at', got: '8pm'},
      },
    ]);
  });

  test('8:00 and 20:00 are times, as the resolver has always read them', () => {
    expect(checkConfig({idle_stack: {reminders: [{at: '8:00'}, {at: ' 20:00 '}]}})).toEqual([]);
  });
});

describe('config.missingKey', () => {
  test('a room object without a thermostat, and a reminder without a time', () => {
    expect(checkConfig({rooms: ['climate.a', {name: 'Office'}]})).toEqual([
      {path: 'rooms[1]', key: 'config.missingKey', values: {path: 'rooms[1]', missing: 'climate'}},
    ]);
    expect(checkConfig({idle_stack: {reminders: [{title: 'Bedtime'}]}})).toEqual([
      {
        path: 'idle_stack.reminders[0]',
        key: 'config.missingKey',
        values: {path: 'idle_stack.reminders[0]', missing: 'at'},
      },
    ]);
  });
});

describe('an undefined value is a setting that is not there', () => {
  test('an undefined optional value is no problem, and the others are kept', () => {
    expect(checkConfig({entities: {grid: undefined, whT: 'sensor.x'}})).toEqual([]);
    expect(checkConfig({car: {name: undefined}, people: undefined, names: {a: undefined}})).toEqual([]);
    expect(resolveConfig({entities: {grid: undefined, whT: 'sensor.tank'}}).entities.whT).toBe('sensor.tank');
    expect(resolveConfig({names: {a: undefined, b: {en: 'B'}}}).names).toEqual({b: {en: 'B'}});
  });

  test('a required key that is undefined is missing, and only that', () => {
    expect(checkConfig({rooms: [{climate: undefined, name: 'Office'}]})).toEqual([
      {path: 'rooms[0]', key: 'config.missingKey', values: {path: 'rooms[0]', missing: 'climate'}},
    ]);
    expect(checkConfig({light_links: [{lights: undefined}]})[0].key).toBe('config.missingKey');
  });

  test('an undefined list element is a wrong type of its own, not a missing key of the list', () => {
    expect(checkConfig({scenes: [undefined]})).toEqual([
      {
        path: 'scenes[0]',
        key: 'config.wrongType',
        values: {path: 'scenes[0]', expected: 'text', got: 'nothing'},
      },
    ]);
    expect(resolveConfig({scenes: ['scene.a', undefined, 'scene.b']}).scenes).toEqual(['scene.a', 'scene.b']);
  });
});

describe('the catalog has a message for every kind', () => {
  test('every config.* key is in English and in French, with the spec text in English', () => {
    expect(en['config.unknownKey']).toBe('{path}: unknown setting.');
    expect(en['config.unknownKeyHint']).toBe('{path}: unknown setting. Did you mean {hint}?');
    expect(en['config.unknownEntity']).toBe('{path}: not an entity the panel reads. See the example configuration.');
    expect(en['config.notOneOf']).toBe('{path}: {got} is not one of {options}.');
    expect(en['config.notAPair']).toBe('{path}: a link needs exactly two cards.');
    expect(en['config.notATime']).toBe('{path}: {got} is not a time like 20:00.');
    expect(en['config.missingKey']).toBe('{path}: {missing} is required.');
    expect(en['config.title']).toBe("Check the panel's configuration");
    expect(Object.keys(fr).filter(k => k.startsWith('config.'))).toEqual(
      Object.keys(en).filter(k => k.startsWith('config.')),
    );
  });
});

describe('the messages read as sentences', () => {
  const say = (language: string, key: Parameters<ReturnType<typeof createMessages>['t']>[0], values = {}) =>
    createMessages({language, tag: language}).t(key, values);

  test('a problem fills its message, in English and in French', () => {
    const [hint] = checkConfig({peoples: ['Alex']});
    expect(say('en', hint.key, hint.values)).toBe('peoples: unknown setting. Did you mean people?');
    expect(say('fr', hint.key, hint.values)).toBe('peoples : réglage inconnu. Vouliez-vous écrire people ?');
    const [wrong] = checkConfig({idle_stack: {reminders: [{at: '20:00', lead: 'thirty'}]}});
    expect(say('en', wrong.key, wrong.values)).toBe('idle_stack.reminders[0].lead: expected a number, got text.');
    expect(say('fr', wrong.key, wrong.values)).toBe('idle_stack.reminders[0].lead : attendu un nombre, reçu du texte.');
  });

  test('every kind reads as a sentence in both languages, with the values the checker gives it', () => {
    const problems = checkConfig({
      frobnicate: 1,
      peoples: [],
      entities: {frobnicate: 'sensor.a'},
      car: 'red',
      rooms: [{climate: 'climate.a', icon: 'couch'}, {name: 'x'}],
      light_links: [['one']],
      idle_stack: {reminders: [{at: '8pm'}]},
    });
    const sentences = problems.map(p => [p.key, say('en', p.key, p.values), say('fr', p.key, p.values)]);
    expect(sentences).toEqual([
      [
        'config.wrongType',
        'car: expected a block of settings, got text.',
        'car : attendu un bloc de réglages, reçu du texte.',
      ],
      [
        'config.notOneOf',
        'rooms[0].icon: couch is not one of sofa, door, desk, bed, bath, drop, car, house, therm.',
        'rooms[0].icon : couch ne fait pas partie de sofa, door, desk, bed, bath, drop, car, house, therm.',
      ],
      ['config.missingKey', 'rooms[1]: climate is required.', 'rooms[1] : climate est obligatoire.'],
      [
        'config.notAPair',
        'light_links[0]: a link needs exactly two cards.',
        'light_links[0] : un lien doit relier exactement deux cartes.',
      ],
      [
        'config.notATime',
        'idle_stack.reminders[0].at: 8pm is not a time like 20:00.',
        "idle_stack.reminders[0].at : 8pm n'est pas une heure comme 20:00.",
      ],
      ['config.unknownKey', 'frobnicate: unknown setting.', 'frobnicate : réglage inconnu.'],
      [
        'config.unknownKeyHint',
        'peoples: unknown setting. Did you mean people?',
        'peoples : réglage inconnu. Vouliez-vous écrire people ?',
      ],
      [
        'config.unknownEntity',
        'entities.frobnicate: not an entity the panel reads. See the example configuration.',
        "entities.frobnicate : ce n'est pas une entité que le panneau lit. Voir l'exemple de configuration.",
      ],
    ]);
  });

  test('each plain word is a word of its own in both languages', () => {
    const wrong = (expected: string, got: string) => say('en', 'config.wrongType', {path: 'x', expected, got});
    const mal = (expected: string, got: string) => say('fr', 'config.wrongType', {path: 'x', expected, got});
    const words = [
      ['text', 'text', 'du texte'],
      ['number', 'a number', 'un nombre'],
      ['yesno', 'yes or no', 'oui ou non'],
      ['list', 'a list', 'une liste'],
      ['block', 'a block of settings', 'un bloc de réglages'],
      ['nothing', 'nothing', 'rien'],
      ['other', 'a value', 'une valeur'],
    ];
    for (const [word, english, french] of words) {
      expect(wrong(word, 'text'), word).toBe(`x: expected ${english}, got text.`);
      expect(wrong('text', word), word).toBe(`x: expected text, got ${english}.`);
      expect(mal(word, 'text'), word).toBe(`x : attendu ${french}, reçu du texte.`);
      expect(mal('text', word), word).toBe(`x : attendu du texte, reçu ${french}.`);
    }
  });

  test('the lead line counts the settings', () => {
    expect(say('en', 'config.intro', {n: 1})).toBe('One setting could not be used and was ignored:');
    expect(say('en', 'config.intro', {n: 3})).toBe('3 settings could not be used and were ignored:');
    expect(say('fr', 'config.intro', {n: 1})).toBe("Un réglage n'a pas pu être utilisé et a été ignoré :");
    expect(say('fr', 'config.intro', {n: 3})).toBe("3 réglages n'ont pas pu être utilisés et ont été ignorés :");
    expect(say('en', 'config.footer')).toBe('Fix configuration.yaml and restart Home Assistant.');
    expect(say('fr', 'config.footer')).toBe('Corrigez configuration.yaml, puis redémarrez Home Assistant.');
  });
});

describe('resolveConfig keeps what is understood', () => {
  const rooms = (raw: unknown) => resolveConfig(raw).rooms.map(r => [r.climate, r.icon]);

  test('a bad room is dropped and the other rooms are kept', () => {
    expect(rooms({rooms: ['climate.bedroom', {name: 'Office'}, 'climate.garage']})).toEqual([
      ['climate.bedroom', 'bed'],
      ['climate.garage', 'car'],
    ]);
    expect(rooms({rooms: ['climate.bedroom', {climat: 'climate.office'}, 'climate.garage']}).length).toBe(2);
  });

  test('a bad icon is dropped, so the icon is guessed and the room stays', () => {
    expect(rooms({rooms: [{climate: 'climate.bedroom', icon: 'couch'}]})).toEqual([['climate.bedroom', 'bed']]);
  });

  test('a valid light link stays beside a bad one, and a bad switch keeps the link without it', () => {
    expect(
      resolveConfig({
        light_links: [['a', 'b'], ['only-one'], {lights: ['c', 'd'], switch: 7}, {lights: 'e'}],
      }).lightLinks,
    ).toEqual([
      {keys: ['a', 'b'], sw: null},
      {keys: ['c', 'd'], sw: null},
    ]);
  });

  test('a bad reminder is dropped and the good one is kept, a bad lead falls back to 30', () => {
    expect(
      resolveConfig({
        idle_stack: {reminders: [{at: '8pm', title: 'A'}, {title: 'B'}, {at: '07:30', title: 'C', lead: 'soon'}]},
      }).stack.reminders,
    ).toEqual([{at: '07:30', title: 'C', text: '', lead: 30}]);
  });

  test('a bad leaf takes its default, a bad key is ignored, the rest of the config applies', () => {
    const c = resolveConfig({
      peoples: ['Alex'],
      people: 7,
      car: {name: 'EV', battery_kwh: 'big', paint: 'red'},
      scenes: ['scene.a'],
      names: {Salon: 'x', Den: {en: 'Den'}},
      entities: {grid_powr: 'sensor.x', whT: 'sensor.tank'},
    });
    expect(c.people).toEqual([]);
    expect(c.car).toEqual({name: 'EV', color: null, battery_kwh: null});
    expect(c.scenes).toEqual(['scene.a']);
    expect(c.names).toEqual({Den: {en: 'Den'}});
    expect(c.entities.grid).toBe(null);
    expect(c.entities.whT).toBe('sensor.tank');
  });

  test('the input is not changed', () => {
    const raw = {rooms: ['climate.a', {name: 'x'}], peoples: ['A']};
    resolveConfig(raw);
    expect(raw).toEqual({rooms: ['climate.a', {name: 'x'}], peoples: ['A']});
  });

  test('a config that is not a block of settings is empty', () => {
    expect(resolveConfig('rooms').rooms).toEqual([]);
    expect(resolveConfig(['a']).people).toEqual([]);
    expect(resolveConfig(null).stack).toEqual({on: true, sunriseOff: false, reminders: []});
  });
});

describe('the review block (spec 45)', () => {
  const say = (problem: {key: Parameters<ReturnType<typeof createMessages>['t']>[0]; values: Record<string, string>}) =>
    createMessages({language: 'fr', tag: 'fr'}).t(problem.key, problem.values);

  test("the spec's example is accepted and resolved, each left-out amount at its default", () => {
    const review = {
      max_hour_kwh: 25,
      open_meteo: true,
      tariff: {price: 0.1, first_kwh_per_day: 40, first_price: 0.08, fixed_per_day: 0.5},
      year_start: 9,
      heat_pump: {energy: 'sensor.heat_pump_energy', heat: ['sensor.heat_pump_heat']},
      car: {charger: 'sensor.charger_energy'},
      gas_use: 'hot_water_only',
      figures: [
        {name: 'Dryer runs', statistic: 'sensor.dryer_power', how: 'runs', threshold: 100, gap_minutes: 10},
        {name: 'Basement', statistic: 'sensor.basement_humidity', how: 'mean', icon: 'hum'},
      ],
      summary: {entity: 'ai_task.review_writer', instructions: '  Keep it light.  '},
    };
    expect(checkConfig({review})).toEqual([]);
    expect(resolveConfig({review}).review).toEqual({
      openMeteo: true,
      maxHourKwh: 25,
      tariff: {price: 0.1, firstKwhPerDay: 40, firstPrice: 0.08, fixedPerDay: 0.5, fixedPerMonth: 0},
      yearStart: 9,
      heatPump: {energy: ['sensor.heat_pump_energy'], heat: ['sensor.heat_pump_heat']},
      carCharger: 'sensor.charger_energy',
      gasHotWaterOnly: true,
      figures: [
        {name: 'Dryer runs', statistic: 'sensor.dryer_power', how: 'runs', threshold: 100, gapMinutes: 10, icon: null},
        {
          name: 'Basement',
          statistic: 'sensor.basement_humidity',
          how: 'mean',
          threshold: null,
          gapMinutes: 30,
          icon: 'hum',
        },
      ],
      summary: {entity: 'ai_task.review_writer', instructions: 'Keep it light.'},
    });
    expect(resolveConfig({review: {tariff: {price: 0.12}}}).review.tariff).toEqual({
      price: 0.12,
      firstKwhPerDay: 0,
      firstPrice: 0.12,
      fixedPerDay: 0,
      fixedPerMonth: 0,
    });
    expect(resolveConfig({}).review).toEqual({
      openMeteo: true,
      maxHourKwh: 25,
      tariff: null,
      yearStart: 1,
      heatPump: null,
      carCharger: null,
      gasHotWaterOnly: false,
      figures: [],
      summary: {entity: null, instructions: null},
    });
    expect(checkConfig({review: {gas_use: 'heating'}})).toHaveLength(1);
  });

  test('the summary is written by its own AI Task, else the Ask sheet’s; one that is not an AI Task is refused, in French', () => {
    expect(resolveConfig({ask: {entity: 'ai_task.house'}}).review.summary).toEqual({
      entity: 'ai_task.house',
      instructions: null,
    });
    expect(
      resolveConfig({ask: {entity: 'ai_task.house'}, review: {summary: {entity: 'ai_task.writer'}}}).review.summary
        .entity,
    ).toBe('ai_task.writer');
    const [problem] = checkConfig({review: {summary: {entity: 'conversation.house'}}});
    expect(say(problem)).toBe(
      "review.summary.entity : conversation.house n'est pas une entité AI Task. Son identifiant commence par ai_task.",
    );
  });

  test('a figure with a way that is not one, or counting above no threshold, is refused, in French and English', () => {
    const en = (problem: Parameters<typeof say>[0]) =>
      createMessages({language: 'en', tag: 'en'}).t(problem.key, problem.values);
    const [how] = checkConfig({review: {figures: [{name: 'A', statistic: 'sensor.a', how: 'median'}]}});
    expect(en(how)).toBe(
      'review.figures[0].how: median is not one of total, mean, max, min, hours_above, days_above, runs.',
    );
    const [threshold] = checkConfig({review: {figures: [{name: 'A', statistic: 'sensor.a', how: 'runs'}]}});
    expect(en(threshold)).toBe('review.figures[0]: threshold is required.');
    expect(say(threshold)).toBe('review.figures[0] : threshold est obligatoire.');
    // one figure, not in a list
    expect(checkConfig({review: {figures: {name: 'A', statistic: 'sensor.a', how: 'days_above'}}})[0]?.path).toBe(
      'review.figures',
    );
    // the resolver leaves it out rather than count above nothing
    expect(
      resolveConfig({review: {figures: {name: 'A', statistic: 'sensor.a', how: 'hours_above'}}}).review.figures,
    ).toEqual([]);
    expect(checkConfig({review: {figures: [{name: 'A', statistic: 'sensor.a', how: 'max'}, 'x']}})).toHaveLength(1);
  });

  test('a negative price, a cap of zero and a tariff with no price are refused, in French', () => {
    const [negative] = checkConfig({review: {tariff: {price: -0.1}}});
    expect(negative).toEqual({
      path: 'review.tariff.price',
      key: 'config.belowZero',
      values: {path: 'review.tariff.price', got: '-0.1'},
    });
    expect(say(negative)).toBe('review.tariff.price : -0.1 est sous zéro.');
    const [cap] = checkConfig({review: {max_hour_kwh: 0}});
    expect(say(cap)).toBe('review.max_hour_kwh : 0 doit être plus grand que zéro.');
    expect(checkConfig({review: {tariff: {first_price: 0.08}}}).map(p => p.key)).toEqual(['config.missingKey']);
  });

  test('a heat pump with no electricity sensor is refused, in French', () => {
    const [missing] = checkConfig({review: {heat_pump: {heat: 'sensor.heat'}}});
    expect(missing?.key).toBe('config.missingKey');
    expect(say(missing)).toContain('energy');
  });

  test('a year that starts in a month that is not 1 to 12 is refused, in French, with the months it may be', () => {
    const [month] = checkConfig({review: {year_start: 13}});
    expect(month?.key).toBe('config.notOneOf');
    expect(say(month)).toBe('review.year_start : 13 ne fait pas partie de 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12.');
  });
});

describe('pruneConfig: what Import saves (spec 42, Install 9)', () => {
  test('keeps what is valid and drops each thing checkConfig reports, leaving a config with no problem', () => {
    const raw = {
      people: ['Alex', 3, 'Sam'],
      wallpaper: 'blue',
      car: {name: 'Wagon', colour: '#fff'},
      rooms: [{climate: 'climate.office', icon: 'sofaa'}, {name: 'No thermostat'}],
      peeple: ['x'],
    };
    const before = structuredClone(raw);
    const pruned = pruneConfig(raw);
    expect(pruned).toStrictEqual({people: ['Alex', 'Sam'], car: {name: 'Wagon'}, rooms: [{climate: 'climate.office'}]});
    expect(checkConfig(pruned)).toStrictEqual([]);
    expect(raw).toStrictEqual(before);
  });

  test('a config that is not a block is an empty one', () => {
    expect(pruneConfig(null)).toStrictEqual({});
    expect(pruneConfig(['people'])).toStrictEqual({});
  });
});
