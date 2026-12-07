// A room's other readings (spec 48): its humidity and its thermostat's battery, by room key.
// Pattern: a provider read two subjects may need (ADR 0025): the humidity by the first source that reads (the thermostat, the Mila purifiers of its area as the Air tab
// finds them, a humidity sensor of its area), the battery by the door sensors' sibling rule (a battery sensor on the same device, else the thermostat's own attribute).
// Must not: word anything, read the clock, or name an entity id (the house does).
import type {RoomSpec} from '../core/config.ts';
import type {HassEntities, Registries} from '../core/hass.ts';
import type {Names} from '../core/i18n/names.ts';
import {areaOf, entitiesByDevice, isHidden} from '../core/registry.ts';
import {isAvailable, numberAttributeOf, numberOf} from '../core/states.ts';
import {humidityIn, milaRooms} from './mila.ts';

export interface RoomReadings {
  /** Percent; null when no source reads one. */
  humidity: number | null;
  /** The sensors that carry the humidity (not the thermostat's attribute), so the store tells a reader when one changes. */
  humidityIds: string[];
  /** Percent; null when none reads. */
  battery: number | null;
  /** The battery sensor's id; null when the battery is an attribute or absent. */
  batteryId: string | null;
  /** The battery is at or under the house's low-battery percent (compared before rounding). */
  batteryLow: boolean;
}

/** The name resolver Mila's rooms are asked for: only their area and readings are used, so a name is its own key. */
const KEYS_AS_NAMES: Names = {name: key => key};

const mean = (values: readonly number[]): number | null =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;

/** Each room's humidity and battery at these states. */
export function roomReadings(
  states: HassEntities,
  registries: Registries,
  rooms: readonly Pick<RoomSpec, 'k' | 'climate'>[],
  batteryLow: number,
): Map<string, RoomReadings> {
  const out = new Map<string, RoomReadings>();
  if (rooms.length === 0) return out;
  const purifiers = milaRooms(states, registries, KEYS_AS_NAMES);
  const byDevice = entitiesByDevice(registries);
  const sensors = Object.keys(states).filter(
    id =>
      id.startsWith('sensor.') &&
      states[id].attributes.device_class === 'humidity' &&
      isAvailable(states[id]) &&
      !isHidden(id, registries) &&
      !registries.entities?.[id]?.entity_category,
  );
  for (const room of rooms) {
    const area = areaOf(room.climate, registries);
    let humidity = numberAttributeOf(states, room.climate, 'current_humidity');
    let humidityIds: string[] = [];
    if (humidity === null && area) {
      const purifier = humidityIn(purifiers, area);
      humidity = purifier.value;
      humidityIds = purifier.ids;
    }
    if (humidity === null && area) {
      const inArea = sensors.filter(id => areaOf(id, registries) === area);
      const values = inArea.map(id => numberOf(states, id)).filter((n): n is number => n !== null);
      humidity = mean(values);
      humidityIds = inArea;
    }
    const device = registries.entities?.[room.climate]?.device_id;
    const batteryId =
      (device ? byDevice.get(device) : undefined)?.find(
        id => id.startsWith('sensor.') && states[id]?.attributes.device_class === 'battery',
      ) ?? null;
    const battery = numberOf(states, batteryId) ?? numberAttributeOf(states, room.climate, 'battery_level');
    out.set(room.k, {
      humidity,
      humidityIds,
      battery,
      batteryId,
      batteryLow: battery !== null && battery <= batteryLow,
    });
  }
  return out;
}

/** Every sensor the readings came from, no id twice. */
export const readingIds = (readings: ReadonlyMap<string, RoomReadings>): string[] => [
  ...new Set([...readings.values()].flatMap(r => [...r.humidityIds, ...(r.batteryId ? [r.batteryId] : [])])),
];
