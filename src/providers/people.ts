// Who is home: the configured people, each home or away and since when, and the iCloud trackers behind them that stopped updating.
// Pattern: an adapter below the features (ADR 0025): the header's chips, the Home card and the smart stack read one answer; the
// rules copy the legacy `presence()` and the stack's "presence not updating" reading, which #266 deletes with the legacy stack.
// House settings' People field reads `personChoices` (spec 42, Install 9): the person entities and the configured names as one list, with the same matching rule.
// Must not: word anything a person reads (the people model does), read the DOM or `hass` itself, or reorder the config's people.
import {fold} from '../core/fold.ts';
import type {HassEntities, Registries} from '../core/hass.ts';
import {isHidden} from '../core/registry.ts';
import {isAvailable, textAttributeOf} from '../core/states.ts';

/** One configured person, as the trackers say. */
export interface Person {
  /** The name as the config gives it. */
  name: string;
  home: boolean;
  /** When an away person left (the entity's `last_changed`, ISO); null while home or when no tracker says. */
  since: string | null;
  /** When the person entity last changed, home or away (ISO): the smart stack's "came or left"; null when the trackers decided. */
  changed: string | null;
}

/** An iCloud tracker behind a person entity that has not reported for three hours. */
export interface FrozenTracker {
  /** `device_tracker.*`. */
  id: string;
  /** Its `last_updated`, ISO. */
  updated: string;
}

/** Three hours, in minutes, rounded as the legacy stack rounded: a tracker 179.5 minutes old is frozen. */
const FROZEN_MINUTES = 180;

/** Only these devices go where their owner goes: an iPad or a laptop stays home and would keep its owner home. */
const CARRIED = /iphone|watch/i;

const firstWord = (text: string): string => fold(text).split(/\s+/)[0] ?? '';

/** The configured name whose fold is the first word of `text`, or undefined. */
const whoIs = (text: string, people: string[]): string | undefined =>
  people.find(name => firstWord(text) === fold(name));

/** "Alex's iPhone" and "iPhone de Alex" (or "d'Alex") as `[owner, device]`, or null for any other name. */
function ownerAndDevice(name: string): [string, string] | null {
  const possessive = name.match(/^(.+?)[’']s\s+(.+)$/);
  if (possessive) return [possessive[1], possessive[2]];
  const french = name.match(/^(.+?)\s+(?:de|d[’'])\s*(.+)$/);
  return french ? [french[2], french[1]] : null;
}

/** The configured name that owns a visible iPhone or watch tracker, or undefined for any other entity. */
function trackerOwner(states: HassEntities, registries: Registries, id: string, people: string[]): string | undefined {
  if (!id.startsWith('device_tracker.') || isHidden(id, registries)) return undefined;
  const parts = ownerAndDevice(textAttributeOf(states, id, 'friendly_name') ?? '');
  return parts && CARRIED.test(parts[1]) ? whoIs(parts[0], people) : undefined;
}

/**
 * The configured people in the config's order, each home or away. A `person.*` whose name's first word is a configured name wins
 * (it follows the trackers chosen in Home Assistant's People settings); when no person entity matches, each owner's visible
 * iPhones and watches decide: home when any is home, else away since the last of them that left. Case and accents never decide.
 */
export function presence(states: HassEntities, registries: Registries, people: string[]): Person[] {
  const by = new Map<string, Person>();
  for (const id of Object.keys(states)) {
    if (!id.startsWith('person.')) continue;
    const who = whoIs(textAttributeOf(states, id, 'friendly_name') ?? '', people);
    const s = states[id];
    if (who && isAvailable(s))
      by.set(who, {
        name: who,
        home: s.state === 'home',
        since: s.state === 'home' ? null : s.last_changed,
        changed: s.last_changed,
      });
  }
  if (!by.size)
    for (const id of Object.keys(states)) {
      const who = trackerOwner(states, registries, id, people);
      const s = states[id];
      if (!who || !isAvailable(s)) continue;
      const person = by.get(who) ?? {name: who, home: false, since: null, changed: null};
      by.set(who, person);
      if (s.state === 'home') person.home = true;
      else if (!person.home) person.since = s.last_changed;
    }
  return people.flatMap(name => by.get(name) ?? []);
}

/** A configured person and the `person.*` entity whose state history says when they were home. */
export interface PersonEntity {
  /** The name as the config gives it. */
  name: string;
  /** `person.*`. */
  id: string;
}

/**
 * The person entity of each configured name, in the config's order, available or not (its history answers either way); a name with none has no entry, since
 * the iPhones and watches behind `presence` are several entities and no one history. The rule that matches a name is `presence`'s.
 */
export function personEntities(states: HassEntities, people: string[]): PersonEntity[] {
  const ids = Object.keys(states).filter(id => id.startsWith('person.'));
  return people.flatMap(name => {
    const id = ids.find(candidate => whoIs(textAttributeOf(states, candidate, 'friendly_name') ?? '', [name]));
    return id ? [{name, id}] : [];
  });
}

/**
 * Every entity `presence` may read for the configured people: their person entities and their owners' visible iPhones and watches,
 * whichever decides today, because a person entity that appears or goes changes which one does.
 */
export function presenceIds(states: HassEntities, registries: Registries, people: string[]): string[] {
  return Object.keys(states).filter(id =>
    id.startsWith('person.')
      ? !!whoIs(textAttributeOf(states, id, 'friendly_name') ?? '', people)
      : !!trackerOwner(states, registries, id, people),
  );
}

/**
 * The iCloud trackers a person entity follows (its `source`) that are available and last reported three hours or more before
 * `now`, in the person entities' order: who's home and Away may be wrong while they are frozen.
 */
export function frozenPresence(states: HassEntities, registries: Registries, now: number): FrozenTracker[] {
  return Object.keys(states)
    .filter(id => id.startsWith('person.'))
    .map(id => textAttributeOf(states, id, 'source'))
    .filter((id): id is string => !!id)
    .filter(id => registries.entities?.[id]?.platform === 'icloud' && isAvailable(states[id]))
    .filter(id => Math.round((now - Date.parse(states[id].last_updated)) / 60_000) >= FROZEN_MINUTES)
    .map(id => ({id, updated: states[id].last_updated}));
}

/** A row of House settings' People field: a first name, the person entity it matches (null: none does), and whether who's home shows it. */
export interface PersonChoice {
  name: string;
  id: string | null;
  shown: boolean;
}

/**
 * The People field's rows: the configured names in their order, each with the person entity `presence` would match to it (a name that matches none is kept, so that
 * nothing is lost), then every other person entity by its first name, not shown. With no `people` option every person entity is shown, as the resolver does.
 */
export function personChoices(states: HassEntities, people: readonly string[] | undefined): PersonChoice[] {
  const entities = Object.keys(states)
    .filter(id => id.startsWith('person.'))
    .map(id => ({id, name: (textAttributeOf(states, id, 'friendly_name') ?? '').trim().split(/\s+/)[0] ?? ''}))
    .filter(e => e.name !== '');
  if (people === undefined) return entities.map(e => ({name: e.name, id: e.id, shown: true}));
  const configured = people.map(name => ({
    name,
    id: entities.find(e => whoIs(e.name, [name]))?.id ?? null,
    shown: true,
  }));
  const rest = entities
    .filter(e => !configured.some(c => c.id === e.id))
    .map(e => ({name: e.name, id: e.id, shown: false}));
  return [...configured, ...rest];
}
