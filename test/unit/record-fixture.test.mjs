// The fixture recorder: the anonymiser on a literal house and a literal mapping, the scan that finds a leftover, `main` driven
// with a fake connection and a temporary folder, and the personal-data scan over a fixture folder. No Home Assistant is
// involved, and no name in this file belongs to a real house; strings that a banned pattern would match are written in two pieces.
// Pattern: example-based tests at the pure function and at the shell's parameters (ADR 0005, Meszaros, xUnit Test Patterns).
// Must not: open a socket, read the environment, or write anywhere but a temporary folder.
import {afterEach, beforeEach, describe, expect, test} from 'vitest';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DROPPED_KEYS, anonymise, anonymiseTraces, replacerOf, scan, slug} from '../../scripts/lib/anonymise.mjs';
import {
  fetchHouse,
  fetchTraces,
  main,
  parseArguments,
  stringify,
  STATISTIC_SPANS,
} from '../../scripts/record-fixture.mjs';
import {BANNED_PATTERNS, INTEGRATION_MANIFEST, bannedHits, scannedFiles, scannedTexts} from '../personal-data.mjs';
import * as full from '../houses/full.mjs';
import {REFERENCE_MS} from '../houses/clock.mjs';
import {readHouse} from '../houses/read.mjs';

// two pieces, so that this file holds no string the personal-data scan looks for
const BANNED_TOWN = 'masc' + 'ouche';
const BANNED_ADDRESS = '192.168.' + '1.20';
// the pattern that finds the town, as the scan prints it
const TOWN_RULE = String(BANNED_PATTERNS.find(re => re.test(BANNED_TOWN)));

const MAPPING = {
  entities: {
    'sensor.real_town_temperature': 'sensor.springfield_temperature',
    'person.zoe': 'robin',
    'light.cabin_lamp': 'switch.shelf_lamp',
  },
  strings: {'Real Town': 'Springfield', 'Family Name': 'Example', Real: 'Fake', Zoë: 'Robin', Cabin: 'Shed'},
};

/** A small house as Home Assistant's replies make it, with the real names the mapping is there to remove. */
const house = () => ({
  states: {
    'sensor.real_town_temperature': {
      entity_id: 'sensor.real_town_temperature',
      state: '4.2',
      attributes: {
        friendly_name: 'Real Town temperature',
        latitude: 45.123456,
        longitude: -73.987654,
        entity_picture: '/api/image/serve/secret/512x512',
        entity_id: ['sensor.real_town_temperature', 'binary_sensor.real_town_temperature'],
        owner: "Family Name's house",
      },
      context: {id: 'abc', parent_id: null, user_id: 'u1'},
    },
    'person.zoe': {entity_id: 'person.zoe', state: 'home', attributes: {friendly_name: 'Zoë', access_token: 'tok'}},
    'light.cabin_lamp': {entity_id: 'light.cabin_lamp', state: 'on', attributes: {friendly_name: 'Cabin lamp'}},
  },
  entities: {
    'sensor.real_town_temperature': {
      entity_id: 'sensor.real_town_temperature',
      id: 'registry-uuid',
      unique_id: 'AA:BB:CC:DD',
      config_entry_id: 'cfg',
      device_id: 'zzz-device',
      area_id: 'real_town_cabin',
      platform: 'demo',
    },
    'light.cabin_lamp': {entity_id: 'light.cabin_lamp', device_id: 'ghost-device', platform: 'demo'},
    'person.zoe': {entity_id: 'person.zoe', platform: 'person'},
  },
  devices: {
    'zzz-device': {
      id: 'zzz-device',
      name: 'Real Town thermostat',
      area_id: 'real_town_cabin',
      via_device_id: 'aaa-device',
      connections: [['mac', 'aa:bb']],
      identifiers: [['demo', '1']],
      serial_number: 'SN1',
      sw_version: '1.2',
      hw_version: '3',
      configuration_url: 'http://x',
      config_entries: ['cfg'],
      primary_config_entry: 'cfg',
    },
    'aaa-device': {id: 'aaa-device', name: 'Hub', area_id: null},
  },
  areas: {real_town_cabin: {area_id: 'real_town_cabin', name: 'Real Town cabin'}},
  statistics: {
    'hour@2026-11-02T00:00:00.000Z': {
      'sensor.real_town_temperature': [{start: 1, end: 2, mean: 3}],
    },
  },
});

