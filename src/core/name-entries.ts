// The `names` option as House settings edits it (spec 42, Install 13): one table per language the panel has, a row per thing renamed in that language (an area, a device, an entity or a name
// Home Assistant gives) with the name the panel shows for it; and the things a row may rename, each with the name Home Assistant gives it.
// Pattern: persistent updates over plain data (copy, never mutate), as config-fields.ts's `setAt` and room-entries.ts write them, over the schema's shape of the option (a key, then a name per language,
// src/core/config.ts); the things are plain rows for the kit's picker (`PickerOption`), prepared as `pickerOptions` prepares an entity's. A row of one language is written without touching the
// thing's name in the other, and a thing left with no name in any language goes.
// Must not: touch the DOM or a global, check a value (`checkConfig` does), resolve a name (`createNames` does), or hold a word of any language (the kinds of thing are worded by the caller).
import {isRecord} from './config.ts';
import type {AreaRegistryEntry, DeviceRegistryEntry, HassEntities} from './hass.ts';

/** The languages the panel speaks, so the languages `names` has a table for, in the order the tables are shown. */
export const NAME_LANGUAGES = ['en', 'fr'] as const;
export type NameLanguage = (typeof NAME_LANGUAGES)[number];

/** A row of a language's table: the thing renamed (its key in `names`) and the name it is given. */
export interface NameRow {
  key: string;
  name: string;
}

/** The option as a block of blocks: anything that is not a block reads as no name at all (the config card names it). */
const blockOf = (names: unknown): Record<string, unknown> => (isRecord(names) ? names : {});

/** The rows of a language, in the order the option holds the things: each thing that has a name in it. */
export function nameRows(names: unknown, language: NameLanguage): NameRow[] {
  return Object.entries(blockOf(names)).flatMap(([key, byLanguage]) => {
    const name = isRecord(byLanguage) ? byLanguage[language] : undefined;
    return typeof name === 'string' ? [{key, name}] : [];
  });
}

/** `names` with the thing's entry as `entry` has it: a thing with no name left goes, and an option with no thing left is nothing (the default applies). */
function withEntry(names: unknown, key: string, entry: Record<string, unknown>): Record<string, unknown> | undefined {
  const next = {...blockOf(names)};
  if (Object.keys(entry).length === 0) delete next[key];
  else next[key] = entry;
  return Object.keys(next).length ? next : undefined;
}

/** The thing's names in every language, as a block. */
const entryOf = (names: unknown, key: string): Record<string, unknown> => {
  const block = blockOf(names);
  const entry = Object.hasOwn(block, key) ? block[key] : undefined;
  return isRecord(entry) ? {...entry} : {};
};

/** `names` with the thing `key` called `name` in `language` (an empty name is kept, the row stays while it is typed); its names in the other languages are as they were. */
export function setName(names: unknown, language: NameLanguage, key: string, name: string): Record<string, unknown> {
  return withEntry(names, key, {...entryOf(names, key), [language]: name}) as Record<string, unknown>;
}

/** `names` without the thing's name in `language`: the thing goes when it has no name left. */
export function removeName(names: unknown, language: NameLanguage, key: string): Record<string, unknown> | undefined {
  const entry = entryOf(names, key);
  delete entry[language];
  return withEntry(names, key, entry);
}

/**
 * `names` with the row of `language` that renamed `from` now renaming `to`, under the same name: the name moves to the other thing, and `from` keeps its names in the
 * other languages. The same thing, or a `to` that already has a name in this language, changes nothing.
 */
export function renameThing(names: unknown, language: NameLanguage, from: string, to: string): unknown {
  if (from === to || !to) return names;
  const name = entryOf(names, from)[language];
  if (typeof name !== 'string' || typeof entryOf(names, to)[language] === 'string') return names;
  return setName(removeName(names, language, from), language, to, name);
}

/** A thing a row may rename: its key, the name Home Assistant gives it, and the kind it is (an entity's room), as the kit's picker lists an option. */
export interface NameTarget {
  id: string;
  name: string;
  room: string;
}

/** How each kind of thing is said in the picker, in the caller's language. */
export interface NameKinds {
  area: string;
  device: string;
}

const collator = new Intl.Collator('en', {sensitivity: 'base', numeric: true});
const text = (v: unknown): string => (typeof v === 'string' ? v : '');

/**
 * What a row may rename: the areas, the devices and the entities of the house, each with the name Home Assistant gives it (not the panel's: the row is what changes that),
 * the areas first, then the devices, then the entities with their area's name; within a kind, by name. A device with no name is left out.
 */
export function nameTargets(
  states: HassEntities,
  areas: Readonly<Record<string, AreaRegistryEntry>> | undefined,
  devices: Readonly<Record<string, DeviceRegistryEntry>> | undefined,
  entityArea: (id: string) => string,
  kinds: NameKinds,
): NameTarget[] {
  const byName = (a: NameTarget, b: NameTarget) => collator.compare(a.name, b.name) || collator.compare(a.id, b.id);
  const areaRows = Object.entries(areas ?? {}).map(([id, area]) => ({
    id,
    name: text(area.name) || id,
    room: kinds.area,
  }));
  const deviceRows = Object.entries(devices ?? {}).flatMap(([id, device]) => {
    const name = text(device.name_by_user) || text(device.name);
    return name ? [{id, name, room: kinds.device}] : [];
  });
  const areaName = (id: string) => text(areas?.[id]?.name) || id;
  const entityRows = Object.entries(states).map(([id, state]) => {
    const area = entityArea(id);
    return {id, name: text(state.attributes.friendly_name) || id, room: area ? areaName(area) : ''};
  });
  return [...areaRows.sort(byName), ...deviceRows.sort(byName), ...entityRows.sort(byName)];
}
