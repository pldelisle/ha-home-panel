// What a room card is told about one room: its name and icon, its picture and the chips its subjects give (ADR 0039's `room.chip`).
// Pattern: a view-model function (Fowler, PoEAA, Presentation Model) over the registry's descriptors, the room rules and the picture rule:
// the shell asks each subject only for its chip (ADR 0017), and `<hp-room-card>` draws what comes back and knows nothing of the house.
// Must not: read an entity or the DOM, draw, or know which subject gives which chip: the descriptors answer.
import type {Registries} from '../core/hass.ts';
import {roomPicture, type RoomImage} from '../core/room-picture.ts';
import type {RoomIcon} from '../core/room-icons.ts';
import type {FeatureDescriptor, FeatureEnv} from '../ui/feature.ts';
import {roomIcon, type Room} from './room.ts';

/** One room as the card draws it. */
export interface RoomCardView {
  areaId: string;
  name: string;
  icon: RoomIcon;
  /** The picture's URL, or null: the card then takes the glass surface and the room's icon. */
  image: string | null;
  /** The chips the subjects give for the room ("21°", "45 %"), in the registry's order, over its name. */
  figures: string[];
}

/**
 * The card of a room: the picture is the config's `rooms[].image`, else the area's picture in Home Assistant, else none; the chips are those of the
 * subjects the house shows, each asked once for this area, and a subject with nothing to say is left out.
 */
export function roomCardView(
  room: Room,
  features: readonly FeatureDescriptor[],
  env: FeatureEnv,
  configured: readonly RoomImage[],
  registries: Registries,
): RoomCardView {
  const figures: string[] = [];
  for (const f of features) {
    if (f.available?.(env) === false) continue;
    const chip = f.room?.chip?.(env, room.areaId);
    if (chip) figures.push(chip);
  }
  return {
    areaId: room.areaId,
    name: room.name,
    icon: roomIcon(room.name),
    image: roomPicture(room.areaId, configured, registries),
    figures,
  };
}
