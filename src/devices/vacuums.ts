// The house's robot vacuums (spec 31, ticket B7): what the entity-kinds provider counts, and what each tile and sheet says.
// Pattern: inputs read by a provider (ADR 0025) and pure view functions over them (ADR 0044), table-tested in Node. The tile says Docked,
// Cleaning, Returning, Paused, Idle or Error with the battery, and a tap opens the sheet; Error is an attention state and says the entity's
// error text. The sheet offers Start, Pause, Return to the dock, Locate and the fan speed, each only when supported. Maps and rooms are out
// of scope (spec 31, "Out of scope"). A held command (ADR 0023) shows its state at once.
// Must not: send a command, read the clock or the DOM, or offer a control the vacuum's `supported_features` does not name.
import type {ResolvedConfig} from '../core/config.ts';
import type {PanelHass} from '../core/hass.ts';
import type {MessageKey} from '../core/i18n/en.ts';
import type {Translate} from '../core/i18n/messages.ts';
import type {Names} from '../core/i18n/names.ts';
import {entitiesByDevice, registriesOf} from '../core/registry.ts';
import {attributeOf, isAvailable, numberAttributeOf, numberOf, textAttributeOf} from '../core/states.ts';
import {deviceKeys} from '../providers/device-commands.ts';
import {supports} from '../providers/device-features.ts';
import {entityKinds} from '../providers/entity-kinds.ts';
import type {TileModel} from '../ui/device-tile-view.ts';
import type {Overlay} from '../ui/overlay-store.ts';

/** One vacuum as the tiles and the sheet read it. */
export interface VacuumInputs {
  id: string;
  name: string;
  areaId: string | null;
  /** `docked`, `cleaning`, `returning`, `paused`, `idle`, `error`, or another. */
  state: string;
  available: boolean;
  /** The battery in percent: the entity's `battery_level`, else its device's battery sensor, else null. */
  battery: number | null;
  /** The device's battery sensor, when the battery comes from one. */
  batteryId: string | null;
  /** The entity's `error` text, or null. */
  error: string | null;
  fanSpeed: string | null;
  fanSpeeds: string[];
  /** The services it has, from `supported_features`. */
  can: {start: boolean; pause: boolean; returnHome: boolean; locate: boolean; fanSpeed: boolean};
}

/** The vacuums that count (entity-kinds), with their names, battery, error and services. */
export function readVacuums(
  hass: Pick<PanelHass, 'states' | 'entities' | 'devices' | 'areas'>,
  config: ResolvedConfig,
  names: Names,
): VacuumInputs[] {
  const registries = registriesOf(hass);
  const byDevice = entitiesByDevice(registries);
  const {states} = hass;
  return entityKinds(states, registries, config).vacuum.map(({id, areaId, deviceId, nameOwner}) => {
    const entity = states[id];
    const level = numberAttributeOf(states, id, 'battery_level');
    const batteryId =
      level !== null
        ? null
        : ((deviceId ? byDevice.get(deviceId) : undefined)?.find(
            sibling => sibling.startsWith('sensor.') && states[sibling]?.attributes.device_class === 'battery',
          ) ?? null);
    const speeds = attributeOf(states, id, 'fan_speed_list');
    return {
      id,
      name: names.name(nameOwner),
      areaId,
      state: entity.state,
      available: isAvailable(entity),
      battery: level ?? numberOf(states, batteryId),
      batteryId,
      error: textAttributeOf(states, id, 'error'),
      fanSpeed: textAttributeOf(states, id, 'fan_speed'),
      fanSpeeds: Array.isArray(speeds) ? speeds.filter((s): s is string => typeof s === 'string') : [],
      can: {
        start: supports.vacuum(entity, 'start') || supports.vacuum(entity, 'turnOn'),
        pause: supports.vacuum(entity, 'pause'),
        returnHome: supports.vacuum(entity, 'returnHome'),
        locate: supports.vacuum(entity, 'locate'),
        fanSpeed: supports.vacuum(entity, 'fanSpeed'),
      },
    };
  });
}

/** The vacuums of one area. */
export const vacuumsInArea = (vacuums: readonly VacuumInputs[], areaId: string): VacuumInputs[] =>
  vacuums.filter(vacuum => vacuum.areaId === areaId);

