// What a room card is told about one room: its name and icon, its picture, the readings its subjects give and the capsules along its bottom (ADR 0039's `room.chip`, spec 30 A5 and A6).
// Pattern: a view-model function (Fowler, PoEAA, Presentation Model) over the registry's descriptors, the room rules and the picture rule:
// the shell asks each subject only for its chip and its capsule (ADR 0017), and `<hp-room-card>` draws what comes back and knows nothing of the house.
// The one capsule no subject gives is the blinds', read from the blinds provider: the panel has no Blinds subject, and a room's blinds are a fact of the room.
// Must not: read an entity but through a provider, draw, or know which subject gives which chip or capsule: the descriptors answer.
import type {Registries} from '../core/hass.ts';
import type {Translate} from '../core/i18n/messages.ts';
import {roomConfiguredIcon, roomPicture, type ConfiguredRoom} from '../core/room-picture.ts';
import type {RoomIcon} from '../core/room-icons.ts';
import {blindsIn, type Blinds} from '../providers/blinds.ts';
import type {FeatureDescriptor, FeatureEnv, RoomCapsuleFact} from '../ui/feature.ts';
import type {RoomCapsule} from '../ui/room-card.ts';
import {roomIcon, subjectsOf, type Room} from './room.ts';

/** One room as the card draws it. The icon is the config's `rooms[].icon` for the room when it names one, else guessed from the name. */
export interface RoomCardView {
  areaId: string;
  name: string;
  icon: RoomIcon;
  /** The picture's URL, or null: the card then takes the glass surface and the room's icon. */
  image: string | null;
  /** The chips the subjects give for the room ("21°", "45 %"), in the registry's order, over its name. */
  figures: string[];
  /** The capsules along the bottom, lights then blinds then heating, each only when the room has something to say about it. */
  capsules: RoomCapsule[];
}

// the badge each capsule's kind wears, in the order the capsules are drawn
const CAPSULES: readonly {kind: RoomCapsuleFact['kind']; icon: RoomCapsule['icon']}[] = [
  {kind: 'lights', icon: 'bulb'},
  {kind: 'blinds', icon: 'sun'},
  {kind: 'heating', icon: 'therm'},
];

/** The blinds' words: all closed, all open or how far open they are on average. */
export function blindsCapsule(blinds: Blinds, t: Translate): RoomCapsuleFact {
  const {count: n, open: percent} = blinds;
  const label =
    percent === 0
      ? t('home.room.blindsClosed', {n})
      : percent === 100
        ? t('home.room.blindsOpen', {n})
        : t('home.room.blindsAt', {n, percent});
  return {kind: 'blinds', label};
}

/**
 * The card of a room: the picture is the config's `rooms[].image`, else the area's picture in Home Assistant, else none; the chips and the capsules are those of
 * the subjects that list the area, each asked once for this area, and a subject with nothing to say is left out.
 */
export function roomCardView(
  room: Room,
  features: readonly FeatureDescriptor[],
  env: FeatureEnv,
  configured: readonly ConfiguredRoom[],
  registries: Registries,
): RoomCardView {
  const figures: string[] = [];
  const facts: RoomCapsuleFact[] = [];
  // the subjects that have tiles in this room, as the room view takes them (`subjectsOf`): a subject that lists other areas has nothing to say here
  for (const f of subjectsOf(features, env, room.areaId)) {
    const chip = f.room?.chip?.(env, room.areaId);
    if (chip) figures.push(chip);
    const capsule = f.room?.capsule?.(env, room.areaId);
    if (capsule) facts.push(capsule);
  }
  const {hass, t} = env.store;
  const blinds = hass ? blindsIn(hass.states, registries, room.areaId) : null;
  if (blinds) facts.push(blindsCapsule(blinds, t));
  return {
    areaId: room.areaId,
    name: room.name,
    icon: roomConfiguredIcon(room.areaId, configured, registries) ?? roomIcon(room.name),
    image: roomPicture(room.areaId, configured, registries),
    figures,
    capsules: CAPSULES.flatMap(({kind, icon}) =>
      facts.filter(fact => fact.kind === kind).map(({label}) => ({icon, label})),
    ),
  };
}
