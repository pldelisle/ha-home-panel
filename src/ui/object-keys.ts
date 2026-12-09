// The keys of the device tile's object set: the twenty-six things the panel draws, and the message that names each.
// Pattern: a closed vocabulary as a const tuple (TypeScript handbook, `as const`), so a drawing, a message and a model cannot disagree
// on a name; it is its own file so the shell's bundle knows the names without the drawings, which are one lazy chunk (spec 30, ADR 0044).
// Must not: hold a drawing, import the chunk that does, or word a string (the catalogs do).
import type {MessageKey} from '../core/i18n/en.ts';

/** In the order spec 30 lists them: the rooms' fixtures, then heating, then the rest; the three Apple players follow the speaker (ADR 0078). */
export const OBJECT_KEYS = [
  'door',
  'lamp',
  'ceilingLight',
  'recessed',
  'wallLamp',
  'thermostat',
  'radiator',
  'baseboard',
  'convector',
  'heatPump',
  'blind',
  'garage',
  'plug',
  'fan',
  'purifier',
  'speaker',
  'homePodMini',
  'homePod',
  'appleTv',
  'television',
  'camera',
  'car',
  'charger',
  'waterHeater',
  'vacuum',
  'alarm',
] as const;

export type ObjectKey = (typeof OBJECT_KEYS)[number];

/** Whether a word is one of the drawn objects (a config's `objects:` override is text until this says so). */
export const isObjectKey = (word: string): word is ObjectKey => (OBJECT_KEYS as readonly string[]).includes(word);

/** The message that names an object ("Garage door"): the kind line a tile starts with when its owner gives none. */
export const kindMessage = (object: ObjectKey): MessageKey => `ui.tile.kind.${object}`;
