// The on-off switch of the house's water heater, the one Energy reads by its sensors (`water_heater_power`, `water_heater_temperature`): a tank whose
// controller has no `water_heater` entity (a load controller turns the element on and off, and the tank's own thermostat holds the heat) is driven by a switch.
// Pattern: an adapter below the features (ADR 0025), found by convention over configuration: the config's `water_heater_switch` wins; else the one switch on
// the device of the water heater's power sensor (or its temperature sensor), which is how a load controller's integration lays it out. entity-kinds counts that switch
// as the water heater it is, not as a plug, and the device layer reads it with the tank's sensors (water-heaters.ts).
// The id of Energy's water heater sheet sits here, below both, so the device layer's tile opens the sheet with the history and the switch without importing a feature.
// Must not: send a command, word a string, read the clock, or pick a switch the registry does not tie to the water heater's device (a name match is not enough).
import type {ResolvedConfig} from '../core/config.ts';
import type {HassEntities, Registries} from '../core/hass.ts';
import {switchOf} from '../core/states.ts';

/** Energy's sheet of the water heater: the last 24 hours, the tank and, when the house has the switch, On and Off. Owned by Energy (its `WATER_SHEET`). */
export const ENERGY_WATER_SHEET = 'energy.water';

// the switch found for a registry, kept for as long as the registry is the same object: the store asks on every change, and the registry changes rarely
const found = new WeakMap<object, Map<string, string | null>>();

/** The switch on the device of one entity: the registry's only `switch.` entity of that device that is not a configuration or diagnostic one; null with none, or with two. */
function switchOnDevice(sensor: string | null, {entities}: Registries): string | null {
  const deviceId = sensor ? entities?.[sensor]?.device_id : undefined;
  if (!deviceId || !entities) return null;
  let cache = found.get(entities);
  if (!cache) found.set(entities, (cache = new Map<string, string | null>()));
  const hit = cache.get(deviceId);
  if (hit !== undefined) return hit;
  const switches = Object.values(entities).filter(
    entry => entry.device_id === deviceId && entry.entity_id.startsWith('switch.') && !entry.entity_category,
  );
  // two switches on the device are two things the panel cannot tell apart: the house names the one in its config
  const id = switches.length === 1 ? switches[0].entity_id : null;
  cache.set(deviceId, id);
  return id;
}

/** The water heater's switch: the config's, else the one on the device of its power sensor, else of its temperature sensor; null when there is none or Home Assistant does not list it. */
export function waterHeaterSwitchId(
  states: HassEntities,
  registries: Registries,
  {entities: e}: Pick<ResolvedConfig, 'entities'>,
): string | null {
  const id = e.whS ?? switchOnDevice(e.whP, registries) ?? switchOnDevice(e.whT, registries);
  return id && states[id] ? id : null;
}

/** The water heater's switch as Energy's sheet and the device layer read it: its id, whether it is on, and whether Home Assistant has a value for it. */
export interface WaterHeaterSwitch {
  id: string;
  on: boolean;
  available: boolean;
}

/** The switch now; null when the house has none. */
export function waterHeaterSwitch(
  states: HassEntities,
  registries: Registries,
  config: Pick<ResolvedConfig, 'entities'>,
): WaterHeaterSwitch | null {
  const id = waterHeaterSwitchId(states, registries, config);
  return id ? {id, ...switchOf(states, id)} : null;
}
