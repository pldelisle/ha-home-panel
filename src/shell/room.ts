// A room as the panel lists it: its area and name, the glyph its chip, row and header wear, guessed from the name, and which subjects have tiles in it.
// Pattern: a value type and a pure function over `guessIcon`, the table-driven guess (McConnell, Code Complete); a module of its own so the Home pane and
// the More sheet can draw a room without importing `rooms.ts`, which imports the registry, which imports the Home pane (a cycle).
// Must not: read the DOM, an entity or a locale, or draw: it returns a name, or the descriptors that answer for a room.
import {guessIcon, type RoomIcon} from '../core/room-icons.ts';
import type {FeatureDescriptor, FeatureEnv} from '../ui/feature.ts';

/** One room of the sidebar: an area of Home Assistant with its display name. */
export interface Room {
  areaId: string;
  name: string;
}

/**
 * A room's icon: `guessIcon` of its name, except that a name it has no word for is the house, not the thermometer it falls back to
 * (that is Climate's icon, and `guessIcon` stays as Climate's baselines have it).
 */
export const roomIcon = (name: string): RoomIcon => {
  const icon = guessIcon(name);
  return icon === 'therm' ? 'house' : icon;
};

/** Whether a subject's room part shows: its own answer, else its tab's (a hidden section has no tiles in a room). */
export const roomShown = (f: FeatureDescriptor, env: FeatureEnv): boolean =>
  f.room?.shown ? f.room.shown(env) : f.available?.(env) !== false;

/** A subject that shows room parts, with the areas it lists: what a render of every room's card asks the registry once, not once for each card. */
export interface RoomSubject {
  feature: FeatureDescriptor;
  areas: ReadonlySet<string>;
}

/** The subjects with a room part that the house shows, in registry order, each with the areas it lists. */
export const roomSubjects = (features: readonly FeatureDescriptor[], env: FeatureEnv): RoomSubject[] =>
  features.flatMap(feature =>
    feature.room && roomShown(feature, env) ? [{feature, areas: new Set(feature.room.areas(env))}] : [],
  );

/** The subjects with tiles in the room, in registry order: those with a room part that the house shows and that list the area. */
export const subjectsOf = (
  features: readonly FeatureDescriptor[],
  env: FeatureEnv,
  areaId: string,
): FeatureDescriptor[] => features.filter(f => f.room && roomShown(f, env) && f.room.areas(env).includes(areaId));
