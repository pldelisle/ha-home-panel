// readClimate: the rooms, the heat pump and the outside temperature of the house, read into the inputs the model takes.
// Pattern: a composition of readers (ADR 0025): the rooms from `powerNow`, their humidity and battery from `roomReadings`, the unit from the heat-pump provider, the outside from the
// weather entity's attribute else the outside sensor (the legacy panel's rule), so the feature knows no integration's naming.
// Must not: word anything a person reads, read the clock, or touch the DOM or `hass`.
import {comfortRanges, unitOf, type ComfortRanges, type TemperatureUnit} from '../../core/comfort.ts';
import type {ResolvedConfig} from '../../core/config.ts';
import type {HassEntities, Registries} from '../../core/hass.ts';
import {registriesOf} from '../../core/registry.ts';
import {numberAttributeOf, numberOf} from '../../core/states.ts';
import type {PanelStore} from '../../core/store.ts';
import {heatPump, type HeatPumpInputs} from '../../providers/heat-pump.ts';
import {powerNow, type RoomPower} from '../../providers/power.ts';
import {openings, type Opening} from '../../providers/openings.ts';
import {roomReadings, type RoomReadings} from '../../providers/room-readings.ts';

export interface ClimateInputs {
  rooms: RoomPower[];
  /** Null when the config has no heat pump. */
  heatPump: HeatPumpInputs | null;
  /** The weather entity's temperature, else the outside sensor's; null when neither reads. */
  outside: number | null;
  /** The rooms' power in kW. */
  heat: number;
  /** The heat pump is heating or cooling now. */
  heatPumpOn: boolean;
  /** Each room's humidity and thermostat battery, by room key (spec 48). */
  readings: ReadonlyMap<string, RoomReadings>;
  /** The house's temperature unit, which the comfort ranges and the dew point are read in. */
  unit: TemperatureUnit;
  /** The comfort ranges in that unit. */
  comfort: ComfortRanges;
}

/** The inputs of the house at these states. */
export function readClimate(
  states: HassEntities,
  registries: Registries,
  config: Pick<ResolvedConfig, 'entities' | 'rooms' | 'comfort' | 'devices'>,
  unit: TemperatureUnit = '°C',
): ClimateInputs {
  const flow = powerNow(states, config);
  const {entities} = config;
  return {
    rooms: flow.rooms,
    heatPump: heatPump(states, registries, config),
    outside: numberAttributeOf(states, entities.weather, 'temperature') ?? numberOf(states, entities.outT),
    heat: flow.heat,
    heatPumpOn: flow.heatPump?.on ?? false,
    readings: roomReadings(states, registries, config.rooms, config.devices.batteryLow),
    unit,
    comfort: comfortRanges(config.comfort, unit),
  };
}

/** The house has something for the Climate tab: a thermostat in its config, or a heat pump Home Assistant knows. */
export function hasClimate(
  states: HassEntities,
  {entities, rooms}: Pick<ResolvedConfig, 'entities' | 'rooms'>,
): boolean {
  return rooms.length > 0 || (!!entities.hp && states[entities.hp] !== undefined);
}

// the inputs last read for a hass: the page's items each ask whether the house has them, and every item of the page would read the house again for the same hass (Home Assistant hands over a new one for each change)
const memo = new WeakMap<object, {config: object; inputs: ClimateInputs}>();

/**
 * The house's Climate inputs as the store has them now, or null before Home Assistant has answered: `readClimate` over the store's hass, kept for as long as the hass and the config are the same
 * objects, so a page of a dozen items that each ask "does the house have this" reads the house once for each change.
 */
export function climateOf({hass, config}: Pick<PanelStore, 'hass' | 'config'>): ClimateInputs | null {
  if (!hass) return null;
  const hit = memo.get(hass);
  if (hit && hit.config === config) return hit.inputs;
  const inputs = readClimate(hass.states, registriesOf(hass), config, unitOf(hass.config));
  memo.set(hass, {config, inputs});
  return inputs;
}

// the openings last read for a hass, kept like the inputs above: the pill and its ids ask for each change
const openingMemo = new WeakMap<object, {config: object; list: Opening[]}>();

/** The house's openings and whether the heating of each runs, as the store has them now; empty before Home Assistant has answered. Memoised per hass and config. */
export function openingsOf(store: Pick<PanelStore, 'hass' | 'config' | 'names'>): Opening[] {
  const {hass, config} = store;
  const climate = climateOf(store);
  if (!hass || !climate) return [];
  const hit = openingMemo.get(hass);
  if (hit && hit.config === config) return hit.list;
  const list = openings(hass.states, registriesOf(hass), store.names, config, climate);
  openingMemo.set(hass, {config, list});
  return list;
}

/** The sensors' ids, so the store tells a reader when one changes. */
export const openingIds = (list: readonly Opening[]): string[] => list.map(({sensor}) => sensor.id);