describe('anonymise', () => {
  const out = anonymise(house(), MAPPING);

  test('ids are renamed in keys, ids and lists, the domain kept, whole ids only', () => {
    expect(Object.keys(out.states)).toEqual([
      'sensor.springfield_temperature',
      'person.robin', // the mapping wrote `robin` with no domain: the original's domain stays
      'light.shelf_lamp', // the mapping wrote `switch.`: the original's domain stays
    ]);
    expect(out.states['sensor.springfield_temperature'].entity_id).toBe('sensor.springfield_temperature');
    // `binary_sensor.real_town_temperature` is another entity: the id inside it is not replaced, though its words are
    expect(out.states['sensor.springfield_temperature'].attributes.entity_id).toEqual([
      'sensor.springfield_temperature',
      'binary_sensor.springfield_temperature',
    ]);
    expect(Object.keys(out.entities).sort()).toEqual(Object.keys(out.states).sort());
  });

  test('names are replaced inside attribute values, longest key first, and the same words spelled as an id', () => {
    expect(out.states['sensor.springfield_temperature'].attributes.friendly_name).toBe('Springfield temperature');
    expect(out.states['sensor.springfield_temperature'].attributes.owner).toBe("Example's house");
    expect(out.states['person.robin'].attributes.friendly_name).toBe('Robin');
    expect(out.states['light.shelf_lamp'].attributes.friendly_name).toBe('Shed lamp');
    expect(out.areas).toEqual({springfield_shed: {area_id: 'springfield_shed', name: 'Springfield shed'}});
    expect(out.entities['sensor.springfield_temperature'].area_id).toBe('springfield_shed');
    expect(out.devices.device_002.name).toBe('Springfield thermostat');
  });

  test('a short key inside a long one does not half-replace it', () => {
    const replace = replacerOf({strings: {Real: 'Fake', 'Real Town': 'Springfield', 'Real Town Hall': 'Hall'}});
    expect(replace('Real Town Hall, Real Town, Real')).toBe('Hall, Springfield, Fake');
  });

  test('an exact key wins over the slug of another key', () => {
    const replace = replacerOf({strings: {'Real Town': 'B', real_town: 'A'}});
    expect(replace('real_town and Real Town')).toBe('A and B');
  });

  test('latitude and longitude are rounded to one decimal, wherever they sit', () => {
    const attributes = out.states['sensor.springfield_temperature'].attributes;
    expect(attributes.latitude).toBe(45.1);
    expect(attributes.longitude).toBe(-74);
    expect(anonymise({states: {z: {attributes: {latitude: '45.123456', nested: {longitude: 1.26}}}}}, {})).toEqual({
      states: {z: {attributes: {latitude: '45.123456', nested: {longitude: 1.3}}}},
      entities: {},
      devices: {},
      areas: {},
    });
  });

  test('the dropped keys are gone, at every depth', () => {
    const text = JSON.stringify(out);
    for (const key of DROPPED_KEYS)
      // the device registry keeps one `id` of its own, the stable fake one, checked below
      if (key !== 'id') expect(text, key).not.toContain(`"${key}"`);
    expect(out.states['sensor.springfield_temperature'].context).toEqual({parent_id: null});
    expect(out.states['person.robin'].attributes).toEqual({friendly_name: 'Robin'});
    expect(out.entities['sensor.springfield_temperature']).not.toHaveProperty('id');
    expect(text).not.toContain('secret');
  });

  test('the device registry keeps its links under stable fake ids, in the order of the real ones', () => {
    expect(Object.keys(out.devices).sort()).toEqual(['device_001', 'device_002']);
    expect(out.devices.device_002.id).toBe('device_002');
    expect(out.devices.device_002.via_device_id).toBe('device_001');
    expect(out.devices.device_001).toEqual({id: 'device_001', name: 'Hub', area_id: null});
    expect(out.entities['sensor.springfield_temperature'].device_id).toBe('device_002');
    // a device the registry does not hold, and an entity with no device at all
    expect(out.entities['light.shelf_lamp'].device_id).toBeNull();
    expect(out.entities['person.robin']).not.toHaveProperty('device_id');
    // the order of the rows in the reply does not change the ids
    const reversed = house();
    reversed.devices = Object.fromEntries(Object.entries(reversed.devices).reverse());
    expect(anonymise(reversed, MAPPING).devices).toEqual(out.devices);
  });

  test('statistics keep their keys and rows, with the statistic ids renamed', () => {
    expect(out.statistics).toEqual({
      'hour@2026-11-02T00:00:00.000Z': {'sensor.springfield_temperature': [{start: 1, end: 2, mean: 3}]},
    });
  });

  test('a house with no registries, no statistics and an empty mapping comes back as it is, plain', () => {
    const plain = {
      states: {'sun.sun': {entity_id: 'sun.sun', state: 'above_horizon', attributes: {n: [1, null, true]}}},
    };
    expect(anonymise(plain, {})).toEqual({...plain, entities: {}, devices: {}, areas: {}});
    expect(anonymise(plain, undefined)).toEqual({...plain, entities: {}, devices: {}, areas: {}});
  });

  test('the input is not changed', () => {
    const input = house();
    anonymise(input, MAPPING);
    expect(input).toEqual(house());
  });

  test('what the replacer leaves alone: no tables, a key that slugs to nothing', () => {
    expect(replacerOf({})('Real Town sensor.x')).toBe('Real Town sensor.x');
    expect(replacerOf({entities: {}, strings: {'?': '!'}})('is it? yes')).toBe('is it! yes');
  });

  test.each([
    [{entities: []}, 'mapping.entities must be an object'],
    [{strings: 'x'}, 'mapping.strings must be an object'],
    [{strings: {'': 'x'}}, 'mapping.strings has an empty key, which would match everywhere'],
    // a key is a real name: the message shows its first and last character only
    [{strings: {abc: 1}}, 'mapping.strings["a…c"] must be a string'],
    [{entities: {'sensor.a': null}}, 'mapping.entities["s…a"] must be a string'],
    [{entities: {nodomain: 'x'}}, 'mapping.entities["n…n"] is not an entity id'],
  ])('a mapping that cannot be applied is refused: %j', (mapping, message) => {
    expect(() => replacerOf(mapping)).toThrow(message);
    expect(() => anonymise({states: {}}, mapping)).toThrow(message);
    expect(() => scan({}, mapping, [])).toThrow(message);
  });

  test('slug spells a name the way an id does', () => {
    expect(slug('Zoë  Real-Town!')).toBe('zoe_real_town');
    expect(slug('???')).toBe('');
  });
});

