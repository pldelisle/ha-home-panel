// The live power flow: the grid, the water heater, the EV and each room's heating, with `rest` as what is left, in kW.
// Pattern: an adapter below the features (ADR 0025): the energy card, Climate, the header and the live pill read this one rule
// of "what is the rest of the home"; its rules are those of the legacy `live()`, deleted in #241; a room's name is the
// inputs of `roomName` (src/core/i18n), worded where the language is known. `roomPower` is exported as spec 19 names it
// in this module's contract: one room's reading for a reader that does not need the whole flow (Climate, spec 20).
// `waterHeaterNow` is the water heater's two config sensors as the live pill reads them (#255).
// Must not: word anything a person reads, read the registry (the config's keys are the discovery), or read the clock.
import type {ResolvedConfig, RoomSpec} from '../core/config.ts';
import type {HassEntities} from '../core/hass.ts';
import type {RoomNameInputs} from '../core/i18n/room-name.ts';
import type {RoomIcon} from '../core/room-icons.ts';
import {
  attributeOf,
  isAvailable,
  kilowattsOf,
  numberAttributeOf,
  numberOf,
  textAttributeOf,
  textOf,
} from '../core/states.ts';

/**
 * Hilo's frost guard, the lowest setpoint a thermostat takes and the default `minTemp` of one that does not say its own range;
 * a setpoint at or below `OFF_AT_OR_BELOW` is the thermostat off (the legacy wrote `sp > 5.5` for "holding"), the one line the
 * climate list, dial and gauge read. Both are the legacy panel's values, which the Climate move's last ticket (#248) deleted.
 */
export const FROST_GUARD = 5;
export const OFF_AT_OR_BELOW = 5.5;
/** A thermostat that does not say its own range goes up to 30. */
export const DEFAULT_MAX_TEMP = 30;
/** A thermostat or a heat pump that does not say its own step (`target_temp_step`) moves by half a degree. */
export const DEFAULT_STEP = 0.5;
/** A room whose own power sensor reads over 50 W is heating even when its thermostat says otherwise (the legacy `live()`, deleted in #241); Climate's chart draws a bar only above it. */
export const HEATING_KW = 0.05;

export interface RoomPower extends RoomNameInputs {
  climate: string;
  /** The room's temperature sensor as the config names it: the entity a surface asks about (spec 36), which the Ask catalog holds as the room's temperature. */
  temp: string;
  /** The glyph's name the config gives the room: data a reader keys a drawing by, not a word. */
  icon: RoomIcon;
  /** The room's power sensor in kW; null when it has none or reports no number. */
  power: number | null;
  /** The thermostat's `current_temperature`, else the room's temperature sensor; null when neither reads. */
  temperature: number | null;
  /** The thermostat's `temperature` attribute; null when it is unavailable or has none. */
  setpoint: number | null;
  /** The thermostat's `min_temp`, else 5; the lowest setpoint its dial and stepper go to. */
  minTemp: number;
  /** The thermostat's `max_temp`, else 30. */
  maxTemp: number;
  /** The thermostat's `target_temp_step`, else half a degree: what a tile's slide and its stepper move the setpoint by. */
  step: number;
  /** The thermostat offers `cool` or `heat_cool`: it drives a central system, not a heater of the room alone (what a tile draws it as). */
  central: boolean;
  /** The thermostat is on the cooling side (`onCoolingSide`): its `hvac_action` says `cooling`, or its mode is `cool`, idle or not. */
  cool: boolean;
  /** The thermostat is cooling now: its `hvac_action` says `cooling` (as `heating` says it heats). */
  cooling: boolean;
  /** The thermostat says `heating`, or the room's power is over 50 W. */
  heating: boolean;
  /** The thermostat's state, its `hvac_mode` (`heat`, `cool`, `heat_cool`, `off`...); null when it is unavailable or missing. */
  mode: string | null;
  /** False when the thermostat is missing, `unavailable` or `unknown`. */
  available: boolean;
  /** The thermostat is in the states, whatever its state: an unavailable one is "not reporting", a missing one is no thermostat. */
  present: boolean;
}

export interface PowerNow {
  /** kW, from `gridLive` when the config names one, else `grid`; null when the sensor is unset or reports no number. */
  grid: number | null;
  waterHeater: number | null;
  ev: number | null;
  rooms: RoomPower[];
  /** The sum of the rooms' power. */
  heat: number;
  /** What is left of the grid once the water heater, the EV and the heating are taken off, never below zero; null without a grid reading. */
  rest: number | null;
  /** The heat pump or air conditioner; null when the config has none or its entity is missing. */
  heatPump: {available: boolean; on: boolean} | null;
}

