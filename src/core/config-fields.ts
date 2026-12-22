// The field descriptors: one table that says how each option of the config is edited on screen, the pure function that turns the table,
// a draft and its problems into what a form draws, and the pure edits of a draft (spec 42, Install 7).
// Pattern: a descriptor table beside the schema, the way Home Assistant's frontend describes a card's editor with a form schema
// (`ha-form`'s `HaFormSchema`), and a view model computed by a pure function, the humble-object split of Meszaros' xUnit Test Patterns; the edits are
// persistent updates (copy, never mutate), as Redux's reducers write them. A test walks the schema and fails for an option with no descriptor
// (spec 42 records the cost: a descriptor per option).
// Must not: touch the DOM or a global, read the clock, mutate the draft it is given, check a value (`checkConfig` does, and its problems come in), or hold a word
// of English or French (a label and a help are message keys, worded by the `t` the caller passes).
import {
  isRecord,
  BRING_BACKS,
  FIGURE_HOWS,
  WALLPAPERS,
  ENTITY_ALIAS,
  HEAT_PUMP_KEYS,
  type ConfigProblem,
} from './config.ts';
import type {MessageKey} from './i18n/en.ts';
import type {Translate} from './i18n/messages.ts';

// ---------- the descriptors ----------

/** The sections of House settings, in the order they are listed: the fixed ones, then one for each optional block of the schema. */
export const SECTION_IDS = [
  'people',
  'house',
  'rooms',
  'entities',
  'scenes',
  'lights',
  'devices',
  'stack',
  'names',
  'ask',
  'climate_station',
  'review',
  'upkeep',
] as const;
export type SectionId = (typeof SECTION_IDS)[number];

/** The subjects the Sensors and devices section is divided by, in the order of examples/configuration.yaml. */
export const GROUP_IDS = [
  'weather',
  'sun',
  'energy',
  'waterHeater',
  'charger',
  'heatPump',
  'hilo',
  'hydroQuebec',
  'house',
  'monitoring',
] as const;
export type GroupId = (typeof GROUP_IDS)[number];

interface Base {
  /** Where the option sits in the config: `car.name`, `entities.grid_power`; `[]` stands for any element of a list (`rooms[].icon`). */
  path: string;
  section: SectionId;
  /** The subject the option is under within its section, for the sections that have them. */
  group?: GroupId;
  /** The messages that say what the option is and what it does with its default: `houseSettings.<path>.label` and `.help`, a list's `[]` written `.item`. */
  label: MessageKey;
  help: MessageKey;
  /** Other places the config accepts for the same option (an entity key has its snake_case name and its camelCase key). */
  also?: readonly string[];
}

/** One option of the config and how it is edited. */
export type Field = Base &
  (
    | {kind: 'text' | 'yesno' | 'color' | 'url' | 'time'}
    | {kind: 'number'; unit?: string; min?: number; max?: number; step?: number}
    /** `options` come from the schema's own enum; `words` says an option in words where its value is not one. */
    | {kind: 'choice'; options: readonly string[]; words?: Readonly<Record<string, MessageKey>>}
    /** `domains` are the entity domains that may be picked (none listed: any); `deviceClasses` narrow a sensor's kind. */
    | {kind: 'entity' | 'entities'; domains: readonly string[]; deviceClasses?: readonly string[]}
    /** `of` is the descriptor of an element, or, for a block, the descriptors of its keys; `min` and `max` count the elements. */
    | {kind: 'list'; of: Field | readonly Field[]; min?: number; max?: number}
    /** `element` is a name the shell maps to the element that edits this option itself. */
    | {kind: 'custom'; element: string}
  );

type Spec = Field extends infer F
  ? F extends unknown
    ? Omit<F, 'path' | 'section' | 'group' | 'label' | 'help'>
    : never
  : never;

const stemOf = (path: string): string => path.replaceAll('[]', '.item');
const descriptor = (path: string, section: SectionId, spec: Spec, group?: GroupId): Field => ({
  path,
  section,
  ...(group && {group}),
  label: `houseSettings.${stemOf(path)}.label` as MessageKey,
  help: `houseSettings.${stemOf(path)}.help` as MessageKey,
  ...spec,
});

