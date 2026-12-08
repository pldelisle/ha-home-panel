// The field descriptors (spec 42, Install 7): that every option of the config schema has one and none names an option the schema lacks, that every
// label and help is worded in both languages, the model a form is drawn from, and the pure edits of a draft.
import type {Struct} from 'superstruct';
import {describe, expect, test} from 'vitest';
import {
  branchesOf,
  checkConfig,
  DEFAULT_ENTITIES,
  ENTITY_ALIAS,
  FIGURE_HOWS,
  panelConfig,
  ROOM_ICONS,
  WALLPAPERS,
} from '../../src/core/config.ts';
import {
  FIELDS,
  formModel,
  GROUP_IDS,
  getAt,
  insertAt,
  moveAt,
  removeAt,
  SECTION_IDS,
  sectionChanged,
  sectionOf,
  setAt,
  takeSection,
  type Draft,
  type Field,
  type FieldModel,
  type Section,
} from '../../src/core/config-fields.ts';
import {en} from '../../src/core/i18n/en.ts';
import {fr} from '../../src/core/i18n/fr.ts';
import {createMessages} from '../../src/core/i18n/messages.ts';

// ---------- the walk of the schema ----------

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- superstruct's own "a struct of anything"
type AnyStruct = Struct<any, any>;

/** The shapes a struct may have: an `either` is its two branches, whatever wraps it. */
const shapesOf = (struct: AnyStruct): AnyStruct[] => branchesOf(struct)?.flatMap(shapesOf) ?? [struct];

/** The name each key of `entities` goes by in the example configuration: its snake_case alias, else the key itself. */
const entityNames = (): string[] =>
  Object.keys(DEFAULT_ENTITIES).map(key => Object.entries(ENTITY_ALIAS).find(([, k]) => k === key)?.[0] ?? key);

/**
 * Every leaf and list of the schema, by path: a list is its own path and its elements `[]`, a block is its keys; a scalar that stands in
 * for a block (a room's thermostat, the house picture's one address) is the block's shorthand and has no path of its own. The keys of `entities`
 * are not in the schema but in the lists beside it, so they come from there. `_panel_custom` is the one exemption.
 */
function schemaPaths(struct: AnyStruct = panelConfig, path = '', out = new Set<string>()): Set<string> {
  const shapes = shapesOf(struct);
  const list = shapes.find(s => s.type === 'array');
  const block = shapes.find(s => s.type === 'object' && s.schema);
  if (list) {
    out.add(path);
    schemaPaths(list.schema as AnyStruct, `${path}[]`, out);
  } else if (block) {
    for (const [key, child] of Object.entries(block.schema as Record<string, AnyStruct>))
      if (path !== '' || key !== '_panel_custom') schemaPaths(child, path ? `${path}.${key}` : key, out);
  } else if (path === 'entities') {
    for (const name of entityNames()) out.add(`entities.${name}`);
  } else {
    out.add(path);
    // a pair is two values, each a place of its own
    if (shapes.some(s => s.type === 'pair')) out.add(`${path}[]`);
  }
  return out;
}

/** Every place the descriptors cover: each descriptor, those inside a list, and the elements of a list of entities (a custom field's own element covers what is under it). */
function fieldPaths(fields: readonly Field[], out: string[] = []): string[] {
  for (const field of fields) {
    out.push(field.path);
    if (field.kind === 'entities') out.push(`${field.path}[]`);
    if (field.kind === 'list') fieldPaths(Array.isArray(field.of) ? field.of : [field.of as Field], out);
  }
  return out;
}

/** What the descriptors lack and what they have too many of, by path. */
function gaps(fields: readonly Field[]) {
  const schema = schemaPaths();
  const covered = new Set(fieldPaths(fields));
  const customs = fields.filter(f => f.kind === 'custom').map(f => f.path);
  const under = (p: string) => customs.some(c => p.startsWith(`${c}[`) || p.startsWith(`${c}.`));
  return {
    missing: [...schema].filter(p => !covered.has(p) && !under(p)).sort(),
    extra: [...covered].filter(p => !schema.has(p)).sort(),
  };
}

describe('completeness', () => {
  test('every option of the schema has a descriptor, and every descriptor an option', () => {
    expect(gaps(FIELDS)).toStrictEqual({missing: [], extra: []});
  });

  test('the walk names the path of an option with no descriptor and of a descriptor with no option', () => {
    const without = FIELDS.filter(f => f.path !== 'car.name' && f.path !== 'pins');
    expect(gaps(without).missing).toStrictEqual([
      'car.name',
      'pins',
      'pins[].entity',
      'pins[].icon',
      'pins[].name',
      'pins[].room',
    ]);
    // the rooms editor covers every key of a room
    expect(gaps(FIELDS.filter(f => f.path !== 'rooms')).missing).toStrictEqual([
      'rooms',
      'rooms[].climate',
      'rooms[].icon',
      'rooms[].image',
      'rooms[].key',
      'rooms[].name',
      'rooms[].power',
      'rooms[].target',
      'rooms[].temperature',
    ]);
    const lone: Field = {...FIELDS[0], path: 'peeple'};
    expect(gaps([...FIELDS, lone]).extra).toStrictEqual(['peeple']);
  });

  test('the walk finds the shapes the schema has: lists, blocks, a pair, a shorthand and the entities', () => {
    const paths = schemaPaths();
    for (const p of [
      'people',
      'people[]',
      'house_image.day',
      'light_links[].lights',
      'light_links[].lights[]',
      'light_links[].switch',
      'rooms[].climate',
      'ask.exclude[]',
      'idle_stack.reminders[].lead',
      'climate_station',
      'names',
      'adaptive_lighting_areas',
      'entities.grid_power',
      'entities.weather',
    ])
      expect(paths, p).toContain(p);
    // a shorthand, `_panel_custom` and a key spelled the other way have no path of their own
    for (const p of ['house_image', 'rooms[]', 'light_links[]', '_panel_custom', 'entities.grid', 'entities'])
      expect(paths, p).not.toContain(p);
  });

  test('no two descriptors are for the same path', () => {
    const paths = fieldPaths(FIELDS);
    expect(paths.filter((p, i) => paths.indexOf(p) !== i)).toStrictEqual([]);
  });

  test('a descriptor sits in a section, and in a group only in Sensors and devices', () => {
    for (const f of FIELDS) {
      expect(SECTION_IDS, f.path).toContain(f.section);
      expect(f.group !== undefined, f.path).toBe(f.section === 'entities');
      if (f.group) expect(GROUP_IDS).toContain(f.group);
    }
  });
});

