// The API client: the one typed door to Home Assistant, a method per message the panel sends and the reply as its own type.
// Pattern: port and gateway (Cockburn, Hexagonal Architecture; Fowler, Patterns of Enterprise Application Architecture)
// over an anti-corruption layer (Evans, Domain-Driven Design): the wire is read into the panel's types here and nowhere else.
// Time fields become milliseconds and shapes are typed at the edge; field names stay the wire's (item_id, light_order).
// It is the one guard of look-only (ADR 0052): told by the shell that the screen only looks, `runService` refuses with a `LookOnly` and sends nothing.
// Must not: let a caller parse a wire shape, cache, retry or batch, touch the DOM, read a global to learn it is look-only, or be bypassed (ESLint forbids callWS).
import type {
  AgendaEvent,
  AiTaskStructure,
  AutomationConfig,
  CalendarPeriod,
  EnergySources,
  ForecastEntry,
  HistoryPoint,
  IntegrationManifest,
  LovelaceResource,
  PanelSystemData,
  PanelUser,
  ReviewSummaryData,
  PanelUserData,
  SavedConfigData,
  StatisticRow,
  StatisticsPeriod,
  Trace,
  TraceSummary,
} from './ha.ts';
import {readEnergyPrefs} from './energy-prefs.ts';
import type {PanelHass} from './hass.ts';
import type {PanelStore} from './store.ts';

/** The unit every energy statistic is asked in, which `statistics` below sets in its `units` (the test of record-fixture pins the two together): a meter that counts in Wh in the house still arrives in kWh. */
export const METER_UNIT = 'kWh';

/** What Home Assistant lists an AI Task as when the caller names none; the recorded-model command (scripts/ask-record.mjs) sends the same name, so a model sees what it sees in the panel. */
export const DEFAULT_TASK_NAME = 'Home panel';

/** Why a call failed, as Home Assistant words it: it rejects with `{code, message}`, not an Error; the message, else the code, else the value. */
export const rejectionReason = (error: unknown): string => {
  const rejection = error as {message?: unknown; code?: unknown} | null;
  return String(rejection?.message || rejection?.code || error);
};

/** A reply arrived under a different config than the call was made under: the panel was reconfigured in between. */
export class StaleReply extends Error {
  readonly requested: number;
  readonly current: number;
  constructor(requested: number, current: number) {
    super(`The reply belongs to config generation ${requested}, and the panel is at ${current}`);
    this.name = 'StaleReply';
    this.requested = requested;
    this.current = current;
  }
}

/** The screen only looks (ADR 0052): the command was not sent. A sibling of `StaleReply`; the command runner says it in a toast. */
export class LookOnly extends Error {
  constructor() {
    super('This screen only looks: the command was not sent');
    this.name = 'LookOnly';
  }
}

/** The caller stopped waiting: its signal aborted. Home Assistant is not told, a service call cannot be cancelled there. */
export class Cancelled extends Error {
  constructor() {
    super('The caller stopped waiting for the reply');
    this.name = 'Cancelled';
  }
}

/** The forecast kinds `weather/subscribe_forecast` serves. */
export type ForecastType = 'daily' | 'hourly' | 'twice_daily';

/** One item of a to-do list, as `todo/item/subscribe` sends it and the panel reads it. */
export interface TodoItem {
  /** What `todo.update_item` names the item by. */
  uid: string;
  summary: string;
  /** Its status is `completed`; any other status (`needs_action`) is an item left to do. */
  done: boolean;
  /** Its due date (`2026-12-02`) or moment (`2026-12-02T15:00:00-05:00`), as Home Assistant writes it; null when it has none. */
  due: string | null;
}

/** One repair Home Assistant has waiting (`repairs/list_issues`), as the panel reads it: ignored and dismissed ones are never read. */
export interface RepairIssue {
  /** The integration that raised it. */
  domain: string;
  /** Its id within the integration (`issue_id`). */
  id: string;
  /** Home Assistant's severity; an unknown one reads as `warning`. */
  severity: 'critical' | 'error' | 'warning';
  /** When it was raised, in milliseconds; 0 when the wire has no date. */
  created: number;
}

export interface ReadOptions {
  /** False takes the reply whatever the config did meanwhile; true (the default) rejects with a StaleReply. */
  stale?: boolean;
}

export interface GenerateOptions extends ReadOptions {
  /** Aborting it rejects the call with a Cancelled; a reply that comes later is dropped. The caller's timeout is this signal. */
  signal?: AbortSignal;
  /** What Home Assistant lists the task as (default: Home panel); the feature that asks names its own. */
  taskName?: string;
}