const text = (path: string, section: SectionId) => descriptor(path, section, {kind: 'text'});
const url = (path: string, section: SectionId) => descriptor(path, section, {kind: 'url'});
const yesno = (path: string, section: SectionId) => descriptor(path, section, {kind: 'yesno'});
const entity = (path: string, section: SectionId, domains: readonly string[], deviceClasses?: readonly string[]) =>
  descriptor(path, section, {kind: 'entity', domains, ...(deviceClasses && {deviceClasses})});
const entities = (path: string, section: SectionId, domains: readonly string[]) =>
  descriptor(path, section, {kind: 'entities', domains});
const listOf = (
  path: string,
  section: SectionId,
  of: Field | readonly Field[],
  limits: {min?: number; max?: number} = {},
) => descriptor(path, section, {kind: 'list', of, ...limits});

// the Sensors and devices section: every key of `entities`, under the name the example configuration gives it (the snake_case alias, else the key itself),
// with the domains the entity may have and the kind of sensor it is. A subject follows the groups of examples/configuration.yaml.
type EntityRow = [name: string, domains: readonly string[], deviceClasses?: readonly string[]];
const SENSOR = ['sensor'];
const ENTITY_ROWS: Record<GroupId, EntityRow[]> = {
  weather: [
    ['weather', ['weather']],
    ['condition', SENSOR],
    ['outdoor_temperature', SENSOR, ['temperature']],
    ['high', SENSOR, ['temperature']],
    ['low', SENSOR, ['temperature']],
    ['normal_high', SENSOR, ['temperature']],
    ['normal_low', SENSOR, ['temperature']],
    ['wind', SENSOR, ['wind_speed']],
    ['wind_direction', SENSOR],
    ['humidity', SENSOR, ['humidity']],
    ['uv', SENSOR],
    ['aqhi', SENSOR],
    ['warnings', SENSOR],
    ['dew', SENSOR, ['temperature']],
    ['pres', SENSOR, ['pressure']],
    ['tend', SENSOR],
    ['gust', SENSOR, ['wind_speed']],
    ['chill', SENSOR, ['temperature']],
    ['humidex', SENSOR, ['temperature']],
    ['vis', SENSOR, ['distance']],
    ['pop', SENSOR],
    ['summary', SENSOR],
    ['obs', SENSOR, ['timestamp']],
    ['bearing', SENSOR],
    ['watches', SENSOR],
    ['advisories', SENSOR],
    ['statements', SENSOR],
  ],
  sun: [
    ['sun', ['sun']],
    ['sun_setting', SENSOR, ['timestamp']],
    ['sun_rising', SENSOR, ['timestamp']],
    ['sun_dawn', SENSOR, ['timestamp']],
  ],
  energy: [
    ['grid_power', SENSOR, ['power']],
    ['grid_power_live', SENSOR, ['power']],
    ['energy_total', SENSOR, ['energy']],
  ],
  waterHeater: [
    ['water_heater_power', SENSOR, ['power']],
    ['water_heater_temperature', SENSOR, ['temperature']],
    ['water_heater_energy', SENSOR, ['energy']],
    ['water_heater_switch', ['switch']],
  ],
  charger: [
    ['ev_charger_power', SENSOR, ['power']],
    ['ev_charger_status', SENSOR],
    ['ev_charger_current', ['number']],
    ['ev_charger_pause', ['switch']],
    ['ev_charger_lock', ['lock']],
    ['ev_charge_now', ['input_boolean']],
    ['ev_night_charge', ['input_boolean']],
    ['ev_charger_price', SENSOR],
  ],
  heatPump: [['heat_pump', ['climate']]],
  hilo: [
    ['hilo_rate', SENSOR],
    ['hilo_rate_low', SENSOR],
    ['hilo_rate_medium', SENSOR],
    ['hilo_rate_reward', SENSOR],
    ['hilo_challenge', SENSOR],
    ['hilo_rewards', SENSOR],
    ['hilo_gateway', SENSOR],
  ],
  hydroQuebec: [
    ['hydro_quebec_balance', SENSOR],
    ['hydro_quebec_peak', ['binary_sensor']],
    ['hydro_quebec_upcoming_peak', ['binary_sensor']],
    ['hydro_quebec_projected_bill', SENSOR],
    ['hydro_quebec_bill', SENSOR],
  ],
  house: [
    ['away_mode', ['input_boolean']],
    ['night_mode', ['input_boolean', 'switch', 'binary_sensor']],
  ],
  monitoring: [
    ['infra_alerts', SENSOR],
    ['security_digest', SENSOR],
    ['home_health_internet', SENSOR],
    ['home_health_dns', SENSOR],
    ['home_health_pihole', SENSOR],
    ['home_health_unifi', SENSOR],
    ['home_health_issues', SENSOR],
    ['network_web_v4', SENSOR],
    ['network_web_v6', SENSOR],
    ['network_rtt_cloudflare', SENSOR],
    ['network_rtt_google', SENSOR],
    ['network_download', SENSOR],
    ['network_upload', SENSOR],
    ['network_lines', SENSOR],
    ['network_lines_priority', SENSOR],
    ['network_speedtest_download', SENSOR],
    ['network_speedtest_upload', SENSOR],
    ['network_speedtest_ping', SENSOR],
    ['network_speedtest_at', SENSOR],
    ['network_plan_download', SENSOR],
    ['network_plan_upload', SENSOR],
    ['network_drops_month', SENSOR],
    ['network_dns_response', SENSOR],
    ['network_dns_blocked', SENSOR],
    ['network_ap_airtime', SENSOR],
    ['network_ap_retries', SENSOR],
    ['network_weak_signal', SENSOR],
    ['network_vpn_users', SENSOR],
    ['network_dhcp', SENSOR],
  ],
};