describe('scan', () => {
  const anonymised = anonymise(house(), MAPPING);

  test('an anonymised house has no leftover', () => {
    expect(scan(anonymised, MAPPING, BANNED_PATTERNS)).toEqual([]);
  });

  const value = path => ({path, kind: 'value', source: 'mapping'});

  test('a mapped string left in a value is reported with its path, whatever its case or accents', () => {
    const leaky = structuredClone(anonymised);
    leaky.states['person.robin'].attributes.friendly_name = 'ZOE at the cabin';
    leaky.areas.springfield_shed.tags = ['ok', 'the REAL TOWN way'];
    expect(scan(leaky, MAPPING, [])).toEqual(
      expect.arrayContaining([
        {...value('$.states["person.robin"].attributes.friendly_name'), found: 'Zoë', table: 'strings'},
        {...value('$.states["person.robin"].attributes.friendly_name'), found: 'Cabin', table: 'strings'},
        {...value('$.areas.springfield_shed.tags[1]'), found: 'Real Town', table: 'strings'},
      ]),
    );
  });

  test('a mapped string left in a key, in its id spelling, is reported', () => {
    const leaky = {states: {'sensor.real_town_pressure': {state: '1'}}, entities: {'sensor.real_town_temperature': {}}};
    // a key that holds a leftover is a real name: the paths write it `…`
    const key = (path, found, table) => ({path, kind: 'key', found, source: 'mapping', table});
    expect(scan(leaky, MAPPING, [])).toEqual([
      key('$.states["…"]', 'Real Town', 'strings'),
      key('$.states["…"]', 'Real', 'strings'),
      key('$.entities["…"]', 'sensor.real_town_temperature', 'entities'),
      key('$.entities["…"]', 'Real Town', 'strings'),
      key('$.entities["…"]', 'Real', 'strings'),
    ]);
  });

  test('the paths below a key that holds a leftover do not carry it either', () => {
    const leaky = {states: {'sensor.real_town_pressure': {attributes: {note: `near ${BANNED_TOWN}`}}}};
    const found = scan(leaky, {strings: {'Real Town': 'x'}}, BANNED_PATTERNS);
    expect(found.map(f => f.path)).toEqual(['$.states["…"]', '$.states["…"].attributes.note']);
    expect(JSON.stringify(found)).not.toMatch(/real_town/);
  });

  test('a banned pattern is reported with its path, mapped or not', () => {
    const leaky = {states: {a: {attributes: {note: `at ${BANNED_ADDRESS}`, list: [`near ${BANNED_TOWN}`]}}}};
    const found = scan(leaky, {}, BANNED_PATTERNS);
    expect(found.map(f => [f.path, f.source])).toEqual([
      ['$.states.a.attributes.note', 'pattern'],
      ['$.states.a.attributes.list[0]', 'pattern'],
    ]);
    expect(found[1].found).toBe(TOWN_RULE);
  });

  test('numbers and nulls hold no string to find', () => {
    expect(scan({a: 1, b: null, c: [2, false]}, MAPPING, BANNED_PATTERNS)).toEqual([]);
  });
});

describe('parseArguments', () => {
  test('--map, --out and a comma list of --statistics', () => {
    expect(parseArguments(['--map', 'm.json', '--out', 'o.json', '--statistics', 'a.b, c.d,'])).toEqual({
      map: 'm.json',
      out: 'o.json',
      statistics: ['a.b', 'c.d'],
      traces: [],
    });
    expect(parseArguments(['--map', 'm', '--out', 'o']).statistics).toEqual([]);
  });

  test('--traces takes a comma list of automations, and nothing but automations or statistics beside it', () => {
    expect(parseArguments(['--map', 'm', '--out', 'dir', '--traces', 'automation.a, automation.b']).traces).toEqual([
      'automation.a',
      'automation.b',
    ]);
    expect(() => parseArguments(['--map', 'm', '--out', 'o', '--traces', 'script.a'])).toThrow('automation entity ids');
    expect(() =>
      parseArguments(['--map', 'm', '--out', 'o', '--traces', 'automation.a', '--statistics', 'sensor.b']),
    ).toThrow('leave out --statistics');
  });

  test('a missing flag or an unknown one is refused', () => {
    expect(() => parseArguments(['--map', 'm'])).toThrow('--map and --out are required');
    expect(() => parseArguments(['--out', 'o'])).toThrow('--map and --out are required');
    expect(() => parseArguments(['--map', 'm', '--out', 'o', '--token', 'x'])).toThrow();
  });
});

describe('stringify', () => {
  test('is JSON: what it writes parses back to the same value', () => {
    const value = {a: [1, 'x', null], b: {c: [], d: {}}, e: [{f: 1}, {g: [true]}], h: 'quote " and \\'};
    expect(JSON.parse(stringify(value))).toEqual(value);
  });

  test('keeps a flat object or list on one line, and spreads the rest', () => {
    expect(stringify({rows: [{start: 1, mean: 2}], tags: ['a', 'b'], none: [], nothing: {}})).toBe(
      [
        '{',
        '  "rows": [',
        '    {"start": 1, "mean": 2}',
        '  ],',
        '  "tags": ["a", "b"],',
        '  "none": [],',
        '  "nothing": {}',
        '}',
      ].join('\n'),
    );
    expect(stringify('x')).toBe('"x"');
  });

  test('spreads a flat object that is too wide for a line', () => {
    const wide = {text: 'x'.repeat(250)};
    expect(stringify(wide)).toBe(`{\n  "text": "${'x'.repeat(250)}"\n}`);
  });
});

/** A connection that answers like Home Assistant, from a literal house, and records what it was asked. */
function fakeConnection(raw = rawHouse()) {
  const asked = [];
  return {
    asked,
    closed: false,
    haVersion: '2026.11.0',
    sendMessagePromise(message) {
      asked.push(message);
      const reply = {
        get_states: raw.states,
        'config/entity_registry/list': raw.entities,
        'config/device_registry/list': raw.devices,
        'config/area_registry/list': raw.areas,
        'recorder/statistics_during_period': {'sensor.real_town_temperature': [{start: 1, end: 2, mean: 3}]},
      }[message.type];
      return reply === undefined ? Promise.reject(new Error(`no reply for ${message.type}`)) : Promise.resolve(reply);
    },
    close() {
      this.closed = true;
    },
  };
}

/** The same house as an array each, the way the four messages answer. */
function rawHouse() {
  const h = house();
  return {
    states: Object.values(h.states),
    entities: Object.values(h.entities),
    devices: Object.values(h.devices),
    areas: Object.values(h.areas),
  };
}

const NOW = new Date('2026-11-09T12:00:00.000Z');

