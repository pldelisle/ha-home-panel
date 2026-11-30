// A room's picture: the config's `rooms[].image`, else the area's own picture in Home Assistant, else none (spec 30, "Rooms and pictures").
// Pattern: a pure function over plain data (Bernhardt, functional core): the registries say where each thermostat sits, so a configured room's
// image belongs to the area of its thermostat; the order of the sources is the whole rule.
// Must not: read `hass` itself, fetch or resize a picture, or draw: it returns the URL as written, and the card loads it.
import type {Registries} from './hass.ts';
import type {RoomIcon} from './room-icons.ts';
import {areaOf} from './registry.ts';

/** What the rules need of a configured room: its thermostat, which says its area, the picture the config names (null for none) and its icon when the config names one. */
export interface ConfiguredRoom {
  climate: string;
  image: string | null;
  explicitIcon?: RoomIcon | null;
}

const text = (url: string | null | undefined): string | null => url?.trim() || null;

/**
 * The picture of the room that is an area: the `image` of the first configured room whose thermostat is in that area, else the area's
 * `picture` in the registry, else null (the card draws the glass surface, with the room's icon).
 */
export function roomPicture(areaId: string, rooms: readonly ConfiguredRoom[], registries: Registries): string | null {
  for (const room of rooms) {
    const image = text(room.image);
    if (image && areaOf(room.climate, registries) === areaId) return image;
  }
  return text(registries.areas?.[areaId]?.picture);
}

/** The icon the config gives the room that is an area (the first configured room of that area that names one), else null: the caller guesses from the name. */
export function roomConfiguredIcon(
  areaId: string,
  rooms: readonly ConfiguredRoom[],
  registries: Registries,
): RoomIcon | null {
  return rooms.find(room => room.explicitIcon && areaOf(room.climate, registries) === areaId)?.explicitIcon ?? null;
}