const alsoOf = (name: string): string | undefined => ENTITY_ALIAS[name] ?? (name === 'heat_pump' ? 'hp' : undefined);

const entityFields = (): Field[] =>
  (Object.entries(ENTITY_ROWS) as [GroupId, EntityRow[]][]).flatMap(([group, rows]) =>
    rows.map(([name, domains, deviceClasses]) =>
      descriptor(
        `entities.${name}`,
        'entities',
        {
          // a house may have several heat pumps; every other key is one entity
          kind: HEAT_PUMP_KEYS.includes(name) ? 'entities' : 'entity',
          domains,
          ...(deviceClasses && {deviceClasses}),
          // the key that is not the name (`grid` for `grid_power`) is accepted too
          ...(alsoOf(name) && {also: [`entities.${alsoOf(name)}`]}),
        },
        group,
      ),
    ),
  );

/**
 * How every option of the config is edited: one descriptor for each leaf or list of the schema, `_panel_custom` apart (Home Assistant adds it, it is not ours).
 * A list holds the descriptors of its elements in `of`. The completeness test (test/unit/config-fields.test.ts) fails for an option with none.
 */
export const FIELDS: readonly Field[] = [
  // first names matched to the person entities, which no generic kind draws: the shell maps this to the list of people with a check box each (spec 42, Install 9)
  descriptor('people', 'people', {kind: 'custom', element: 'hp-people-field'}),
  url('house_image.day', 'house'),
  url('house_image.night', 'house'),
  descriptor('wallpaper', 'house', {
    kind: 'choice',
    options: WALLPAPERS,
    words: {
      house: 'houseSettings.wallpaper.option.house',
      none: 'houseSettings.wallpaper.option.none',
    },
  }),
  yesno('home_sentence', 'house'),
  yesno('anomaly_notes', 'house'),
  // Climate's comfort ranges and open time (spec 48)
  descriptor('comfort.temperature_low', 'house', {kind: 'number', unit: '°', step: 0.5}),
  descriptor('comfort.temperature_high', 'house', {kind: 'number', unit: '°', step: 0.5}),
  descriptor('comfort.humidity_low', 'house', {kind: 'number', unit: '%', min: 0, max: 100, step: 1}),
  descriptor('comfort.humidity_high', 'house', {kind: 'number', unit: '%', min: 0, max: 100, step: 1}),
  descriptor('comfort.open_minutes', 'house', {kind: 'number', unit: 'min', min: 1, max: 60, step: 1}),
  entities('comfort.ignore', 'house', ['binary_sensor']),
  text('car.name', 'house'),
  descriptor('car.color', 'house', {kind: 'color'}),
  descriptor('car.battery_kwh', 'house', {kind: 'number', unit: 'kWh', min: 1, step: 1}),
  // a room is its thermostat alone or a block, put in order by dragging, with an icon from a grid and a picture with its preview: the shell maps this to its rooms editor (spec 42, Install 11),
  // which edits each key of a room (`rooms[].climate`, `.icon`, `.image`, `.name`, `.key`, `.temperature`, `.target`, `.power`) under the words `houseSettings.rooms.item.*`
  descriptor('rooms', 'rooms', {kind: 'custom', element: 'hp-rooms-editor'}),
  ...entityFields(),
  entities('scenes', 'scenes', ['scene']),
  entities('modes', 'scenes', ['input_boolean']),
  // Install 12: the Lights and Devices options that no generic kind draws well, each the shell's own element: an area mapped to its Adaptive Lighting switch, a check list
  // of the areas that have lights, the light links shown read-only (a room's light sheet edits them), and the device lists, whose entries are ids or globs
  descriptor('adaptive_lighting_areas', 'lights', {kind: 'custom', element: 'hp-adaptive-lighting-field'}),
  descriptor('split_light_areas', 'lights', {kind: 'custom', element: 'hp-split-areas-field'}),
  descriptor('light_links', 'lights', {kind: 'custom', element: 'hp-light-links-field'}),
  // the Lights key (spec 51): which lights Back on brings back, how far back the memory looks, and a scene by time of day
  descriptor('lights_key.bring_back', 'lights', {
    kind: 'choice',
    options: BRING_BACKS,
    words: {
      last: 'houseSettings.lights_key.bring_back.option.last',
      set: 'houseSettings.lights_key.bring_back.option.set',
    },
  }),
  entities('lights_key.lights', 'lights', ['light']),
  descriptor('lights_key.remember_hours', 'lights', {kind: 'number', unit: 'h', min: 1, max: 168, step: 1}),
  listOf('lights_key.scenes', 'lights', [
    descriptor('lights_key.scenes[].at', 'lights', {kind: 'time'}),
    entity('lights_key.scenes[].scene', 'lights', ['scene']),
  ]),
  descriptor('devices.hide', 'devices', {kind: 'custom', element: 'hp-device-list-field'}),
  descriptor('devices.show', 'devices', {kind: 'custom', element: 'hp-device-list-field'}),
  descriptor('devices.battery_low', 'devices', {kind: 'number', unit: '%', min: 1, max: 99, step: 1}),
  // the pinned sensors are devices' too (spec 31), so they sit in that section
  listOf('pins', 'devices', [
    entity('pins[].entity', 'devices', ['sensor']),
    text('pins[].room', 'devices'),
    text('pins[].name', 'devices'),
    text('pins[].icon', 'devices'),
  ]),
  // the door view's pairings (spec 32) pair two devices, a door sensor and a camera, so they sit beside the pins
  listOf('door_cameras', 'devices', [
    entity('door_cameras[].door', 'devices', ['binary_sensor']),
    entity('door_cameras[].camera', 'devices', ['camera']),
    descriptor('door_cameras[].seconds', 'devices', {kind: 'number', unit: 's', min: 10, max: 120, step: 5}),
  ]),
  // the Network tab's watched devices (spec 27) are devices the household depends on: a tracker of the UniFi integration or a binary sensor of its own
  entities('network.watch', 'devices', ['device_tracker', 'binary_sensor']),
  // and the connection map's hidden devices (spec 54) are what the household does not want drawn: a device's id or its display name, a line of text for each
  listOf('network.map.hide', 'devices', text('network.map.hide[]', 'devices')),
  // and the names of the border routers the Thread RSSI integration can only give as an address (spec 56): a row for each, the last 16 hex digits of the address and a name, the shell's Thread names field
  descriptor('network.thread.names', 'devices', {kind: 'custom', element: 'hp-thread-names-field'}),
  yesno('idle_stack.enabled', 'stack'),
  yesno('idle_stack.sunrise_lights_off', 'stack'),
  // a row per reminder, put in order, with its time (a native time field, written as a quoted HH:MM), its title, its text and its lead: the shell's reminders editor (spec 42, Install 13),
  // which edits each key of a reminder (`idle_stack.reminders[].at`, `.title`, `.text`, `.lead`) under the words `houseSettings.idle_stack.reminders.item.*`
  descriptor('idle_stack.reminders', 'stack', {kind: 'custom', element: 'hp-reminders-editor'}),
  // the Morning brief (spec 34) is a card of the stack until noon, so its two options sit beside the stack's own
  yesno('morning_brief.enabled', 'stack'),
  descriptor('morning_brief.sleep_from', 'stack', {kind: 'time'}),
  // a table per language the panel has, a row per thing renamed (an area, a device, an entity or a name Home Assistant gives) with its display name: the shell's names editor (Install 13)
  descriptor('names', 'names', {kind: 'custom', element: 'hp-names-editor'}),
  entity('ask.entity', 'ask', ['ai_task']),
  entities('ask.exclude', 'ask', []),
  url('ask.cheat_sheet', 'ask'),
  // an identifier (a text, or a number YAML read unquoted), false for none, or nothing for the nearest station: three states no one kind holds,
  // so the shell maps this to an element of its own (Nearest, None, This station and its identifier)
  descriptor('climate_station', 'climate_station', {kind: 'custom', element: 'hp-climate-station-field'}),
  yesno('review.open_meteo', 'review'),
  descriptor('review.max_hour_kwh', 'review', {kind: 'number', unit: 'kWh', min: 1, step: 1}),
  descriptor('review.year_start', 'review', {kind: 'number', min: 1, max: 12, step: 1}),
  entities('review.heat_pump.energy', 'review', ['sensor']),
  entities('review.heat_pump.heat', 'review', ['sensor']),
  entity('review.car.charger', 'review', ['sensor']),
  descriptor('review.gas_use', 'review', {
    kind: 'choice',
    options: ['hot_water_only'],
    words: {hot_water_only: 'houseSettings.review.gas_use.option.hot_water_only'},
  }),
  descriptor('review.tariff.price', 'review', {kind: 'number', min: 0, step: 0.001}),
  descriptor('review.tariff.first_kwh_per_day', 'review', {kind: 'number', unit: 'kWh', min: 0, step: 1}),
  descriptor('review.tariff.first_price', 'review', {kind: 'number', min: 0, step: 0.001}),
  descriptor('review.tariff.fixed_per_day', 'review', {kind: 'number', min: 0, step: 0.01}),
  descriptor('review.tariff.fixed_per_month', 'review', {kind: 'number', min: 0, step: 0.01}),
  listOf('review.figures', 'review', [
    text('review.figures[].name', 'review'),
    entity('review.figures[].statistic', 'review', ['sensor']),
    descriptor('review.figures[].how', 'review', {
      kind: 'choice',
      options: FIGURE_HOWS,
      words: {
        total: 'houseSettings.review.figures.item.how.option.total',
        mean: 'houseSettings.review.figures.item.how.option.mean',
        max: 'houseSettings.review.figures.item.how.option.max',
        min: 'houseSettings.review.figures.item.how.option.min',
        hours_above: 'houseSettings.review.figures.item.how.option.hours_above',
        days_above: 'houseSettings.review.figures.item.how.option.days_above',
        runs: 'houseSettings.review.figures.item.how.option.runs',
      },
    }),
    descriptor('review.figures[].threshold', 'review', {kind: 'number', step: 0.1}),
    descriptor('review.figures[].gap_minutes', 'review', {kind: 'number', unit: 'min', min: 0, step: 5}),
    text('review.figures[].icon', 'review'),
  ]),
  entity('review.summary.entity', 'review', ['ai_task']),
  text('review.summary.instructions', 'review'),
  // Home Assistant's own health (spec 49): whether it shows, the days a backup may go without a success, and the integrations whose updates are Home Assistant's own
  yesno('upkeep.enabled', 'upkeep'),
  descriptor('upkeep.backup_overdue_days', 'upkeep', {kind: 'number', min: 1, max: 60, step: 1}),
  listOf('upkeep.update_platforms', 'upkeep', text('upkeep.update_platforms[]', 'upkeep')),
];