/** The thermostat lists `cool` or `heat_cool` among its `hvac_modes`: a central system's, which a heater of one room does not offer. */
const offersCooling = (states: HassEntities, id: string): boolean => {
  const modes = attributeOf(states, id, 'hvac_modes');
  return Array.isArray(modes) && modes.some(mode => mode === 'cool' || mode === 'heat_cool');
};

/** A unit is on the cooling side when its action says `cooling`, whatever its mode, or its mode is `cool`, even while it idles; it cools now only while the action says `cooling`. */
export const onCoolingSide = (action: string | null, mode: string | null): boolean =>
  action === 'cooling' || mode === 'cool';

/** A unit's own step when it says a usable one, else the default: a step that is not a positive number moves nothing. */
export const stepOf = (said: number | null): number => (said !== null && said > 0 ? said : DEFAULT_STEP);

/** One room's reading; its name is left to `roomName`, which needs the language. */
export function roomPower(states: HassEntities, room: RoomSpec): RoomPower {
  const available = isAvailable(states[room.climate]);
  const power = kilowattsOf(states, room.power);
  const reading = available ? numberAttributeOf(states, room.climate, 'current_temperature') : null;
  const action = available ? textAttributeOf(states, room.climate, 'hvac_action') : null;
  return {
    key: room.k,
    configuredName: room.n,
    thermostatName: textAttributeOf(states, room.climate, 'friendly_name') ?? '',
    climate: room.climate,
    temp: room.temp,
    icon: room.icon,
    power,
    temperature: reading ?? numberOf(states, room.temp),
    setpoint: available ? numberAttributeOf(states, room.climate, 'temperature') : null,
    minTemp: (available ? numberAttributeOf(states, room.climate, 'min_temp') : null) ?? FROST_GUARD,
    maxTemp: (available ? numberAttributeOf(states, room.climate, 'max_temp') : null) ?? DEFAULT_MAX_TEMP,
    step: stepOf(available ? numberAttributeOf(states, room.climate, 'target_temp_step') : null),
    central: available && offersCooling(states, room.climate),
    cool: available && onCoolingSide(action, textOf(states, room.climate)),
    cooling: action === 'cooling',
    heating: action === 'heating' || (power ?? 0) > HEATING_KW,
    mode: available ? textOf(states, room.climate) : null,
    available,
    present: states[room.climate] !== undefined,
  };
}

/** The live flow, read once for every reader: the grid, the loads, each room, the heat pump. */
/** The water heater heats above this many kW: the live pill's cycles and the Morning brief's night read the same threshold. */
export const WATER_ON_KW = 0.2;

/** The water heater now: its power in kW, its temperature, and when its power sensor last changed (null while it is unavailable). */
export interface WaterHeaterNow {
  power: number | null;
  temperature: number | null;
  powerChangedAt: number | null;
}

export function waterHeaterNow(states: HassEntities, config: Pick<ResolvedConfig, 'entities'>): WaterHeaterNow {
  const {whP, whT} = config.entities;
  const power = whP ? states[whP] : undefined;
  return {
    power: kilowattsOf(states, whP),
    temperature: numberOf(states, whT),
    powerChangedAt: isAvailable(power) ? Date.parse(power.last_changed) : null,
  };
}

export function powerNow(states: HassEntities, config: Pick<ResolvedConfig, 'entities' | 'rooms'>): PowerNow {
  const {entities} = config;
  // the live flow sets the meter against devices that report an average (a baseboard's duty cycle): a house can name a smoothed meter for it
  const grid = kilowattsOf(states, entities.gridLive ?? entities.grid);
  const waterHeater = kilowattsOf(states, entities.whP);
  const ev = kilowattsOf(states, entities.evP);
  const rooms = config.rooms.map(room => roomPower(states, room));
  const heat = rooms.reduce((total, room) => total + (room.power ?? 0), 0);
  const pump = entities.hp ? states[entities.hp] : undefined;
  const pumpAvailable = isAvailable(pump);
  const pumpAction = textAttributeOf(states, entities.hp, 'hvac_action');
  return {
    grid,
    waterHeater,
    ev,
    rooms,
    heat,
    rest: grid === null ? null : Math.max(0, grid - (waterHeater ?? 0) - (ev ?? 0) - heat),
    heatPump: pump
      ? {
          available: pumpAvailable,
          on: pumpAvailable && (pumpAction === 'heating' || pumpAction === 'cooling'),
        }
      : null,
  };
}

/** What Energy and Climate read of the power flow, so no other subject draws it (spec 31): the meter, the water heater, the charger and each room's power sensor. */
export const claimed = (
  _states: HassEntities,
  _registries: unknown,
  {entities: e, rooms}: Pick<ResolvedConfig, 'entities' | 'rooms'>,
): string[] =>
  [e.grid, e.gridLive, e.energy, e.whP, e.whT, e.whE, e.evP, ...rooms.map(room => room.power)].filter(
    (id): id is string => !!id,
  );
