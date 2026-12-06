// Why a run's check was false, parsed once from the failing step's recorded result and the matching condition of the config:
// the closed `Reason` union the wording reads (a state against the state wanted, a state not held for its `for` yet, a value
// against its limit, a time against its window, a weekday, the sun, a template, a trigger id, an "any of" whose every part
// failed, an "all of" by its first failing part, or the check's own words said to be untrue).
// Pattern: parse, don't validate (King; ADR 0061), a pure function (Bernhardt, functional core): every field of a result is
// optional, and one that lacks what its kind needs is `unstated`, never a thrown error or a guessed value.
// Must not: word anything (outcome-text.ts does), read the clock or the DOM, or trust a field's type without checking it.
import type {AutomationConfig, Trace, TraceStep} from '../../core/ha.ts';
import {asList} from '../../providers/automations.ts';

export type Reason =
  | {kind: 'state'; entity: string; was: string; wanted: string[]}
  /** A state check with `for`: the state was the one wanted, but had not lasted `seconds` yet. */
  | {kind: 'not_for_long'; entity: string; state: string; seconds: number}
  | {
      kind: 'value';
      entity: string;
      attribute: string | null;
      was: number;
      above: number | null;
      below: number | null;
    }
  /** Clock times as Home Assistant wrote them; only the bound that was missed is kept. */
  | {kind: 'time'; was: string; after: string | null; before: string | null}
  /** `mon` … `sun`, as Home Assistant writes a weekday. */
  | {kind: 'weekday'; was: string}
  /** The sun event (`sunrise`, `sunset`) the check wanted it to be after, or before; only the missed one is kept. */
  | {kind: 'sun'; wantedAfter: string | null; wantedBefore: string | null}
  | {kind: 'template'}
  /** A trigger-id check (`condition: trigger`): the run was not started by a trigger with one of these ids. */
  | {kind: 'trigger'; ids: string[]}
  /** An `or` whose every part failed, each part's own reason. */
  | {kind: 'none_of'; parts: Reason[]}
  /** The check's own sentence, said to be untrue; `at` is the part's own path inside a `none_of`. */
  | {kind: 'unstated'; at?: string};

type Config = Record<string, unknown>;
const UNSTATED: Reason = {kind: 'unstated'};

const lastOf = (trace: Trace, path: string): TraceStep | null => {
  const steps = trace.trace?.[path];
  return steps?.length ? steps[steps.length - 1] : null;
};
const resultAt = (trace: Trace, path: string): Record<string, unknown> | null => lastOf(trace, path)?.result ?? null;
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const text = (v: unknown): string | null => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : null);
const CLOCK = /^(\d{1,2}):(\d{2})/;
/** `6:39` as `06:39`, so two clock times compare as text. */
const clockKey = (v: string): string | null => {
  const m = CLOCK.exec(v);
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
};

/** The condition at a trace path of the config: `condition/1/conditions/0`, `action/2/then/0`, `action/3/repeat/sequence/1`. */
export function conditionAt(config: AutomationConfig | null, path: string): unknown {
  if (!config) return undefined;
  const [top, ...rest] = path.split('/');
  let node: unknown =
    top === 'condition'
      ? asList(config.conditions ?? config.condition)
      : top === 'action'
        ? asList(config.actions ?? config.action)
        : undefined;
  for (const seg of rest) {
    if (node == null) return undefined;
    if (/^\d+$/.test(seg)) node = asList(node)[Number(seg)];
    else if (typeof node === 'object' && !Array.isArray(node)) node = (node as Config)[seg];
    else return undefined;
  }
  return node;
}

/** The entity of a state or numeric check that failed, and what it recorded: one level down, at `<check>/entity_id/<n>`, else on the check. */
function entityResult(
  trace: Trace,
  check: string,
  c: Config,
): {entity: string; result: Record<string, unknown>} | null {
  const ids = asList(c.entity_id).map(String);
  if (!ids.length) return null;
  const n = ids.length > 1 ? ids.findIndex((_, i) => resultAt(trace, `${check}/entity_id/${i}`)?.result === false) : 0;
  const i = Math.max(n, 0);
  const result = resultAt(trace, `${check}/entity_id/${i}`) ?? resultAt(trace, check);
  return result ? {entity: ids[i], result} : null;
}

/** A `for` (`00:15:00`, `00:15`, `900`, `{minutes: 15}`) in seconds; null when it is a template, empty, zero or no duration. */
function forSeconds(v: unknown): number | null {
  let s: number | null = null;
  if (typeof v === 'number') s = v;
  else if (typeof v === 'string') {
    const m = /^(\d+):(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(v.trim());
    if (m) s = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0);
    else if (/^\d+(?:\.\d+)?$/.test(v.trim())) s = Number(v);
  } else if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    const parts = [o.days, o.hours, o.minutes, o.seconds].map(x => (x === undefined ? 0 : num(x)));
    if (parts.every(x => x !== null)) s = parts[0] * 86400 + parts[1] * 3600 + parts[2] * 60 + parts[3];
  }
  return s !== null && Number.isFinite(s) && s > 0 ? s : null;
}