/** The descriptors of a list's element: the one of a value, or those of a block's keys. */
export const elementsOf = (of: Field | readonly Field[]): readonly Field[] => ('path' in of ? [of] : of);

// ---------- places in a draft ----------

/** A draft: the `config:` block as it is being edited. */
export type Draft = Record<string, unknown>;
type Segment = string | number;

/** A place as the config card writes it (`rooms[1].icon`), in its keys and indices. */
const segmentsOf = (path: string): Segment[] =>
  [...path.matchAll(/([^.[\]]+)|\[(\d+)\]/g)].map(m => (m[2] === undefined ? m[1] : Number(m[2])));

/** A list as the config reads it: a lone value stands for a list of one, and nothing for an empty list. */
const asList = (v: unknown): unknown[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

/** The place of a descriptor one step further down: `rooms` and an index give `rooms[]`, `car` and `name` give `car.name`. */
const below = (at: string, segment: Segment): string =>
  typeof segment === 'number' ? `${at}[]` : at ? `${at}.${segment}` : segment;

/**
 * The shorthands of the schema: a lone value that stands for a block, by the descriptor's place of that block. A room written as its thermostat
 * alone, a light link written as its pair alone, and one house picture for day and night are read, and edited, as the block they stand for.
 */
const SHORTHANDS: Readonly<Record<string, (v: unknown) => Record<string, unknown> | undefined>> = {
  'rooms[]': v => (typeof v === 'string' ? {climate: v} : undefined),
  'light_links[]': v => (Array.isArray(v) ? {lights: v} : undefined),
  house_image: v => (typeof v === 'string' ? {day: v, night: v} : undefined),
};

/** The block a value is at the descriptor's place `at`: itself, the block its shorthand stands for, or undefined. */
const asBlock = (node: unknown, at: string): Record<string, unknown> | undefined =>
  isRecord(node) ? node : SHORTHANDS[at]?.(node);

function valueAt(node: unknown, segments: readonly Segment[], at = ''): unknown {
  if (segments.length === 0) return node;
  const [head, ...rest] = segments;
  if (typeof head === 'number') return valueAt(asList(node)[head], rest, below(at, head));
  const block = asBlock(node, at);
  return valueAt(block && Object.hasOwn(block, head) ? block[head] : undefined, rest, below(at, head));
}

/** What the draft holds at `path`, or undefined. */
export const getAt = (draft: Draft, path: string): unknown => valueAt(draft, segmentsOf(path));

/** A value that takes the key away: the default applies. `null` is not one, it clears an entity's default on purpose. */
const isEmpty = (v: unknown): boolean =>
  v === undefined || v === '' || (Array.isArray(v) && v.length === 0) || (isRecord(v) && Object.keys(v).length === 0);

const UNSAFE = new Set(['__proto__', 'constructor', 'prototype']);

/** Whether a key of the path would have to go into something that is not a block (a text, a list), or is no name to write. */
function blocked(node: unknown, segments: readonly Segment[], at = ''): boolean {
  if (segments.length === 0) return false;
  const [head, ...rest] = segments;
  if (typeof head === 'number') return blocked(asList(node)[head], rest, below(at, head));
  const block = asBlock(node, at);
  if (UNSAFE.has(head) || (node !== undefined && node !== null && !block)) return true;
  return blocked(block?.[head], rest, below(at, head));
}

/** `node` with `value` at `segments`, copying what is on the way; undefined when what remains is empty. */
function put(node: unknown, segments: readonly Segment[], value: unknown, at = ''): unknown {
  if (segments.length === 0) return isEmpty(value) ? undefined : value;
  const [head, ...rest] = segments;
  if (typeof head === 'number') {
    const list = [...asList(node)];
    const index = Math.min(head, list.length);
    const next = put(list[index], rest, value, below(at, head));
    // an element emptied is taken out; a block that lost its last key stays, empty, so the others keep their places
    if (next === undefined && rest.length === 0) list.splice(index, 1);
    else list[index] = next ?? {};
    return list.length ? list : undefined;
  }
  // a shorthand edited by a key becomes the block it stands for
  const block = {...asBlock(node, at)};
  const next = put(block[head], rest, value, below(at, head));
  if (next === undefined) delete block[head];
  else block[head] = next;
  return Object.keys(block).length ? block : undefined;
}

/**
 * The draft with `value` at `path`. An empty value (nothing, an empty text, an empty list or block) takes the key away, so the default applies,
 * and a block left empty goes with it; `null` is kept, it clears an entity's default. A lone value where the path says a list becomes a list of one,
 * and a shorthand edited by a key (`rooms[2].icon` of a room written as its thermostat) becomes its block. A path that would go into a text or a list
 * by a key is not written: the draft comes back as it was. The draft is never mutated.
 */
export function setAt(draft: Draft, path: string, value: unknown): Draft {
  const segments = segmentsOf(path);
  if (blocked(draft, segments)) return draft;
  return (put(draft, segments, value) ?? {}) as Draft;
}

/** The draft with `value` put into the list at `path` at `index` (the end when it is past it, the front when it is below zero). */
export function insertAt(draft: Draft, path: string, index: number, value: unknown): Draft {
  const list = [...asList(getAt(draft, path))];
  list.splice(Math.max(0, Math.min(index, list.length)), 0, value);
  return setAt(draft, path, list);
}

/** The draft without the element at `index` of the list at `path`; the key goes when it was the last. A place outside the list changes nothing. */
export function removeAt(draft: Draft, path: string, index: number): Draft {
  const list = [...asList(getAt(draft, path))];
  if (!Number.isInteger(index) || index < 0 || index >= list.length) return draft;
  list.splice(index, 1);
  return setAt(draft, path, list);
}

/** The draft with the element at `from` of the list at `path` moved to `to` (kept within the list). A place outside the list changes nothing. */
export function moveAt(draft: Draft, path: string, from: number, to: number): Draft {
  const list = [...asList(getAt(draft, path))];
  if (!Number.isInteger(from) || from < 0 || from >= list.length) return draft;
  const [moved] = list.splice(from, 1);
  list.splice(Math.max(0, Math.min(to, list.length)), 0, moved);
  return setAt(draft, path, list);
}

// ---------- the model of a form ----------

/** A problem at a field, worded as the config card words it (the message begins with its path). */
export interface FieldProblem {
  path: string;
  text: string;
}
/** One field as the form draws it. */
export interface FieldModel {
  /** The descriptor: the kind and what it takes (domains, unit, options). */
  field: Field;
  /** Where the value is in this draft: the descriptor's path with each `[]` made an index (`rooms[1].icon`). */
  path: string;
  label: string;
  help: string;
  /** What the draft holds there, as it is: undefined when it says nothing and the default applies. */
  value: unknown;
  /** What applies while the draft says nothing there (a default, or a sensor the panel finds by itself); undefined when nothing does. */
  inForce?: unknown;
  /** The problems at this path or under it. */
  problems: FieldProblem[];
  /** A choice's options, each with its words. */
  options?: {value: string; label: string}[];
  /** A list's elements as the draft has them, each with the fields of its own. */
  items?: ItemModel[];
}
/** One element of a list: its place in the list and its fields (one for a list of values, one for each key of a block). */
export interface ItemModel {
  index: number;
  path: string;
  fields: FieldModel[];
}
/** A subject within a section. */
export interface Group {
  id: GroupId | null;
  title: string | null;
  fields: FieldModel[];
}
/** A section of House settings. */
export interface Section {
  id: SectionId;
  title: string;
  groups: Group[];
}

const covers = (field: string, problem: string): boolean =>
  problem === field || problem.startsWith(`${field}.`) || problem.startsWith(`${field}[`);

/**
 * What a form draws: the sections that have fields, in order, each with its subjects, each field with the value the draft holds, its label and
 * help in words, what is in force while the draft says nothing (`inForce`, src/core/config-in-force.ts), and the problems whose path is its own or under it. Pure: the words come from `t`, the problems from `checkConfig(draft)`.
 */
export function formModel(
  fields: readonly Field[],
  draft: Draft,
  problems: readonly ConfigProblem[],
  t: Translate,
  inForce: (path: string) => unknown = () => undefined,
): Section[] {
  const model = (field: Field, path: string): FieldModel => {
    const places = [path, ...(field.also ?? [])];
    const held = places.map(place => getAt(draft, place)).find(v => v !== undefined);
    // one entity written alone where several may be is a list of one, as the resolver reads it: drawn as an empty list, adding a second would lose it
    const value = field.kind === 'entities' && typeof held === 'string' && held ? [held] : held;
    const built: FieldModel = {
      field,
      path,
      label: t(field.label),
      help: t(field.help),
      value,
      problems: problems
        .filter(p => places.some(place => covers(place, p.path)))
        .map(p => ({path: p.path, text: t(p.key, p.values)})),
    };
    const applies = inForce(field.path);
    if (applies !== undefined) built.inForce = applies;
    if (field.kind === 'choice')
      built.options = field.options.map(option => {
        const word = field.words?.[option];
        return {value: option, label: word ? t(word) : option};
      });
    if (field.kind === 'list') {
      const inner = elementsOf(field.of);
      built.items = asList(value).map((_, index) => {
        const at = `${path}[${index}]`;
        // the descriptor's `rooms[].icon` is this element's `rooms[1].icon`
        return {index, path: at, fields: inner.map(f => model(f, at + f.path.slice(field.path.length + 2)))};
      });
    }
    return built;
  };

  return SECTION_IDS.flatMap(id => {
    const own = fields.filter(f => f.section === id);
    if (own.length === 0) return [];
    const groups: Group[] = [];
    for (const f of own) {
      let group = groups.find(g => g.id === (f.group ?? null));
      if (!group) {
        group = {id: f.group ?? null, title: f.group ? t(`houseSettings.group.${f.group}`) : null, fields: []};
        groups.push(group);
      }
      group.fields.push(model(f, f.path));
    }
    return [{id, title: t(`houseSettings.section.${id}`), groups}];
  });
}

// ---------- where a problem is edited ----------

/** A place written with its indices (`pins[1].entity`) as a descriptor writes it (`pins[].entity`). */
const generic = (path: string): string => path.replace(/\[\d+\]/g, '[]');

/** Every descriptor with the ones inside the lists, each beside the place it covers (its path and the other spellings the config accepts). */
const allPlaces = (fields: readonly Field[]): {field: Field; place: string}[] =>
  fields.flatMap(field => [
    ...[field.path, ...(field.also ?? [])].map(place => ({field, place})),
    ...(field.kind === 'list' ? allPlaces(elementsOf(field.of)) : []),
  ]);

/**
 * The section of House settings where the option a problem names is edited (the config card's link opens it there), or null for a key the config has no
 * block for (a misspelled top-level key). It is the section of the descriptor whose place covers the problem's path; a key a block does not have
 * (`car.colour`) is edited in the section of the block's other keys.
 */
export function sectionOf(path: string, fields: readonly Field[] = FIELDS): SectionId | null {
  const places = allPlaces(fields);
  let at = generic(path);
  for (;;) {
    const found = places.find(p => covers(p.place, at) || p.place.startsWith(`${at}.`));
    if (found) return found.field.section;
    const parent = at.replace(/(?:\.[^.[\]]+|\[\])$/, '');
    if (parent === at) return null;
    at = parent;
  }
}
