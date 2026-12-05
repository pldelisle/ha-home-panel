// The Home sentence (spec 33, ADR 0058): "All good. Car reaches 90% by 6:00 am, doors closed, 2 lights on.", one or two sentences that say how the house is.
// The lead is a fold over the Status checks' items (their first critical item's own title, else the first's, and how many others), and the clauses a second chain:
// a Hilo challenge in its reduction, the car, the doors, the lights, the first `MAX_CLAUSES` that apply joined by the locale's list format.
// Pattern: Chain of Responsibility in its collecting form (Gamma et al., Design Patterns), as `checks.ts`: `CLAUSES` is the chain, each link a named pure rule
// that returns null where the house has no such subject; every word is a whole catalog message. Pure, so a later surface may reuse the lead and the clauses.
// Must not: read the clock or the states (everything comes through `readLive`), import a feature, or join words outside the catalog.
import {capitalise} from '../../core/figures.ts';
import {percent} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {challengePhase, chargeEta, chargePower, phaseTime} from './activities.ts';
import type {CheckDeps, CheckItem} from './checks.ts';
import type {LiveInputs} from './inputs.ts';

/** What a clause knows besides the house: the car's estimate (the live activity's) and the item the lead names. */
export interface ClauseContext {
  eta: number | null;
  lead: CheckItem | null;
}

export interface Clause {
  key: 'challenge' | 'car' | 'doors' | 'lights';
  /** Null: the house has no such subject, or the lead already says it. */
  run(inputs: LiveInputs, context: ClauseContext, deps: CheckDeps): string | null;
}

/** At most this many clauses follow the lead. */
export const MAX_CLAUSES = 3;
/** A sentence needs a problem, or at least this many clauses: "All good. Lights off." about a house the panel knows little of is noise. */
export const MIN_CLAUSES_ALONE = 2;

/** A Hilo challenge in its reduction, until its end. */
export const challengeClause: Clause = {
  key: 'challenge',
  run: ({hilo: {challenge}}, _context, {t, fmt}) => {
    if (challengePhase(challenge) !== 'reduction') return null;
    const end = phaseTime(challenge?.nextEvent?.phases.reduction_end);
    return end === null ? null : t('home.sentence.challenge', {time: fmt.time(end)});
  },
};

/** The car whose charge reports: when it reaches its limit while it charges, its charge while it charges with no estimate, else its charge. */
export const carClause: Clause = {
  key: 'car',
  run: (inputs, {eta}, {t, fmt}) => {
    const {car} = inputs;
    if (!car?.socReporting || car.soc === null) return null;
    const n = percent(fmt, car.soc);
    // charging is what Ford says, as the car's live activity reads it, so the sentence and the pill never disagree
    if (!car.charging) return t('home.sentence.carAt', {n});
    return eta === null
      ? t('home.sentence.carCharging', {n})
      : t('home.sentence.carReaches', {limit: percent(fmt, car.limit || 100), time: fmt.time(eta)});
  },
};

/** The doors: closed, or how many are open; silent when the lead is an open door, which says it already. */
export const doorsClause: Clause = {
  key: 'doors',
  run: ({sensors}, {lead}, {t}) => {
    const doors = sensors.filter(sensor => sensor.kind === 'door');
    if (!doors.length || lead?.key.startsWith('door:')) return null;
    const open = doors.filter(door => door.on).length;
    return open ? t('home.sentence.doorsOpen', {n: open}) : t('home.sentence.doorsClosed');
  },
};

/** The lights of the Lights tab: off, or how many are on, as the header bar's capsule counts them. */
export const lightsClause: Clause = {
  key: 'lights',
  run: ({lights}, _context, {t}) => {
    if (!lights) return null;
    return lights.on ? t('home.sentence.lightsOn', {n: lights.on}) : t('home.sentence.lightsOff');
  },
};

/** The chain, in the order the clauses are said. */
export const CLAUSES: readonly Clause[] = [challengeClause, carClause, doorsClause, lightsClause];

/** A title that already ends a sentence loses its mark, so the message's full stop is the only one. */
const bare = (title: string): string => title.replace(/[.!?]+$/, '');

/** The lead: "All good.", the one item's title, or the first critical (else first) item's title and how many others; the item it names. */
export function sentenceLead(items: readonly CheckItem[], t: Translate): {text: string; item: CheckItem | null} {
  if (!items.length) return {text: t('home.sentence.clear'), item: null};
  const item = items.find(each => each.level === 'crit') ?? items[0];
  const title = bare(item.title);
  return {
    text: items.length === 1 ? t('home.sentence.one', {title}) : t('home.sentence.more', {title, n: items.length - 1}),
    item,
  };
}

/** The Home sentence of this house with these Status check items, or null when it would say nothing worth a line. */
export function homeSentence(inputs: LiveInputs, items: readonly CheckItem[], deps: CheckDeps): string | null {
  const {t, fmt} = deps;
  const lead = sentenceLead(items, t);
  const context: ClauseContext = {eta: chargeEta(inputs, chargePower(inputs)), lead: lead.item};
  const parts: string[] = [];
  for (const clause of CLAUSES) {
    if (parts.length === MAX_CLAUSES) break;
    const said = clause.run(inputs, context, deps);
    if (said !== null) parts.push(said);
  }
  if (!items.length && parts.length < MIN_CLAUSES_ALONE) return null;
  if (!parts.length) return lead.text;
  // the one place two phrases meet: the locale's list format, its first letter a capital, passed whole as one parameter
  return t('home.sentence.whole', {
    lead: lead.text,
    clauses: t('home.sentence.clauses', {list: capitalise(fmt.list(parts))}),
  });
}
