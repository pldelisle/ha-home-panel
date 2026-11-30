// A room's picture: the config's `rooms[].image`, else the area's own picture in Home Assistant, else none (spec 30, "Rooms and pictures").
// Pattern: a pure function over plain data (Bernhardt, functional core): the registries say where each thermostat sits, so a configured room's
// image belongs to the area of its thermostat; the order of the sources is the whole rule.
// Must not: read `hass` itself, fetch or resize a picture, or draw: it returns the URL as written, and the card loads it.
import type {Registries} from './hass.ts';
import {areaOf} from './registry.ts';

/** What the rule needs of a configured room: its thermostat, which says its area, and the picture the config names (null for none). */
export interface RoomImage {
  climate: string;
  image: string | null;
}

const text = (url: string | null | undefined): string | null => url?.trim() || null;

/**
 * The picture of the room that is an area: the `image` of the first configured room whose thermostat is in that area, else the area's
 * `picture` in the registry, else null (the card draws the glass surface, with the room's icon).
 */
export function roomPicture(areaId: string, rooms: readonly RoomImage[], registries: Registries): string | null {
  for (const room of rooms) {
    const image = text(room.image);
    if (image && areaOf(room.climate, registries) === areaId) return image;
  }
  return text(registries.areas?.[areaId]?.picture);
}
