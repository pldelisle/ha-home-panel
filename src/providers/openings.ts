// The Openings of spec 48 (a door, window or opening contact) and the heating each belongs to, and the one fact Climate's bar says about them.
// Pattern: a provider over the door provider (ADR 0025; `doorMotionSensors` is the one rule of which sensors count) and a pure rule over the clock's value passed in (Bernhardt, functional core).
// Must not: read the clock (`now` is passed), word anything, name an entity id, or import a feature.
import type {ResolvedConfig} from '../core/config.ts';
import type {HassEntities, Registries} from '../core/hass.ts';
import type {Names} from '../core/i18n/names.ts';
import {areaOf} from '../core/registry.ts';
import {doorMotionSensors, type SensorInputs} from './door-motion.ts';
import type {HeatPumpInputs} from './heat-pump.ts';
import type {RoomPower} from './power.ts';

/** The classes of contact that count as an opening; a garage door is not one. */
export const OPENING_CLASSES = ['door', 'window', 'opening'] as const;
/** How long after the last close the bar still says it. */
export const CLOSED_NOTE_MS = 10 * 60_000;

export interface Opening {
  sensor: SensorInputs;
  /** The heating it belongs to runs now. */
  heated: boolean;
}

/** Every counted opening: a door sensor of one of OPENING_CLASSES (never `garage_door`) that `comfort.ignore` does not name, and whether its heating runs now. */
export function openings(
  states: HassEntities,
  registries: Registries,
  names: Names,
  config: Pick<ResolvedConfig, 'comfort'>,
  climate: {rooms: readonly RoomPower[]; heatPump: HeatPumpInputs | null},
): Opening[] {
  // each source of heat, the area it sits in and whether it heats now
  const sources = [
    ...climate.rooms.map(room => ({area: areaOf(room.climate, registries), heating: room.heating})),
    ...(climate.heatPump
      ? [{area: areaOf(climate.heatPump.id, registries), heating: climate.heatPump.action === 'heating'}]
      : []),
  ];
  const anyHeating = sources.some(source => source.heating);
  return doorMotionSensors(states, registries, names)
    .filter(
      sensor =>
        (OPENING_CLASSES as readonly string[]).includes(sensor.deviceClass) &&
        !config.comfort.ignore.includes(sensor.id),
    )
    .map(sensor => {
      const here = sensor.areaId ? sources.filter(source => source.area === sensor.areaId) : [];
      return {sensor, heated: here.length ? here.some(source => source.heating) : anyHeating};
    });
}

export type OpeningFact =
  | {kind: 'open'; sensor: SensorInputs; since: number; others: number}
  | {kind: 'closed'; sensor: SensorInputs; at: number};

/**
 * What the bar says: the heated opening open longest for `openMs` or more (with how many others are too), else, when none is open, the heated one closed latest less than ten minutes ago;
 * null otherwise. An unavailable contact never counts.
 */
export function openingFact(list: readonly Opening[], now: number, openMs: number): OpeningFact | null {
  const counted = list.filter(opening => opening.sensor.available);
  const open = counted
    .filter(({sensor, heated}) => sensor.on && heated && now - sensor.since >= openMs)
    .sort((a, b) => a.sensor.since - b.sensor.since);
  if (open.length) return {kind: 'open', sensor: open[0].sensor, since: open[0].sensor.since, others: open.length - 1};
  if (counted.some(({sensor}) => sensor.on)) return null;
  const closed = counted
    .filter(({sensor, heated}) => heated && now - sensor.since < CLOSED_NOTE_MS)
    .sort((a, b) => b.sensor.since - a.sensor.since);
  return closed.length ? {kind: 'closed', sensor: closed[0].sensor, at: closed[0].sensor.since} : null;
}
