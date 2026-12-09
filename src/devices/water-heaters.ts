// The house's water heaters (spec 31, ticket B9): the `water_heater` entities the entity-kinds provider counts, and what each tile and sheet says.
// Pattern: inputs read by a provider (ADR 0025) and pure view functions over them (ADR 0044), table-tested in Node. The tile says the tank's
// temperature and its mode (49° · Eco), and a tap opens the sheet; the sheet offers the target, the mode and Away, each only when supported.
// The energy water-heater power sensor is not one: Energy reads it. A `water_heater` entity is this kind, and so is the switch of a water heater that has none (a load controller's,
// water-heater-switch.ts): that one is read with the tank's sensors the config names, says Heating, Idle or Off, and its tap opens Energy's water heater sheet (the history and On and Off).
// A held command (ADR 0023) shows its value at once.
// Must not: send a command, read the clock or the DOM, or offer a control the water heater's `supported_features` does not name.
import type {ResolvedConfig} from '../core/config.ts';
import type {PanelHass} from '../core/hass.ts';
import type {MessageKey} from '../core/i18n/en.ts';
import type {Translate} from '../core/i18n/messages.ts';
import type {Names} from '../core/i18n/names.ts';
import {registriesOf} from '../core/registry.ts';
import {attributeOf, isAvailable, kilowattsOf, numberAttributeOf, numberOf, textAttributeOf} from '../core/states.ts';
import {deviceKeys} from '../providers/device-commands.ts';
import {supports} from '../providers/device-features.ts';
import {entityKinds} from '../providers/entity-kinds.ts';
import {WATER_ON_KW} from '../providers/power.ts';
import type {TileModel} from '../ui/device-tile-view.ts';
import type {Overlay} from '../ui/overlay-store.ts';

/** One water heater as the tiles and the sheet read it. */
export interface WaterHeaterInputs {
  id: string;
  name: string;
  areaId: string | null;
  /** Home Assistant's state, which is the operation mode: `eco`, `electric`, `heat_pump`, `gas`, `performance`, `high_demand`, `off`, or another. */
  state: string;
  available: boolean;
  /** The target temperature (`temperature`), or null. */
  target: number | null;
  /** The tank's own reading (`current_temperature`), or null. */
  current: number | null;
  /** The target's lowest and highest (`min_temp`, `max_temp`); null when the entity gives none. */
  min: number | null;
  max: number | null;
  /** The operation mode (`operation_mode`, else the state). */
  mode: string;
  modes: string[];
  /** Away mode, or null when the entity does not say. */
  away: boolean | null;
  can: {target: boolean; mode: boolean; away: boolean};
  /** A switch drives it (no `water_heater` entity): its state is `on` or `off`, its tap opens Energy's sheet, and `heating` says what its power sensor reads. */
  switched: boolean;
  /** Its power sensor says it heats; null when it is not switched or has no power sensor. */
  heating: boolean | null;
  /** The other ids its tile reads: a switched water heater's temperature and power sensors. */
  reads: string[];
}

/** The water heaters that count (entity-kinds), with their names, temperatures, modes and what they can do. */
export function readWaterHeaters(
  hass: Pick<PanelHass, 'states' | 'entities' | 'devices' | 'areas'>,
  config: ResolvedConfig,
  names: Names,
): WaterHeaterInputs[] {
  const {states} = hass;
  return entityKinds(states, registriesOf(hass), config).waterHeater.map(({id, areaId, nameOwner}) => {
    const entity = states[id];
    if (id.startsWith('switch.')) return switchedHeater(states, config, {id, areaId, name: names.name(nameOwner)});
    const modes = attributeOf(states, id, 'operation_list');
    const away = textAttributeOf(states, id, 'away_mode');
    return {
      id,
      name: names.name(nameOwner),
      areaId,
      state: entity.state,
      available: isAvailable(entity),
      target: numberAttributeOf(states, id, 'temperature'),
      current: numberAttributeOf(states, id, 'current_temperature'),
      min: numberAttributeOf(states, id, 'min_temp'),
      max: numberAttributeOf(states, id, 'max_temp'),
      mode: textAttributeOf(states, id, 'operation_mode') ?? entity.state,
      modes: Array.isArray(modes) ? modes.filter((m): m is string => typeof m === 'string') : [],
      away: away === 'on' ? true : away === 'off' ? false : null,
      can: {
        target: supports.water_heater(entity, 'targetTemperature'),
        mode: supports.water_heater(entity, 'operationMode'),
        away: supports.water_heater(entity, 'awayMode'),
      },
      switched: false,
      heating: null,
      reads: [],
    };
  });
}

/** A water heater driven by its switch: the switch's state, the tank's temperature and whether its power sensor says it heats; nothing to set but On and Off. */
function switchedHeater(
  states: PanelHass['states'],
  {entities: {whT, whP}}: ResolvedConfig,
  {id, areaId, name}: {id: string; areaId: string | null; name: string},
): WaterHeaterInputs {
  const entity = states[id];
  const power = kilowattsOf(states, whP);
  return {
    id,
    name,
    areaId,
    state: entity.state,
    available: isAvailable(entity),
    target: null,
    current: numberOf(states, whT),
    min: null,
    max: null,
    mode: entity.state,
    modes: [],
    away: null,
    can: {target: false, mode: false, away: false},
    switched: true,
    heating: power === null ? null : power > WATER_ON_KW,
    reads: [whT, whP].filter((read): read is string => !!read),
  };
}

