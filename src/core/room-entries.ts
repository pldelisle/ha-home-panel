// The rooms option as House settings edits it (spec 42, Install 11): a room is written either as its thermostat's entity id alone or as a block that also gives its icon, its
// picture and the rest; these read both shapes as a block and write a room back in the shorter one whenever it says nothing beyond its thermostat.
// Pattern: persistent updates over plain data (copy, never mutate), as config-fields.ts's `setAt` and Redux's reducers write them, around the schema's own shorthand (a room written
// as its thermostat stands for `{climate}`, src/core/config.ts). Only the room edited is written again: the others go back exactly as they came, so an imported config is not
// rewritten for nothing.
// Must not: touch the DOM or a global, check a value (`checkConfig` does), resolve a room (`resolveConfig` does), or hold a word of any language.
import {isRecord} from './config.ts';

/** The `rooms` option as the config reads it: a lone room stands for a list of one, and nothing for none. */
export const roomEntries = (value: unknown): unknown[] =>
  value === undefined || value === null ? [] : Array.isArray(value) ? value : [value];

/** A room as a block: a block as it is, and anything else (a thermostat's id, or a mistake) as the thermostat of a block. */
export const roomBlock = (entry: unknown): Readonly<Record<string, unknown>> =>
  isRecord(entry) ? entry : {climate: entry};

/** A key with nothing in it: the key goes, and the default applies. */
const empty = (v: unknown): boolean => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

/** A room as it is written: its thermostat alone when the block says nothing else, else the block without its empty keys. */
export function roomEntry(block: Readonly<Record<string, unknown>>): unknown {
  const kept = Object.fromEntries(Object.entries(block).filter(([, v]) => !empty(v)));
  const keys = Object.keys(kept);
  return keys.length === 1 && keys[0] === 'climate' ? kept.climate : kept;
}

/** The rooms with `key` of the room at `index` set to `value` (an empty value takes the key away); the other rooms are as they were. */
export function setRoomKey(rooms: unknown, index: number, key: string, value: unknown): unknown[] {
  const list = [...roomEntries(rooms)];
  if (!Number.isInteger(index) || index < 0 || index >= list.length) return list;
  list[index] = roomEntry({...roomBlock(list[index]), [key]: value});
  return list;
}

/** The thermostats the rooms name, in order. */
export const listedThermostats = (rooms: unknown): string[] =>
  roomEntries(rooms)
    .map(entry => roomBlock(entry).climate)
    .filter((id): id is string => typeof id === 'string' && id !== '');

/** The rooms with a room for `climate` at the end, written as its thermostat alone. */
export const addRoom = (rooms: unknown, climate: string): unknown[] => [...roomEntries(rooms), climate];