function stateReason(trace: Trace, check: string, c: Config): Reason {
  const found = entityResult(trace, check, c);
  const was = found && text(found.result.state);
  if (!found || was === null) return UNSTATED;
  // Home Assistant 2026.11 records `duration` and no `wanted_state` when the state was right but had not lasted `for` yet
  if (found.result.duration != null && found.result.wanted_state === undefined) {
    const seconds = forSeconds(c.for);
    return seconds === null ? UNSTATED : {kind: 'not_for_long', entity: found.entity, state: was, seconds};
  }
  const wanted = asList(found.result.wanted_state ?? c.state)
    .map(text)
    .filter((x): x is string => x !== null);
  return {kind: 'state', entity: found.entity, was, wanted};
}

function valueReason(trace: Trace, check: string, c: Config): Reason {
  const found = entityResult(trace, check, c);
  const was = found && num(found.result.state);
  if (!found || was === null) return UNSTATED;
  const above = num(found.result.wanted_state_above) ?? num(c.above);
  const below = num(found.result.wanted_state_below) ?? num(c.below);
  if (above === null && below === null) return UNSTATED;
  return {kind: 'value', entity: found.entity, attribute: text(c.attribute), was, above, below};
}

function timeReason(trace: Trace, check: string, c: Config): Reason {
  const r = resultAt(trace, check) ?? {};
  const day = text(r.now_weekday);
  const days = asList(r.weekday ?? c.weekday).map(String);
  // the weekday first: it is the larger miss
  if (day && days.length && !days.includes(day)) return {kind: 'weekday', was: day};
  const was = text(r.now_time);
  const now = was && clockKey(was);
  if (!was || !now) return UNSTATED;
  const after = text(r.after ?? c.after),
    before = text(r.before ?? c.before);
  const a = after && clockKey(after),
    b = before && clockKey(before);
  if (after && a && now < a) return {kind: 'time', was, after, before: null};
  if (before && b && now >= b) return {kind: 'time', was, after: null, before};
  return UNSTATED;
}

function sunReason(trace: Trace, check: string, c: Config): Reason {
  const after = c.after === 'sunrise' || c.after === 'sunset' ? c.after : null;
  const before = c.before === 'sunrise' || c.before === 'sunset' ? c.before : null;
  if (!after && !before) return UNSTATED;
  if (!after || !before) return {kind: 'sun', wantedAfter: after, wantedBefore: before};
  // both bounds: the step's time against the times it wanted says which was missed
  const r = resultAt(trace, check) ?? {};
  const at = Date.parse(lastOf(trace, check)?.timestamp ?? '');
  const from = Date.parse(text(r.wanted_time_after) ?? '');
  const to = Date.parse(text(r.wanted_time_before) ?? '');
  if (Number.isFinite(at) && Number.isFinite(from) && at < from)
    return {kind: 'sun', wantedAfter: after, wantedBefore: null};
  if (Number.isFinite(at) && Number.isFinite(to) && at >= to)
    return {kind: 'sun', wantedAfter: null, wantedBefore: before};
  return UNSTATED;
}

/** Why the check at `check` (a trace path) was false in this run, from its recorded result and its condition in `config`. */
export function checkReason(trace: Trace, check: string, config: AutomationConfig | null): Reason {
  const c = conditionAt(config, check);
  if (typeof c === 'string') return {kind: 'template'};
  if (!c || typeof c !== 'object' || Array.isArray(c)) return UNSTATED;
  const o = c as Config;
  // the owner named the check: the sentence quotes the name
  if (o.alias) return UNSTATED;
  switch (o.condition) {
    case 'state':
      return stateReason(trace, check, o);
    case 'numeric_state':
      return valueReason(trace, check, o);
    case 'time':
      return timeReason(trace, check, o);
    case 'sun':
      return sunReason(trace, check, o);
    case 'template':
      return {kind: 'template'};
    case 'trigger': {
      const ids = asList(o.id)
        .map(text)
        .filter((x): x is string => !!x);
      return ids.length ? {kind: 'trigger', ids} : UNSTATED;
    }
    case 'and': {
      // an `and` stops at its first failing part, whose reason is the `and`'s own
      const parts = asList(o.conditions);
      const j = parts.findIndex((_, k) => resultAt(trace, `${check}/conditions/${k}`)?.result === false);
      if (j < 0) return UNSTATED;
      const at = `${check}/conditions/${j}`;
      const part = checkReason(trace, at, config);
      return part.kind === 'unstated' ? {kind: 'unstated', at: part.at ?? at} : part;
    }
    case 'or': {
      const parts = asList(o.conditions);
      if (parts.length < 2 || !parts.every((_, j) => resultAt(trace, `${check}/conditions/${j}`)?.result === false))
        return UNSTATED;
      return {
        kind: 'none_of',
        parts: parts.map((_, j) => {
          const at = `${check}/conditions/${j}`;
          const part = checkReason(trace, at, config);
          return part.kind === 'unstated' ? {kind: 'unstated', at: part.at ?? at} : part;
        }),
      };
    }
    default:
      // a `not`, a zone, a device, an integration's own: the check's own words
      return UNSTATED;
  }
}