describe('words', () => {
  const nested = (fields: readonly Field[]): Field[] =>
    fields.flatMap(f => [f, ...(f.kind === 'list' ? nested(Array.isArray(f.of) ? f.of : [f.of as Field]) : [])]);

  test('every label and help exists in English and in French, and says something', () => {
    const keys = nested(FIELDS).flatMap(f => [f.label, f.help]);
    for (const key of keys) {
      expect(en[key], key).toBeTruthy();
      expect(fr[key], key).toBeTruthy();
    }
    // the key is the option's place: houseSettings.<path>.label, a list's element `.item`
    for (const f of nested(FIELDS)) {
      const stem = f.path.replaceAll('[]', '.item');
      expect(f.label).toBe(`houseSettings.${stem}.label`);
      expect(f.help).toBe(`houseSettings.${stem}.help`);
    }
  });

  test('the sections, the subjects and the wallpaper words exist in both languages', () => {
    const keys = [
      ...SECTION_IDS.map(id => `houseSettings.section.${id}`),
      ...GROUP_IDS.map(id => `houseSettings.group.${id}`),
      ...WALLPAPERS.map(w => `houseSettings.wallpaper.option.${w}`),
    ];
    for (const key of keys) {
      expect(en, key).toHaveProperty([key]);
      expect(fr, key).toHaveProperty([key]);
    }
  });

  test('no help is left without its own words: the same sentence is not the label or another help', () => {
    const helps = nested(FIELDS).map(f => en[f.help]);
    expect(helps.filter((h, i) => helps.indexOf(h) !== i)).toStrictEqual([]);
  });
});

describe('the descriptors', () => {
  const find = (path: string): Field => {
    const at = (fields: readonly Field[]): Field | undefined => {
      for (const f of fields) {
        if (f.path === path) return f;
        if (f.kind === 'list') {
          const found = at(Array.isArray(f.of) ? f.of : [f.of as Field]);
          if (found) return found;
        }
      }
      return undefined;
    };
    return at(FIELDS) as Field;
  };

  test('a choice takes its options from the schema, not from a copy', () => {
    const wallpaper = find('wallpaper');
    const how = find('review.figures[].how');
    expect(wallpaper.kind === 'choice' && wallpaper.options).toBe(WALLPAPERS);
    expect(how.kind === 'choice' && how.options).toBe(FIGURE_HOWS);
    // and the schema accepts exactly these
    expect(checkConfig({wallpaper: 'none', rooms: [{climate: 'climate.a', icon: ROOM_ICONS[0]}]})).toStrictEqual([]);
    expect(checkConfig({wallpaper: 'blue'})).toHaveLength(1);
  });

  // [path, the domains, the device classes]
  test.each([
    ['entities.grid_power', ['sensor'], ['power']],
    ['entities.grid_power_live', ['sensor'], ['power']],
    ['entities.energy_total', ['sensor'], ['energy']],
    ['entities.water_heater_power', ['sensor'], ['power']],
    ['entities.water_heater_temperature', ['sensor'], ['temperature']],
    ['entities.ev_charger_power', ['sensor'], ['power']],
    ['entities.ev_charger_current', ['number'], undefined],
    ['entities.ev_charger_pause', ['switch'], undefined],
    ['entities.ev_charger_lock', ['lock'], undefined],
    ['entities.heat_pump', ['climate'], undefined],
    ['entities.weather', ['weather'], undefined],
    ['entities.sun', ['sun'], undefined],
    ['entities.hydro_quebec_peak', ['binary_sensor'], undefined],
    ['entities.away_mode', ['input_boolean'], undefined],
    ['entities.night_mode', ['input_boolean', 'switch', 'binary_sensor'], undefined],
    ['entities.hilo_rate', ['sensor'], undefined],
    ['review.figures[].statistic', ['sensor'], undefined],
    ['pins[].entity', ['sensor'], undefined],
    ['ask.entity', ['ai_task'], undefined],
    ['scenes', ['scene'], undefined],
    ['modes', ['input_boolean'], undefined],
  ])('%s is picked among %j, narrowed to %j', (path, domains, deviceClasses) => {
    const f = find(path);
    expect('domains' in f && f.domains).toStrictEqual(domains);
    expect('deviceClasses' in f ? f.deviceClasses : undefined).toStrictEqual(deviceClasses);
  });

  test('an entity key spelled two ways is found under the other too', () => {
    expect(find('entities.grid_power').also).toStrictEqual(['entities.grid']);
    expect(find('entities.weather').also).toBeUndefined();
  });

  test('each section is there, in order, with the optional blocks last', () => {
    const sections = [...new Set(FIELDS.map(f => f.section))];
    expect(sections).toStrictEqual([...SECTION_IDS]);
    expect(SECTION_IDS.slice(-4)).toStrictEqual(['ask', 'climate_station', 'review', 'upkeep']);
    // the pinned sensors are devices' (spec 31), so they sit in the Devices section beside Hide, Show and the battery threshold, and so do the
    // door view's pairings of a door sensor and a camera (spec 32)
    expect(FIELDS.filter(f => f.section === 'devices').map(f => f.path)).toStrictEqual([
      'devices.hide',
      'devices.show',
      'devices.battery_low',
      'pins',
      'door_cameras',
      'network.watch',
    ]);
    // the Network tab's watched devices (spec 27) are a list of entities, trackers and binary sensors, and sit among the devices too
    expect(find('network.watch')).toMatchObject({kind: 'entities', domains: ['device_tracker', 'binary_sensor']});
    expect(find('door_cameras')).toMatchObject({
      kind: 'list',
      of: [
        {path: 'door_cameras[].door', kind: 'entity', domains: ['binary_sensor']},
        {path: 'door_cameras[].camera', kind: 'entity', domains: ['camera']},
        {path: 'door_cameras[].seconds', kind: 'number', unit: 's', min: 10, max: 120},
      ],
    });
  });

  test('the number fields say their unit and limits, a pair of lights is exactly two, and a time is a time', () => {
    expect(find('devices.battery_low')).toMatchObject({kind: 'number', unit: '%', min: 1, max: 99});
    expect(find('car.battery_kwh')).toMatchObject({kind: 'number', unit: 'kWh'});
    // Home Assistant's own health (spec 49): a switch, the days a backup may go without a success, and the integrations whose updates count
    expect(find('upkeep.enabled')).toMatchObject({kind: 'yesno', section: 'upkeep'});
    expect(find('upkeep.backup_overdue_days')).toMatchObject({kind: 'number', min: 1, max: 60, step: 1});
    expect(find('upkeep.update_platforms')).toMatchObject({kind: 'list', section: 'upkeep'});
    expect(find('upkeep.update_platforms[]').kind).toBe('text');
    // a row per reminder with its time, title, text and lead: the shell's reminders editor (Install 13)
    expect(find('idle_stack.reminders')).toMatchObject({kind: 'custom', element: 'hp-reminders-editor'});
    expect(find('car.color').kind).toBe('color');
    expect(find('ask.cheat_sheet').kind).toBe('url');
    expect(find('idle_stack.enabled').kind).toBe('yesno');
    expect(find('names')).toMatchObject({kind: 'custom', element: 'hp-names-editor'});
    // a room is its thermostat alone or a block, put in order by dragging: the shell's rooms editor (Install 11)
    expect(find('rooms')).toMatchObject({kind: 'custom', element: 'hp-rooms-editor'});
    // first names matched to the person entities: the shell's list of people, with a check box each
    expect(find('people')).toMatchObject({kind: 'custom', element: 'hp-people-field'});
    // an identifier, false for none, or nothing for the nearest: no one kind holds the three
    expect(find('climate_station')).toMatchObject({kind: 'custom', element: 'hp-climate-station-field'});
    // Lights and Devices (Install 12): an area to its switch, a check list of the areas with lights, the light links shown read-only, and lists of ids or globs
    expect(find('adaptive_lighting_areas')).toMatchObject({kind: 'custom', element: 'hp-adaptive-lighting-field'});
    expect(find('split_light_areas')).toMatchObject({kind: 'custom', element: 'hp-split-areas-field'});
    expect(find('light_links')).toMatchObject({kind: 'custom', element: 'hp-light-links-field'});
    expect(find('devices.hide')).toMatchObject({kind: 'custom', element: 'hp-device-list-field'});
    expect(find('devices.show')).toMatchObject({kind: 'custom', element: 'hp-device-list-field'});
  });
});

