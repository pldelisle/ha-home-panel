// The panel's configuration: one schema that types it and parses it, a checker that lists what is wrong with it, and
// the resolver that turns what is understood, plus what the house's entities say, into the settings the panel runs with.
// Pattern: parse, don't validate (King, 2019), so `PanelConfig` is inferred from the struct and cannot disagree with the
// parser; tolerant reader (Fowler): a bad leaf, element or key is dropped and reported, never thrown; superstruct, as Home
// Assistant's frontend validates card configs. Must not: throw, coerce a type, check that a configured entity exists (`checkHouse` does, over the states it is given), read
// the clock, or touch the DOM or `hass` (it reads the house's `states` it is handed, to find what the config leaves out).
import {
  array,
  boolean,
  define,
  enums,
  literal,
  min,
  nullable,
  number,
  object,
  optional,
  pattern,
  record,
  size,
  string,
  Struct,
  unknown,
  validate,
  type Failure,
  type Infer,
} from 'superstruct';
import {
  DEFAULT_ENTITIES,
  EC_SUFFIX,
  ENTITY_ALIAS,
  ENTITY_KEYS,
  HEAT_PUMP_KEYS,
  type EntityKey,
  type EntityMap,
} from './entities.ts';
import type {MessageKey} from './i18n/en.ts';
import {editDistance} from './levenshtein.ts';
import {guessIcon, ROOM_ICONS, type RoomIcon} from './room-icons.ts';
import {decimalHour} from './timing.ts';

// the tables the schema and the resolver read live beside this module; the core's config surface stays one import
export {DEFAULT_ENTITIES, ENTITY_ALIAS, HEAT_PUMP_KEYS, type EntityKey, type EntityMap} from './entities.ts';
export {guessIcon, ROOM_ICONS, type RoomIcon} from './room-icons.ts';

// ---------- the schema: examples/configuration.yaml, in full ----------

const isObject = (v: unknown): v is Record<string | number, unknown> => typeof v === 'object' && v !== null;
/** A plain object: not null and not an array. */
export const isRecord = (v: unknown): v is Record<string, unknown> => isObject(v) && !Array.isArray(v);

// `any` is how superstruct itself types "a struct of anything"; Struct<T> is invariant in T, so no narrower type holds them
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyStruct = Struct<any, any>;
type Picker = ((value: unknown) => AnyStruct) & {branches?: readonly [AnyStruct, AnyStruct]};

/**
 * One of two structs, chosen by what the value is. superstruct's `union` tries every struct and reports all of their
 * failures, which says nothing about the one the person meant; here a failure belongs to the shape the value had.
 */
function either<A, B>(isFirst: (value: unknown) => boolean, first: Struct<A, unknown>, second: Struct<B, unknown>) {
  // the two structs ride on the picker, which `optional` and `nullable` copy as the schema, so a walk of the schema finds them
  const pick: Picker = Object.assign((value: unknown) => (isFirst(value) ? first : second), {
    branches: [first, second] as const,
  });
  return new Struct<A | B, Picker>({
    type: 'either',
    schema: pick,
    // the failures of the struct that was picked, with the place of this value put in front of their own path
    validator: (value, ctx) => {
      const [error] = pick(value).validate(value);
      return (error?.failures() ?? []).map(failure => ({
        ...failure,
        path: [...(ctx.path as Place), ...(failure.path as Place)],
        branch: [...(ctx.branch as unknown[]), ...(failure.branch as unknown[]).slice(1)],
      }));
    },
  });
}

/**
 * The two structs an `either` chooses between (a wrapper such as `optional` keeps them), or undefined for any other struct. A walk of the
 * schema reads the shapes a setting may have from here, since the picker alone only answers for a value.
 */
export const branchesOf = (struct: AnyStruct): readonly AnyStruct[] | undefined =>
  typeof struct.schema === 'function' ? (struct.schema as Picker).branches : undefined;

/** What is not a block of settings fails with this one name, the same wherever a block is expected. */
const notABlock = define<never>('object', () => false);

/** A block of settings: a plain object (a list is not one) with the keys of the schema and no other. */
const block = <S extends Parameters<typeof object>[0]>(schema: S) => either(isRecord, object(schema), notABlock);

/** Any keys, each with the same kind of value (an entity map, the names). */
const dictionary = <T>(value: Struct<T, unknown>) => either(isRecord, record(string(), value), notABlock);

/** One value or a list of them: the scalar-or-list keys of the config share this. */
const oneOrList = <T>(value: Struct<T, unknown>) => either(Array.isArray, array(value), value);

/** Two cards: exactly two texts. */
const pair = define<[string, string]>(
  'pair',
  value => Array.isArray(value) && value.length === 2 && value.every(v => typeof v === 'string'),
);

// a room: its thermostat's entity id, or a block that also names the room and its sensors
const room = either(
  isRecord,
  block({
    climate: string(),
    name: optional(string()),
    icon: optional(enums(ROOM_ICONS)),
    key: optional(string()),
    image: optional(string()),
    temperature: optional(string()),
    target: optional(string()),
    power: optional(string()),
  }),
  string(),
);

// two cards (an area id or a light entity each) that move together, with an optional input_boolean to link and unlink them
const lightLink = either(isRecord, block({lights: pair, switch: optional(string())}), pair);

