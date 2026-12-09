// mediaTileModel: a player's tile of the Media list as the model `<hp-device-tile>` draws (spec 30 A12, ADR 0044): one word large, the media tone while it is on.
// Pattern: a pure function from the model's `MediaTileView` to the kit's `TileModel`, a humble object's other half (Meszaros): `<hp-media-tile>` places what
// it returns and styles nothing. The television is `On`, `Off` or `Not responding`; a speaker is `Playing`, `Paused`, `Idle`, `Off` or `Unavailable`, and its volume
// is the tile's level, which a slide of the finger or the arrow keys sets (the pod's slider with its − and + is the same level, held under the same key).
// Must not: read an entity or the clock, word a string (the tile view says every one), send a command, or know how the tile draws the wash.
import {joined} from '../../core/figures.ts';
import type {TileModel} from '../../ui/device-tile-view.ts';
import type {MediaTileView} from './model.ts';

/** The tile for one player. */
export function mediaTileModel(tile: MediaTileView): TileModel {
  const base: TileModel = {
    kind: joined(tile.kindLabel, tile.detail),
    name: tile.title,
    state: tile.state,
    tone: 'media',
    active: tile.on,
    // a HomePod mini, a HomePod or an Apple TV is drawn as itself (ADR 0078)
    object: tile.kind === 'tv' ? 'television' : (tile.device ?? 'speaker'),
    acts: true,
    hint: tile.description,
  };
  const {control} = tile;
  // a speaker that reports a volume and can set it: the volume is the level, and a slide sets it. The level is washed whether or not the speaker plays,
  // so a slide on a paused or idle one still draws its fill under glass (Material draws the track), and the slider is named for the volume, not the speaker
  if (control.kind === 'play' && control.volume) {
    return {...base, level: control.volume.level, slide: true, slideLabel: control.volume.label, washed: true};
  }
  return base;
}