// ---------- the model ----------

/** The example configuration's every option, with made-up names. */
const FULL: Draft = {
  people: ['Alex', 'Sam'],
  house_image: {day: '/local/home-panel/house-day.webp', night: '/local/home-panel/house-night.webp'},
  wallpaper: 'none',
  car: {name: 'My car', color: '#2F5FAF', battery_kwh: 91},
  entities: {
    weather: 'weather.springfield_forecast',
    grid_power: 'sensor.house_power',
    energy_total: 'sensor.house_energy',
    ev_charger_pause: 'switch.charger_pause_resume',
    ev_charger_lock: 'lock.charger_lock',
    heat_pump: 'climate.heat_pump',
    away_mode: 'input_boolean.away',
  },
  rooms: [
    {climate: 'climate.living_room', name: 'Living room', icon: 'sofa', image: '/local/home-panel/living-room.webp'},
    {climate: 'climate.office', icon: 'desk', temperature: 'sensor.office_temperature'},
    'climate.bedroom',
  ],
  scenes: ['scene.dinner', 'scene.movie_night'],
  modes: ['input_boolean.kids_bedtime'],
  adaptive_lighting_areas: {hallway: 'switch.adaptive_lighting_upstairs'},
  split_light_areas: ['kitchen'],
  light_links: [
    {lights: ['light.kitchen_island', 'light.kitchen_sink'], switch: 'input_boolean.kitchen_lights_linked'},
    ['office', 'hallway'],
  ],
  climate_station: '7000100',
  pins: [{entity: 'sensor.office_co2', room: 'office', name: 'Office air'}, {entity: 'sensor.house_power'}],
  names: {'Lampe du salon': {en: 'Living room lamp'}},
  devices: {hide: ['switch.*_led', 'fan.attic'], show: ['input_boolean.guest_mode'], battery_low: 20},
  ask: {
    entity: 'ai_task.local_model',
    exclude: ['sensor.guest_room_temperature'],
    cheat_sheet: 'https://example.com/ask',
  },
  idle_stack: {
    enabled: true,
    sunrise_lights_off: true,
    reminders: [{at: '20:00', title: 'Bedtime', text: "The kids' lamp goes to night mode", lead: 30}],
  },
};

/** A field of the lists below: its words are any that exist, since the model's tests of them read values and places, not words. */
const listed = (path: string, section: Field['section'], spec: Record<string, unknown>): Field =>
  ({path, section, label: 'houseSettings.light_links.label', help: 'houseSettings.light_links.help', ...spec}) as Field;