/** How long a calendar has to send its first message. */
export const CALENDAR_TIMEOUT_MS = 15_000;

export interface CalendarOptions extends ReadOptions {
  /** Aborting it rejects the call with a Cancelled and lets go of the subscription. A calendar that does not answer in time rejects too. */
  signal?: AbortSignal;
}

export interface HistoryOptions {
  /** Home Assistant's minimal response: states without attributes, except the first of each entity. */
  minimal: boolean;
  /** False asks Home Assistant to leave the attributes out altogether. */
  attributes: boolean;
  end?: Date;
}

export interface PanelApi {
  /** Statistics of the given ids (empty and missing ids dropped, repeated ids asked once); `{}` and no message when none are left. */
  statistics(
    ids: readonly (string | null | undefined)[],
    period: StatisticsPeriod | CalendarPeriod,
    start: Date,
    types: readonly string[],
    end?: Date,
  ): Promise<Record<string, StatisticRow[]>>;
  history(ids: readonly string[], start: Date, options: HistoryOptions): Promise<Record<string, HistoryPoint[]>>;
  /**
   * What is stored under the key, or null when nothing is. System data does not depend on the panel's config, so a
   * caller that reads it for that reason passes `{stale: false}` and gets the reply whatever the config did meanwhile.
   * It is the RAW value, so a save can write back what a newer panel put there; read it through `parseSystemData`.
   */
  getSystemData(key: string, options?: ReadOptions): Promise<PanelSystemData | null>;
  /** Stores `value` under the key; null empties it, as Return to YAML does with the saved options (Home Assistant keeps no key that a null cannot stand for). */
  setSystemData(key: string, value: PanelSystemData | ReviewSummaryData | SavedConfigData | null): Promise<void>;
  /**
   * What the signed-in person's frontend user data holds under the key (`frontend/get_user_data`), or null when nothing is: theirs alone, the
   * same on every device they sign in to (spec 41). Like the system data, it does not depend on the panel's config (pass `{stale: false}`), and
   * it is the RAW value; read its look through `parseLook`.
   */
  getUserData(key: string, options?: ReadOptions): Promise<PanelUserData | null>;
  /** Writes the person's value under the key (`frontend/set_user_data`); any signed-in user may write their own. */
  setUserData(key: string, value: PanelUserData): Promise<void>;
  traceList(domain: string): Promise<TraceSummary[]>;
  traceGet(domain: string, itemId: string, runId: string): Promise<Trace>;
  /** The config is null when Home Assistant has none, so a caller's fallback (the trace's copy) still applies. */
  automationConfig(entityId: string): Promise<{config: AutomationConfig | null}>;
  lovelaceResources(): Promise<LovelaceResource[]>;
  /**
   * The energy dashboard's settings (`energy/get_prefs`) in the panel's own shape (`readEnergyPrefs`), or null when the dashboard was never set up
   * (Home Assistant rejects with `not_found`); any other rejection is passed on. Spec 45, the Review's sources.
   */
  energyPrefs(): Promise<EnergySources | null>;
  /** The returned function unsubscribes. */
  subscribeForecast(entityId: string, type: ForecastType, cb: (forecast: ForecastEntry[]) => void): Promise<() => void>;
  /** The items of a to-do list: the list now, then again each time it changes. The returned function unsubscribes. */
  subscribeTodoItems(entityId: string, cb: (items: TodoItem[]) => void): Promise<() => void>;
  /**
   * The repairs Home Assistant has waiting, ignored ones left out: listed now (`repairs/list_issues`), then listed again each time Home Assistant fires
   * `repairs_issue_registry_updated` (a `subscribe_events` subscription). A reply that comes after a newer one's is dropped, so the last list wins. The returned
   * function lets go of the event subscription. Only an admin's panel calls it (spec 49).
   */
  subscribeRepairs(cb: (issues: RepairIssue[]) => void): Promise<() => void>;
  /**
   * The events of one calendar that end after `start` and begin before `end`, by start: asked once, the way a calendar card asks, by opening the
   * calendar's event subscription, taking its first message and closing it again, so no subscription outlives the answer. A calendar that cannot be
   * read rejects, as does one that does not answer in 15 seconds or whose reply has no list of events; an abort rejects with a Cancelled; a reply of a
   * config that was replaced meanwhile is dropped as a StaleReply.
   */
  calendarEvents(entityId: string, start: Date, end: Date, options?: CalendarOptions): Promise<AgendaEvent[]>;
  /**
   * Asks the AI Task entity for data of the given structure and returns the reply's data as it came, unparsed: reading it is
   * the feature's. No retry, no cache, no timeout: the caller's is its signal.
   */
  generateData(
    entityId: string,
    instructions: string,
    structure: AiTaskStructure,
    options?: GenerateOptions,
  ): Promise<unknown>;
  /**
   * The people Home Assistant knows (`config/auth/list`, which only an admin may ask), by name: system users and inactive ones left out, an admin
   * (the administrators' group, or the owner) marked so. Spec 41's People.
   */
  listUsers(): Promise<PanelUser[]>;
  /**
   * The manifest of every integration Home Assistant has loaded (`manifest/list`): its domain, `iot_class` and dependencies, a row with no domain left out.
   * Any signed-in person may ask it (Home Assistant's handler has no admin check; the frontend asks it for every person), so a refusal is an old or odd
   * Home Assistant and the caller falls back to a table (`src/providers/integration-manifests.ts`). A manifest does not depend on the config: pass `{stale: false}`.
   */
  manifests(options?: ReadOptions): Promise<IntegrationManifest[]>;
  /**
   * Uploads a picture to Home Assistant's image upload (`POST /api/image/upload`, the form field `file`, through `hass.fetchWithAuth`: the token never in a URL), which any
   * signed-in person may do; answers the upload's id. Rejects when Home Assistant refuses it (not a JPEG, PNG or GIF, over 10 MB) or answers no id. Spec 41, D9.
   */
  uploadImage(file: Blob): Promise<{id: string}>;
  /**
   * Calls a Home Assistant service; not named `callService`, which the lint rule keeps for hass alone. On a look-only screen (`lookOnly`) it rejects
   * with a `LookOnly` and sends nothing.
   */
  runService(domain: string, service: string, data?: Record<string, unknown>): Promise<void>;
  /** The screen only looks: the shell sets it from the signed-in person and the house's `look_only` (`lookOnly` of core/system-data.ts); false at first. */
  lookOnly: boolean;
}

