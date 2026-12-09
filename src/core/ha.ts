// The panel's own types for what Home Assistant answers: the replies of the API client, one per message it sends.
// Pattern: anti-corruption layer in type form (Evans, Domain-Driven Design); each type is what the panel reads, not Home
// Assistant's whole schema, and the client fills it at the edge (times in milliseconds, history in camelCase).
// Must not: import at runtime (a type import is erased), hold any value, or grow a field the panel does not read.
import type {LayoutClass, SavedLayout} from './layout.ts';
import type {Look} from './look.ts';

/** The recorder's statistics periods of a fixed length: the length of one bucket of a statistic. */
export type StatisticsPeriod = '5minute' | 'hour' | 'day';

/** The recorder's calendar periods, whose buckets differ in length (a week starts on Monday, a month on its 1st, in the house's zone); the Review reads them (spec 45). */
export type CalendarPeriod = 'week' | 'month';

/** One bucket of a statistic (`recorder/statistics_during_period`); times are milliseconds since the epoch. */
export interface StatisticRow {
  start: number;
  end: number;
  mean?: number | null;
  min?: number | null;
  max?: number | null;
  change?: number | null;
  sum?: number | null;
  state?: number | null;
}

/** One state of an entity's history (`history/history_during_period`), from either the minimal or the full shape. */
export interface HistoryPoint {
  state: string;
  /** Milliseconds since the epoch. */
  lastUpdated: number;
  /** Milliseconds since the epoch. */
  lastChanged: number;
  /** Absent in a minimal reply, except on the first point of each entity. */
  attributes?: Record<string, unknown>;
}

/** What a light's tile can be drawn as: the four kinds of fixture an admin chooses among (a suspended light, a recessed one, a lamp, a wall lamp). */
export type LightType = 'suspended' | 'recessed' | 'lamp' | 'wall';

/** What a room's heater can be drawn as: the four pictures an admin chooses among (a name of the panel's drawn objects, which `src/ui/object-keys.ts` holds). */
export type HeaterPicture = 'baseboard' | 'convector' | 'radiator' | 'thermostat';

/**
 * The panel's value in the signed-in person's frontend user data (key `home_panel`, spec 41, ADR 0050): what follows that person from one
 * device to the next. `layouts` has the house's shape (`PanelSystemData`), for a page the person arranged for themselves alone.
 */
export interface PanelUserData {
  look?: Partial<Look>;
  layouts?: PanelSystemData['layouts'];
  /** The release whose news this person has seen (spec 42, Install 16): What's new shows what came after it, and a person with none only has this recorded. Read by `parseUserData`. */
  seen_version?: string;
  /** The person has been through the tour, or skipped it (spec 42, Install 15): `done`, written on its last step or on Skip. Read by `parseUserData`. */
  tour?: 'done';
  /** How the person sees a dashboard's things, by page (`climate: 'list'`): a page with none shows tiles. Read by `parseUserData` with `parseViews` (`core/page-view.ts`). */
  views?: Partial<Record<string, 'list'>>;
}

/** The panel's value in Home Assistant's frontend system data (key `home_panel`). */
export interface PanelSystemData {
  light_order?: string[] | null;
  light_links?: string[][];
  /** The saved layout of each page (`home`, `lights`, `room:<area>`, `page:<id>`) by class. Read by `parseSystemData`. */
  layouts?: Record<string, Partial<Record<LayoutClass, SavedLayout>>>;
  /** The dock's order and the sections hidden from it. */
  dock?: {order: string[]; hidden: string[]};
  /** The house's custom pages, up to eight. */
  pages?: {id: string; name: string; icon: string}[];
  /** The picture each room's heater is drawn as, by the Climate item's key, chosen by an admin and the same on every screen. Read by `parseSystemData`. */
  pictures?: Record<string, HeaterPicture>;
  /** The kind of fixture each Lights tile is drawn as, by the tile's key, chosen by an admin and the same on every screen. Read by `parseSystemData`. */
  light_types?: Record<string, LightType>;
  /** The Home Assistant user ids whose screens only look (spec 41, ADR 0052), named by an admin under People. Read by `parseSystemData`; an admin listed here is not look-only (`lookOnly`). */
  look_only?: string[];
  /** The house's look (spec 41, D5, ADR 0050): what a person who has chosen nothing sees, saved by an admin. Read by `parseSystemData` with `parseLook`. */
  look?: Partial<Look>;
  /**
   * Locks, garage doors and gates, the alarm and cameras are left off the screens of everyone who is not an admin (spec 41, D16, ADR 0052): a courtesy of the
   * interface, not access control. Read by `parseSystemData`; an admin sees everything, always.
   */
  hide_sensitive?: boolean;
  /** The version of the panel at which an admin closed the welcome sheet (spec 42, Install 14): the house is welcomed once, whatever the version. Read by `parseSystemData`. */
  welcomed?: string;
}