/** Lists the model must read that the table no longer has: a list of values, and a list inside a list's element (the light links, which the editor shows read-only since Install 12). */
const LISTS: Field[] = [
  listed('devices.hide', 'devices', {kind: 'list', of: listed('devices.hide[]', 'devices', {kind: 'text'})}),
  listed('split_light_areas', 'lights', {kind: 'list', of: listed('split_light_areas[]', 'lights', {kind: 'text'})}),
  listed('light_links', 'lights', {
    kind: 'list',
    of: [
      listed('light_links[].lights', 'lights', {
        kind: 'list',
        min: 2,
        max: 2,
        of: listed('light_links[].lights[]', 'lights', {kind: 'text'}),
      }),
      listed('light_links[].switch', 'lights', {kind: 'entity', domains: ['input_boolean']}),
    ],
  }),
];

const english = createMessages({language: 'en', tag: 'en-CA'});
const french = createMessages({language: 'fr', tag: 'fr-CA'});
const t = english.t;

const fieldsOf = (sections: Section[]): FieldModel[] => sections.flatMap(s => s.groups.flatMap(g => g.fields));
const byPath = (sections: Section[], path: string): FieldModel => {
  const walk = (fields: FieldModel[]): FieldModel | undefined => {
    for (const f of fields) {
      if (f.path === path) return f;
      const inner = walk((f.items ?? []).flatMap(i => i.fields));
      if (inner) return inner;
    }
    return undefined;
  };
  return walk(fieldsOf(sections)) as FieldModel;
};

