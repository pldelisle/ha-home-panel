// toYaml (spec 42, "Copy as YAML"): the closed shape in block style, tested by parsing its output back with a YAML 1.1 reader (the strictest one Home Assistant has used).
import {parse} from 'yaml';
import {describe, expect, test} from 'vitest';
import {checkConfig} from '../../../src/core/config.ts';
import {toYaml} from '../../../src/core/to-yaml.ts';

const read = (text: string): unknown => parse(text, {version: '1.1'});

const FULL = {
  people: ['Alex', 'Sam'],
  house_image: {day: 'https://example.test/day.jpg', night: '/local/night.jpg'},
  wallpaper: 'none',
  car: {name: 'Hatchback', color: '#B03A2E', battery_kwh: 64.5},
  entities: {grid_power: 'sensor.house_power', ev_charger_lock: null},
  rooms: [
    'climate.office',
    {climate: 'climate.den', name: 'The den', icon: 'sofa', key: 'den', temperature: 'sensor.den_temp'},
  ],
  scenes: ['scene.dinner', 'scene.movie_night'],
  modes: ['input_boolean.kids_bedtime'],
  adaptive_lighting_areas: {kitchen: 'switch.adaptive_kitchen'},
  split_light_areas: ['kitchen'],
  light_links: [{lights: ['light.island', 'light.sink'], switch: 'input_boolean.linked'}, ['office', 'living_room']],
  idle_stack: {
    enabled: true,
    sunrise_lights_off: false,
    reminders: [
      {at: '20:00', title: 'Bins', text: 'Put the bins out', lead: 30},
      {at: '8:05', title: 'on', text: ''},
    ],
  },
  climate_station: 7000100,
  ask: {entity: 'ai_task.planner', exclude: ['sensor.secret'], cheat_sheet: 'https://example.test/cheat'},
  devices: {hide: ['switch.*_led'], show: [], battery_low: 20},
  pins: [{entity: 'sensor.office_co2', room: 'office', name: 'Air', icon: 'bolt'}],
  network: {watch: ['device_tracker.printer', 'binary_sensor.gateway_link']},
  names: {'Living room': {fr: 'Salon', en: 'Living room'}, 'light.kitchen': {fr: 'Cuisine'}},
};

