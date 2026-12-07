// What a room card is told about one room: its name and icon, its picture, the readings its subjects give the capsules along its bottom and the playing mark in its corner (ADR 0039's `room.chip`, spec 30 A5 and A6, `room.playing`, spec 52).
// Pattern: a view-model function (Fowler, PoEAA, Presentation Model) over the registry's descriptors, the room rules and the picture rule:
// the shell asks each subject only for its chip, its capsules and what plays (ADR 0017), and `<hp-room-card>` draws what comes back and knows nothing of the house.
// The one capsule no subject gives is the blinds', read from the blinds provider: the panel has no Blinds subject, and a room's blinds are a fact of the room.
// Must not: read an entity but through a provider, draw, or know which subject gives which chip or capsule: the descriptors answer.
import type {Registries} from '../core/hass.ts';
import type {Translate} from '../core/i18n/messages.ts';
import {roomConfiguredIcon, roomPicture, type ConfiguredRoom} from '../core/room-picture.ts';
import type {RoomIcon} from '../core/room-icons.ts';
import {blindsByArea, type Blinds} from '../providers/blinds.ts';
import type {FeatureDescriptor, FeatureEnv, RoomCapsuleFact, RoomPlaying} from '../ui/feature.ts';
import type {RoomCapsule} from '../ui/room-card.ts';
import {roomIcon, roomSubjects, type Room} from './room.ts';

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
  /** What plays in the room (spec 52), or'd over the subjects that say. */
  playing: RoomPlaying;
  /** The same, worded for a screen reader: music first, then the television. */
  playingWords: string[];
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
 * The cards of the rooms: the picture is the config's `rooms[].image`, else the area's picture in Home Assistant, else none; the chips and the capsules are those of
 * the subjects that list the area. Each subject is asked once for the whole render (its areas, its capsules for every room), and the house's blinds are read once,
 * so the cost does not grow with the number of rooms; a subject with nothing to say for a room is left out of its card.
 */
export function roomCardViews(
  rooms: readonly Room[],
  features: readonly FeatureDescriptor[],
  env: FeatureEnv,
  configured: readonly ConfiguredRoom[],
  registries: Registries,
): RoomCardView[] {
  const {hass, t} = env.store;
  const areaIds = rooms.map(room => room.areaId);
  // the subjects that have tiles in a room, as the room view takes them (`roomSubjects`): a subject that lists other areas has nothing to say there
  const subjects = roomSubjects(features, env).map(({feature, areas}) => ({
    areas,
    room: feature.room,
    capsules: feature.room?.capsules?.(
      env,
      areaIds.filter(id => areas.has(id)),
    ),
    playing: feature.room?.playing?.(
      env,
      areaIds.filter(id => areas.has(id)),
    ),
  }));
  const blinds = hass ? blindsByArea(hass.states, registries) : new Map<string, Blinds>();
  return rooms.map(room => {
    const figures: string[] = [];
    const facts: RoomCapsuleFact[] = [];
    const playing: RoomPlaying = {music: false, tv: false};
    for (const subject of subjects) {
      if (!subject.areas.has(room.areaId)) continue;
      const chip = subject.room?.chip?.(env, room.areaId);
      if (chip) figures.push(chip);
      const capsule = subject.capsules?.get(room.areaId);
      if (capsule) facts.push(capsule);
      const plays = subject.playing?.get(room.areaId);
      if (plays) {
        playing.music ||= plays.music;
        playing.tv ||= plays.tv;
      }
    }
    const shades = blinds.get(room.areaId);
    if (shades) facts.push(blindsCapsule(shades, t));
    return {
      areaId: room.areaId,
      name: room.name,
      icon: roomConfiguredIcon(room.areaId, configured, registries) ?? roomIcon(room.name),
      image: roomPicture(room.areaId, configured, registries),
      figures,
      playing,
      playingWords: [
        ...(playing.music ? [t('home.room.musicPlaying')] : []),
        ...(playing.tv ? [t('home.room.tvOn')] : []),
      ],
      capsules: CAPSULES.flatMap(({kind, icon}) =>
        facts.filter(fact => fact.kind === kind).map(({label}) => ({icon, label})),
      ),
    };
  });
}