// the checked-in sample: a slice of the full test house, as the recorder writes it from a fake connection at this instant
const SAMPLE_NOW = new Date('2026-11-07T19:00:00.000Z');
const SAMPLE_FILE = new URL('./fixtures/houses/sample.json', import.meta.url);
const SAMPLE_STATISTIC_ID = 'sensor.springfield_temperature';
const SAMPLE_IDS = [
  'sun.sun',
  'weather.springfield_forecast',
  'light.living_room_1',
  'sensor.springfield_current_condition',
  'sensor.springfield_temperature',
  'sensor.springfield_high_temperature',
  'sensor.springfield_low_temperature',
  'sensor.springfield_normal_high_temperature',
  'sensor.springfield_normal_low_temperature',
  'sensor.springfield_wind_speed',
  'sensor.springfield_wind_direction',
  'sensor.springfield_humidity',
  'sensor.springfield_uv_index',
  'sensor.springfield_aqhi',
  'sensor.springfield_dew_point',
  'sensor.springfield_barometric_pressure',
  'sensor.springfield_tendency',
  'sensor.springfield_wind_gust',
  'sensor.springfield_observation_time',
  'sensor.springfield_summary',
  'sensor.house_power',
  'climate.living_room',
  'sensor.living_room_temperature',
  'person.alex',
];
// how many rows of each period the sample keeps, and how far apart they are
const SAMPLE_ROWS = {'5minute': {n: 12, step: 3e5}, hour: {n: 24, step: 36e5}, day: {n: 14, step: 864e5}};

/** The rows of a statistics message from a formula: from the start asked, one per step, the values a function of the index. */
function sampleRows(msg) {
  const {n, step} = SAMPLE_ROWS[msg.period];
  const start = Date.parse(msg.start_time);
  return Array.from({length: n}, (_, i) => {
    const mean = 10 + (i % 7) / 2;
    return {
      start: start + i * step,
      end: start + (i + 1) * step,
      mean,
      min: mean - 0.5,
      max: mean + 0.5,
      change: i % 3,
      sum: 0,
    };
  });
}

describe('fetchHouse', () => {
  test('asks for the states and the three registries and keys what comes back as hass keys it', async () => {
    const connection = fakeConnection();
    const recorded = await fetchHouse(connection, {now: NOW});
    expect(connection.asked.map(m => m.type).sort()).toEqual([
      'config/area_registry/list',
      'config/device_registry/list',
      'config/entity_registry/list',
      'get_states',
    ]);
    expect(recorded.recordedAt).toBe('2026-11-09T12:00:00.000Z');
    expect(recorded.source).toBe('home-assistant 2026.11.0');
    expect(Object.keys(recorded.states)).toEqual(Object.keys(house().states));
    expect(Object.keys(recorded.devices)).toEqual(['zzz-device', 'aaa-device']);
    expect(Object.keys(recorded.areas)).toEqual(['real_town_cabin']);
    expect(recorded).not.toHaveProperty('statistics');
  });

  test('with ids, asks for the statistics of each period over its span, and keeps the raw reply under period and start', async () => {
    const connection = fakeConnection();
    const recorded = await fetchHouse(connection, {now: NOW, statisticIds: ['sensor.real_town_temperature']});
    const asked = connection.asked.filter(m => m.type === 'recorder/statistics_during_period');
    expect(asked.map(m => m.period)).toEqual(Object.keys(STATISTIC_SPANS));
    expect(
      asked.every(m => m.statistic_ids.length === 1 && m.statistic_ids[0] === 'sensor.real_town_temperature'),
    ).toBe(true);
    expect(asked[1].start_time).toBe('2025-11-08T12:00:00.000Z'); // hour: 366 days before, the EV's span
    expect(Object.keys(recorded.statistics)).toEqual(asked.map(m => `${m.period}@${m.start_time}`));
    expect(recorded.statistics['hour@2025-11-08T12:00:00.000Z']).toEqual({
      'sensor.real_town_temperature': [{start: 1, end: 2, mean: 3}],
    });
  });
});

/**
 * One automation's config, run list and traces as Home Assistant sends them, with the installation's ids and the real
 * names the mapping and the renumbering are there to remove.
 */
const recordedTraces = () => {
  const context = {id: '01JREALCONTEXT', parent_id: '01JREALPARENT', user_id: 'real-user-uuid'};
  const summary = {
    item_id: '1700000000001',
    run_id: 'f00dcafe',
    state: 'stopped',
    script_execution: 'finished',
    timestamp: {start: '2026-11-09T11:00:00+00:00', finish: '2026-11-09T11:00:01+00:00'},
    trigger: 'state of light.cabin_lamp',
  };
  return {
    'automation.real_town_lights': {
      config: {
        id: '1700000000001',
        alias: 'Real Town lights',
        triggers: [{trigger: 'state', entity_id: 'light.cabin_lamp', id: 'Cabin on'}],
        conditions: [{condition: 'trigger', id: 'Cabin on'}],
        actions: [{action: 'light.turn_on', target: {device_id: ['dev-real-1', 'dev-real-2']}}],
      },
      list: [summary],
      traces: {
        f00dcafe: {
          ...summary,
          context,
          trace: {
            'trigger/0': [
              {
                path: 'trigger/0',
                changed_variables: {
                  this: {
                    entity_id: 'automation.real_town_lights',
                    attributes: {id: '1700000000001', friendly_name: 'Real Town lights', entity_picture: '/p.png'},
                    context: {id: '01JTHISCONTEXT', parent_id: null, user_id: null},
                  },
                  trigger: {id: 'Cabin on', idx: '0', description: 'state of light.cabin_lamp'},
                },
              },
            ],
            'action/0': [
              {
                path: 'action/0',
                changed_variables: {context: {...context, id: '01JCHILD', parent_id: '01JREALCONTEXT'}},
              },
            ],
          },
        },
      },
    },
  };
};