describe('toYaml', () => {
  test('the full shape reads back as it was written', () => {
    expect(checkConfig(FULL)).toEqual([]);
    expect(read(toYaml(FULL))).toEqual(FULL);
  });

  test('the output is block style: two-space indent, lists with a dash, a newline at the end', () => {
    expect(toYaml({people: ['Alex', 'Sam'], car: {name: 'Hatchback', battery_kwh: 64.5}, scenes: []})).toBe(
      ['people:', '  - Alex', '  - Sam', 'car:', '  name: Hatchback', '  battery_kwh: 64.5', 'scenes: []', ''].join(
        '\n',
      ),
    );
  });

  test('a list of blocks puts the first key after the dash', () => {
    expect(toYaml({pins: [{entity: 'sensor.a', name: 'A'}, {entity: 'sensor.b'}]})).toBe(
      ['pins:', '  - entity: sensor.a', '    name: A', '  - entity: sensor.b', ''].join('\n'),
    );
  });

  test('a list of lists nests its dashes', () => {
    expect(toYaml({light_links: [['office', 'living_room']]})).toBe(
      ['light_links:', '  - - office', '    - living_room', ''].join('\n'),
    );
  });

  test('keys follow the schema, whatever order they came in, and the ones it does not know come last', () => {
    expect(toYaml({scenes: ['a'], car: {color: 'red', name: 'Car'}, people: ['p'], extra: 1, another: 2})).toBe(
      [
        'people:',
        '  - p',
        'car:',
        '  name: Car',
        '  color: red',
        'scenes:',
        '  - a',
        'extra: 1',
        'another: 2',
        '',
      ].join('\n'),
    );
    expect(toYaml({idle_stack: {reminders: [{lead: 5, at: '9:00'}], enabled: true}})).toBe(
      ['idle_stack:', '  enabled: true', '  reminders:', '    - at: "9:00"', '      lead: 5', ''].join('\n'),
    );
  });

  test('a setting that is undefined is not written', () => {
    expect(toYaml({people: undefined, scenes: ['a']})).toBe('scenes:\n  - a\n');
  });

  test('an empty config is an empty block', () => {
    expect(toYaml({})).toBe('{}\n');
    expect(read(toYaml({}))).toEqual({});
  });

  test('the reminder time ADR 0015 names is quoted, so YAML 1.1 reads a text and not minutes', () => {
    const text = toYaml({idle_stack: {reminders: [{at: '20:00'}]}});
    expect(text).toContain('at: "20:00"');
    expect(read(text)).toEqual({idle_stack: {reminders: [{at: '20:00'}]}});
    // what a bare 20:00 would have been, so the quotes are the point
    expect(read('at: 20:00')).toEqual({at: 1200});
  });

  test.each([
    'on',
    'On',
    'off',
    'yes',
    'No',
    'y',
    'n',
    'true',
    'FALSE',
    'null',
    '~',
    '',
    '20:00',
    '7000100',
    '1.5',
    '2026-01-01',
    'switch.*_led',
    '#B03A2E',
    'a: b',
    'a #b',
    'https://example.test/x',
    '- item',
    ' padded',
    'trailing ',
    '[a]',
    '{a}',
    '*star',
    '&anchor',
    '!tag',
    '|',
    '>',
    '%x',
    '@at',
    '`tick`',
    "it's",
    'say "hi"',
    'two\nlines',
    'tab\there',
    'back\\slash',
    '.inf',
    '0x1f',
    '012',
    '-',
    '?',
    'é: 1',
    'ON',
    'Y',
    'NULL',
    'Null',
    '<<',
    '=',
    '1_000',
    '+1',
    '-1',
    '1e3',
    '.5',
    '1:30:00',
    '60:30',
    'a,b',
    'next\u0085line',
    'line\u2028sep',
    'para\u2029sep',
    'del\u007f',
    'c1\u0090',
  ])('the text %j reads back as the same text, as a value and as a key', text => {
    const value = {names: {key: {x: text}}, people: [text]};
    expect(read(toYaml(value))).toEqual(value);
    const keyed = {names: {[text]: {fr: 'x'}}};
    expect(read(toYaml(keyed))).toEqual(keyed);
  });

  test('a line break JSON leaves bare and a character YAML 1.1 refuses are written as escapes, so PyYAML reads them back', () => {
    expect(toYaml({people: ['a\u0085b\u2028c\u2029d\u007fe\u0090f']})).toBe(
      'people:\n  - "a\\u0085b\\u2028c\\u2029d\\u007fe\\u0090f"\n',
    );
  });

  test.each(['Alex', 'Living room', 'light.kitchen_island', 'Salon de détente', 'a-b/c', '_x', 'sensor.a_1'])(
    'the text %j needs no quotes',
    text => {
      expect(toYaml({people: [text]})).toBe(`people:\n  - ${text}\n`);
      expect(read(toYaml({people: [text]}))).toEqual({people: [text]});
    },
  );

  test('a yes/no, a number and nothing are written as such', () => {
    expect(toYaml({car: {battery_kwh: 0.5}, idle_stack: {enabled: false}, climate_station: false})).toBe(
      ['car:', '  battery_kwh: 0.5', 'idle_stack:', '  enabled: false', 'climate_station: false', ''].join('\n'),
    );
    expect(toYaml({entities: {a: null}})).toBe('entities:\n  a: null\n');
  });

  test('a number that is not one is written as nothing', () => {
    expect(toYaml({climate_station: Number.NaN})).toBe('climate_station: null\n');
    expect(toYaml({climate_station: Infinity})).toBe('climate_station: null\n');
  });

  test('a value the schema has no shape for (an unknown key, a list in a block) is still written', () => {
    expect(read(toYaml({extra: {a: [1, {b: true}]}, car: ['x']}))).toEqual({extra: {a: [1, {b: true}]}, car: ['x']});
    expect(read(toYaml({idle_stack: {reminders: 'x'}}))).toEqual({idle_stack: {reminders: 'x'}});
  });

  test('a config that is not a block is written as the value it is', () => {
    expect(toYaml('20:00')).toBe('"20:00"\n');
    expect(toYaml(['a'])).toBe('- a\n');
  });
});
