// The words of an outcome: the second half of a flow's sentence for a run that did not run ("didn't run because Away mode
// was on", "skipped, its earlier run from 5:58 pm was still going", "failed at “Set Living room to 21°”: …"), the reason's
// clause, and the short form a row of the "Didn't run" list says.
// Pattern: a functional core (Bernhardt) over the parsed outcome (ADR 0061), worded through the catalogs (ADR 0013) with the
// flow's own vocabulary for names, states, values and clock times (sentences.ts), so the reason reads as the flow does.
// Must not: read a trace (outcome.ts and reason.ts parse it), the clock or the DOM; Home Assistant's error text is a value,
// placed as text by the caller and never as markup.
import {capitalise} from '../../core/figures.ts';
import type {AutomationConfig} from '../../core/ha.ts';
import {conditionAt} from './reason.ts';
import type {Outcome, Reason} from './outcome.ts';
import {
  actionText,
  conditionText,
  cut,
  durationText,
  joined,
  nameOf,
  stateText,
  type SentenceDeps,
} from './sentences.ts';

type Config = Record<string, unknown>;

/** The two parts of a `none_of` the clause names; the rest are counted. */
const NAMED_PARTS = 2;
/** Home Assistant's error message, cut as the flow cuts it. */
const MESSAGE_CHARS = 60;

/** The words of the step at a trace path (a check or an action), as the flow's node says it; empty when the config has none. */
export function stepLabel(config: AutomationConfig | null, path: string, deps: SentenceDeps): string {
  const c = conditionAt(config, path);
  if (typeof c === 'string') return conditionText(c, deps).t;
  if (!c || typeof c !== 'object' || Array.isArray(c)) return '';
  const o = c as Config;
  // a check among the actions is worded as a check
  return ('condition' in o && !o.action && !o.service ? conditionText(o, deps) : actionText(o, deps)).t;
}

const labelIn = (config: AutomationConfig | null, deps: SentenceDeps) => (path: string) =>
  stepLabel(config, path, deps);

/** The reason, and whether it starts with a vowel: French writes `parce qu’il`, and English ignores it. */
const because = (reason: string) => ({reason, vowel: /^[aeiouyàâäéèêëîïôöùûü]/i.test(reason) ? 'yes' : 'no'});

/** A value with the unit its entity reads in: `21.4°` for a temperature, `55%`, `3.2 kW`, or the bare number. */
function valueOf(entity: string, n: number, deps: SentenceDeps): string {
  const unit = String(deps.states[entity]?.attributes.unit_of_measurement ?? '');
  const figure = deps.fmt.number(n, 1);
  if (!unit) return figure;
  if (unit.startsWith('°')) return `${figure}°`;
  return unit === '%' ? `${figure}%` : `${figure} ${unit}`;
}

/** A clock time Home Assistant wrote (`06:39:12.5`) as the house writes a time of day; null when it is no time. */
function clockOf(v: string, deps: SentenceDeps): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(v);
  return m ? deps.fmt.clock(Number(m[1]), Number(m[2])) : v;
}

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
/** `sat` as the house says a weekday; a Monday at noon UTC (2026-11-02) is the same day in every zone the panel serves. */
function dayOf(day: string, deps: SentenceDeps): string {
  const i = WEEKDAYS.indexOf(day.slice(0, 3).toLowerCase());
  return i < 0 ? day : deps.fmt.weekday(Date.UTC(2026, 10, 2 + i, 12), 'long');
}

/** The people Home Assistant counted at home, as Who's home says them. */
const presence = (n: number, deps: SentenceDeps): string =>
  n === 0 ? deps.t('automations.reason.nobodyHome') : deps.t('automations.reason.someoneHome', {n});