describe('anonymiseTraces', () => {
  const [[entity, out]] = Object.entries(anonymiseTraces(recordedTraces(), MAPPING));
  const run = out.traces.run_001;

  test('the automation and its names go through the mapping, a trigger id with them', () => {
    expect(entity).toBe('automation.springfield_lights');
    expect(out.config.alias).toBe('Springfield lights');
    expect(out.config.triggers[0]).toEqual({trigger: 'state', entity_id: 'light.shelf_lamp', id: 'Shed on'});
    // the condition still names the trigger it tests
    expect(out.config.conditions[0].id).toBe(out.config.triggers[0].id);
    expect(out.list[0].trigger).toBe('state of light.shelf_lamp');
  });

  test("the installation's ids become stable fakes, and every link between them still holds", () => {
    expect(out.config.id).toBe('item_001');
    expect(out.list[0]).toMatchObject({item_id: 'item_001', run_id: 'run_001'});
    expect(Object.keys(out.traces)).toEqual(['run_001']);
    expect(run.item_id).toBe('item_001');
    const step = run.trace['trigger/0'][0].changed_variables.this;
    expect(step.attributes.id).toBe('item_001');
    // contexts in the order of the real ids; a child's parent is its parent's fake
    expect(run.context).toEqual({id: 'context_002', parent_id: 'context_003', user_id: 'user_001'});
    expect(run.trace['action/0'][0].changed_variables.context).toEqual({
      id: 'context_001',
      parent_id: 'context_002',
      user_id: 'user_001',
    });
    expect(step.context.id).toBe('context_004');
    expect(out.config.actions[0].target.device_id).toEqual(['device_001', 'device_002']);
  });

  test('the other dropped keys still go, and nothing is left for the scan', () => {
    expect(run.trace['trigger/0'][0].changed_variables.this.attributes).not.toHaveProperty('entity_picture');
    expect(scan(out, MAPPING, BANNED_PATTERNS)).toEqual([]);
  });
});

describe('fetchTraces', () => {
  const tracesConnection = (recorded = recordedTraces()) => {
    const [[entity, {config, list, traces}]] = Object.entries(recorded);
    const asked = [];
    return {
      asked,
      sendMessagePromise: async m => {
        asked.push(m);
        if (m.type === 'automation/config') return m.entity_id === entity ? {config} : {config: {alias: 'no id'}};
        if (m.type === 'trace/list') return list.filter(r => r.item_id === m.item_id);
        return traces[m.run_id];
      },
    };
  };

  test("asks for the config, the item's runs and each run's trace, and keeps the replies as they came", async () => {
    const connection = tracesConnection();
    expect(await fetchTraces(connection, ['automation.real_town_lights'])).toEqual(recordedTraces());
    expect(connection.asked).toEqual([
      {type: 'automation/config', entity_id: 'automation.real_town_lights'},
      {type: 'trace/list', domain: 'automation', item_id: '1700000000001'},
      {type: 'trace/get', domain: 'automation', item_id: '1700000000001', run_id: 'f00dcafe'},
    ]);
  });

  test('an automation with no id in its config keeps no traces: the recording stops and says which', async () => {
    await expect(fetchTraces(tracesConnection(), ['automation.yaml_only'])).rejects.toThrow(
      'automation.yaml_only has no id in its config',
    );
  });
});

