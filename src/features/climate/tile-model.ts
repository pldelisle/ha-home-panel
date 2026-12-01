// climateTileModel: what a Climate item says to `<hp-device-tile>`: the house's, a room thermostat's or the heat pump's tile, in the heating tone (blue while the heat pump or a central thermostat is in `cool` mode or cools).
// Pattern: a pure view-model function per kind of device (ADR 0044, "the model is computed by a pure function"; Feathers, The Humble Dialog Box): the words are
// `climateItems`'s own (the status line is the tile's kind line, the reading its state), so a tile and a list row never word an item twice, and the tile's
// look (wash, badge, object, size) is the kit's, which no feature styles.
// Must not: import Lit or the DOM, word a string (the item's are worded), read state or the clock, or style the tile.
import type {HeaterPicture} from '../../core/ha.ts';
import type {TileModel} from '../../ui/device-tile-view.ts';
import type {ObjectKey} from '../../ui/object-keys.ts';
import type {ClimateItem} from './items.ts';

/** The pictures the house chose, by the item's key (`PanelSystemData.pictures`, as `parseSystemData` reads it). */
export type HeaterPictures = Readonly<Record<string, HeaterPicture>>;

/** The picture the house chose for a room's heater, else a baseboard: what its tile draws and what its Picture row shows pressed. */
export const roomPicture = (pictures: HeaterPictures | undefined, key: string): HeaterPicture =>
  (pictures && Object.hasOwn(pictures, key) ? pictures[key] : undefined) ?? 'baseboard';

/**
 * The heater a tile draws: the heat pump's indoor unit for the heat pump; the thermostat for central heating (the whole house, and a room whose thermostat
 * offers `cool` or `heat_cool`); any other room's, an electric heater in the room, the picture the house chose for it, else a baseboard.
 */
export function heaterObject({id, central}: ClimateItem, pictures: HeaterPictures | undefined): ObjectKey {
  if (id === 'hp') return 'heatPump';
  if (id === 'house' || central === true) return 'thermostat';
  return roomPicture(pictures, id);
}

/**
 * The tile of one item: lit while the thing heats (the item's `on` tone) or cools, at rest otherwise, and in need of a look when it cannot be reached. Its
 * tone is `cool` (blue) while the heat pump or a central thermostat is on the cooling side, a `cool` mode that idles included, and `heat` otherwise.
 * An unreachable thermostat is `attention`, not `unavailable`, so the tile can still be tapped: its detail says what is wrong.
 */
export function climateTileModel(item: ClimateItem, pictures?: HeaterPictures): TileModel {
  const {icon, name, sub, value, tone, cool, cooling} = item;
  const lost = tone === 'bad';
  return {
    kind: sub,
    name,
    state: value,
    tone: lost ? 'bad' : cool || cooling ? 'cool' : 'heat',
    active: !lost && (tone === 'on' || cooling === true),
    attention: lost,
    object: heaterObject(item, pictures),
    icon,
    acts: true,
  };
}