/** A person Home Assistant knows, as People lists them (`config/auth/list`, read by the API client): never a system user, never an inactive one. */
export interface PanelUser {
  id: string;
  name: string;
  /** In Home Assistant's administrators' group, or its owner: never look-only. */
  admin: boolean;
}

/** What Home Assistant says of an integration (`manifest/list`, read by the API client): the domain, how it reaches its devices (`iot_class`: `cloud_push`, `local_polling`, ...; null when it names none) and the integrations it depends on. */
export interface IntegrationManifest {
  domain: string;
  iotClass: string | null;
  dependencies: string[];
}

/** A summary of the Review written by AI and kept for every screen of the house (spec 45, Review 17): the observations' hash, the language, the text and when it was written. */
export interface ReviewSummaryEntry {
  hash: string;
  lang: string;
  text: string;
  /** When it was written, ms since the epoch. */
  at: number;
}

/** The Review's value in the frontend's system data (key `home_panel_review`): a kept summary for each period, by its key (`2026-10`). */
export type ReviewSummaryData = Record<string, ReviewSummaryEntry>;

/** The saved options in Home Assistant's frontend system data (key `home_panel_config`, ADR 0054): a version the panel reads and the config as the schema types it. */
export interface SavedConfigData {
  version: number;
  config: Record<string, unknown>;
}

/** One run in the list of automation traces (`trace/list`). */
export interface TraceSummary {
  item_id: string;
  run_id: string;
  timestamp: {start: string; finish?: string | null};
  state: string;
  script_execution?: string;
  last_step?: string;
  trigger?: string;
  error?: string;
}

/** One step of a trace: when it ran, what it decided and how it failed. */
export interface TraceStep {
  timestamp?: string;
  result?: Record<string, unknown>;
  error?: string;
  [field: string]: unknown;
}

/** A full trace (`trace/get`): the fields the flow drawing reads, the rest left `unknown`. */
export interface Trace {
  trace?: Record<string, TraceStep[]>;
  timestamp?: {start: string; finish?: string | null};
  last_step?: string;
  state?: string;
  script_execution?: string;
  error?: string;
  [field: string]: unknown;
}

/** An automation's configuration (`automation/config`): free-form, read by the flow drawing. */
export type AutomationConfig = Record<string, unknown>;

/** One Lovelace resource (`lovelace/resources`). */
export interface LovelaceResource {
  id: string;
  url: string;
  type: string;
}

/** One entry of a weather forecast (`weather/subscribe_forecast`). */
export interface ForecastEntry {
  datetime: string;
  condition?: string;
  temperature?: number;
  templow?: number;
  precipitation?: number;
  precipitation_probability?: number;
  wind_speed?: number;
  is_daytime?: boolean;
}

/**
 * One event of a calendar's agenda (`calendar/event/subscribe`), read at the edge: a timed event is two instants in milliseconds; an all-day one is
 * two day keys (`2026-12-02`, the end the day after its last day, as Home Assistant writes it), since a whole day belongs to no zone until it is shown.
 */
export type AgendaEvent = {uid: string | null; summary: string; location: string | null} & (
  {allDay: false; start: number; end: number} | {allDay: true; startDay: string; endDay: string}
);

/** One field of the structure an AI Task is asked to fill (`ai_task.generate_data`'s `structure`); the selector is a Home Assistant selector. */
export interface AiTaskField {
  selector: Record<string, unknown>;
  description?: string;
  required?: boolean;
}

/** The shape asked of an AI Task's reply, keyed by field name; the names stay the wire's. */
export type AiTaskStructure = Record<string, AiTaskField>;

/** A source's power sensor(s) in the energy dashboard: one signed sensor (positive is importing, producing or discharging; `inverted` when the house's sensor counts the other way), or one per direction. */
export type PowerRate =
  {kind: 'signed'; stat: string; inverted: boolean} | {kind: 'split'; from: string | null; to: string | null};

/** A metered flow of the energy dashboard: its energy (or volume) statistic, its cost statistic (or compensation, for an export) and a fixed price when one is set. */
export interface MeterSource {
  stat: string;
  cost: string | null;
  price: number | null;
}

/** The energy dashboard's settings (`energy/get_prefs`), as the Review reads them (spec 45); `NO_ENERGY_SOURCES` when the dashboard was never set up. */
export interface EnergySources {
  grid: {imports: MeterSource[]; exports: MeterSource[]; power: PowerRate[]};
  solar: {stat: string; name: string | null; power: PowerRate | null}[];
  batteries: {
    name: string | null;
    charge: string[];
    discharge: string[];
    soc: string | null;
    power: PowerRate | null;
  }[];
  water: MeterSource[];
  gas: MeterSource[];
  /** The individual devices; `parent` is the device whose statistic already includes this one's. */
  devices: {stat: string; name: string | null; parent: string | null}[];
}