describe('the trace fixtures', () => {
  const folder = new URL('./fixtures/traces/', import.meta.url);
  const files = readdirSync(folder).filter(f => f.endsWith('.json'));
  const read = f => JSON.parse(readFileSync(new URL(f, folder), 'utf8'));

  test.each(files)(
    "%s holds one trace per listed run, of the config's item (the data's shape, not the recorder)",
    f => {
      const {automation, config, list, traces} = read(f);
      expect(f).toBe(`${automation.slice('automation.'.length)}.json`);
      expect(list.every(r => r.item_id === config.id)).toBe(true);
      expect(Object.keys(traces)).toEqual(list.map(r => r.run_id));
      for (const r of list) expect(traces[r.run_id]).toMatchObject({...r, config});
      for (const t of Object.values(traces))
        for (const [path, steps] of Object.entries(t.trace)) {
          expect(path).toMatch(/^(trigger|condition|action)\/\d+(\/|$)/);
          expect(steps.every(step => step.path === path)).toBe(true);
        }
    },
  );

  test('together they hold the six cases the graph is tested on', () => {
    const runs = files.flatMap(f => Object.values(read(f).traces));
    const has = rule => runs.some(rule);
    const paths = t => Object.keys(t.trace);
    expect(has(t => t.script_execution === 'finished')).toBe(true);
    expect(has(t => t.script_execution === 'failed_conditions')).toBe(true);
    expect(has(t => t.state === 'running' && t.config.actions.some(a => a.wait_for_trigger))).toBe(true);
    expect(has(t => paths(t).some(p => /\/default\/\d+$/.test(p)))).toBe(true);
    expect(has(t => paths(t).some(p => /\/repeat\/sequence\//.test(p)))).toBe(true);
    expect(has(t => t.script_execution === 'error' && t.error)).toBe(true);
  });
});

describe('main', () => {
  let dir, mapPath, outPath, logs, errors;
  const run = (args, env = {HASS_URL: 'http://ha.test:8123', HASS_TOKEN: 'secret-token'}, deps = {}) =>
    main(args, env, {now: () => NOW, log: m => logs.push(m), error: m => errors.push(m), ...deps});
  const args = (...more) => ['--map', mapPath, '--out', outPath, ...more];
  // the token is in the environment of the run: nothing the script prints may carry it
  const expectNoSecrets = () => expect([...logs, ...errors].join('\n')).not.toContain('secret-token');

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'record-fixture-'));
    mapPath = join(dir, 'anonymise.json');
    outPath = join(dir, 'nested', 'houses', 'main.json');
    writeFileSync(mapPath, JSON.stringify(MAPPING));
    logs = [];
    errors = [];
  });
  afterEach(() => rmSync(dir, {recursive: true, force: true}));

  test('writes the anonymised fixture, in a folder it makes, and closes the connection', async () => {
    const connection = fakeConnection();
    const seen = [];
    const code = await run(args('--statistics', 'sensor.real_town_temperature'), undefined, {
      connect: async options => (seen.push(options), connection),
    });
    expect(code).toBe(0);
    expect(errors).toEqual([]);
    expect(seen).toEqual([{url: 'http://ha.test:8123', token: 'secret-token'}]);
    expect(connection.closed).toBe(true);
    const written = JSON.parse(readFileSync(outPath, 'utf8'));
    expect(Object.keys(written)).toEqual([
      'recordedAt',
      'source',
      'states',
      'entities',
      'devices',
      'areas',
      'statistics',
    ]);
    expect(written.recordedAt).toBe('2026-11-09T12:00:00.000Z');
    expect(written.source).toBe('home-assistant 2026.11.0');
    expect(Object.keys(written.states)).toContain('sensor.springfield_temperature');
    expect(written.statistics['hour@2025-11-08T12:00:00.000Z']).toEqual({
      'sensor.springfield_temperature': [{start: 1, end: 2, mean: 3}],
    });
    expect(logs).toEqual([
      expect.stringContaining(
        'wrote ' + outPath + ': 3 states, 3 entities, 2 devices, 1 areas, statistics for 1 id(s)',
      ),
    ]);
    // what was written holds nothing of the mapping and nothing a banned pattern finds
    expect(scan(written, MAPPING, BANNED_PATTERNS)).toEqual([]);
    expect(readFileSync(outPath, 'utf8')).not.toMatch(/real.town|secret/i);
    expectNoSecrets();
  });

  test('records the full test house, whole, with the house renamed', async () => {
    const read = readHouse(full, {now: REFERENCE_MS, timeZone: full.config.time_zone});
    const raw = {
      states: Object.values(read.states),
      entities: Object.values(read.entities),
      devices: Object.values(read.devices),
      areas: Object.values(read.areas),
    };
    writeFileSync(mapPath, JSON.stringify({strings: {Springfield: 'Shelbyville'}}));
    expect(await run(args(), undefined, {connect: async () => fakeConnection(raw)})).toBe(0);
    const written = readFileSync(outPath, 'utf8');
    expect(written).not.toMatch(/springfield/i);
    expect(written).toContain('sensor.shelbyville_temperature');
    expect(Object.keys(JSON.parse(written).states)).toHaveLength(Object.keys(read.states).length);
  });

  test('writes the checked-in sample: the recorder, from a fake connection over the full test house, is its generator', async () => {
    writeFileSync(mapPath, '{}');
    const read = readHouse(full, {now: REFERENCE_MS, timeZone: full.config.time_zone});
    const rows = map => Object.values(map).filter(row => SAMPLE_IDS.includes(row.entity_id));
    const entities = rows(read.entities);
    const deviceIds = new Set(entities.map(row => row.device_id));
    const answers = {
      get_states: rows(read.states).map(s => ({...s, context: {id: 'abc', parent_id: null, user_id: null}})),
      'config/entity_registry/list': entities,
      'config/device_registry/list': Object.values(read.devices).filter(d => deviceIds.has(d.id)),
      'config/area_registry/list': Object.values(read.areas),
      'recorder/statistics_during_period': msg => ({[SAMPLE_STATISTIC_ID]: sampleRows(msg)}),
    };
    const connection = {
      haVersion: '0.0.0-sample',
      close() {},
      sendMessagePromise: async msg =>
        typeof answers[msg.type] === 'function' ? answers[msg.type](msg) : answers[msg.type],
    };
    const written = [];
    const code = await run(args('--statistics', SAMPLE_STATISTIC_ID), undefined, {
      connect: async () => connection,
      now: () => SAMPLE_NOW,
      writeFile: (path, text) => written.push([path, text]),
    });
    expect(code).toBe(0);
    const [[, text]] = written;
    if (process.env.WRITE_SAMPLE) writeFileSync(SAMPLE_FILE, text);
    expect(
      text,
      'sample.json differs from what the recorder makes of the full test house: run `WRITE_SAMPLE=1 npx vitest run record-fixture` to regenerate it, and commit the result',
    ).toBe(readFileSync(SAMPLE_FILE, 'utf8'));
  });

  test('refuses and writes nothing when a banned pattern is left, naming where', async () => {
    const raw = rawHouse();
    raw.states[2].attributes.note = `parked in ${BANNED_TOWN}`;
    const code = await run(args(), undefined, {connect: async () => fakeConnection(raw)});
    expect(code).toBe(1);
    expect(existsSync(outPath)).toBe(false);
    expect(existsSync(join(dir, 'nested'))).toBe(false);
    expect(errors[0]).toContain('refusing to write');
    expect(errors.join('\n')).toContain(
      `$.states["light.shelf_lamp"].attributes.note (value) still holds ${TOWN_RULE}`,
    );
    expectNoSecrets();
  });

  test('refuses and writes nothing when a mapped string survives its own replacement', async () => {
    writeFileSync(mapPath, JSON.stringify({strings: {'Real Town': 'Real Town Two'}}));
    const code = await run(args(), undefined, {connect: async () => fakeConnection()});
    expect(code).toBe(1);
    expect(existsSync(outPath)).toBe(false);
    // the real string is not printed: its ends and its length are, and the key that holds it is written `…`
    expect(errors.join('\n')).toContain('  $.states["…"] (key) still holds mapping.strings["R…n"] (9 chars)');
    expect(errors.join('\n')).not.toMatch(/real.town/i);
    expectNoSecrets();
  });

  test('--traces writes one file per automation, named by its anonymised id, in the folder it is given', async () => {
    const recorded = recordedTraces();
    const [[entity, {config, list, traces}]] = Object.entries(recorded);
    const connection = {
      haVersion: '2026.11.0',
      closed: false,
      close() {
        this.closed = true;
      },
      sendMessagePromise: async m =>
        m.type === 'automation/config' ? {config} : m.type === 'trace/list' ? list : traces[m.run_id],
    };
    const folder = join(dir, 'traces');
    const code = await run(['--map', mapPath, '--out', folder, '--traces', entity], undefined, {
      connect: async () => connection,
    });
    expect(code).toBe(0);
    expect(connection.closed).toBe(true);
    expect(readdirSync(folder)).toEqual(['springfield_lights.json']);
    const written = JSON.parse(readFileSync(join(folder, 'springfield_lights.json'), 'utf8'));
    expect(written).toEqual({
      recordedAt: '2026-11-09T12:00:00.000Z',
      source: 'home-assistant 2026.11.0',
      automation: 'automation.springfield_lights',
      ...anonymiseTraces(recorded, MAPPING)['automation.springfield_lights'],
    });
    expect(logs).toEqual([`wrote 1 trace file(s) in ${folder}: automation.springfield_lights (1 run(s))`]);
  });

  test('--traces refuses and writes nothing when a leftover remains, naming the file and the path', async () => {
    const recorded = recordedTraces();
    const [[, {config, list, traces}]] = Object.entries(recorded);
    config.description = `near ${BANNED_TOWN}`;
    const connection = {
      haVersion: '2026.11.0',
      close() {},
      sendMessagePromise: async m =>
        m.type === 'automation/config' ? {config} : m.type === 'trace/list' ? list : traces[m.run_id],
    };
    const folder = join(dir, 'traces');
    const code = await run(['--map', mapPath, '--out', folder, '--traces', 'automation.real_town_lights'], undefined, {
      connect: async () => connection,
    });
    expect(code).toBe(1);
    expect(existsSync(folder)).toBe(false);
    expect(errors.join('\n')).toContain(
      `springfield_lights.json $.config.description (value) still holds ${TOWN_RULE}`,
    );
  });

  test('the connection is closed when a reply fails, and the failure is reported', async () => {
    const connection = fakeConnection();
    connection.sendMessagePromise = () => Promise.reject(new Error('socket dropped'));
    expect(await run(args(), undefined, {connect: async () => connection})).toBe(1);
    expect(connection.closed).toBe(true);
    expect(errors).toEqual(['failed: socket dropped']);
    expect(existsSync(outPath)).toBe(false);
    expectNoSecrets();
  });

  test.each([
    [1, 'failed: cannot connect to HASS_URL'],
    [2, 'failed: Home Assistant refused HASS_TOKEN'],
    [3, 'failed: the connection was lost'],
  ])('the library throws the number %i: it is said in words', async (number, message) => {
    expect(await run(args(), undefined, {connect: () => Promise.reject(number)})).toBe(1);
    expect(errors).toEqual([message]);
    expectNoSecrets();
  });

  test('a thrown value that is neither a library error nor an Error is shown as it is', async () => {
    expect(await run(args(), undefined, {connect: () => Promise.reject('odd')})).toBe(1);
    expect(errors).toEqual(['failed: odd']);
  });

  test('a mapping file that is not JSON fails before any connection is made', async () => {
    // the mapping is real names: Node's own message quotes the text it cannot parse, ours does not
    writeFileSync(mapPath, '{"strings": {"Real Town": oops}');
    let connected = false;
    const code = await run(args(), undefined, {connect: async () => ((connected = true), fakeConnection())});
    expect(code).toBe(1);
    expect(connected).toBe(false);
    expect(errors).toEqual([`cannot read ${mapPath} as JSON`]);
  });

  test('a mapping inside the repository is refused, so it is never committed by accident', async () => {
    const code = await run(args(), undefined, {repoRoot: dir, connect: async () => fakeConnection()});
    expect(code).toBe(1);
    expect(errors[0]).toContain('is inside the repository');
    expect(existsSync(outPath)).toBe(false);
  });

  test('what counts is where the mapping file really is: a link into the repository does not make it part of it, a link out of it does', async () => {
    const repo = join(dir, 'repo');
    const outside = join(dir, 'outside');
    mkdirSync(repo);
    mkdirSync(outside);
    writeFileSync(join(outside, 'm.json'), JSON.stringify(MAPPING));
    writeFileSync(join(repo, 'm.json'), JSON.stringify(MAPPING));
    symlinkSync(outside, join(repo, 'to-outside'));
    symlinkSync(repo, join(outside, 'to-repo'));
    mapPath = join(repo, 'to-outside', 'm.json');
    expect(await run(args(), undefined, {repoRoot: repo, connect: async () => fakeConnection()})).toBe(0);
    mapPath = join(outside, 'to-repo', 'm.json');
    expect(await run(args(), undefined, {repoRoot: repo, connect: async () => fakeConnection()})).toBe(1);
  });

  test.each([
    ['no token', [], {HASS_URL: 'http://ha.test'}],
    ['no url', [], {HASS_TOKEN: 't'}],
    ['no flags', ['--statistics', 'a.b'], {HASS_URL: 'u', HASS_TOKEN: 't'}],
    ['an unknown flag', ['--map', 'm', '--out', 'o', '--nope'], {HASS_URL: 'u', HASS_TOKEN: 't'}],
  ])('usage errors exit 2 and show the usage: %s', async (_, flags, env) => {
    let connected = false;
    const code = await run(flags.length ? flags : args(), env, {
      connect: async () => ((connected = true), fakeConnection()),
    });
    expect(code).toBe(2);
    expect(connected).toBe(false);
    expect(errors[0]).toContain('usage: HASS_URL=');
  });

  test('the URL and the token come from the environment and nowhere else', async () => {
    // the real connection is never opened here; the options handed to `connect` are the only place they travel
    const seen = [];
    await run(
      args(),
      {HASS_URL: 'https://example.test', HASS_TOKEN: 'abc'},
      {connect: async o => (seen.push(o), fakeConnection())},
    );
    expect(seen).toEqual([{url: 'https://example.test', token: 'abc'}]);
  });

  test('the injected files replace the real ones', async () => {
    const written = [];
    const code = await run(args(), undefined, {
      connect: async () => fakeConnection(),
      readFile: path => (path === mapPath ? JSON.stringify(MAPPING) : Promise.reject(new Error('unexpected read'))),
      writeFile: (path, text) => written.push([path, text]),
    });
    expect(code).toBe(0);
    expect(written).toHaveLength(1);
    expect(written[0][0]).toBe(outPath);
    expect(written[0][1].endsWith('}\n')).toBe(true);
  });
});

