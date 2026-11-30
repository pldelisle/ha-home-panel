// climateTileModel: what a Climate item says to `<hp-device-tile>`: the house's, a room thermostat's or the heat pump's tile, in the heating tone.
// Pattern: a pure view-model function per kind of device (ADR 0044, "the model is computed by a pure function"; Feathers, The Humble Dialog Box): the words are
// `climateItems`'s own (the status line is the tile's kind line, the reading its state), so a tile and a list row never word an item twice, and the tile's
// look (wash, badge, object, size) is the kit's, which no feature styles.
// Must not: import Lit or the DOM, word a string (the item's are worded), read state or the clock, or style the tile.
import type {TileModel} from '../../ui/device-tile-view.ts';
import type {ClimateItem} from './items.ts';

/**
 * The tile of one item: lit with the heating wash while the thing heats (the item's `on` tone), at rest with none otherwise, and in need of a look when it
 * cannot be reached. An unreachable thermostat is `attention`, not `unavailable`, so the tile can still be tapped: its detail says what is wrong.
 */
export function climateTileModel({id, icon, name, sub, value, tone}: ClimateItem): TileModel {
  const lost = tone === 'bad';
  return {
    kind: sub,
    name,
    state: value,
    tone: lost ? 'bad' : 'heat',
    active: tone === 'on',
    attention: lost,
    object: id === 'hp' ? 'heatPump' : 'thermostat',
    icon,
    acts: true,
  };
}
