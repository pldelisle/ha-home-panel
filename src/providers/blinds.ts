// The blinds of an area: the covers that shade a window, read into how many there are and how far open they are, for a room card's capsule.
// Pattern: an adapter below the features (ADR 0025): the room card reads "which covers are blinds" here once, and no feature owns blinds (the panel has no
// Blinds tab yet), so the rule is a provider of its own, as the door and motion sensors' is.
// Must not: word anything a person reads ("Blinds closed"), read the clock, `hass` itself or a name, or know a screen.
import type {HassEntities, Registries} from '../core/hass.ts';
import {areaOf} from '../core/registry.ts';
import {isAvailable, numberAttributeOf} from '../core/states.ts';

/** The `device_class`es of a cover that shades a window: a garage door, a gate, a door, a window or a damper is not one. */
export const BLIND_CLASSES = ['blind', 'shade', 'shutter', 'curtain', 'awning'] as const;

export interface Blinds {
  /** How many blinds the area has that Home Assistant can reach. */
  count: number;
  /** How far open they are on average, 0 (closed) to 100 (open): a blind's `current_position`, else 0 or 100 by its state. */
  open: number;
}

/** A blind's openness in percent: its position when it reports one, else closed is 0 and anything else is open. */
const openness = (position: number | null, state: string): number =>
  position !== null ? Math.min(100, Math.max(0, position)) : state === 'closed' ? 0 : 100;

/** The blinds of every area at once, one walk of the states: an area with none is not in the map (a blind with no area is in no room; one that is unavailable is left out). */
export function blindsByArea(states: HassEntities, registries: Registries): ReadonlyMap<string, Blinds> {
  const open = new Map<string, number[]>();
  for (const id of blindIds(states)) {
    const state = states[id];
    const areaId = areaOf(id, registries);
    if (!isAvailable(state) || !areaId) continue;
    const list = open.get(areaId) ?? [];
    list.push(openness(numberAttributeOf(states, id, 'current_position'), state.state));
    open.set(areaId, list);
  }
  return new Map(
    [...open].map(([areaId, list]) => [
      areaId,
      {count: list.length, open: Math.round(list.reduce((sum, v) => sum + v, 0) / list.length)},
    ]),
  );
}

/** The entity ids of every blind of the house, so a reader's store tells it when one moves: a walk of the states' keys, since which covers are blinds is the answer. */
export const blindIds = (states: HassEntities): string[] =>
  Object.keys(states).filter(
    id => id.startsWith('cover.') && (BLIND_CLASSES as readonly unknown[]).includes(states[id].attributes.device_class),
  );
