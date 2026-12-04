// The house's automations as Home Assistant states them, today's runs still to come from their time and sun triggers, and
// today's missed runs: a clock time that passed with no run stored (spec 35).
// Pattern: an adapter below the features (ADR 0025), the rules of the legacy `auAutos()` and `auUpcoming()`; the Automations
// pane reads all three, and a later composition (the Home pane's "Coming up", spec 24) may read the second.
// Must not: word anything a person reads (a name is the resolver's, a time is a number), or read the clock or the DOM.
import type {AutomationConfig, TraceSummary} from '../core/ha.ts';
import type {HassEntities} from '../core/hass.ts';
import type {Formatters} from '../core/i18n/format.ts';
import type {Names} from '../core/i18n/names.ts';
import type {SunNext} from './sun.ts';

export interface Automation {
  entity: string;
  /** The config's `id` as text, which the traces are kept under; undefined for an automation written with none. */
  item: string | undefined;
  /** The display name, through the resolver. */
  name: string;
  on: boolean;
  /** `last_triggered`, as Home Assistant gives it; null when it never ran. */
  last: string | null;
  /** How many runs are going now. */
  current: number;
  /** When its state (on or off) last changed, in milliseconds; null when Home Assistant does not say. */
  changed?: number | null;
}

/** Every `automation.*` entity of `states`, in the order Home Assistant gives them. */
export function automationsOf(states: HassEntities, names: Names): Automation[] {
  return Object.values(states)
    .filter(s => s.entity_id.startsWith('automation.'))
    .map(s => ({
      entity: s.entity_id,
      item:
        typeof s.attributes.id === 'string' || typeof s.attributes.id === 'number'
          ? String(s.attributes.id)
          : undefined,
      name: names.name(s.entity_id),
      on: s.state === 'on',
      last: typeof s.attributes.last_triggered === 'string' ? s.attributes.last_triggered : null,
      current: Number(s.attributes.current) || 0,
      changed: Number.isFinite(Date.parse(s.last_changed ?? '')) ? Date.parse(s.last_changed) : null,
    }));
}

/** A value that may be one item or a list of them, as a list: Home Assistant's configs allow both. */
export const asList = <T>(v: T | T[] | null | undefined): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);

/** The local minutes since midnight of an instant, in the formatters' zone: `16:07` is 967. */
export function minutesOfDay(t: number | string, fmt: Formatters): number {
  const [h, m] = fmt.time24(new Date(t)).split(':').map(Number);
  return h * 60 + m;
}

export interface Upcoming {
  item: string;
  name: string;
  /** The instant it runs, in milliseconds. */
  t: number;
  /** Its local minutes since midnight. */
  mins: number;
}

/** A trigger's kind: `trigger` since Home Assistant 2024.10, `platform` before. */
export const triggerKind = (t: Record<string, unknown>): unknown => t.trigger ?? t.platform;

/**
 * The runs still to come today of the enabled automations whose config is known: each `time` trigger's clock times after
 * `now`, and each `sun` trigger whose next event falls later today; sorted by time. `configs` is keyed by item id.
 */
export function upcomingRuns(
  configs: Record<string, AutomationConfig | null | undefined>,
  automations: Automation[],
  now: number,
  sun: SunNext,
  fmt: Formatters,
): Upcoming[] {
  const today = fmt.isoDay(now),
    nowM = minutesOfDay(now, fmt),
    out: Upcoming[] = [];
  for (const a of automations) {
    const config = a.item ? configs[a.item] : null;
    if (!a.item || !config || !a.on) continue;
    for (const t of asList(config.triggers ?? config.trigger) as Record<string, unknown>[]) {
      const kind = triggerKind(t);
      if (kind === 'time')
        for (const at of asList(t.at)) {
          const m = /^(\d{1,2}):(\d{2})/.exec(String(at));
          if (!m) continue;
          const mins = Number(m[1]) * 60 + Number(m[2]);
          if (mins > nowM) out.push({item: a.item, name: a.name, t: now + (mins - nowM) * 60000, mins});
        }
      if (kind === 'sun') {
        const v = t.event === 'sunrise' ? sun.nextRising : sun.nextSetting;
        if (v && fmt.isoDay(Date.parse(v)) === today && Date.parse(v) > now)
          out.push({item: a.item, name: a.name, t: Date.parse(v), mins: minutesOfDay(v, fmt)});
      }
    }
  }
  return out.sort((x, y) => x.t - y.t);
}