describe('the personal-data scan over a fixture folder', () => {
  let root;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'personal-data-'));
    mkdirSync(join(root, 'test', 'unit', 'fixtures', 'houses'), {recursive: true});
  });
  afterEach(() => rmSync(root, {recursive: true, force: true}));

  test('reads a fixture under test/unit/fixtures/ and reports a banned string planted in it', () => {
    writeFileSync(
      join(root, 'test', 'unit', 'fixtures', 'houses', 'planted.json'),
      JSON.stringify({states: {a: {attributes: {friendly_name: `Kitchen, ${BANNED_TOWN}`}}}}),
    );
    writeFileSync(join(root, 'test', 'unit', 'fixtures', 'houses', 'clean.json'), JSON.stringify({states: {}}));
    expect(scannedFiles(root).sort()).toEqual([
      'test/unit/fixtures/houses/clean.json',
      'test/unit/fixtures/houses/planted.json',
    ]);
    const hits = bannedHits(scannedTexts(root));
    expect(hits).toHaveLength(1);
    expect(hits[0]).toContain(`test/unit/fixtures/houses/planted.json: found ${TOWN_RULE}`);
  });

  test('leaves out what the repository leaves out: the scan itself, binaries and dependencies', () => {
    for (const file of ['test/personal-data.mjs', 'shot.png', 'node_modules/x/index.js']) {
      mkdirSync(join(root, file, '..'), {recursive: true});
      writeFileSync(join(root, file), BANNED_TOWN);
    }
    expect(scannedFiles(root)).toEqual([]);
  });

  test('the repository address is not a hit, a name beside it is', () => {
    expect(bannedHits([['a', 'github.com/pldelisle/ha-home-panel']])).toEqual([]);
    expect(bannedHits([['a', `${BANNED_TOWN} near pldelisle/ha-home-panel`]])).toHaveLength(1);
  });

  test("the integration manifest's code owner is not a hit, the same handle elsewhere is", () => {
    // in pieces, so that this file holds no string the scan looks for: the exemption is the manifest's alone
    const owner = '{"codeowners": ["@pldel' + 'isle"]}';
    expect(bannedHits([[INTEGRATION_MANIFEST, owner]])).toEqual([]);
    expect(bannedHits([['other/manifest.json', owner]])).toHaveLength(1);
    expect(bannedHits([['a', 'written by @pldel' + 'isle']])).toHaveLength(1);
  });
});