describe('formModel', () => {
  test('the full house config is valid, so the model has no problem to show', () => {
    expect(checkConfig(FULL)).toStrictEqual([]);
    const all = formModel(FIELDS, FULL, [], t);
    const problems = (fields: FieldModel[]): number =>
      fields.reduce((n, f) => n + f.problems.length + problems((f.items ?? []).flatMap(i => i.fields)), 0);
    expect(problems(fieldsOf(all))).toBe(0);
  });

  test('the sections are in order, each with its words, and the entities are under their subjects', () => {
    const sections = formModel(FIELDS, FULL, [], t);
    expect(sections.map(s => s.id)).toStrictEqual([...SECTION_IDS]);
    expect(sections.map(s => s.title)).toStrictEqual([
      'People',
      'The house',
      'Rooms',
      'Sensors and devices',
      'Scenes and modes',
      'Lights',
      'Devices',
      'The smart stack',
      'Names',
      'Ask',
      'Climate station',
      'Review',
      'Home Assistant',
    ]);
    const entities = sections.find(s => s.id === 'entities')!;
    expect(entities.groups.map(g => g.id)).toStrictEqual([...GROUP_IDS]);
    expect(entities.groups.map(g => g.title)).toStrictEqual([
      'Weather',
      'Sun',
      'Energy',
      'Water heater',
      'Car charger',
      'Heat pump',
      'Hilo',
      'Hydro-Québec',
      'The house',
      'Monitoring',
    ]);
    // the sections with no subject hold one group with no title
    expect(sections[0].groups).toMatchObject([{id: null, title: null}]);
    // and a model of some of the fields has only their sections
    expect(
      formModel(
        FIELDS.filter(f => f.section === 'names'),
        {},
        [],
        t,
      ).map(s => s.id),
    ).toStrictEqual(['names']);
  });

  test('a field has the value of the draft, its label and its help in words', () => {
    const sections = formModel(FIELDS, FULL, [], t);
    expect(byPath(sections, 'car.battery_kwh')).toMatchObject({
      path: 'car.battery_kwh',
      value: 91,
      label: 'Battery size',
      help: expect.stringContaining('usable battery size') as unknown,
      problems: [],
    });
    expect(byPath(sections, 'entities.grid_power').value).toBe('sensor.house_power');
    expect(byPath(sections, 'house_image.night').value).toBe('/local/home-panel/house-night.webp');
    // what the draft does not say is undefined, and the default applies
    expect(byPath(sections, 'entities.sun').value).toBeUndefined();
    expect(byPath(sections, 'car.name').value).toBe('My car');
  });

  test('the words are the language of `t`, and a help says its default', () => {
    const sections = formModel(FIELDS, FULL, [], french.t);
    expect(byPath(sections, 'car.battery_kwh').label).toBe('Taille de la batterie');
    expect(sections[0].title).toBe('Personnes');
    expect(byPath(formModel(FIELDS, {}, [], t), 'devices.battery_low').help).toContain('The default is 20');
  });

  test('a choice has its options in words where the value is not one, and as they are where it is', () => {
    const sections = formModel(FIELDS, FULL, [], t);
    expect(byPath(sections, 'wallpaper').options).toStrictEqual([
      {value: 'house', label: 'House'},
      {value: 'none', label: 'None'},
    ]);
    // a choice with no words says its options as they are
    const bare = {...FIELDS.find(f => f.path === 'wallpaper'), words: undefined} as Field;
    expect(byPath(formModel([bare], FULL, [], t), 'wallpaper').options).toStrictEqual(
      WALLPAPERS.map(value => ({value, label: value})),
    );
    expect(byPath(sections, 'car.name').options).toBeUndefined();
  });

  test("a list has an element for each of the draft and a block's keys are under the element's own place", () => {
    const sections = formModel(FIELDS, FULL, [], t);
    const pins = byPath(sections, 'pins');
    expect(pins.items?.map(i => i.path)).toStrictEqual(['pins[0]', 'pins[1]']);
    expect(pins.items?.[0].fields.map(f => f.path)).toStrictEqual([
      'pins[0].entity',
      'pins[0].room',
      'pins[0].name',
      'pins[0].icon',
    ]);
    expect(byPath(sections, 'pins[0].room').value).toBe('office');
    expect(byPath(sections, 'pins[1].name').value).toBeUndefined();
    expect(byPath(sections, 'pins[0].entity').label).toBe('Sensor');
    // a custom field holds the value as it is, for its own element
    expect(byPath(sections, 'people').value).toStrictEqual(['Alex', 'Sam']);
    expect(byPath(sections, 'people').items).toBeUndefined();
    expect(byPath(sections, 'rooms').value).toStrictEqual(FULL.rooms);
    expect(byPath(sections, 'rooms').items).toBeUndefined();
    expect(byPath(sections, 'devices.hide').value).toStrictEqual(['switch.*_led', 'fan.attic']);
    expect(byPath(sections, 'devices.hide').items).toBeUndefined();
    expect(byPath(sections, 'idle_stack.reminders').value).toStrictEqual(getAt(FULL, 'idle_stack.reminders'));
    expect(byPath(sections, 'idle_stack.reminders').items).toBeUndefined();
    // a list of entities is one field holding the list
    expect(byPath(sections, 'scenes')).toMatchObject({value: ['scene.dinner', 'scene.movie_night']});
    expect(byPath(sections, 'scenes').items).toBeUndefined();
    // a list with nothing in the draft has no element
    expect(byPath(formModel(FIELDS, {}, [], t), 'pins').items).toStrictEqual([]);
  });

  test("a list of values has one field for each, and a list inside a list's element is read by its place", () => {
    // the table draws these options with the shell's own elements since Install 12, so the generic lists they once were are written here
    const sections = formModel(LISTS, FULL, [], t);
    const hide = byPath(sections, 'devices.hide');
    expect(hide.value).toStrictEqual(['switch.*_led', 'fan.attic']);
    expect(hide.items?.map(i => i.fields[0].value)).toStrictEqual(['switch.*_led', 'fan.attic']);
    expect(hide.items?.map(i => i.fields[0].path)).toStrictEqual(['devices.hide[0]', 'devices.hide[1]']);
    // a list inside a list's element
    const links = byPath(sections, 'light_links');
    expect(links.items).toHaveLength(2);
    expect(byPath(sections, 'light_links[0].lights').items?.map(i => i.fields[0].value)).toStrictEqual([
      'light.kitchen_island',
      'light.kitchen_sink',
    ]);
    expect(byPath(sections, 'light_links[0].switch').value).toBe('input_boolean.kitchen_lights_linked');
    // a link written as its pair alone is read as the block it stands for
    expect(byPath(sections, 'light_links[1].lights').items?.map(i => i.fields[0].value)).toStrictEqual([
      'office',
      'hallway',
    ]);
    expect(byPath(sections, 'light_links[1].switch').value).toBeUndefined();
  });

  test('a lone value stands for a list of one, as the config reads it', () => {
    const sections = formModel(FIELDS, {pins: {entity: 'sensor.office_co2'}}, [], t);
    expect(
      byPath(formModel(LISTS, {split_light_areas: 'kitchen'}, [], t), 'split_light_areas').items?.map(
        i => i.fields[0].value,
      ),
    ).toStrictEqual(['kitchen']);
    expect(byPath(sections, 'pins[0].entity').value).toBe('sensor.office_co2');
  });

  test('an entity key spelled the camelCase way is read at its field', () => {
    const sections = formModel(FIELDS, {entities: {grid: 'sensor.meter'}}, [], t);
    expect(byPath(sections, 'entities.grid_power').value).toBe('sensor.meter');
    // and a key cleared with null is a value: it says "no default"
    expect(byPath(formModel(FIELDS, {entities: {sun: null}}, [], t), 'entities.sun').value).toBeNull();
  });

  describe('the problems', () => {
    const broken: Draft = {
      wallpaper: 'blue',
      car: {battery_kwh: 'big', colour: '#fff'},
      entities: {grid_powr: 'sensor.a', sun_setting: 5},
      rooms: [{climate: 'climate.office', icon: 'sofaa'}, {name: 'No thermostat'}],
      pins: [{entity: 'sensor.a', icon: 3}, {name: 'No sensor'}],
      idle_stack: {reminders: [{at: '8pm'}]},
      people: [3],
    };
    const problems = checkConfig(broken);
    const sections = formModel(FIELDS, broken, problems, t);

    test('the draft has what the test needs to show', () => {
      expect(problems.map(p => p.path).sort()).toStrictEqual([
        'car.battery_kwh',
        'car.colour',
        'entities.grid_powr',
        'entities.sun_setting',
        'idle_stack.reminders[0].at',
        'people[0]',
        'pins[0].icon',
        'pins[1]',
        'rooms[0].icon',
        'rooms[1]',
        'wallpaper',
      ]);
    });

    test('a field shows the problems at its path, worded as the config card words them', () => {
      expect(byPath(sections, 'wallpaper').problems).toStrictEqual([
        {
          path: 'wallpaper',
          text: english.t('config.notOneOf', {path: 'wallpaper', got: 'blue', options: 'house, none'}),
        },
      ]);
      expect(byPath(sections, 'wallpaper').problems[0].text).toBe('wallpaper: blue is not one of house, none.');
      expect(byPath(sections, 'car.battery_kwh').problems[0].text).toBe(
        'car.battery_kwh: expected a number, got text.',
      );
      expect(byPath(sections, 'entities.sun_setting').problems).toHaveLength(1);
      // the reminders editor shows a reminder's own problem in its row
      expect(byPath(sections, 'idle_stack.reminders').problems).toStrictEqual([
        {path: 'idle_stack.reminders[0].at', text: 'idle_stack.reminders[0].at: 8pm is not a time like 20:00.'},
      ]);
      expect(byPath(sections, 'pins[0].icon').problems).toHaveLength(1);
      // the words are the language's
      const inFrench = formModel(FIELDS, broken, problems, french.t);
      expect(byPath(inFrench, 'wallpaper').problems[0].text).toBe(
        french.t('config.notOneOf', {path: 'wallpaper', got: 'blue', options: 'house, none'}),
      );
    });

    test("a list shows the problems under it, and an element's field only its own", () => {
      const pins = byPath(sections, 'pins');
      expect(pins.problems.map(p => p.path)).toStrictEqual(['pins[0].icon', 'pins[1]']);
      expect(pins.items?.[0].fields.flatMap(f => f.problems.map(p => p.path))).toStrictEqual(['pins[0].icon']);
      expect(pins.items?.[1].fields.flatMap(f => f.problems)).toStrictEqual([]);
      expect(byPath(sections, 'idle_stack.reminders').problems).toHaveLength(1);
      // a custom field has the problems under it, for its own element to show
      expect(byPath(sections, 'people').problems.map(p => p.path)).toStrictEqual(['people[0]']);
      expect(byPath(sections, 'rooms').problems.map(p => p.path)).toStrictEqual(['rooms[0].icon', 'rooms[1]']);
    });

    test('a field with nothing wrong shows none, and a key the schema does not have is at no field', () => {
      expect(byPath(sections, 'entities.grid_power').problems).toStrictEqual([]);
      expect(byPath(sections, 'car.name').problems).toStrictEqual([]);
      const shown = (fields: FieldModel[]): string[] =>
        fields.flatMap(f => [...f.problems.map(p => p.path), ...shown((f.items ?? []).flatMap(i => i.fields))]);
      expect(shown(fieldsOf(sections))).not.toContain('car.colour');
      expect(shown(fieldsOf(sections))).not.toContain('entities.grid_powr');
    });

    test('a problem at an entity key spelled the other way shows at the field', () => {
      const draft: Draft = {entities: {grid: 7}};
      const model = formModel(FIELDS, draft, checkConfig(draft), t);
      expect(byPath(model, 'entities.grid_power').problems).toHaveLength(1);
    });

    test('a path that only begins like the field is not under it', () => {
      const model = formModel(
        FIELDS,
        {},
        [{path: 'car.name_of', key: 'config.unknownKey', values: {path: 'car.name_of'}}],
        t,
      );
      expect(byPath(model, 'car.name').problems).toStrictEqual([]);
    });
  });
});

