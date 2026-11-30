// purifierTileModel: what a purifier's room says to `<hp-device-tile>`: the head of the room's card, in the air tone.
// Pattern: a pure view-model function per kind of device (ADR 0044, "the model is computed by a pure function"; Feathers, The Humble Dialog Box): the words are
// the room detail's own (the level is the state, what is high is the kind line), so the card says nothing twice; the wash is the tile's, never the card's.
// Must not: import Lit or the DOM, word a string (`airModel` did), read state or the clock, or style the tile.
import type {TileModel, Tone} from '../../ui/device-tile-view.ts';
import type {RoomDetail} from './model.ts';

/** The tile's tone by the air's level: the air tone while it is good, then the warning's and the alarm's, so a worse room is never quieter. */
const TONE_OF_LEVEL: readonly Tone[] = ['air', 'warn', 'bad'];

/**
 * The tile of one purifier's room: the room's name, its level as the large word and what is high as the kind line. It wears the air tone's wash while the
 * fan runs; moderate air takes the warning's tone and poor air the alarm's, and only poor air `attention` (the wash whatever the fan does, and Material's error container).
 * It is no button: nothing opens from it.
 */
export function purifierTileModel({name, state, headline, tone, fanOn}: RoomDetail): TileModel {
  return {
    kind: headline,
    name,
    state,
    tone: TONE_OF_LEVEL[tone],
    active: fanOn,
    attention: tone === 2,
    object: 'purifier',
    icon: 'aq',
  };
}