/** The water heaters of one area. */
export const waterHeatersInArea = (heaters: readonly WaterHeaterInputs[], areaId: string): WaterHeaterInputs[] =>
  heaters.filter(heater => heater.areaId === areaId);

/** The ids the water heaters read: each water heater, and a switched one's tank sensors. */
export const waterHeaterIds = (heaters: readonly WaterHeaterInputs[]): string[] =>
  heaters.flatMap(heater => [heater.id, ...heater.reads]);

/** What the water heater shows now: Home Assistant's values, or what a command asked for while it is held. */
export function shownWaterHeater(heater: WaterHeaterInputs, overlay: Overlay) {
  return {
    // a switched water heater's mode is its switch's state, held under the key its On and Off command holds it by
    mode: overlay(heater.switched ? deviceKeys.state(heater.id) : deviceKeys.mode(heater.id), heater.mode),
    target: heater.target === null ? null : overlay(deviceKeys.temperature(heater.id), heater.target),
    away: heater.away === null ? null : overlay(deviceKeys.away(heater.id), heater.away),
  };
}

const MODES = ['eco', 'electric', 'heat_pump', 'gas', 'performance', 'high_demand', 'off'] as const;

/** A mode in words: the ones Home Assistant names (Eco, Electric, Heat pump, Gas, Performance, High demand, Off), another sentence-cased. */
export function modeWord(mode: string, t: Translate): string {
  if ((MODES as readonly string[]).includes(mode)) return t(`devices.waterHeater.mode.${mode}` as MessageKey);
  const words = mode.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The temperature to show: the tank's reading, else the target it is heating to; null with neither. */
const shownTemperature = (heater: WaterHeaterInputs, target: number | null): number | null => heater.current ?? target;

/** The state in words: the temperature and the mode ("49° · Eco"), or the mode alone with no temperature (Off). */
function stateWord(heater: WaterHeaterInputs, mode: string, target: number | null, t: Translate): string {
  const temperature = shownTemperature(heater, target);
  // a switched one is Off, or its tank's temperature and whether it heats now ("41° · Heating"); without a power sensor, On
  const word = heater.switched
    ? mode === 'off'
      ? t('devices.waterHeater.off')
      : t(
          heater.heating === null
            ? 'devices.waterHeater.on'
            : heater.heating
              ? 'devices.waterHeater.heating'
              : 'devices.waterHeater.idle',
        )
    : modeWord(mode, t);
  return mode === 'off' || temperature === null ? word : t('devices.waterHeater.state', {n: temperature, mode: word});
}

export interface WaterHeaterTile {
  id: string;
  model: TileModel;
}

/** A water heater's tile: the temperature and the mode, lit while it heats. A tap opens the sheet. */
export function waterHeaterTile(heater: WaterHeaterInputs, overlay: Overlay, t: Translate): WaterHeaterTile {
  const now = shownWaterHeater(heater, overlay);
  return {
    id: heater.id,
    model: {
      name: heater.name,
      state: stateWord(heater, now.mode, now.target, t),
      tone: 'heat',
      active: heater.available && now.mode !== 'off',
      object: 'waterHeater',
      unavailable: !heater.available,
      acts: heater.available,
      hint: t('devices.waterHeater.hint'),
    },
  };
}

export interface WaterHeaterSheet {
  heading: string;
  state: string;
  enabled: boolean;
  /** The target slider, within the entity's own limits (30 to 70 °C when it gives none). */
  /** The slider's value is the target rounded to its whole-degree step; the text says the target as it is. `marker` is the tank's own reading when it falls on the scale, for the slider to tick. */
  target: {label: string; value: number; text: string; min: number; max: number; marker: number | null} | null;
  /** The modes, when the water heater sets one and lists them. */
  modes: {label: string; value: string; options: {value: string; label: string}[]} | null;
  /** Away, a switch, when the water heater has it. */
  away: {label: string; line: string; on: boolean} | null;
}

/** The lowest and highest target a water heater with no limits of its own offers: the panel's own, a sensible tank range in Celsius (Home Assistant's are 110 to 140 °F, about 43 to 60 °C, which a tank set lower or higher would not reach). */
const DEFAULT_RANGE = {min: 30, max: 70} as const;

/** The sheet of a water heater: its state, its target, its mode and Away. */
export function waterHeaterSheet(heater: WaterHeaterInputs, overlay: Overlay, t: Translate): WaterHeaterSheet {
  const now = shownWaterHeater(heater, overlay);
  const min = heater.min ?? DEFAULT_RANGE.min;
  const max = heater.max ?? DEFAULT_RANGE.max;
  return {
    heading: heater.name,
    state: heater.available ? stateWord(heater, now.mode, now.target, t) : t('ui.tile.unavailable'),
    enabled: heater.available,
    target:
      heater.can.target && now.target !== null
        ? {
            label: t('devices.waterHeater.target'),
            value: Math.round(now.target),
            text: t('devices.waterHeater.degrees', {n: now.target}),
            min,
            max,
            marker: heater.current !== null && heater.current >= min && heater.current <= max ? heater.current : null,
          }
        : null,
    modes:
      heater.can.mode && heater.modes.length
        ? {
            label: t('devices.waterHeater.modeLabel'),
            value: now.mode,
            options: heater.modes.map(mode => ({value: mode, label: modeWord(mode, t)})),
          }
        : null,
    away:
      heater.can.away && now.away !== null
        ? {label: t('devices.waterHeater.away'), line: t('devices.waterHeater.awayLine'), on: now.away}
        : null,
  };
}