describe('the recorded statistics spans', () => {
  // STATISTIC_SPANS copies what the panel asks for (the comments at both places say so): when the panel asks for a longer
  // span of a period, the fixture would hold too little for the model, and this fails
  const source = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
  const kit = source('src/ui/ranges.ts');
  const asked = [
    // the shared power windows and the year of daily power, in the provider: `start: windowStart(now, 400), period: 'day'`
    ...source('src/providers/power-history.ts').matchAll(
      /windowStart\(now,\s*([\d.]+)\),\s*period:\s*'(5minute|hour|day)'/g,
    ),
    // the Wallbox's year of hours, which the Car's history and the legacy panel's shared load both ask: `windowStart(now, SESSION_DAYS)` and its `period`, by name
    ...(() => {
      const providers = source('src/providers/power-history.ts');
      const days = providers.match(/SESSION_DAYS = ([\d.]+)/)?.[1];
      const period = providers.match(/sessionsWindow = [^]*?period: '(5minute|hour|day)'/)?.[1];
      return days && period ? [[null, days, period]] : [];
    })(),
  ].map(([, days, period]) => ({period, days: Number(days)}));
  // the ranges Climate's detail asks for, the kit's: `days: 7, period: 'hour'` (the panel's own CRANGE went in #246)
  const ranges = [...kit.matchAll(/days:\s*([\d.]+),\s*period:\s*'(5minute|hour|day)'/g)].map(([, days, period]) => ({
    period,
    days: Number(days),
  }));

  test('the panel is read: every window and every range is found', () => {
    // the providers' windows: the week by the hour, the month and the year by the day, and the Wallbox's year by the hour
    expect(asked.length).toBeGreaterThanOrEqual(4);
    expect(ranges.map(r => r.period).sort()).toEqual(['5minute', 'day', 'hour', 'hour']);
  });

  test.each([...asked, ...ranges].map(r => [`${r.period} over ${r.days} days`, r]))(
    'covers %s',
    (_, {period, days}) => {
      expect(STATISTIC_SPANS[period]).toBeGreaterThanOrEqual(days);
    },
  );

  test('the units are the ones the API client asks for', () => {
    const client = readFileSync(new URL('../../src/core/api.ts', import.meta.url), 'utf8');
    expect(client).toContain("units: {power: 'kW', energy: 'kWh', temperature: '°C'}");
    // the constant the Ask feature words its meters' unit with is the same energy unit
    expect(client).toContain("export const METER_UNIT = 'kWh'");
    expect(readFileSync(new URL('../../scripts/record-fixture.mjs', import.meta.url), 'utf8')).toContain(
      "STATISTIC_UNITS = {power: 'kW', energy: 'kWh', temperature: '°C'}",
    );
  });
});
