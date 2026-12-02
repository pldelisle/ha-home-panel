// This screen's sleep: the device's settings (Sleep after, While asleep, the night window, Wake when someone is near, Open on, Kiosk) read at the edge,
// and the pure rules over them: the delay in minutes, whether now is in the night window, how an asleep screen is drawn, and which sensors may wake it.
// Pattern: functional core (Bernhardt, Boundaries): the shell reads the settings, the clock and the registries, these decide; parse at the edge, so a bad
// stored value becomes today's behaviour (King, Parse, don't validate). Spec 41, "This screen"; ADR 0051.
// Must not: read storage, the clock, `hass` or the DOM, keep state, or offer a sensor whose device also has a camera (presence never comes from a camera).

import type {HassEntities, Registries} from './hass.ts';
import {areaOf, entitiesByDevice, isHidden} from './registry.ts';

/** Sleep after, in minutes, or never; five is today's fixed delay. */
export const SLEEP_AFTER = ['1', '2', '5', '10', '30', 'never'] as const;
export type SleepAfter = (typeof SLEEP_AFTER)[number];

/** How an asleep screen is drawn: the idle clock, the panel under a veil, or nothing. */
export const ASLEEP = ['clock', 'dim', 'black'] as const;
export type Asleep = (typeof ASLEEP)[number];

export type Kiosk = 'on' | 'off';

/** The stored value as Sleep after; nothing stored, or anything else, is five minutes. */
export function parseSleepAfter(stored: string | null | undefined): SleepAfter {
  return SLEEP_AFTER.find(v => v === stored) ?? '5';
}

/** The stored value as While asleep; anything but the three names is the clock. */
export function parseAsleep(stored: string | null | undefined): Asleep {
  return ASLEEP.find(v => v === stored) ?? 'clock';
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A night window's end: `HH:MM` in 24 hours, else empty (no night). */
export function parseTime(stored: string | null | undefined): string {
  return stored && TIME.test(stored) ? stored : '';
}

const ENTITY_ID = /^[a-z0-9_]+\.[a-z0-9_]+$/;

/** Wake when someone is near: a JSON list of entity ids; anything else is an empty list, and an item that is not an entity id is left out. */
export function parseWakeOn(stored: string | null | undefined): string[] {
  if (!stored) return [];
  try {
    const list: unknown = JSON.parse(stored);
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string' && ENTITY_ID.test(id)) : [];
  } catch {
    return [];
  }
}

const DOCK_KEY = /^[a-z][a-z0-9_]*(:[\w-]+)?$/;

/** Open on: `last` (the last tab, today's) or a dock key such as `home`, `room:<area_id>` or `page:<id>`; whether the key still exists is the shell's to check. */
export function parseOpenOn(stored: string | null | undefined): string {
  return stored && DOCK_KEY.test(stored) ? stored : 'last';
}

export function parseKiosk(stored: string | null | undefined): Kiosk {
  return stored === 'on' ? 'on' : 'off';
}

/** The idle timer's delay in minutes, or null when the screen never sleeps by itself. */
export function sleepMinutes(sleepAfter: SleepAfter): number | null {
  return sleepAfter === 'never' ? null : Number(sleepAfter);
}

const minutesOf = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/**
 * Whether `now` falls in the night window, in Home Assistant's time zone: from `nightFrom` included to `nightTo` excluded, across midnight when
 * `nightFrom` is later. False when either end is empty or the two are the same.
 */
export function inNight(nightFrom: string, nightTo: string, now: number, timeZone: string): boolean {
  if (!nightFrom || !nightTo || nightFrom === nightTo) return false;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type: string) => Number(parts.find(p => p.type === type)?.value);
  const at = part('hour') * 60 + part('minute');
  const from = minutesOf(nightFrom);
  const to = minutesOf(nightTo);
  return from < to ? at >= from && at < to : at >= from || at < to;
}

/** How an asleep screen is drawn: as chosen, and black whatever was chosen during the night window. */
export function asleepMode(asleep: Asleep, night: boolean): Asleep {
  return night ? 'black' : asleep;
}

const PRESENCE_CLASSES = new Set(['motion', 'occupancy', 'presence']);

export interface PresenceSensor {
  id: string;
  /** The entity's area, else its device's, else `''`. */
  area: string;
}

/**
 * The sensors that may wake a screen: the `binary_sensor` entities of class motion, occupancy or presence that the registry does not hide,
 * each with its area, leaving out every one whose device also has a `camera` entity. In the order of the states. (Home Assistant leaves a
 * disabled entity out of the states and the frontend's registry, so a disabled one is never seen here.)
 */
export function presenceSensors(states: HassEntities, registries: Registries): PresenceSensor[] {
  const siblings = entitiesByDevice(registries);
  const onACamera = (id: string): boolean => {
    const device = registries.entities?.[id]?.device_id;
    return !!device && (siblings.get(device) ?? []).some(other => other.startsWith('camera.'));
  };
  return Object.values(states)
    .filter(
      s =>
        s.entity_id.startsWith('binary_sensor.') &&
        PRESENCE_CLASSES.has(String(s.attributes.device_class)) &&
        !isHidden(s.entity_id, registries) &&
        !onACamera(s.entity_id),
    )
    .map(s => ({id: s.entity_id, area: areaOf(s.entity_id, registries)}));
}