/** The reason's clause: "Away mode was on"; `check` is the check's own words, for a reason the trace does not state. */
export function reasonText(
  reason: Reason,
  check: string,
  deps: SentenceDeps,
  /** The words of a part of an "any of" the trace does not explain, by its path. */
  labelOf: (path: string) => string = () => check,
): string {
  const {t} = deps;
  switch (reason.kind) {
    case 'state':
      if (reason.entity === 'zone.home' && /^\d+$/.test(reason.was)) return presence(Number(reason.was), deps);
      return t('automations.reason.state', {
        name: nameOf(reason.entity, deps),
        state: stateText(reason.entity, reason.was, deps),
      });
    case 'not_for_long': {
      const duration = durationText(reason.seconds, deps);
      if (reason.entity === 'zone.home' && reason.state === '0')
        return t('automations.reason.notForNobody', {duration});
      return t('automations.reason.notFor', {
        name: nameOf(reason.entity, deps),
        state: stateText(reason.entity, reason.state, deps),
        duration,
      });
    }
    case 'value': {
      if (reason.entity === 'zone.home') return presence(reason.was, deps);
      const {entity, was, above, below} = reason;
      const name = nameOf(entity, deps);
      const v = (n: number) => valueOf(entity, n, deps);
      const bound = above !== null && below !== null ? 'between' : below !== null ? 'below' : 'above';
      return t('automations.reason.value', {
        name: reason.attribute ? `${name} ${reason.attribute.replace(/_/g, ' ')}` : name,
        value: v(was),
        bound,
        limit: v((below ?? above) as number),
        low: above === null ? '' : v(above),
        high: below === null ? '' : v(below),
      });
    }
    case 'time':
      return t('automations.reason.time', {
        time: clockOf(reason.was, deps),
        bound: reason.after ? 'before' : 'after',
        limit: clockOf(reason.after ?? reason.before ?? '', deps),
      });
    case 'weekday':
      return t('automations.reason.weekday', {day: dayOf(reason.was, deps)});
    case 'sun':
      return t('automations.reason.sun', {
        when: reason.wantedAfter ? 'before' : 'after',
        event: reason.wantedAfter ?? reason.wantedBefore ?? 'sunset',
      });
    case 'template':
      return t('automations.reason.template');
    case 'trigger':
      return t('automations.reason.trigger', {
        ids: joined(
          reason.ids.map(id => t('automations.quoted', {text: id})),
          'automations.list.or',
          t,
        ),
      });
    case 'none_of': {
      const named = reason.parts.slice(0, NAMED_PARTS).map(p => reasonText(p, check, deps, labelOf));
      const rest = reason.parts.length - named.length;
      const parts = joined(named, 'automations.list.and', t);
      return t('automations.reason.noneOf', {
        n: reason.parts.length,
        parts: rest ? t('automations.reason.more', {text: parts, n: rest}) : parts,
      });
    }
    case 'unstated':
      return t('automations.reason.unstated', {check: cut(reason.at ? labelOf(reason.at) : check, MESSAGE_CHARS)});
  }
}

/**
 * The flow sentence's second half for a run that did not run; null for a run that ran, is running or ended, whose words the
 * graph keeps as they were. `config` gives the words of the step the outcome names.
 */
export function outcomeClause(outcome: Outcome, config: AutomationConfig | null, deps: SentenceDeps): string | null {
  const {t, fmt} = deps;
  switch (outcome.kind) {
    case 'stopped':
      return t('automations.outcome.stopped', {
        ...because(reasonText(outcome.reason, stepLabel(config, outcome.check, deps), deps, labelIn(config, deps))),
      });
    case 'halted':
      return t('automations.outcome.halted', {
        n: outcome.steps,
        ...because(reasonText(outcome.reason, stepLabel(config, outcome.step, deps), deps, labelIn(config, deps))),
      });
    case 'skipped':
      return outcome.why === 'max_runs'
        ? t('automations.outcome.maxRuns')
        : t('automations.outcome.skipped', {
            since: outcome.since === null ? 'none' : 'some',
            time: outcome.since === null ? '' : fmt.time(new Date(outcome.since)),
          });
    case 'failed': {
      const step = outcome.step ? stepLabel(config, outcome.step, deps) : '';
      if (!step) return null;
      return t('automations.outcome.failed', {
        step: cut(step, MESSAGE_CHARS),
        message: outcome.message ? 'some' : 'none',
        text: outcome.message ? cut(outcome.message, MESSAGE_CHARS) : '',
      });
    }
    case 'ran':
    case 'running':
    case 'ended':
    case 'unknown':
      return null;
  }
}

/** A "Didn't run" row's reason: the clause without its verb, "Away mode was on", "Already running", "Failed at “…”". */
export function outcomeShort(outcome: Outcome, config: AutomationConfig | null, deps: SentenceDeps): string {
  const {t} = deps;
  switch (outcome.kind) {
    case 'stopped':
    case 'halted': {
      const path = outcome.kind === 'stopped' ? outcome.check : outcome.step;
      const label = stepLabel(config, path, deps);
      // the trace is not read yet: the dot's own words, and the reason once it arrives
      if (outcome.reason.kind === 'unstated' && !label) return capitalise(t('automations.dots.skipped'));
      return capitalise(reasonText(outcome.reason, label, deps, labelIn(config, deps)));
    }
    case 'skipped':
      return capitalise(
        outcome.why === 'max_runs' ? t('automations.outcome.short.maxRuns') : t('automations.outcome.short.skipped'),
      );
    case 'failed': {
      const step = outcome.step ? stepLabel(config, outcome.step, deps) : '';
      return capitalise(
        step
          ? t('automations.outcome.short.failed', {step: cut(step, MESSAGE_CHARS)})
          : t('automations.outcome.short.error'),
      );
    }
    case 'ran':
    case 'running':
    case 'ended':
    case 'unknown':
      return '';
  }
}
