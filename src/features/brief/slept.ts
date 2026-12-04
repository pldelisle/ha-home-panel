// The Morning brief's While you slept (spec 34, ADR 0062): five named rules over the sleep window's history, each some lines or none, in the order the brief says them: the doors that opened,
// who came home or left, the car's charge that ended, the water heater's heating time and the lowest outside temperature.
// Pattern: Chain of Responsibility in its collecting form (Gamma et al., Design Patterns), as Today's (today.ts): `SLEPT_RULES` is the chain and `sleptLines` asks every link; a door's
// spans are the shared reading of a binary sensor's history (`stateSpans`, ADR 0025), so the brief and the Ask sheet cannot disagree.
// Must not: import another feature, read the clock (the window is passed in), fetch (the loader does), join words outside the catalog, or act on anything.
import {MINUTE_MS} from '../../core/figures.ts';
import type {HistoryPoint, StatisticRow} from '../../core/ha.ts';
import {temperature} from '../../core/i18n/format.ts';
import {WATER_ON_KW} from '../../providers/power.ts';
import type {Point} from '../../providers/power-history.ts';
import {STATE_GAPS, stateSpans} from '../../providers/state-spans.ts';
import type {Session} from '../../providers/wallbox.ts';
import type {IconName} from '../../ui/icons.ts';
import type {BriefInputs} from './inputs.ts';
import type {BriefDeps, BriefLine} from './today.ts';

/** What the loader read of the sleep window. */
export interface SleptHistory {
  /** The instant the load began: the wake the window ends on. */
  at: number;
  /** The door sensors' and the people's state history, by entity id. */
  states: Readonly<Record<string, readonly HistoryPoint[]>>;
  /** The state history could not be read: the part says so rather than a quiet night. */
  failed: boolean;
  /** The charger's sessions, from its hourly statistics. */
  sessions: readonly Session[];
  /** The water heater's five-minute mean power, in kW. */
  water: readonly Point[];
  /** The outside temperature's five-minute rows, with their `min`. */
  outside: readonly StatisticRow[];
}

/** The span the part speaks for, in milliseconds. */
export interface SleptSpan {
  start: number;
  end: number;
}

export interface SleptRule {
  key: string;
  /** The lines this rule says of the window; none when nothing happened that it reads. */
  run(inputs: BriefInputs, slept: SleptHistory, window: SleptSpan, deps: BriefDeps): BriefLine[];
}

/** The doors' lines stop at this many; one more line says how many openings it left out. */
export const SLEPT_DOOR_LINES = 5;

/** The water heater's points are five-minute means: each one above the threshold is five minutes of heating. */
const POINT_MS = 5 * MINUTE_MS;
/** Under this much heating the water heater is not worth a line. */
const WATER_FROM_MS = 10 * MINUTE_MS;

const line = (key: string, icon: IconName, label: string, value: string): BriefLine => ({
  key,
  icon,
  label,
  value,
  note: null,
});

/** Each opening of a door in the window, in the order they began; "Open since" for one still open at the wake, then "And n more" past five. */
export const doors: SleptRule = {
  key: 'doors',
  run: ({doors: sensors}, {states}, window, {t, fmt}) => {
    const openings = sensors
      .flatMap(door =>
        (stateSpans(states[door.id] ?? [], window)?.spans ?? [])
          .filter(([from, to]) => to > from)
          .map(([from, to]) => ({door, from, to})),
      )
      .sort((a, b) => a.from - b.from);
    const lines = openings
      .slice(0, SLEPT_DOOR_LINES)
      .map(({door, from, to}) =>
        line(
          `doors:${door.id}:${from}`,
          'door',
          door.name,
          to >= window.end
            ? t('brief.door.openSince', {from: fmt.time(from)})
            : fmt.time(from) === fmt.time(to)
              ? t('brief.door.openedAt', {from: fmt.time(from)})
              : t('brief.door.opened', {from: fmt.time(from), to: fmt.time(to)}),
        ),
      );
    const more = openings.length - SLEPT_DOOR_LINES;
    return more > 0
      ? [...lines, line('doors:more', 'door', t('brief.doors'), t('brief.doors.more', {n: more}))]
      : lines;
  },
};

/** Each arrival and departure of a person in the window, in order: a change between home and away, a gap being neither. */
export const people: SleptRule = {
  key: 'people',
  run: ({people: persons}, {states}, {start, end}, {t, fmt}) =>
    persons
      .flatMap(person => {
        const known = (states[person.id] ?? [])
          .filter(point => !STATE_GAPS.has(point.state) && point.lastChanged < end)
          .sort((a, b) => a.lastChanged - b.lastChanged);
        return known.flatMap((point, i) => {
          const home = point.state === 'home';
          const before = known[i - 1];
          if (!before || point.lastChanged < start || (before.state === 'home') === home) return [];
          return [{person, at: point.lastChanged, home}];
        });
      })
      .sort((a, b) => a.at - b.at)
      .map(({person, at, home}) =>
        line(
          `people:${person.id}:${at}`,
          home ? 'house' : 'walk',
          person.name,
          t(home ? 'brief.person.cameHome' : 'brief.person.left', {time: fmt.time(at)}),
        ),
      ),
};

/** The car's charging session that ended in the window, its end and its energy; none while it still charges (the hour in progress has no row yet). */
export const car: SleptRule = {
  key: 'car',
  run: ({car: vehicle}, {sessions}, {start, end}, {t, fmt}) => {
    if (vehicle?.charging) return [];
    const ended = sessions.filter(session => session.end > start && session.end <= end).at(-1);
    return ended
      ? [
          line(
            'car',
            'car',
            vehicle?.name || t('brief.car'),
            t('brief.carFinished', {time: fmt.time(ended.end), kwh: fmt.fixed(ended.kwh, 1)}),
          ),
        ]
      : [];
  },
};

/** The water heater's heating time in the window, from ten minutes. */
export const water: SleptRule = {
  key: 'water',
  run: (_inputs, {water: points}, {start, end}, {t, fmt}) => {
    const heated = points.filter(([at, kw]) => at >= start && at < end && kw > WATER_ON_KW).length * POINT_MS;
    return heated >= WATER_FROM_MS
      ? [line('water', 'drop', t('brief.water'), t('brief.water.heated', {duration: fmt.durationShort(heated)}))]
      : [];
  },
};

/** The lowest outside temperature in the window, and the five minutes it was read in. */
export const low: SleptRule = {
  key: 'low',
  run: (_inputs, {outside}, {start, end}, {t, fmt}) => {
    let lowest: {at: number; min: number} | null = null;
    for (const row of outside)
      if (typeof row.min === 'number' && row.start >= start && row.start < end && (!lowest || row.min < lowest.min))
        lowest = {at: row.start, min: row.min};
    return lowest
      ? [
          line(
            'low',
            'therm',
            t('brief.low'),
            t('brief.low.value', {low: temperature(fmt, lowest.min), time: fmt.time(lowest.at)}),
          ),
        ]
      : [];
  },
};

/** The chain, in the order the brief says its lines. */
export const SLEPT_RULES: readonly SleptRule[] = [doors, people, car, water, low];

/** Every While you slept line of the window, in the chain's order. */
export function sleptLines(inputs: BriefInputs, slept: SleptHistory, window: SleptSpan, deps: BriefDeps): BriefLine[] {
  return SLEPT_RULES.flatMap(rule => rule.run(inputs, slept, window, deps));
}