// the Ask sheet's switch: the AI Task entity that plans the questions, the entities kept out of what the model is told, and the owner's own page of what to ask,
// opened in a new tab by an icon in the sheet's header; it is a setting because no URL is written in the repository (spec 29)
const ask = block({
  entity: pattern(string(), /^ai_task\./),
  exclude: optional(oneOrList(string())),
  cheat_sheet: optional(pattern(string(), /^https:\/\//)),
});

// a door view's pairing (spec 32, ADR 0065): the door sensor whose opening shows the camera, live on the Home card, for `seconds` (10 to 120, 60 when absent)
const doorCamera = block({
  door: pattern(string(), /^binary_sensor\./),
  camera: pattern(string(), /^camera\./),
  seconds: optional(number()),
});

// the comfort ranges and the open time of Climate's bar (spec 48): the ends of the comfortable temperature and humidity (the house's unit; left out, the unit's default),
// the minutes a door may stay open while the heat runs (1 to 60; left out, by the season), and the contacts never counted as an opening
const comfort = block({
  temperature_low: optional(number()),
  temperature_high: optional(number()),
  humidity_low: optional(number()),
  humidity_high: optional(number()),
  open_minutes: optional(number()),
  ignore: optional(oneOrList(pattern(string(), /^binary_sensor\./))),
});

/** When the Morning brief's sleep window starts the evening before, without `morning_brief.sleep_from`: 22:00. */
export const DEFAULT_SLEEP_FROM = 22;

/** The Morning brief's morning, in the house's decimal hours: from 5:00 to noon. The shell opens the brief in them and the smart stack's card shows in them. */
export const BRIEF_HOURS = [5, 12] as const;

/** The shortest and the longest door view a pairing may ask for, in seconds, and the length without one. */
export const DOOR_SECONDS = {min: 10, max: 120, default: 60} as const;

/** A time of day as the config writes it, 8:00 or 20:00, with blanks around it allowed: a reminder's `at`, the Morning brief's `sleep_from`. */
const TIME_OF_DAY = /^\s*\d{1,2}:\d{2}\s*$/;

/** What the Lights key's Back on brings back (spec 51): the lights on when the house last went dark, or always the configured set. */
export const BRING_BACKS = ['last', 'set'] as const;

// `at` is a time of day, 8:00 or 20:00: the resolver has always read both, and read it trimmed
const reminder = block({
  at: pattern(string(), TIME_OF_DAY),
  title: optional(string()),
  text: optional(string()),
  lead: optional(number()),
});

// a pinned sensor (spec 31): any sensor, shown as a figure tile on Home or, with `room` (an area id), in that room; `name` and `icon` are the tile's own
const pin = block({
  entity: pattern(string(), /^sensor\.\S+$/),
  room: optional(string()),
  name: optional(string()),
  icon: optional(string()),
});

// what `wallpaper:` may say: the house picture (the default), or none of it
/** An amount of money or energy: zero or more. */
const amount = () => min(number(), 0);

/** The Review's own price when the energy dashboard has no cost statistics (spec 45): a price per kWh, an optional first block per day, fixed amounts. */
const tariff = block({
  price: amount(),
  first_kwh_per_day: optional(amount()),
  first_price: optional(amount()),
  fixed_per_day: optional(amount()),
  fixed_per_month: optional(amount()),
});

export const WALLPAPERS = ['house', 'none'] as const;
/** The months the Review's year may start in (`review.year_start`). */
export const YEAR_STARTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

/** How a household's own figure sums its statistic up (spec 45, Review 16); the last three need a `threshold`. */
export const FIGURE_HOWS = ['total', 'mean', 'max', 'min', 'hours_above', 'days_above', 'runs'] as const;
export type FigureHow = (typeof FIGURE_HOWS)[number];
/** The ways that count against a threshold. */
export const THRESHOLD_HOWS: readonly FigureHow[] = ['hours_above', 'days_above', 'runs'];

/** One of the household's own figures: a name, a statistic and a way to sum it up. */
const ownFigure = block({
  name: string(),
  statistic: string(),
  how: enums(FIGURE_HOWS),
  threshold: optional(number()),
  gap_minutes: optional(min(number(), 0)),
  icon: optional(string()),
});

/** The `config:` block under `panel_custom:`, as a person writes it; every key is optional. */
export const panelConfig = block({
  people: optional(oneOrList(string())),
  house_image: optional(either(isRecord, block({day: optional(string()), night: optional(string())}), string())),
  // the house picture is also the wallpaper behind every pane (spec 30); `none` takes that role away and keeps the picture on the Home card
  wallpaper: optional(enums(WALLPAPERS)),
  // Home's sentence under the greeting (spec 33); false keeps the line's attention count instead
  home_sentence: optional(boolean()),
  // the Morning brief (spec 34, ADR 0062): on unless `enabled: false`; `sleep_from` is when the sleep window starts the evening before (22:00 when absent)
  morning_brief: optional(block({enabled: optional(boolean()), sleep_from: optional(pattern(string(), TIME_OF_DAY))})),
  // spec 37: a line on a tile when yesterday stood out from its own thirty days; false turns every note off (no window is read, nothing is drawn)
  anomaly_notes: optional(boolean()),
  car: optional(block({name: optional(string()), color: optional(string()), battery_kwh: optional(number())})),
  // the snake_case names (ENTITY_ALIAS) or the camelCase keys (DEFAULT_ENTITIES) to an entity id; empty or null clears
  // the default; `heat_pump` alone takes a list. Which keys are valid, and which take a list, is checked beside the schema, against those lists
  entities: optional(dictionary(oneOrList(nullable(string())))),
  rooms: optional(oneOrList(room)),
  scenes: optional(oneOrList(string())),
  modes: optional(oneOrList(string())),
  adaptive_lighting_areas: optional(dictionary(string())),
  // the Lights key (spec 51, ADR 0072): which lights Back on brings back, how far back the memory looks, and a scene by time of day for rooms without Adaptive Lighting
  lights_key: optional(
    block({
      bring_back: optional(enums(BRING_BACKS)),
      lights: optional(oneOrList(pattern(string(), /^light\./))),
      remember_hours: optional(size(number(), 1, 168)),
      scenes: optional(oneOrList(block({at: pattern(string(), TIME_OF_DAY), scene: pattern(string(), /^scene\./)}))),
    }),
  ),
  split_light_areas: optional(oneOrList(string())),
  light_links: optional(oneOrList(lightLink)),
  idle_stack: optional(
    block({
      enabled: optional(boolean()),
      sunrise_lights_off: optional(boolean()),
      reminders: optional(oneOrList(reminder)),
    }),
  ),
  // the ECCC climate station whose past fills the Weather tab's charts before the recorder's first row: its climate identifier
  // (YAML reads 7000100 as a number, which counts), or false to turn that off; left out, the nearest active hourly station within 40 km of the house
  climate_station: optional(
    either(
      v => typeof v === 'number',
      number(),
      either(v => typeof v === 'string', string(), literal(false)),
    ),
  ),
  // the AI Task entity behind the Ask sheet; without the block there is no Ask button and no code of the feature loads
  ask: optional(ask),
  // the door view (spec 32): a door sensor paired with the camera the Home card plays when it opens; one pairing or a list
  door_cameras: optional(oneOrList(doorCamera)),
  // the comfort ranges and the open time (spec 48): Climate's headline and its opening pill
  comfort: optional(comfort),
  // the device tiles (spec 31): entity ids or globs (`switch.*_led`) left out, and entity ids shown that the default rule leaves out
  devices: optional(
    block({
      hide: optional(oneOrList(string())),
      show: optional(oneOrList(string())),
      battery_low: optional(number()),
    }),
  ),
  // the Review tab (spec 45): `open_meteo: false` keeps the weather to Environment Canada and the outdoor sensor, with no outside fallback;
  // `max_hour_kwh` is the largest step a meter may count in an hour before it is a glitch; `tariff` prices a house with no cost statistics;
  // `year_start` is the month (1 to 12) the Year view's year starts in, 9 for a heating season; `heat_pump` names the heat pump's kWh sensors (`energy`, and
  // `heat` for the heat it delivered); `car.charger` the charger's kWh sensor, in place of the Wallbox's power; `gas_use: hot_water_only` for a house whose
  // gas only heats water and cooks (no gas heating), so the gas split is not fitted; `figures` the household's own figures, each a card (`how`: total, mean,
  // max, min, or hours_above, days_above or runs a `threshold`, a run being a block of hours above it after at least `gap_minutes`, 30 by default, below)
  review: optional(
    block({
      open_meteo: optional(boolean()),
      max_hour_kwh: optional(min(number(), 0, {exclusive: true})),
      tariff: optional(tariff),
      year_start: optional(enums(YEAR_STARTS)),
      heat_pump: optional(block({energy: oneOrList(string()), heat: optional(oneOrList(string()))})),
      car: optional(block({charger: optional(string())})),
      gas_use: optional(literal('hot_water_only')),
      figures: optional(oneOrList(ownFigure)),
      // the summary written by AI (Review 17): its AI Task entity, else the Ask sheet's, and words of the household's own added to what it is told
      summary: optional(block({entity: optional(pattern(string(), /^ai_task\./)), instructions: optional(string())})),
    }),
  ),
  // Home Assistant's own health in the Status checks and the smart stack (spec 49): `enabled: false` leaves it out; a backup older than `backup_overdue_days` (1 to 60, 7 by default) is overdue;
  // `update_platforms` are the integrations whose updates are Home Assistant's own software (`hassio`, `marketplace` and `hacs` by default): a device's firmware never counts
  upkeep: optional(
    block({
      enabled: optional(boolean()),
      backup_overdue_days: optional(number()),
      update_platforms: optional(oneOrList(string())),
    }),
  ),
  // the Network tab (spec 27): the devices the house depends on, each an entity id (a UniFi tracker, or a binary sensor of the household's own), listed on the Devices card with whether it is online;
  // `map.hide` (spec 54) leaves devices out of the connection map: a device registry id or a display name each, one or a list
  network: optional(
    block({
      watch: optional(oneOrList(string())),
      map: optional(block({hide: optional(oneOrList(string()))})),
      // the border routers the Thread RSSI integration can only give as an address (spec 56): the last 16 hex digits of the address, a name each
      thread: optional(block({names: optional(dictionary(string()))})),
    }),
  ),
  // sensors pinned as figure tiles on Home or in a room (spec 31): a list of `{entity, room?, name?, icon?}`
  pins: optional(oneOrList(pin)),
  // a name per language, for the name Home Assistant gives (the exact name), an entity id, an area id or a device id
  names: optional(dictionary(dictionary(string()))),
  // Home Assistant adds this to every custom panel's config; it is not ours to check
  _panel_custom: optional(dictionary(unknown())),
});

export type PanelConfig = Infer<typeof panelConfig>;

// ---------- output: what resolveConfig() returns ----------

export interface RoomSpec {
  /** The room's key: the config's `key`, else the thermostat's name without climate. and thermostat_. */
  k: string;
  /** The config's `key` when the room has one, else null: a word the person chose, which the Ask catalog may build a handle from. */
  explicitKey: string | null;
  /** The config's `name`; null when the card takes the thermostat's own name. */
  n: string | null;
  /** The config's icon when it is in ROOM_ICONS, else guessIcon() of the room's name. */
  icon: RoomIcon;
  /** The config's `icon` when it is in ROOM_ICONS, else null: the room card prefers it to a guess from the area's name. */
  explicitIcon: RoomIcon | null;
  /** The config's `image`: the room card's picture, a URL; null when none is named (the area's picture in Home Assistant is the next source). */
  image: string | null;
  climate: string;
  temp: string;
  target: string;
  power: string;
}
/** One heat pump or air conditioner of the config's `heat_pump`. */
export interface HeatPumpSpec {
  /** What a saved layout, a selection and the history know it by: `hp` for the first, `hp:<entity>` for each one after it, so a house that adds a second keeps its page. */
  key: string;
  climate: string;
}
export interface LightLink {
  /** Two entries (a pair is the only shape that gets here); the type cannot say so. */
  keys: string[];
  /** The input_boolean that links and unlinks the pair; null = always linked. */
  sw: string | null;
}
export interface Reminder {
  at: string;
  title: string;
  text: string;
  lead: number;
}
/** A pinned sensor as the resolver keeps it: the entity, and the room, the name and the icon the config gave it, each null when it did not. */
export interface PinSpec {
  /** A sensor's id (`sensor.office_co2`). */
  entity: string;
  /** The area id of the room the pin shows in, or null: it shows on Home. */
  room: string | null;
  /** The tile's name; null takes the name the resolver gives the entity. */
  name: string | null;
  /** The name of one of the kit's icons; null takes the one the sensor's class suggests. A name the kit does not draw falls back the same way. */
  icon: string | null;
}
export interface ResolvedConfig {
  entities: EntityMap;
  /** The config's `heat_pump`, in its order; empty without one. */
  heatPumps: HeatPumpSpec[];
  rooms: RoomSpec[];
  people: string[];
  scenes: string[];
  modes: string[];
  lightLinks: LightLink[];
  splitLightAreas: string[];
  alAreas: Record<string, string>;
  /** The Lights key (spec 51): what Back on brings back, how far back the memory looks, and the time-of-day scenes for rooms without Adaptive Lighting. */
  lightsKey: {bringBack: 'last' | 'set'; lights: string[]; rememberMs: number; scenes: {at: number; scene: string}[]};
  /** null when there is no house picture. Both are set when it is not null (one falls back to the other). */
  house: {day: string | null; night: string | null} | null;
  /** Whether the house picture is also the wallpaper (`house`, the default) or the config turned that off (`none`); the picture stays on the Home card either way. */
  wallpaper: 'house' | 'none';
  /** The anomaly notes (spec 37): on unless `anomaly_notes: false`. */
  anomalyNotes: boolean;
  /** Climate at a glance (spec 48): the comfort ranges' ends as written (null: the unit's default), the open time in minutes (null: by the season) and the contacts never counted as an opening. */
  comfort: {
    temperatureLow: number | null;
    temperatureHigh: number | null;
    humidityLow: number | null;
    humidityHigh: number | null;
    openMinutes: number | null;
    ignore: string[];
  };
  car: {name: string | null; color: string | null; battery_kwh: number | null};
  /** The `names:` block as written, or an empty record; the store's name resolver reads it. */
  names: Record<string, Record<string, string>>;
  stack: {on: boolean; sunriseOff: boolean; reminders: Reminder[]};
  /** Home says its sentence under the greeting (spec 33, the default), or the config turned it off and the line counts what needs attention. */
  homeSentence: boolean;
  /** The Morning brief (spec 34): on unless `morning_brief.enabled: false`; the sleep window's start as a decimal hour (`sleep_from`, 22 by default). */
  brief: {on: boolean; sleepFrom: number};
  /**
   * The Ask sheet's AI Task entity, the entities left out of its catalog and the https page its header's Cheat sheet icon opens (null: no icon);
   * null without the block (no button, no feature code).
   */
  ask: {entity: string; exclude: string[]; cheatSheet: string | null} | null;
  /** The door pairings of the door view (spec 32), in the config's order, the first of each door; empty without the block. */
  doorCameras: {door: string; camera: string; ms: number}[];
  /** The `climate_station` as written: an ECCC climate identifier, false for none, null to look for the nearest. */
  climateStation: string | false | null;
  /** The device tiles' `hide` (entity ids or globs) and `show` (entity ids), both empty without the block, and the percent a battery is low at, 20 without one (spec 31). */
  /**
   * `hideSensitive` is never the YAML's: the store sets it (`setSensitiveHidden`) when the house's `hide_sensitive` is on and the signed-in person is not an admin
   * (spec 41, D16), and every reader of the locks, the garage doors and gates, the alarm and the cameras leaves them out (`sensitive`, providers/entity-kinds.ts).
   */
  devices: {hide: string[]; show: string[]; batteryLow: number; hideSensitive?: boolean};
  /** The Review tab's settings (spec 45): whether Open-Meteo may stand in where Environment Canada has nothing (default yes). */
  /**
   * The Review's settings (spec 45): whether the weather may fall back to Open-Meteo, the glitch cap (25 kWh without one), and the tariff, null without
   * one (each optional amount of it 0 when left out, the first block 0 kWh).
   */
  review: {
    openMeteo: boolean;
    maxHourKwh: number;
    tariff: ReviewTariff | null;
    yearStart: number;
    /** The heat pump's kWh sensors, and those of the heat it delivered; null without `review.heat_pump`. */
    heatPump: {energy: string[]; heat: string[]} | null;
    /** The car charger's kWh sensor; null to read the Wallbox's power. */
    carCharger: string | null;
    /** `review.gas_use: hot_water_only`: all the gas is hot water and cooking. */
    gasHotWaterOnly: boolean;
    /** The household's own figures, in the config's order; one that counts against a threshold without one is left out. */
    figures: OwnFigureSpec[];
    /** The summary written by AI: the AI Task entity (`review.summary.entity`, else `ask.entity`; null with neither) and the household's own words for it (null without). */
    summary: {entity: string | null; instructions: string | null};
  };
  /** The pinned sensors in the order the config lists them; empty without the block (spec 31). */
  pins: PinSpec[];
  /**
   * The Network tab's settings (spec 27): the watched devices' entity ids in the config's order, each once; and the devices the connection map leaves out (spec 54, `network.map.hide`), device ids or display names, each once; both empty without the block.
   * `thread.names` (spec 56) is the name of each border router the integration only knows by its address, by the last 16 hex digits of it, lower case (`threadAddress`); an entry with no name or no address is dropped.
   */
  network: {watch: string[]; hide: string[]; thread: {names: Record<string, string>}};
  /** Home Assistant's own health (spec 49): on by default, the days a backup may go without a success (7), and the integrations whose updates count (`UPKEEP_PLATFORMS`). */
  upkeep: {enabled: boolean; backupOverdueDays: number; updatePlatforms: string[]};
}
/** One of the household's own figures (`review.figures`). */
export interface OwnFigureSpec {
  name: string;
  statistic: string;
  how: FigureHow;
  /** The threshold `hours_above`, `days_above` and `runs` count against; null for the others. */
  threshold: number | null;
  /** How long the statistic must stay below the threshold between two runs, in minutes (30 by default). */
  gapMinutes: number;
  /** The kit's icon to draw; null for the default. A name the kit does not draw falls back the same way. */
  icon: string | null;
}

/** What resolveConfig reads of hass.states: each entity's attributes (the friendly name). */
export type ConfigStates = Record<string, {attributes: Record<string, unknown>}>;

// ---------- the checker: what is wrong, as values ----------

/** One thing the panel could not use: where it is, which catalog message says it, and that message's values. */
export interface ConfigProblem {
  /** The place in the YAML: `rooms[1].icon`, `entities.grid_powr`, `idle_stack.reminders[0].at`. */
  path: string;
  key: MessageKey;
  values: Record<string, string | number>;
}
/** Where a value sits in the config, as superstruct reports it: the keys and list indices down to it. */
type Place = readonly (string | number)[];
/** A problem and the place resolveConfig drops to get rid of it. */
interface ProblemAt {
  at: Place;
  problem: ConfigProblem;
}

/** A place as the card shows it: `rooms[1].icon`. */
const pathOf = (at: Place): string =>
  at.reduce<string>((s, k) => (typeof k === 'number' ? `${s}[${k}]` : s ? `${s}.${k}` : k), '');
const problemAt = (at: Place, key: MessageKey, values: Record<string, string | number> = {}): ProblemAt => ({
  at,
  problem: {path: pathOf(at), key, values: {path: pathOf(at), ...values}},
});

// plain words for what a value is and what was expected, never type names: the values of a problem hold one of these
// words and the message (`config.wrongType`) chooses its wording in each language with an ICU select
type Word = 'text' | 'number' | 'yesno' | 'list' | 'block' | 'nothing' | 'other';
const WORD_OF_TYPE: Partial<Record<string, Word>> = {
  string: 'text',
  number: 'number',
  boolean: 'yesno',
  object: 'block',
};
const kindOf = (v: unknown): Word =>
  v === null || v === undefined ? 'nothing' : Array.isArray(v) ? 'list' : (WORD_OF_TYPE[typeof v] ?? 'other');

/**
 * Whether `candidate` is a plausible spelling meant by `key`, `distance` edits away: two at most, and no more than a third
 * of the longer word (one at least), so a short key is not matched to every other short key (`foo` is two edits from `lo`
 * and `low`, `temp` from `tend`, `ac` from `hi`) while `peoples`, `climat` and `grid_powr` are one edit from theirs.
 */
const plausible = (key: string, candidate: string, distance: number): boolean =>
  distance <= Math.max(1, Math.min(2, Math.floor(Math.max(key.length, candidate.length) / 3)));

/** The plausible spelling among `candidates`, the nearest first, as `git` and `npm` suggest a command. */
function nearest(key: string, candidates: readonly string[]): string | undefined {
  let best: string | undefined;
  let bestDistance = 3;
  for (const candidate of candidates) {
    const distance = editDistance(key, candidate);
    if (distance < bestDistance && plausible(key, candidate, distance)) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

/** The struct a value has: an `either` picks by the value that is there. */
function shapeOf(struct: AnyStruct, value: unknown): AnyStruct {
  let shape = struct;
  while (shape.type === 'either') shape = (shape.schema as Picker)(value);
  return shape;
}

/** The keys a block accepts where an unknown key was found: walk the schema down the failure's branch. */
function keysOfBlock(failure: Failure): string[] {
  const path = failure.path as Place;
  const branch = failure.branch as unknown[];
  let struct: AnyStruct = panelConfig;
  for (let depth = 0; depth < path.length - 1; depth++) {
    const shape = shapeOf(struct, branch[depth]);
    struct =
      shape.type === 'array' ? (shape.schema as AnyStruct) : (shape.schema as Record<string, AnyStruct>)[path[depth]];
  }
  // _panel_custom is accepted, not suggested: panel_custom is a typo of nothing we wrote
  return Object.keys(shapeOf(struct, branch[path.length - 1]).schema as object).filter(key => key !== '_panel_custom');
}

const unknownKey = (at: Place, candidates: readonly string[], plain: MessageKey = 'config.unknownKey'): ProblemAt => {
  const hint = nearest(String(at[at.length - 1]), candidates);
  return hint ? problemAt(at, 'config.unknownKeyHint', {hint}) : problemAt(at, plain);
};

function problemOf(failure: Failure): ProblemAt {
  const at = failure.path as Place;
  const value: unknown = failure.value;
  if (failure.type === 'never') return unknownKey(at, keysOfBlock(failure));
  // a required key of a block that is not there (an undefined value was dropped before the check); a list element that is
  // undefined is a wrong type of its own
  const branch = failure.branch as unknown[];
  if (value === undefined && isRecord(branch[branch.length - 2]))
    return problemAt(at.slice(0, -1), 'config.missingKey', {missing: String(at[at.length - 1])});
  if (failure.refinement === 'pattern' && (pathOf(at) === 'ask.entity' || pathOf(at) === 'review.summary.entity'))
    return problemAt(at, 'config.askNotAiTask', {got: String(value)});
  if (failure.refinement === 'pattern' && /^pins(\[\d+\])?\.entity$/.test(pathOf(at)))
    return problemAt(at, 'config.pinNotSensor', {got: String(value)});
  if (failure.refinement === 'pattern' && /^door_cameras(\[\d+\])?\.door$/.test(pathOf(at)))
    return problemAt(at, 'config.doorCameraNotDoor', {got: String(value)});
  if (failure.refinement === 'pattern' && /^door_cameras(\[\d+\])?\.camera$/.test(pathOf(at)))
    return problemAt(at, 'config.doorCameraNotCamera', {got: String(value)});
  if (failure.refinement === 'pattern' && pathOf(at) === 'ask.cheat_sheet')
    return problemAt(at, 'config.askCheatSheetNotHttps', {got: String(value)});
  if (failure.refinement === 'pattern') return problemAt(at, 'config.notATime', {got: String(value)});
  if (failure.refinement === 'min' && typeof value === 'number')
    return problemAt(at, pathOf(at) === 'review.max_hour_kwh' ? 'config.notAboveZero' : 'config.belowZero', {
      got: String(value),
    });
  if (failure.type === 'enums' && (typeof value === 'string' || typeof value === 'number'))
    return problemAt(at, 'config.notOneOf', {
      got: String(value),
      options:
        pathOf(at) === 'wallpaper'
          ? WALLPAPERS.join(', ')
          : pathOf(at) === 'review.year_start'
            ? YEAR_STARTS.join(', ')
            : /^review\.figures(\[\d+\])?\.how$/.test(pathOf(at))
              ? FIGURE_HOWS.join(', ')
              : pathOf(at) === 'lights_key.bring_back'
                ? BRING_BACKS.join(', ')
                : ROOM_ICONS.join(', '),
    });
  if (failure.type === 'enums') return problemAt(at, 'config.wrongType', {expected: 'text', got: kindOf(value)});
  if (failure.type === 'pair') return problemAt(at, 'config.notAPair');
  return problemAt(at, 'config.wrongType', {expected: WORD_OF_TYPE[failure.type] ?? 'other', got: kindOf(value)});
}

/** Every problem of a block of settings, each with the place to drop. */
function findProblems(raw: Record<string, unknown>): ProblemAt[] {
  const [error] = validate(raw, panelConfig);
  const problems = (error?.failures() ?? []).map(problemOf);
  // a figure that counts against a threshold needs one
  const figures = isRecord(raw.review) ? raw.review.figures : undefined;
  const listed = Array.isArray(figures) ? figures : figures === undefined ? [] : [figures];
  listed.forEach((figure, i) => {
    if (isRecord(figure) && THRESHOLD_HOWS.some(how => how === figure.how) && figure.threshold === undefined)
      problems.push(
        problemAt(Array.isArray(figures) ? ['review', 'figures', i] : ['review', 'figures'], 'config.missingKey', {
          missing: 'threshold',
        }),
      );
  });
  problems.push(...doorCameraProblems(raw.door_cameras), ...comfortProblems(raw.comfort));
  // a sleep window's start the pattern lets through that is no time of day (25:00, 7:60)
  const sleepFrom = isRecord(raw.morning_brief) ? raw.morning_brief.sleep_from : undefined;
  if (typeof sleepFrom === 'string' && TIME_OF_DAY.test(sleepFrom) && decimalHour(sleepFrom) === null)
    problems.push(problemAt(['morning_brief', 'sleep_from'], 'config.notATime', {got: sleepFrom}));
  // a time-of-day scene whose `at` the pattern lets through that is no time of day
  const keyScenes = isRecord(raw.lights_key) ? asList(raw.lights_key.scenes) : [];
  keyScenes.forEach((entry, i) => {
    const at = isRecord(entry) ? entry.at : undefined;
    if (typeof at === 'string' && TIME_OF_DAY.test(at) && decimalHour(at) === null)
      problems.push(problemAt(['lights_key', 'scenes', i, 'at'], 'config.notATime', {got: at}));
  });
  // the entity keys are a list of names, not a schema: both spellings are accepted, nothing else, and only the heat pumps are a list
  if (isRecord(raw.entities))
    for (const [key, value] of Object.entries(raw.entities)) {
      if (!ENTITY_KEYS.includes(key)) problems.push(unknownKey(['entities', key], ENTITY_KEYS, 'config.unknownEntity'));
      else if (Array.isArray(value) && !HEAT_PUMP_KEYS.includes(key))
        problems.push(problemAt(['entities', key], 'config.wrongType', {expected: 'text', got: 'list'}));
    }
  return problems;
}

/**
 * What the schema cannot say of the door pairings, each with the value in its message: a duration outside 10 to 120 seconds, and a door paired again
 * (the first pairing is kept, so `prune` drops the later one).
 */
function doorCameraProblems(written: unknown): ProblemAt[] {
  const listed = Array.isArray(written) ? written : written === undefined ? [] : [written];
  const at = (i: number, key: string): Place =>
    Array.isArray(written) ? ['door_cameras', i, key] : ['door_cameras', key];
  const seen = new Set<unknown>();
  const problems: ProblemAt[] = [];
  listed.forEach((pairing, i) => {
    if (!isRecord(pairing)) return;
    const {seconds, door} = pairing;
    if (typeof seconds === 'number' && !(seconds >= DOOR_SECONDS.min && seconds <= DOOR_SECONDS.max))
      problems.push(problemAt(at(i, 'seconds'), 'config.doorCameraSeconds', {got: String(seconds)}));
    if (typeof door !== 'string') return;
    if (seen.has(door)) problems.push(problemAt(at(i, 'door'), 'config.doorCameraDuplicate', {got: door}));
    seen.add(door);
  });
  return problems;
}

/** The longest open time `comfort.open_minutes` may ask for, in minutes. */
export const OPEN_MINUTES = {min: 1, max: 60} as const;

/**
 * What the schema cannot say of the comfort block, each with the value in its message: a pair whose low is not under its high (the high is dropped, and the pair
 * is the default pair), a humidity outside 0 to 100, and an open time outside 1 to 60 minutes.
 */
function comfortProblems(written: unknown): ProblemAt[] {
  if (!isRecord(written)) return [];
  const problems: ProblemAt[] = [];
  const number = (key: string): number | null => (typeof written[key] === 'number' ? written[key] : null);
  for (const [kind, limit] of [
    ['temperature', null],
    ['humidity', [0, 100]],
  ] as const) {
    const low = number(`${kind}_low`);
    const high = number(`${kind}_high`);
    for (const [key, value] of [
      [`${kind}_low`, low],
      [`${kind}_high`, high],
    ] as const)
      if (limit && value !== null && !(value >= limit[0] && value <= limit[1]))
        problems.push(
          problemAt(['comfort', key], 'config.comfortHumidity', {path: `comfort.${key}`, got: String(value)}),
        );
    if (low !== null && high !== null && !(low < high) && !(limit && (low < limit[0] || high > limit[1])))
      problems.push(
        problemAt(['comfort', `${kind}_high`], 'config.comfortPair', {
          path: `comfort.${kind}_high`,
          low: String(low),
          high: String(high),
        }),
      );
  }
  const minutes = number('open_minutes');
  if (minutes !== null && !(minutes >= OPEN_MINUTES.min && minutes <= OPEN_MINUTES.max))
    problems.push(problemAt(['comfort', 'open_minutes'], 'config.comfortMinutes', {got: String(minutes)}));
  return problems;
}

/**
 * What is wrong with `raw`, the `config:` block under `panel_custom:`: unknown settings (with the spelling meant, when it
 * is near), values of the wrong type, an icon outside the list, a link without two cards, a time that is not HH:MM, a
 * required setting that is missing. A value that is not a block of settings counts as empty. Never throws.
 */
export function checkConfig(raw: unknown): ConfigProblem[] {
  return isRecord(raw) ? findProblems(defined(raw) as Record<string, unknown>).map(f => f.problem) : [];
}

/**
 * What the house says against the settings that name an entity of it: the `ask` entity is not there, an `ask.exclude` id is not, a paired door or
 * camera is not (spec 32: the pairing is inert until it appears), a watched device is not (spec 27: it has no row). A warning, not a refusal: the setting still applies. `states` is the house's
 * (`hass.states`); the card shows these beside `checkConfig`'s. A pairing is named by its place in the resolved list. Never throws.
 */
export function checkHouse(
  config: Pick<ResolvedConfig, 'ask' | 'doorCameras' | 'network'>,
  states: Record<string, unknown>,
): ConfigProblem[] {
  const {ask, doorCameras, network} = config;
  const problems: ConfigProblem[] = [];
  const missing = (at: Place, key: MessageKey, entity: string) => problems.push(problemAt(at, key, {entity}).problem);
  if (ask) {
    if (!Object.hasOwn(states, ask.entity)) missing(['ask', 'entity'], 'config.askMissingEntity', ask.entity);
    ask.exclude.forEach((id, i) => {
      if (!Object.hasOwn(states, id)) missing(['ask', 'exclude', i], 'config.askUnknownExclude', id);
    });
  }
  doorCameras.forEach(({door, camera}, i) => {
    for (const [key, id] of [
      ['door', door],
      ['camera', camera],
    ] as const)
      if (!Object.hasOwn(states, id)) missing(['door_cameras', i, key], 'config.doorCameraMissingEntity', id);
  });
  network.watch.forEach((id, i) => {
    if (!Object.hasOwn(states, id)) missing(['network', 'watch', i], 'config.networkWatchMissing', id);
  });
  return problems;
}

// ---------- pruning: the tolerant reader ----------

/**
 * A copy without the settings whose value is `undefined`: a setting that is not there. YAML has no undefined (an empty
 * value is null, which clears an entity); a script that builds a config can leave one, and it must not cost the block.
 */
const defined = (node: unknown): unknown =>
  Array.isArray(node)
    ? node.map(defined)
    : isRecord(node)
      ? Object.fromEntries(
          Object.entries(node)
            .filter(([, v]) => v !== undefined)
            .map(([k, v]) => [k, defined(v)]),
        )
      : node;

/** A copy without the holes `delete` leaves in a list. Anything that is not a list or a block is kept as it is. */
const withoutHoles = (node: unknown): unknown =>
  Array.isArray(node)
    ? node.filter(() => true).map(withoutHoles)
    : isRecord(node)
      ? Object.fromEntries(Object.entries(node).map(([k, v]) => [k, withoutHoles(v)]))
      : node;

const valueAt = (node: unknown, key: string | number): unknown => (isObject(node) ? node[key] : undefined);

/**
 * `raw` without what `checkConfig` reports: a bad leaf, a bad list element, an unknown key. Dropping a leaf can leave its
 * block without a required key, which the next round drops in turn; three rounds are more than any config needs.
 */
function prune(raw: Record<string, unknown>): PanelConfig {
  let data = defined(raw);
  for (let round = 0; round < 3; round++) {
    const problems = findProblems(data as Record<string, unknown>);
    if (problems.length === 0) break;
    for (const {at} of problems) {
      const parent = at.slice(0, -1).reduce(valueAt, data);
      if (isObject(parent)) delete parent[at[at.length - 1]];
    }
    data = withoutHoles(data);
  }
  // what the schema accepts is a PanelConfig; the compiler cannot follow a prune that far
  return data as PanelConfig;
}

/**
 * The config without what `checkConfig` reports, as the resolver reads it: what Import saves (spec 42), so the saved options start with no problem. `raw` that is
 * not a block is an empty config. The value given is not changed.
 */
export function pruneConfig(raw: unknown): PanelConfig {
  return prune(isRecord(raw) ? raw : {});
}

// ---------- the resolver ----------

/**
 * The last 16 hex digits of a Thread address as the config keys them (lower case, with no colons or dashes); null when the text holds fewer than 16. The Thread RSSI integration names an
 * address it cannot name `? 3a1f...` with the 16 digits of an extended address, so a name the household gives is looked up by the same 16.
 */
export function threadAddress(text: string): string | null {
  const hex = text.toLowerCase().replace(/[^0-9a-f]/g, '');
  return hex.length >= 16 ? hex.slice(-16) : null;
}

/** `network.thread.names` as the resolver keeps it: each key reduced to its 16 digits, each name trimmed; an entry that has neither is left out. */
function threadNames(raw: Record<string, string> | undefined): Record<string, string> {
  const names: Record<string, string> = {};
  for (const [key, name] of Object.entries(raw ?? {})) {
    const address = threadAddress(key);
    if (address && name.trim()) names[address] = name.trim();
  }
  return names;
}

// a room: its thermostat, and the sensors that hold its temperature, setpoint and heating power history
// (by default the thermostat's own name plus _temperature / _target_temperature / _power, which is how Hilo names them)
function roomSpec(r: Infer<typeof room>, states: ConfigStates): RoomSpec {
  const settings: Partial<Exclude<typeof r, string>> & {climate: string} = typeof r === 'string' ? {climate: r} : r;
  const thermostat = settings.climate.replace(/^climate\./, '');
  const friendlyName = states[settings.climate]?.attributes?.friendly_name;
  const name = settings.name ?? null;
  return {
    k: settings.key || thermostat.replace(/^thermostat_/, ''),
    explicitKey: settings.key || null,
    n: name,
    icon: settings.icon ?? guessIcon(name || friendlyName || thermostat),
    explicitIcon: settings.icon ?? null,
    image: settings.image?.trim() || null,
    climate: settings.climate,
    temp: settings.temperature || `sensor.${thermostat}_temperature`,
    target: settings.target || `sensor.${thermostat}_target_temperature`,
    power: settings.power || `sensor.${thermostat}_power`,
  };
}

/** A meter step above this in one hour is a glitch, without `review.max_hour_kwh` (spec 45). */
export const DEFAULT_MAX_HOUR_KWH = 25;
/** How long a statistic must stay below its threshold between two runs of a household's own figure, in minutes, when `gap_minutes` is left out. */
export const DEFAULT_GAP_MINUTES = 30;

/** The `review.tariff` block resolved: every amount a number. */
export interface ReviewTariff {
  price: number;
  firstKwhPerDay: number;
  firstPrice: number;
  fixedPerDay: number;
  fixedPerMonth: number;
}

const tariffOf = (written: Infer<typeof tariff> | undefined): ReviewTariff | null =>
  written
    ? {
        price: written.price,
        firstKwhPerDay: written.first_kwh_per_day ?? 0,
        firstPrice: written.first_price ?? written.price,
        fixedPerDay: written.fixed_per_day ?? 0,
        fixedPerMonth: written.fixed_per_month ?? 0,
      }
    : null;

/** The percent a battery is low at: the config's `devices.battery_low` when it is a percent from 1 to 99, else the default 20 (spec 31). */
const DEFAULT_BATTERY_LOW = 20;
const batteryLowOf = (percent: number | undefined): number =>
  percent !== undefined && percent >= 1 && percent <= 99 ? percent : DEFAULT_BATTERY_LOW;

/** The days a backup may go without a success before it is overdue (spec 49), and the integrations whose updates are Home Assistant's own software. */
export const UPKEEP_OVERDUE_DAYS = 7;
export const UPKEEP_PLATFORMS = ['hassio', 'marketplace', 'hacs'] as const;
/** The days an automatic backup may go unsuccessful: the config's `upkeep.backup_overdue_days` when it is a whole number from 1 to 60, else 7. */
const backupOverdueDaysOf = (days: number | undefined): number =>
  days !== undefined && Number.isInteger(days) && days >= 1 && days <= 60 ? days : UPKEEP_OVERDUE_DAYS;

/** The station as the resolver keeps it: the identifier as text (a number is one YAML wrote unquoted), false for none, else null. */
const climateStationOf = (station: string | number | false | undefined): string | false | null => {
  if (typeof station === 'number') return Number.isFinite(station) ? String(station) : null;
  return station === false ? false : station || null;
};

const asList = <T>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
// a person's first name from the friendly name discovery found: String() of it, as the old resolver read it
const firstWord = (s: unknown): string => {
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- the old resolver's coercion, kept: discovery keeps every rule
  const name = String(s || '');
  return name.trim().split(/\s+/)[0];
};

/** The door pairings as the panel runs them: in the config's order, the first of each door (the check named the others), the duration in milliseconds. */
function doorCamerasOf(written: PanelConfig['door_cameras']): ResolvedConfig['doorCameras'] {
  const pairings: ResolvedConfig['doorCameras'] = [];
  for (const {door, camera, seconds} of asList(written))
    if (!pairings.some(p => p.door === door))
      pairings.push({door, camera, ms: (seconds ?? DOOR_SECONDS.default) * 1000});
  return pairings;
}

/**
 * panel.config and the house's states → the settings the panel runs with. It runs on the config without what
 * `checkConfig` reports, so a bad setting takes its default and the rest applies.
 * @param raw panel.config: a value that is not a block of settings counts as empty
 * @param states hass.states
 */
export function resolveConfig(raw: unknown, states?: ConfigStates | null): ResolvedConfig {
  const cfg = prune(isRecord(raw) ? raw : {});
  const all: ConfigStates = states ?? {};
  const ids = Object.keys(all),
    has = (id: string) => !!all[id];
  const entities: EntityMap = {...DEFAULT_ENTITIES};
  const given: Record<string, string | null> = {};
  const pumps = new Set<string>();
  for (const [k, v] of Object.entries(cfg.entities ?? {})) {
    if (HEAT_PUMP_KEYS.includes(k)) for (const id of asList(v)) if (id) pumps.add(id);
    const key = ENTITY_ALIAS[k] || k;
    if (key in entities && !Array.isArray(v)) given[key] = v || null;
  }
  const heatPumps = [...pumps].map((climate, i): HeatPumpSpec => ({key: i === 0 ? 'hp' : `hp:${climate}`, climate}));
  // weather: the configured entity, else the first weather entity (forecast entities first)
  entities.weather =
    given.weather !== undefined
      ? given.weather
      : ids.find(i => /^weather\..+_forecast$/.test(i)) || ids.find(i => i.startsWith('weather.')) || null;
  const town = entities.weather && (entities.weather.match(/^weather\.(.+?)(?:_forecast)?$/) || [])[1];
  if (town)
    for (const [k, suf] of Object.entries(EC_SUFFIX) as [EntityKey, string][]) {
      const id = `sensor.${town}_${suf}`;
      if (has(id)) entities[k] = id;
    }
  // Hilo's gateway sensor is sensor.hilo_gateway, or _2 after the integration was added twice
  // (it still holds the default here: the config's own value, which may clear it, is applied just below)
  if (!has(DEFAULT_ENTITIES.gateway))
    entities.gateway = ids.find(i => /^sensor\.hilo_gateway(_\d+)?$/.test(i)) || entities.gateway;
  // the charge-now helper of the EV charging package, when the house has it
  if (has('input_boolean.ev_charge_now')) entities.wbChargeNow = 'input_boolean.ev_charge_now';
  if (has('input_boolean.ev_night_charge')) entities.wbNight = 'input_boolean.ev_night_charge';
  Object.assign(entities, given);
  // rooms: the configured list, else every thermostat except the heat pumps
  const rooms = (cfg.rooms ? asList(cfg.rooms) : ids.filter(i => i.startsWith('climate.') && !pumps.has(i)).sort())
    .filter(Boolean)
    .map(r => roomSpec(r, all));
  // people shown in who's home: the configured first names, else each person entity's first name
  const people = cfg.people
    ? asList(cfg.people)
    : ids
        .filter(i => i.startsWith('person.'))
        .map(i => firstWord(all[i].attributes?.friendly_name))
        .filter(Boolean);
  const image = cfg.house_image;
  const house =
    typeof image === 'string'
      ? {day: image, night: image}
      : image
        ? {day: image.day || image.night || null, night: image.night || image.day || null}
        : null;
  const kwh = cfg.car?.battery_kwh ?? 0;
  return {
    entities,
    heatPumps,
    rooms,
    people,
    scenes: asList(cfg.scenes), // scene order; scenes not listed follow alphabetically
    modes: asList(cfg.modes), // input_booleans shown as on/off routine tiles beside the scenes
    // pairs of light cards that can move together: [a, b] or {lights: [a, b], switch: input_boolean.x}; a card is an area id or a light entity
    lightLinks: asList(cfg.light_links).map(l =>
      Array.isArray(l) ? {keys: l, sw: null} : {keys: l.lights, sw: l.switch || null},
    ),
    splitLightAreas: asList(cfg.split_light_areas), // HA areas whose light groups each get their own tile
    alAreas: {...cfg.adaptive_lighting_areas},
    lightsKey: {
      bringBack: cfg.lights_key?.bring_back ?? 'last',
      lights: asList(cfg.lights_key?.lights),
      rememberMs: (cfg.lights_key?.remember_hours ?? 24) * 3_600_000,
      scenes: asList(cfg.lights_key?.scenes)
        .flatMap(({at, scene}) => {
          const hour = decimalHour(at);
          return hour === null ? [] : [{at: Math.round(hour * 60), scene}];
        })
        .sort((a, b) => a.at - b.at),
    },
    house: house && house.day ? house : null,
    wallpaper: cfg.wallpaper === 'none' ? 'none' : 'house',
    anomalyNotes: cfg.anomaly_notes !== false,
    comfort: {
      temperatureLow: cfg.comfort?.temperature_low ?? null,
      temperatureHigh: cfg.comfort?.temperature_high ?? null,
      humidityLow: cfg.comfort?.humidity_low ?? null,
      humidityHigh: cfg.comfort?.humidity_high ?? null,
      openMinutes: cfg.comfort?.open_minutes ?? null,
      ignore: [...new Set(asList(cfg.comfort?.ignore))],
    },
    // a name (or an id) to one name per language; the name resolver in the core reads it
    names: cfg.names ?? {},
    climateStation: climateStationOf(cfg.climate_station),
    devices: {
      hide: asList(cfg.devices?.hide),
      show: asList(cfg.devices?.show),
      batteryLow: batteryLowOf(cfg.devices?.battery_low),
    },
    upkeep: {
      enabled: cfg.upkeep?.enabled !== false,
      backupOverdueDays: backupOverdueDaysOf(cfg.upkeep?.backup_overdue_days),
      updatePlatforms: cfg.upkeep?.update_platforms ? asList(cfg.upkeep.update_platforms) : [...UPKEEP_PLATFORMS],
    },
    review: {
      openMeteo: cfg.review?.open_meteo !== false,
      maxHourKwh: cfg.review?.max_hour_kwh ?? DEFAULT_MAX_HOUR_KWH,
      tariff: tariffOf(cfg.review?.tariff),
      yearStart: cfg.review?.year_start ?? 1,
      heatPump: cfg.review?.heat_pump
        ? {energy: asList(cfg.review.heat_pump.energy), heat: asList(cfg.review.heat_pump.heat)}
        : null,
      carCharger: cfg.review?.car?.charger || null,
      gasHotWaterOnly: cfg.review?.gas_use === 'hot_water_only',
      figures: asList(cfg.review?.figures).flatMap((f): OwnFigureSpec[] =>
        THRESHOLD_HOWS.includes(f.how) && f.threshold === undefined
          ? []
          : [
              {
                name: f.name,
                statistic: f.statistic,
                how: f.how,
                threshold: f.threshold ?? null,
                gapMinutes: f.gap_minutes ?? DEFAULT_GAP_MINUTES,
                icon: f.icon?.trim() || null,
              },
            ],
      ),
      summary: {
        entity: cfg.review?.summary?.entity || cfg.ask?.entity || null,
        instructions: cfg.review?.summary?.instructions?.trim() || null,
      },
    },
    pins: asList(cfg.pins).map(p => ({
      entity: p.entity,
      room: p.room?.trim() || null,
      name: p.name?.trim() || null,
      icon: p.icon?.trim() || null,
    })),
    ask: cfg.ask
      ? {entity: cfg.ask.entity, exclude: asList(cfg.ask.exclude), cheatSheet: cfg.ask.cheat_sheet ?? null}
      : null,
    doorCameras: doorCamerasOf(cfg.door_cameras),
    network: {
      watch: [...new Set(asList(cfg.network?.watch))],
      hide: [
        ...new Set(
          asList(cfg.network?.map?.hide)
            .map(entry => entry.trim())
            .filter(Boolean),
        ),
      ],
      thread: {names: threadNames(cfg.network?.thread?.names)},
    },
    car: {
      name: cfg.car?.name || null,
      color: cfg.car?.color || null,
      battery_kwh: kwh > 0 ? kwh : null,
    },
    homeSentence: cfg.home_sentence !== false,
    brief: {
      on: cfg.morning_brief?.enabled !== false,
      sleepFrom: decimalHour(cfg.morning_brief?.sleep_from ?? '') ?? DEFAULT_SLEEP_FROM,
    },
    // the idle clock's smart stack: off turns it off; sunrise_lights_off names the sunrise card for a house whose lights go off at sunrise;
    // reminders are {at: 'HH:MM', title, text, lead (minutes before, 30 by default)}
    stack: {
      on: cfg.idle_stack?.enabled !== false,
      sunriseOff: cfg.idle_stack?.sunrise_lights_off === true,
      reminders: asList(cfg.idle_stack?.reminders).map(r => ({
        at: r.at.trim(),
        title: r.title || 'Reminder',
        text: r.text || '',
        lead: r.lead || 30,
      })),
    },
  };
}