/** The ids the vacuums read: each vacuum and the battery sensor it reads. */
export const vacuumIds = (vacuums: readonly VacuumInputs[]): string[] =>
  vacuums.flatMap(vacuum => (vacuum.batteryId ? [vacuum.id, vacuum.batteryId] : [vacuum.id]));

/** The state to show: Home Assistant's, or the one a command asked for while it is held. */
export const shownState = (vacuum: VacuumInputs, overlay: Overlay): string =>
  overlay(deviceKeys.state(vacuum.id), vacuum.state);

const WORDS = ['docked', 'cleaning', 'returning', 'paused', 'idle', 'error'] as const;

/** A word sentence-cased, its underscores as spaces: Home Assistant's own words for a state or a fan speed it has no translation of here. */
const sentence = (word: string): string => {
  const words = word.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** The state in words; an error with its text when the entity gives one. */
export function stateWord(vacuum: VacuumInputs, state: string, t: Translate): string {
  if (state === 'error' && vacuum.error) return t('devices.vacuum.errorText', {text: vacuum.error});
  if ((WORDS as readonly string[]).includes(state)) return t(`devices.vacuum.state.${state}` as MessageKey);
  return sentence(state);
}

export interface VacuumTile {
  id: string;
  model: TileModel;
}

/** A vacuum's tile: its state, its battery on the kind line, the wash while it cleans or returns, attention on an error. A tap opens the sheet. */
export function vacuumTile(vacuum: VacuumInputs, overlay: Overlay, t: Translate): VacuumTile {
  const state = shownState(vacuum, overlay);
  return {
    id: vacuum.id,
    model: {
      kind: vacuum.battery === null ? undefined : t('devices.vacuum.battery', {n: Math.round(vacuum.battery)}),
      name: vacuum.name,
      state: stateWord(vacuum, state, t),
      tone: 'neutral',
      active: state === 'cleaning' || state === 'returning',
      attention: state === 'error',
      object: 'vacuum',
      unavailable: !vacuum.available,
      acts: vacuum.available,
      hint: t('devices.vacuum.hint'),
    },
  };
}

/** What acts on a vacuum from its sheet. */
export type VacuumAction = 'start' | 'pause' | 'returnHome' | 'locate';

export interface VacuumSheet {
  heading: string;
  state: string;
  /** The battery line, or null. */
  battery: string | null;
  /** Start, Pause, Return to the dock and Locate, each only when the vacuum has it, in that order; each disabled while it would do nothing. */
  actions: {action: VacuumAction; label: string; enabled: boolean}[];
  /** The fan speeds, when the vacuum sets one and lists them. */
  fanSpeed: {label: string; value: string | null; options: {value: string; label: string}[]} | null;
}

/** The sheet of a vacuum: its state, its battery, its buttons and its fan speed. */
export function vacuumSheet(vacuum: VacuumInputs, overlay: Overlay, t: Translate): VacuumSheet {
  const state = shownState(vacuum, overlay);
  const ok = vacuum.available;
  const enabled: Record<VacuumAction, boolean> = {
    start: ok && state !== 'cleaning',
    pause: ok && (state === 'cleaning' || state === 'returning'),
    returnHome: ok && state !== 'docked' && state !== 'returning',
    locate: ok,
  };
  const actions = (['start', 'pause', 'returnHome', 'locate'] as const)
    .filter(action => vacuum.can[action])
    .map(action => ({action, label: t(`devices.vacuum.action.${action}`), enabled: enabled[action]}));
  return {
    heading: vacuum.name,
    state: ok ? stateWord(vacuum, state, t) : t('ui.tile.unavailable'),
    battery: vacuum.battery === null ? null : t('devices.vacuum.battery', {n: Math.round(vacuum.battery)}),
    actions,
    fanSpeed:
      vacuum.can.fanSpeed && vacuum.fanSpeeds.length
        ? {
            label: t('devices.vacuum.fanSpeed'),
            value: overlay(deviceKeys.fanSpeed(vacuum.id), vacuum.fanSpeed),
            options: vacuum.fanSpeeds.map(speed => ({value: speed, label: sentence(speed)})),
          }
        : null,
  };
}
