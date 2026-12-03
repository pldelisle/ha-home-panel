// The smart stack's reminders as House settings edits them (spec 42, Install 13): a reminder is a block of its time, its title, its text and its lead, and a lone one stands for a list of one;
// these read the option as a list of blocks, write one key of one reminder back without its empty keys, and say a time the way the native time field takes it.
// Pattern: persistent updates over plain data (copy, never mutate), as room-entries.ts writes a room, around the schema's own shorthand (a lone reminder, src/core/config.ts). Only the reminder
// edited is written again: the others go back exactly as they came, so an imported config is not rewritten for nothing.
// Must not: touch the DOM or a global, check a value (`checkConfig` does, and its problems say a time that is not one), read the clock, or hold a word of any language.
import {isRecord} from './config.ts';

/** The `idle_stack.reminders` option as the config reads it: a lone reminder stands for a list of one, and nothing for none. */
export const reminderEntries = (value: unknown): unknown[] =>
  value === undefined || value === null ? [] : Array.isArray(value) ? value : [value];

/** A reminder as a block: a block as it is, and anything else (a mistake the config card names) as an empty one. */
export const reminderBlock = (entry: unknown): Readonly<Record<string, unknown>> => (isRecord(entry) ? entry : {});

/** A key with nothing in it: the key goes, and the default applies. */
const empty = (v: unknown): boolean => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

/** The reminders with `key` of the one at `index` set to `value` (an empty value takes the key away); the others are as they were. */
export function setReminderKey(reminders: unknown, index: number, key: string, value: unknown): unknown[] {
  const list = [...reminderEntries(reminders)];
  if (!Number.isInteger(index) || index < 0 || index >= list.length) return list;
  list[index] = Object.fromEntries(
    Object.entries({...reminderBlock(list[index]), [key]: value}).filter(([, v]) => !empty(v)),
  );
  return list;
}

/** The reminders with a new one at the end: an empty block, whose time the config card asks for until it is given. */
export const addReminder = (reminders: unknown): unknown[] => [...reminderEntries(reminders), {}];

/**
 * A reminder's time as the native time field takes it, `HH:MM` with its leading zero (`8:00` is `08:00`), or `''` for one that is not a time of day (the field
 * then shows nothing, and the problem under it says what was written).
 */
export function fieldTime(at: unknown): string {
  const m = typeof at === 'string' ? /^\s*(\d{1,2}):(\d{2})\s*$/.exec(at) : null;
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return '';
  return `${m[1].padStart(2, '0')}:${m[2]}`;
}