// ---------- the edits ----------

describe('setAt', () => {
  test('sets a value at a path, making the blocks on the way', () => {
    expect(setAt({}, 'car.name', 'Wagon')).toStrictEqual({car: {name: 'Wagon'}});
    expect(setAt({car: {name: 'Wagon'}}, 'car.color', '#fff')).toStrictEqual({car: {name: 'Wagon', color: '#fff'}});
    expect(setAt({}, 'wallpaper', 'none')).toStrictEqual({wallpaper: 'none'});
    expect(setAt({}, 'entities.sun', null)).toStrictEqual({entities: {sun: null}});
    expect(setAt({}, 'idle_stack.enabled', false)).toStrictEqual({idle_stack: {enabled: false}});
    expect(setAt({}, 'car.battery_kwh', 0)).toStrictEqual({car: {battery_kwh: 0}});
  });

  test('an empty value takes the key away, and a block left empty goes with it', () => {
    expect(setAt({car: {name: 'Wagon', color: '#fff'}}, 'car.name', '')).toStrictEqual({car: {color: '#fff'}});
    expect(setAt({car: {name: 'Wagon'}}, 'car.name', undefined)).toStrictEqual({});
    expect(setAt({people: ['Alex']}, 'people', [])).toStrictEqual({});
    expect(setAt({car: {name: 'Wagon'}}, 'car', {})).toStrictEqual({});
    expect(setAt({wallpaper: 'none'}, 'wallpaper', '')).toStrictEqual({});
    expect(setAt({}, 'car.name', '')).toStrictEqual({});
    // a key that was never there stays away
    expect(setAt({wallpaper: 'none'}, 'car.name', '')).toStrictEqual({wallpaper: 'none'});
  });

  test('sets an element of a list, a key of an element and the next element', () => {
    expect(setAt({people: ['Alex', 'Sam']}, 'people[1]', 'Robin')).toStrictEqual({people: ['Alex', 'Robin']});
    expect(setAt({rooms: [{climate: 'climate.a'}]}, 'rooms[0].icon', 'sofa')).toStrictEqual({
      rooms: [{climate: 'climate.a', icon: 'sofa'}],
    });
    expect(setAt({people: ['Alex']}, 'people[1]', 'Sam')).toStrictEqual({people: ['Alex', 'Sam']});
    // past the end is the end
    expect(setAt({people: ['Alex']}, 'people[9]', 'Sam')).toStrictEqual({people: ['Alex', 'Sam']});
    expect(setAt({}, 'rooms[0].climate', 'climate.a')).toStrictEqual({rooms: [{climate: 'climate.a'}]});
  });

  test('an element emptied is taken out; a block that lost its last key stays, so the others keep their places', () => {
    expect(setAt({people: ['Alex', 'Sam']}, 'people[0]', '')).toStrictEqual({people: ['Sam']});
    expect(setAt({people: ['Alex']}, 'people[0]', '')).toStrictEqual({});
    expect(setAt({rooms: [{icon: 'sofa'}, {climate: 'climate.b'}]}, 'rooms[0].icon', '')).toStrictEqual({
      rooms: [{}, {climate: 'climate.b'}],
    });
    expect(setAt({people: ['Alex']}, 'people[3]', '')).toStrictEqual({people: ['Alex']});
  });

  test('a lone value where the path says a list becomes a list of one', () => {
    expect(setAt({people: 'Alex'}, 'people[1]', 'Sam')).toStrictEqual({people: ['Alex', 'Sam']});
    expect(setAt({rooms: {climate: 'climate.a'}}, 'rooms[0].icon', 'sofa')).toStrictEqual({
      rooms: [{climate: 'climate.a', icon: 'sofa'}],
    });
  });

  test('a shorthand edited by a key becomes the block it stands for', () => {
    expect(setAt({rooms: ['climate.a']}, 'rooms[0].icon', 'sofa')).toStrictEqual({
      rooms: [{climate: 'climate.a', icon: 'sofa'}],
    });
    expect(setAt({rooms: 'climate.a'}, 'rooms[0].name', 'Den')).toStrictEqual({
      rooms: [{climate: 'climate.a', name: 'Den'}],
    });
    expect(setAt({light_links: [['office', 'hallway']]}, 'light_links[0].switch', 'input_boolean.x')).toStrictEqual({
      light_links: [{lights: ['office', 'hallway'], switch: 'input_boolean.x'}],
    });
    expect(setAt({house_image: '/local/a.webp'}, 'house_image.night', '/local/b.webp')).toStrictEqual({
      house_image: {day: '/local/a.webp', night: '/local/b.webp'},
    });
    expect(getAt({house_image: '/local/a.webp'}, 'house_image.night')).toBe('/local/a.webp');
    const edited = setAt(FULL, 'rooms[2].icon', 'bed');
    expect(getAt(edited, 'rooms[2]')).toStrictEqual({climate: 'climate.bedroom', icon: 'bed'});
    expect(checkConfig(edited)).toStrictEqual([]);
    expect(FULL.rooms).toContain('climate.bedroom');
  });

  test('a path that would go into a text or a list by a key, or a name no key should be, is not written', () => {
    const draft: Draft = {rooms: ['climate.a'], people: ['Alex'], scenes: 'scene.a', car: {name: 'Wagon'}};
    expect(setAt(draft, 'car.name.first', 'x')).toBe(draft);
    expect(setAt(draft, 'people.first', 'x')).toBe(draft);
    expect(setAt(draft, 'scenes.first', 'x')).toBe(draft);
    expect(setAt(draft, '__proto__.polluted', 'x')).toBe(draft);
    expect(setAt(draft, 'car.constructor', 'x')).toBe(draft);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  test('a null where a block goes is replaced by one', () => {
    expect(setAt({car: null}, 'car.name', 'Wagon')).toStrictEqual({car: {name: 'Wagon'}});
  });

  test('never mutates the draft, and shares what it did not touch', () => {
    const draft: Draft = structuredClone(FULL);
    const before = structuredClone(draft);
    const next = setAt(draft, 'rooms[1].icon', 'sofa');
    expect(draft).toStrictEqual(before);
    expect(next).not.toBe(draft);
    expect(next.pins).toBe(draft.pins);
    expect((next.rooms as unknown[])[0]).toBe((draft.rooms as unknown[])[0]);
    expect((next.rooms as Draft[])[1]).toStrictEqual({
      climate: 'climate.office',
      icon: 'sofa',
      temperature: 'sensor.office_temperature',
    });
  });

  test('an edit of the full config is read back by getAt and the model', () => {
    const next = setAt(setAt(FULL, 'rooms[1].name', 'Study'), 'entities.grid_power', '');
    expect(getAt(next, 'rooms[1].name')).toBe('Study');
    expect(getAt(next, 'entities.grid_power')).toBeUndefined();
    expect(checkConfig(next)).toStrictEqual([]);
    expect(byPath(formModel(FIELDS, next, [], t), 'rooms').value).toStrictEqual(next.rooms);
  });
});

describe('getAt', () => {
  test('reads a key, an element, nothing, and never a key the object only inherits', () => {
    expect(getAt(FULL, 'car.name')).toBe('My car');
    expect(getAt(FULL, 'rooms[0].icon')).toBe('sofa');
    expect(getAt(FULL, 'rooms[7].icon')).toBeUndefined();
    expect(getAt(FULL, 'car.nothing.deeper')).toBeUndefined();
    expect(getAt(FULL, 'people[0].name')).toBeUndefined();
    expect(getAt(FULL, 'constructor')).toBeUndefined();
    expect(getAt({scenes: 'scene.a'}, 'scenes[0]')).toBe('scene.a');
    expect(getAt({scenes: 'scene.a'}, 'scenes[1]')).toBeUndefined();
    expect(getAt({scenes: null}, 'scenes[0]')).toBeUndefined();
  });
});

describe('insertAt, removeAt and moveAt', () => {
  const draft: Draft = {people: ['Alex', 'Sam', 'Robin']};

  test('insertAt puts an element at an index, at the end past it and at the front below it', () => {
    expect(insertAt(draft, 'people', 1, 'Kit')).toStrictEqual({people: ['Alex', 'Kit', 'Sam', 'Robin']});
    expect(insertAt(draft, 'people', 99, 'Kit')).toStrictEqual({people: ['Alex', 'Sam', 'Robin', 'Kit']});
    expect(insertAt(draft, 'people', -4, 'Kit')).toStrictEqual({people: ['Kit', 'Alex', 'Sam', 'Robin']});
  });

  test('insertAt starts a list that is not there, and makes a list of a lone value', () => {
    expect(insertAt({}, 'rooms', 0, {})).toStrictEqual({rooms: [{}]});
    expect(insertAt({}, 'idle_stack.reminders', 0, {at: '20:00'})).toStrictEqual({
      idle_stack: {reminders: [{at: '20:00'}]},
    });
    expect(insertAt({people: 'Alex'}, 'people', 1, 'Sam')).toStrictEqual({people: ['Alex', 'Sam']});
    expect(insertAt({people: null}, 'people', 0, 'Sam')).toStrictEqual({people: ['Sam']});
  });

  test('removeAt takes an element out, and the key with the last one', () => {
    expect(removeAt(draft, 'people', 1)).toStrictEqual({people: ['Alex', 'Robin']});
    expect(removeAt({people: ['Alex']}, 'people', 0)).toStrictEqual({});
    expect(removeAt({car: {name: 'Wagon'}, people: ['Alex']}, 'people', 0)).toStrictEqual({car: {name: 'Wagon'}});
    expect(removeAt(FULL, 'rooms', 2).rooms).toHaveLength(2);
  });

  test('removeAt and moveAt leave a place outside the list as it was', () => {
    for (const index of [-1, 3, 1.5, Number.NaN]) {
      expect(removeAt(draft, 'people', index)).toBe(draft);
      expect(moveAt(draft, 'people', index, 0)).toBe(draft);
    }
    expect(removeAt({}, 'people', 0)).toEqual({});
    expect(moveAt({}, 'people', 0, 1)).toEqual({});
  });

  test('moveAt moves an element to a place, kept within the list', () => {
    expect(moveAt(draft, 'people', 0, 2)).toStrictEqual({people: ['Sam', 'Robin', 'Alex']});
    expect(moveAt(draft, 'people', 2, 0)).toStrictEqual({people: ['Robin', 'Alex', 'Sam']});
    expect(moveAt(draft, 'people', 0, 99)).toStrictEqual({people: ['Sam', 'Robin', 'Alex']});
    expect(moveAt(draft, 'people', 2, -5)).toStrictEqual({people: ['Robin', 'Alex', 'Sam']});
    expect(moveAt(draft, 'people', 1, 1)).toStrictEqual(draft);
  });

  test('they work on a list of blocks inside a block, and none mutates', () => {
    const before = structuredClone(FULL);
    const moved = moveAt(FULL, 'idle_stack.reminders', 0, 0);
    expect(moved).toStrictEqual(FULL);
    const two = insertAt(FULL, 'idle_stack.reminders', 1, {at: '7:30'});
    expect(getAt(two, 'idle_stack.reminders[1].at')).toBe('7:30');
    const swapped = moveAt(two, 'idle_stack.reminders', 1, 0);
    expect(getAt(swapped, 'idle_stack.reminders[0].at')).toBe('7:30');
    expect(getAt(swapped, 'idle_stack.reminders[1].title')).toBe('Bedtime');
    expect(getAt(removeAt(swapped, 'idle_stack.reminders', 0), 'idle_stack.reminders[0].title')).toBe('Bedtime');
    expect(FULL).toStrictEqual(before);
    expect(checkConfig(swapped)).toStrictEqual([]);
  });

  test("a list inside a list's element is edited by its place", () => {
    const next = insertAt(FULL, 'light_links[0].lights', 2, 'light.third');
    expect(getAt(next, 'light_links[0].lights[2]')).toBe('light.third');
    expect(getAt(FULL, 'light_links[0].lights[2]')).toBeUndefined();
  });
});

// ---------- a section's draft (Install 9) ----------

describe("a section's draft", () => {
  const saved: Draft = {people: ['Alex', 'Sam'], car: {name: 'Wagon'}, entities: {grid: 'sensor.meter'}, peoples: 'x'};

  test('a section has changed when what it holds differs, read through a shorthand and a second spelling', () => {
    expect(sectionChanged(saved, {...saved, people: ['Alex']}, 'people')).toBe(true);
    expect(sectionChanged(saved, {...saved, people: ['Alex']}, 'house')).toBe(false);
    expect(sectionChanged(saved, {...saved, peoples: 'y'}, 'people')).toBe(false);
    // the same picture written as its shorthand and as the block it stands for
    expect(sectionChanged({house_image: '/a.webp'}, {house_image: {day: '/a.webp', night: '/a.webp'}}, 'house')).toBe(
      false,
    );
    // the same sensor under its camelCase key and its snake_case one is a change of spelling, which the section shows
    expect(sectionChanged(saved, {...saved, entities: {grid_power: 'sensor.meter'}}, 'entities')).toBe(true);
  });

  test("takeSection takes the section's options from one draft and leaves the rest as the other has it", () => {
    const draft: Draft = {...saved, people: ['Sam'], car: {name: 'Van'}};
    expect(takeSection(saved, draft, 'people')).toStrictEqual({...saved, people: ['Sam']});
    // Cancel: the saved options back into the draft, the other section's change kept
    expect(takeSection(draft, saved, 'people')).toStrictEqual({...draft, people: ['Alex', 'Sam']});
    // an option taken away in the draft goes from the result, and a key no section has stays
    expect(takeSection(saved, {car: {name: 'Wagon'}}, 'people')).toStrictEqual({
      car: {name: 'Wagon'},
      entities: {grid: 'sensor.meter'},
      peoples: 'x',
    });
    // a second spelling moves with its option
    expect(takeSection(saved, {entities: {grid_power: 'sensor.other'}}, 'entities')).toStrictEqual({
      ...saved,
      entities: {grid_power: 'sensor.other'},
    });
  });

  test('takeSection gives back the same draft when the section holds the same, and mutates neither', () => {
    const before = structuredClone(saved);
    expect(takeSection(saved, {...saved}, 'people')).toBe(saved);
    takeSection(saved, {people: []}, 'people');
    expect(saved).toStrictEqual(before);
  });
});

test('a light link that is neither a pair nor a block stands for no block', () => {
  expect(getAt({light_links: ['office']}, 'light_links[0].switch')).toBeUndefined();
  expect(getAt({rooms: [5]}, 'rooms[0].climate')).toBeUndefined();
});

describe('sectionOf', () => {
  test('the section of the descriptor whose place covers the problem, an element of a list or a key under a custom field included', () => {
    expect(sectionOf('people[1]')).toBe('people');
    expect(sectionOf('car.battery_kwh')).toBe('house');
    expect(sectionOf('rooms[1].icon')).toBe('rooms');
    expect(sectionOf('pins[0].entity')).toBe('devices');
    expect(sectionOf('idle_stack.reminders[0].at')).toBe('stack');
    expect(sectionOf('names.light.kitchen_island.fr')).toBe('names');
    expect(sectionOf('climate_station')).toBe('climate_station');
    expect(sectionOf('review.figures[2].how')).toBe('review');
    expect(sectionOf('ask.exclude[1]')).toBe('ask');
  });

  test('a key spelled the other way is at its field, and a key a block lacks is in the section of the block', () => {
    expect(sectionOf('entities.grid')).toBe('entities');
    expect(sectionOf('entities.grid_powr')).toBe('entities');
    expect(sectionOf('car.colour')).toBe('house');
    expect(sectionOf('idle_stack.reminders[0].att')).toBe('stack');
  });

  test('a key the config has no block for is in no section', () => {
    expect(sectionOf('peoples')).toBeNull();
    expect(sectionOf('')).toBeNull();
    expect(sectionOf('nothing.here[0]')).toBeNull();
  });
});