// What Home Assistant sends, before it is read. Only this file knows these shapes.
type Wire<T> = T | null | undefined;
interface WireTodoItem {
  uid?: string;
  summary?: string;
  status?: string;
  due?: string | null;
}
interface WireRepairIssue {
  domain?: string;
  issue_id?: string;
  severity?: string;
  created?: string;
  ignored?: boolean;
  dismissed_version?: string | null;
}
/** The repairs of a `repairs/list_issues` reply: one without a domain or an id, an ignored one and a dismissed one are not read. */
function readRepairIssues(wire: Wire<{issues?: Wire<WireRepairIssue[]>}>): RepairIssue[] {
  return (Array.isArray(wire?.issues) ? wire.issues : []).flatMap(issue => {
    if (!issue?.domain || !issue.issue_id || issue.ignored === true || typeof issue.dismissed_version === 'string')
      return [];
    const created = Date.parse(issue.created ?? '');
    return [
      {
        domain: issue.domain,
        id: issue.issue_id,
        severity: issue.severity === 'critical' || issue.severity === 'error' ? issue.severity : 'warning',
        created: Number.isFinite(created) ? created : 0,
      },
    ];
  });
}
type WireStatistics = Record<
  string,
  {
    start: number | string;
    end: number | string;
    mean?: number | null;
    min?: number | null;
    max?: number | null;
    change?: number | null;
    sum?: number | null;
    state?: number | null;
  }[]
>;
/** The compressed state: epoch seconds; `lc` is the only time when it equals `lu`, which is then left out. */
interface WireMinimalPoint {
  s: string;
  a?: Record<string, unknown>;
  lu?: number;
  lc?: number;
}
interface WireFullPoint {
  state: string;
  attributes?: Record<string, unknown>;
  last_updated: number | string;
  last_changed: number | string;
}
type WireHistory = Record<string, (WireMinimalPoint | WireFullPoint)[]>;
/** A user as `config/auth/list` sends one. */
interface WireUser {
  id?: string;
  name?: string | null;
  username?: string | null;
  is_owner?: boolean;
  is_active?: boolean;
  system_generated?: boolean;
  group_ids?: string[];
}
/** An integration's manifest as `manifest/list` sends it, of which the panel reads three fields. */
interface WireManifest {
  domain?: string;
  iot_class?: string | null;
  dependencies?: string[] | null;
}
/** Home Assistant's administrators' group. */
const ADMIN_GROUP = 'system-admin';
/** An event as `calendar/event/subscribe` sends it: an all-day event's dates are `2026-12-02`, a timed one's are ISO instants. */
interface WireCalendarEvent {
  summary?: string | null;
  start: string;
  end: string;
  location?: string | null;
  uid?: string | null;
}

