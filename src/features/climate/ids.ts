// climateIds: the entity ids the Climate pane reads, so the store tells it only when one changes.
// Pattern: the union of what `readClimate` reads (each room's thermostat, temperature and power sensors, the heat pumps, the weather
// entity and the outside sensor; a room's target sensor is history the detail loads through the statistics API, not a state the
// pane reads, and the sensors a room's humidity and battery come from, spec 48) with no id twice, after the store's per-element subscription (ADR 0012); the house names
// them in its config, so the list walks the config and never the states, but for the readings, which come from the memoised inputs (`climateOf`): the store ticks on every change and the list must stay cheap.
// Must not: read a state's value or the clock, import a feature or the shell, or name an entity id (the house does).
import type {PanelStore} from '../../core/store.ts';
import {readingIds} from '../../providers/room-readings.ts';
import {climateOf} from './inputs.ts';

/** The ids of every room's thermostat, temperature and power sensors, the heat pumps, the weather entity and the outside sensor; an id the house leaves unset is left out. */
export function climateIds(store: Pick<PanelStore, 'hass' | 'config'>): string[] {
  const {entities, heatPumps, rooms} = store.config;
  const ids = [
    ...rooms.flatMap(room => [room.climate, room.temp, room.power]),
    ...heatPumps.map(pump => pump.climate),
    entities.weather,
    entities.outT,
    ...readingIds(climateOf(store)?.readings ?? new Map()),
  ];
  return [...new Set(ids.filter((id): id is string => !!id))];
}
