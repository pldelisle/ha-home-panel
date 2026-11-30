// sensorTile: a door or motion sensor's row as the model `<hp-device-tile>` draws (spec 30 A12, ADR 0044): the word is always the state, the wash is the tone.
// Pattern: a pure function from the model's row to the kit's `TileModel`, a humble object's other half (Meszaros): the sensor card places what it returns and
// styles nothing. An open door takes the open wash (`warn`) and needs a look; a closed one takes the closed wash (`ok`) without being active, so Material leaves it neutral; a sensor that sees someone takes
// the security tone; a sensor off the air is neutral and says "Offline" (not the tile's `unavailable`, which refuses the tap: its history still opens).
// Must not: read an entity or the clock, word a string (the row says every one), or know how the tile draws the wash.
import {joined} from '../../core/figures.ts';
import type {TileModel} from '../../ui/device-tile-view.ts';
import type {SensorRow} from './model.ts';

/** The tile for one sensor row: every word on it is the row's own, already in the panel's language. */
export function sensorTile(row: SensorRow): TileModel {
  const offline = row.tone === 'off';
  const kind = joined(row.kindLabel, row.sub);
  if (row.kind === 'door') {
    const open = row.tone === 'warn';
    return {
      kind,
      name: row.name,
      state: row.main,
      tone: offline ? 'neutral' : open ? 'warn' : 'ok',
      // `active` is what is on, open or needs a look: a closed door at rest is not, and Material draws it neutral; its green is `washed`
      active: open,
      washed: !offline && !open,
      attention: open,
      object: 'door',
      acts: true,
    };
  }
  const moving = row.tone === 'act';
  return {
    kind,
    name: row.name,
    state: row.main,
    tone: moving ? 'security' : 'neutral',
    active: moving,
    washed: false,
    attention: false,
    icon: 'walk',
    acts: true,
  };
}
