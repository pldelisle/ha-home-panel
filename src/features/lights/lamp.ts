// lampsOf, lampView and lampTile: a room's bulbs as the Lights dashboard's lamp tiles (spec 44): one for each button of a room that has more than one (a light group, or a loose light), what it reads, how it is worded and the tile it acts as.
// Pattern: pure functions over plain data (Bernhardt, functional core): the room's tile gives its buttons (`units`) and their short names (`labels`), the states give each button's lights and what they are doing (`areaState`), and the lamp is
// drawn by `<hp-light-tile>` as the room is, from a `TileView`; a command acts on the lamp as on a room of its own lights (`lampTile` is the `CommandTile` that makes `setBrightness` leave Auto for these lights alone).
// Must not: word a string but through `t`, read the clock, the DOM or `hass` itself, send a command, or know the sheet a tap opens.
import {joined} from '../../core/figures.ts';
import type {HassEntities} from '../../core/hass.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {attributeOf} from '../../core/states.ts';
import type {CommandTile} from './commands.ts';
import type {LightTile} from './inputs.ts';
import type {TileView} from './model.ts';
import {areaState} from './state.ts';

/** One button of a room: its entity (a light group or a loose light), its name, and the lights it switches. */
export interface Lamp {
  /** The button's entity id: the lamp's key. */
  id: string;
  /** The key of the room's tile it sits in. */
  tileKey: string;
  /** Its short name ("Island"). */
  name: string;
  /** The lights it switches: a group's members that the room's tile switches, else the light itself. */
  ids: string[];
}

/** A light group carries its members in its `entity_id` attribute. */
const membersOf = (states: HassEntities, id: string, within: readonly string[]): string[] => {
  const members = attributeOf(states, id, 'entity_id');
  const own = Array.isArray(members) ? members.map(String).filter(member => within.includes(member)) : [];
  return own.length ? own : [id];
};

/** The room's lamps, in the order of its buttons: none for a room with a single button, whose tile is the room's own. */
export function lampsOf(tile: Pick<LightTile, 'key' | 'ids' | 'units' | 'labels'>, states: HassEntities): Lamp[] {
  if (tile.units.length < 2) return [];
  return tile.units.map((id, i) => ({
    id,
    tileKey: tile.key,
    name: tile.labels[i] || id,
    ids: membersOf(states, id, tile.ids),
  }));
}

/** The lamp with this button's id, in the room that has it. */
export function lampOf(
  tiles: readonly LightTile[],
  id: string,
  states: HassEntities,
): {tile: LightTile; lamp: Lamp} | undefined {
  for (const tile of tiles) {
    const lamp = lampsOf(tile, states).find(candidate => candidate.id === id);
    if (lamp) return {tile, lamp};
  }
  return undefined;
}

/** The tile a command acts on for this lamp: the room's switch and mode, with the lamp's lights and what they are doing, no partner (a lamp is one button, not a room). */
export function lampTile(tile: LightTile, lamp: Lamp, states: HassEntities): CommandTile {
  return {key: lamp.id, ids: lamp.ids, al: tile.al, mode: tile.mode, state: areaState(lamp, states), link: null};
}

/** The lamp as `<hp-light-tile>` draws a room: its name under "Lights · Kitchen", the large brightness, the fill, a lamp's picture and its bulb. */
export function lampView(tile: LightTile, lamp: Lamp, states: HassEntities, t: Translate): TileView {
  const state = areaState(lamp, states);
  const name = lamp.name;
  const room = tile.name || t('lights.otherLights');
  return {
    key: lamp.id,
    name,
    kind: joined(t('ui.tile.kind.lights'), room),
    state: !state.avail
      ? t('lights.unavailable')
      : state.any
        ? t('lights.percent', {n: String(state.br)})
        : t('lights.off'),
    level: state.any ? state.br / 100 : 0,
    object: 'lamp',
    bulbLabel: t('lights.areaLights', {name}),
    on: state.any,
    available: state.avail,
    tint: state.tint,
    linkedWith: null,
    pair: null,
    pairTint: '',
  };
}