/** Why a run did not start, as far as the automation's own state tells: off then, not active until later, or not known. */
export type MissedCause = {kind: 'off'} | {kind: 'inactive_until'; since: number} | {kind: 'unknown'};

export interface Missed {
  item: string;
  name: string;
  /** The instant it should have run, in milliseconds. */
  t: number;
  /** Its local minutes since midnight. */
  mins: number;
  cause: MissedCause;
}

/** How many runs Home Assistant keeps of an automation when its config does not say (`trace: {stored_traces}`). */
const STORED_TRACES = 5;
/** A clock time passed this long ago at least before it is called missed: a run starts a moment after its minute. */
const GRACE_MINUTES = 2;
/** A time trigger's weekdays, Sunday first as `getUTCDay` counts them. */
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/**
 * Today's missed runs: for each automation with an id and a known config, each enabled `time` trigger whose `at` is a literal
 * clock time at least two minutes past, with no stored run of that automation starting within the minute after it (a trigger limited to other weekdays is left out). Nothing is
 * claimed where the stored runs do not reach back past that time while they are as many as Home Assistant keeps. An `at` that
 * names an entity, a `sun` trigger and every other kind are left out. A day the clocks change is not handled apart: a time
 * the day skips or repeats is placed as the minutes since midnight say. Sorted by time.
 */
export function missedRuns(
  configs: Record<string, AutomationConfig | null | undefined>,
  automations: Automation[],
  list: TraceSummary[],
  now: number,
  fmt: Formatters,
): Missed[] {
  const nowM = minutesOfDay(now, fmt),
    // today's weekday as a time trigger's `weekday` names it (`sat`), from the local day
    weekday = WEEKDAYS[new Date(`${fmt.isoDay(now)}T12:00:00Z`).getUTCDay()],
    out: Missed[] = [];
  for (const a of automations) {
    const config = a.item ? configs[a.item] : null;
    if (!a.item || !config) continue;
    const runs = list.filter(s => s.item_id === a.item).map(s => Date.parse(s.timestamp.start));
    const kept = Number((config.trace as {stored_traces?: unknown} | undefined)?.stored_traces) || STORED_TRACES;
    for (const trigger of asList(config.triggers ?? config.trigger) as Record<string, unknown>[]) {
      if (triggerKind(trigger) !== 'time' || trigger.enabled === false) continue;
      if (trigger.weekday !== undefined && !asList(trigger.weekday).includes(weekday)) continue;
      for (const at of asList(trigger.at)) {
        const m = /^(\d{1,2}):(\d{2})/.exec(String(at));
        if (!m) continue;
        const mins = Number(m[1]) * 60 + Number(m[2]);
        if (mins > nowM - GRACE_MINUTES) continue;
        const t = Math.floor((now - (nowM - mins) * 60000) / 60000) * 60000;
        if (runs.some(r => r >= t && r <= t + 60000)) continue;
        // the runs Home Assistant still keeps all started after that time: an older one may have been dropped
        if (runs.length >= kept && Math.min(...runs) > t) continue;
        const changed = a.changed ?? null;
        const cause: MissedCause =
          changed === null
            ? {kind: 'unknown'}
            : !a.on && changed <= t
              ? {kind: 'off'}
              : a.on && changed > t
                ? {kind: 'inactive_until', since: changed}
                : {kind: 'unknown'};
        out.push({item: a.item, name: a.name, t, mins, cause});
      }
    }
  }
  return out.sort((x, y) => x.t - y.t);
}