const toMs = (v: number | string): number => (typeof v === 'number' ? v : Date.parse(v));

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

function readCalendarEvent(row: WireCalendarEvent): AgendaEvent {
  const base = {uid: row.uid || null, summary: row.summary || '', location: row.location || null};
  return DAY_KEY.test(row.start)
    ? {...base, allDay: true, startDay: row.start, endDay: DAY_KEY.test(row.end) ? row.end : row.start}
    : {...base, allDay: false, start: Date.parse(row.start), end: Date.parse(row.end || row.start)};
}

function readHistoryPoint(row: WireMinimalPoint | WireFullPoint): HistoryPoint {
  if ('s' in row) {
    return {
      state: row.s,
      lastUpdated: (row.lu || row.lc || 0) * 1000,
      lastChanged: (row.lc || row.lu || 0) * 1000,
      attributes: row.a,
    };
  }
  return {
    state: row.state,
    lastUpdated: toMs(row.last_updated),
    lastChanged: toMs(row.last_changed),
    attributes: row.attributes,
  };
}

export function createApi(store: PanelStore): PanelApi {
  // the screen only looks: the shell says so, and `runService` refuses
  let looking = false;
  const connected = (): PanelHass => {
    const hass = store.hass;
    if (!hass) throw new Error('Home Assistant is not connected yet');
    return hass;
  };

  /** Drops a reply, as a StaleReply, when the config changed since `generation` (unless the caller takes any reply). */
  const dropIfStale = (generation: number, stale: boolean): void => {
    if (stale && store.generation !== generation) throw new StaleReply(generation, store.generation);
  };

  /** A read: the reply is dropped, as a StaleReply, when the config changed while it was on its way. */
  async function read<W, R>(
    msg: {type: string} & Record<string, unknown>,
    reader: (wire: W) => R,
    {stale = true}: ReadOptions = {},
  ): Promise<R> {
    const hass = connected();
    const generation = store.generation;
    const wire = await hass.callWS<W>(msg);
    dropIfStale(generation, stale);
    return reader(wire);
  }

  return {
    statistics(ids, period, start, types, end) {
      const statisticIds = [...new Set(ids.filter(Boolean))];
      if (!statisticIds.length) return Promise.resolve({});
      const msg: {type: string} & Record<string, unknown> = {
        type: 'recorder/statistics_during_period',
        start_time: start.toISOString(),
        statistic_ids: statisticIds,
        period,
        types,
        // copied into STATISTIC_UNITS of scripts/record-fixture.mjs: the fixture holds rows in these units
        units: {power: 'kW', energy: 'kWh', temperature: '°C'},
      };
      if (end) msg.end_time = end.toISOString();
      return read<Wire<WireStatistics>, Record<string, StatisticRow[]>>(msg, wire =>
        Object.fromEntries(
          Object.entries(wire ?? {}).map(([id, rows]) => [
            id,
            rows.map(r => ({
              start: toMs(r.start),
              end: toMs(r.end),
              mean: r.mean,
              min: r.min,
              max: r.max,
              change: r.change,
              sum: r.sum,
              state: r.state,
            })),
          ]),
        ),
      );
    },

    history(ids, start, {minimal, attributes, end}) {
      const msg: {type: string} & Record<string, unknown> = {
        type: 'history/history_during_period',
        start_time: start.toISOString(),
        entity_ids: ids,
        minimal_response: minimal,
        no_attributes: !attributes,
        significant_changes_only: false,
      };
      if (end) msg.end_time = end.toISOString();
      return read<Wire<WireHistory>, Record<string, HistoryPoint[]>>(msg, wire =>
        Object.fromEntries(Object.entries(wire ?? {}).map(([id, rows]) => [id, rows.map(readHistoryPoint)])),
      );
    },

    getSystemData(key, options) {
      return read<Wire<{value?: PanelSystemData | null}>, PanelSystemData | null>(
        {type: 'frontend/get_system_data', key},
        wire => wire?.value ?? null,
        options,
      );
    },

    // a save is a save: no stale check, whatever the config did meanwhile
    async setSystemData(key, value) {
      await connected().callWS({type: 'frontend/set_system_data', key, value});
    },

    getUserData(key, options) {
      return read<Wire<{value?: PanelUserData | null}>, PanelUserData | null>(
        {type: 'frontend/get_user_data', key},
        wire => wire?.value ?? null,
        options,
      );
    },

    manifests(options) {
      return read<Wire<WireManifest[]>, IntegrationManifest[]>(
        {type: 'manifest/list'},
        wire =>
          (Array.isArray(wire) ? wire : []).flatMap(manifest =>
            manifest?.domain
              ? [
                  {
                    domain: manifest.domain,
                    iotClass: manifest.iot_class || null,
                    dependencies: Array.isArray(manifest.dependencies) ? manifest.dependencies : [],
                  },
                ]
              : [],
          ),
        options,
      );
    },

    // a save is a save, as the system data's
    async setUserData(key, value) {
      await connected().callWS({type: 'frontend/set_user_data', key, value});
    },

    traceList(domain) {
      return read<Wire<TraceSummary[]>, TraceSummary[]>({type: 'trace/list', domain}, wire => wire ?? []);
    },

    traceGet(domain, itemId, runId) {
      return read<Wire<Trace>, Trace>({type: 'trace/get', domain, item_id: itemId, run_id: runId}, wire => wire ?? {});
    },

    automationConfig(entityId) {
      // the config is in `config`; a reply that is the bare config is the config; no reply is no config
      return read<Wire<AutomationConfig & {config?: AutomationConfig}>, {config: AutomationConfig | null}>(
        {type: 'automation/config', entity_id: entityId},
        wire => ({config: wire?.config || wire || null}),
      );
    },

    async energyPrefs() {
      try {
        return await read<unknown, EnergySources>({type: 'energy/get_prefs'}, readEnergyPrefs);
      } catch (error) {
        if ((error as {code?: unknown} | null)?.code === 'not_found') return null;
        throw error;
      }
    },

    lovelaceResources() {
      return read<Wire<LovelaceResource[]>, LovelaceResource[]>({type: 'lovelace/resources'}, wire =>
        Array.isArray(wire) ? wire : [],
      );
    },

    // a subscription is not stale: its owner tears it down itself
    async subscribeForecast(entityId, type, cb) {
      const connection = connected().connection;
      if (!connection) throw new Error('Home Assistant has no live connection yet');
      return connection.subscribeMessage<Wire<{forecast?: ForecastEntry[]}>>(m => cb(m?.forecast ?? []), {
        type: 'weather/subscribe_forecast',
        forecast_type: type,
        entity_id: entityId,
      });
    },

    async calendarEvents(entityId, start, end, {signal, stale = true} = {}) {
      const {connection} = connected();
      if (!connection) throw new Error('Home Assistant has no live connection yet');
      const generation = store.generation;
      if (signal?.aborted) throw new Cancelled();
      // the first message is the answer, and the subscription is let go of whatever comes of it: a later message (a calendar that changed) is not heard
      let heard!: (message: Wire<{events?: WireCalendarEvent[] | null}>) => void;
      const first = new Promise<Wire<{events?: WireCalendarEvent[] | null}>>(resolve => {
        heard = resolve;
      });
      // an abort or a calendar that does not answer in time ends the wait, and the subscription is still let go of
      let onAbort!: () => void;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const stopped = new Promise<never>((_, reject) => {
        onAbort = () => reject(new Cancelled());
        signal?.addEventListener('abort', onAbort, {once: true});
        timer = setTimeout(
          () => reject(new Error('Home Assistant did not answer the calendar in time')),
          CALENDAR_TIMEOUT_MS,
        );
      });
      stopped.catch(() => undefined);
      const subscribing = connection.subscribeMessage<Wire<{events?: WireCalendarEvent[] | null}>>(heard, {
        type: 'calendar/event/subscribe',
        entity_id: entityId,
        start: start.toISOString(),
        end: end.toISOString(),
      });
      try {
        await Promise.race([subscribing, stopped]);
        const message = await Promise.race([first, stopped]);
        // an abort that came as the reply did wins over a stale one
        if (signal?.aborted) throw new Cancelled();
        dropIfStale(generation, stale);
        // a reply with no list of events is a failure to read, not a calendar with nothing on
        if (!Array.isArray(message?.events)) throw new Error('Home Assistant sent no events for the calendar');
        return message.events.map(readCalendarEvent);
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        // a connection that is gone has nothing to let go of; a subscription not yet known is let go of when it is
        void subscribing.then(unsubscribe => unsubscribe()).catch(() => undefined);
      }
    },

    // an item with no uid cannot be named by `todo.update_item`, so it is not read
    async subscribeTodoItems(entityId, cb) {
      const connection = connected().connection;
      if (!connection) throw new Error('Home Assistant has no live connection yet');
      return connection.subscribeMessage<Wire<{items?: Wire<WireTodoItem[]>}>>(
        m =>
          cb(
            (Array.isArray(m?.items) ? m.items : []).flatMap(item =>
              item?.uid && typeof item.summary === 'string'
                ? [
                    {
                      uid: item.uid,
                      summary: item.summary,
                      done: item.status === 'completed',
                      due: item.due || null,
                    },
                  ]
                : [],
            ),
          ),
        {type: 'todo/item/subscribe', entity_id: entityId},
      );
    },

    async subscribeRepairs(cb) {
      const hass = connected();
      const connection = hass.connection;
      if (!connection) throw new Error('Home Assistant has no live connection yet');
      // a reply that comes after a newer list's is dropped: the last list wins
      let latest = 0;
      const list = async (): Promise<void> => {
        const mine = ++latest;
        const issues = readRepairIssues(
          await hass.callWS<Wire<{issues?: Wire<WireRepairIssue[]>}>>({type: 'repairs/list_issues'}),
        );
        if (mine === latest) cb(issues);
      };
      await list();
      return connection.subscribeMessage(
        () =>
          void list().catch((error: unknown) =>
            console.warn(`Home Assistant's repairs could not be listed again: ${rejectionReason(error)}`),
          ),
        {type: 'subscribe_events', event_type: 'repairs_issue_registry_updated'},
      );
    },

    async generateData(entityId, instructions, structure, {signal, taskName = DEFAULT_TASK_NAME, stale = true} = {}) {
      const hass = connected();
      const generation = store.generation;
      if (signal?.aborted) throw new Cancelled();
      // `ai_task.generate_data` answers `{context, response: {conversation_id, data}}` when the response is asked for
      const call = hass.callService(
        'ai_task',
        'generate_data',
        {task_name: taskName, instructions, entity_id: entityId, structure},
        undefined,
        false,
        true,
      ) as Promise<{response?: {data?: unknown}} | null | undefined>;
      let onAbort!: () => void;
      // the race stops the wait, not the call: whatever the call does later has a handler and is dropped
      const aborted = new Promise<never>((_, reject) => {
        onAbort = () => reject(new Cancelled());
        signal?.addEventListener('abort', onAbort, {once: true});
      });
      try {
        const reply = await Promise.race([call, aborted]);
        // an abort that came as the reply did wins over a stale one
        if (signal?.aborted) throw new Cancelled();
        dropIfStale(generation, stale);
        return reply?.response?.data;
      } finally {
        signal?.removeEventListener('abort', onAbort);
      }
    },

    listUsers() {
      return read<Wire<WireUser[]>, PanelUser[]>({type: 'config/auth/list'}, wire =>
        (Array.isArray(wire) ? wire : [])
          .flatMap(user =>
            user?.id && !user.system_generated && user.is_active !== false
              ? [
                  {
                    id: user.id,
                    name: user.name || user.username || user.id,
                    admin: Boolean(user.is_owner) || (user.group_ids ?? []).includes(ADMIN_GROUP),
                  },
                ]
              : [],
          )
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
    },

    // a save is a save, as the system data's: no stale check; the reply is the stored item, of which the panel reads the id
    async uploadImage(file) {
      const hass = connected();
      if (!hass.fetchWithAuth) throw new Error('This Home Assistant cannot take an upload');
      const form = new FormData();
      form.append('file', file, 'photo.jpg');
      const reply = await hass.fetchWithAuth('/api/image/upload', {method: 'POST', body: form});
      if (!reply.ok) throw new Error(`Home Assistant refused the picture (${reply.status})`);
      const wire = (await reply.json()) as Wire<{id?: unknown}>;
      if (typeof wire?.id !== 'string' || !wire.id) throw new Error('Home Assistant answered no picture');
      return {id: wire.id};
    },

    // the one guard of look-only: nothing reaches Home Assistant, whatever the control that asked
    async runService(domain, service, data) {
      if (looking) throw new LookOnly();
      await connected().callService(domain, service, data);
    },

    get lookOnly() {
      return looking;
    },
    set lookOnly(on) {
      looking = on;
    },
  };
}
