// lightsCapsule: the lights capsule of a room card ("2 lights on", "Lights off"), cut from the tiles the Lights tab already groups; lightsSummary: the same count at the end of a room view's Lights heading ("1 of 5 on", ADR 0074).
// Pattern: a pure function over what `lightAreas` returns and the states (a humble object's other half, Meszaros): a room card and the Lights tab count the
// same bulbs, since the tab's tiles say which lights are in an area; the words are catalog messages (`lights.lightsOn` is the pane's own).
// Must not: import Lit or the DOM, read the clock or `hass`, or word a string of its own.
import type {HassEntities} from '../../core/hass.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {LightArea} from '../../providers/light-areas.ts';
import type {RoomCapsuleFact} from '../../ui/feature.ts';

/** The capsule for the area's lights: how many are on, or that they are off; null for an area with no lights. */
export function lightsCapsule(
  tiles: readonly Pick<LightArea, 'areaId' | 'ids'>[],
  states: HassEntities,
  areaId: string,
  t: Translate,
): RoomCapsuleFact | null {
  const ids = tiles.filter(tile => tile.areaId === areaId).flatMap(tile => tile.ids);
  if (!ids.length) return null;
  const on = ids.filter(id => states[id]?.state === 'on').length;
  return {kind: 'lights', label: on ? t('lights.lightsOn', {n: on}) : t('home.room.lightsOff')};
}

/** The end of a room view's Lights heading (ADR 0074): how many of the area's lights are on, of how many ("1 of 5 on"), or that all are off; null for an area with no lights. */
export function lightsSummary(
  tiles: readonly Pick<LightArea, 'areaId' | 'ids'>[],
  states: HassEntities,
  areaId: string,
  t: Translate,
): string | null {
  const ids = [...new Set(tiles.filter(tile => tile.areaId === areaId).flatMap(tile => tile.ids))];
  if (!ids.length) return null;
  const on = ids.filter(id => states[id]?.state === 'on').length;
  return on ? t('room.section.lightsOn', {on, n: ids.length}) : t('room.section.lightsOff');
}
