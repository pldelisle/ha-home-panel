// The lights that were on when the house last went dark, read from the recorder's state history (spec 51, ADR 0072).
// Pattern: a provider (ADR 0025), a functional core over `HistoryPoint` rows (`src/core/ha.ts`): the house's memory is the recorder, so nothing is stored.
// Must not: call the API, read the clock (`now` is passed), or word anything.
import type {HistoryPoint} from '../core/ha.ts';
import type {HassEntities} from '../core/hass.ts';

/** The lights that turned off within this long before the last one did went dark together: a goodnight, not a lamp switched off at supper. */
export const GONE_DARK_WINDOW_MS = 10 * 60_000;

export interface LastLit {
  /** When the last light turned off, in milliseconds. */
  at: number;
  /** The lights that turned off within ten minutes before it, in the order of the ids asked. */
  lights: string[];
}

/** The last change of a light from `on` to `off`; a change from or to `unavailable` or `unknown` (a restart) is not a turn-off. */
function turnedOffAt(points: readonly HistoryPoint[], live: HassEntities[string] | undefined): number | null {
  let at: number | null = null;
  for (let i = 1; i < points.length; i++)
    if (points[i].state === 'off' && points[i - 1].state === 'on') at = points[i].lastChanged;
  // the recorder writes with a delay: its last row still says on while the light is off, and its live change is the turn-off
  if (points.length && points[points.length - 1].state === 'on' && live?.state === 'off') {
    const t = Date.parse(live.last_changed);
    if (Number.isFinite(t)) at = t;
  }
  return at;
}

/** The lights whose last change from `on` to `off` came within ten minutes before the latest such change, when that is within `withinMs` of `now`; null otherwise. */
export function lastLit(
  history: Readonly<Record<string, readonly HistoryPoint[]>>,
  live: HassEntities,
  ids: readonly string[],
  now: number,
  withinMs: number,
): LastLit | null {
  const offs = ids.flatMap(id => {
    const at = turnedOffAt(history[id] ?? [], live[id]);
    return at === null ? [] : [{id, at}];
  });
  if (!offs.length) return null;
  const at = Math.max(...offs.map(o => o.at));
  if (now - at > withinMs) return null;
  return {at, lights: offs.filter(o => o.at >= at - GONE_DARK_WINDOW_MS).map(o => o.id)};
}
