// The house's humidifiers and dehumidifiers (spec 31, ticket B9): what the entity-kinds provider counts, and what each tile and sheet says.
// Pattern: inputs read by a provider (ADR 0025) and pure view functions over them (ADR 0044), table-tested in Node. The tile says Off, or the
// target (45%), with the room's humidity on its kind line: the same reading Air's room header says (`humidityIn`, the purifiers' mean), else the
// humidifier's own `current_humidity`. A tap turns it on or off, a slide sets the target within the entity's own limits; the sheet offers the
// switch, the target and the modes, each only when supported. A held command (ADR 0023) shows its value at once.
// Must not: send a command, read the clock or the DOM, or offer a control the humidifier's `supported_features` does not name.
import type {ResolvedConfig} from '../core/config.ts';
import type {PanelHass} from '../core/hass.ts';
import type {MessageKey} from '../core/i18n/en.ts';
import type {Translate} from '../core/i18n/messages.ts';
import type {Names} from '../core/i18n/names.ts';
import {registriesOf} from '../core/registry.ts';
import {attributeOf, isAvailable, numberAttributeOf, textAttributeOf} from '../core/states.ts';
import {deviceKeys} from '../providers/device-commands.ts';
import {supports} from '../providers/device-features.ts';
import {entityKinds} from '../providers/entity-kinds.ts';
import {humidityIn, milaRooms} from '../providers/mila.ts';
import type {TileModel} from '../ui/device-tile-view.ts';
import type {Overlay} from '../ui/overlay-store.ts';

/** One humidifier as the tiles and the sheet read it. */
export interface HumidifierInputs {
  id: string;
  name: string;
  areaId: string | null;
  /** True for a dehumidifier (`device_class: dehumidifier`), which the words follow. */
  dry: boolean;
  /** `on`, `off`, or another. */
  state: string;
  available: boolean;
  /** The target humidity (`humidity`), 0 to 100, or null. */
  target: number | null;
  /** The target's lowest and highest (`min_humidity`, `max_humidity`), default 0 and 100. */
  min: number;
  max: number;
  mode: string | null;
  modes: string[];
  /** The room's humidity: its purifiers' mean (Air's reading), else the humidifier's own `current_humidity`; null with neither. */
  room: number | null;
  /** The purifiers' humidity sensors the room's figure reads, which the tile listens to. */
  roomIds: string[];
  can: {modes: boolean};
}

/** The humidifiers that count (entity-kinds), with their names, limits, modes and the room's humidity. */
export function readHumidifiers(
  hass: Pick<PanelHass, 'states' | 'entities' | 'devices' | 'areas'>,
  config: ResolvedConfig,
  names: Names,
): HumidifierInputs[] {
  const registries = registriesOf(hass);
  const {states} = hass;
  const found = entityKinds(states, registries, config).humidifier;
  if (!found.length) return [];
  const air = milaRooms(states, registries, names);
  return found.map(({id, areaId, nameOwner}) => {
    const entity = states[id];
    const modes = attributeOf(states, id, 'available_modes');
    const inRoom = areaId ? humidityIn(air, areaId) : {value: null, ids: []};
    return {
      id,
      name: names.name(nameOwner),
      areaId,
      dry: textAttributeOf(states, id, 'device_class') === 'dehumidifier',
      state: entity.state,
      available: isAvailable(entity),
      target: numberAttributeOf(states, id, 'humidity'),
      min: numberAttributeOf(states, id, 'min_humidity') ?? 0,
      max: numberAttributeOf(states, id, 'max_humidity') ?? 100,
      mode: textAttributeOf(states, id, 'mode'),
      modes: Array.isArray(modes) ? modes.filter((m): m is string => typeof m === 'string') : [],
      room: inRoom.value ?? numberAttributeOf(states, id, 'current_humidity'),
      roomIds: inRoom.ids,
      can: {modes: supports.humidifier(entity, 'modes')},
    };
  });
}

/** The humidifiers of one area. */
export const humidifiersInArea = (humidifiers: readonly HumidifierInputs[], areaId: string): HumidifierInputs[] =>
  humidifiers.filter(humidifier => humidifier.areaId === areaId);

/** The ids the humidifiers read: each humidifier and the purifiers' sensors its room's humidity comes from. */
export const humidifierIds = (humidifiers: readonly HumidifierInputs[]): string[] => [
  ...new Set(humidifiers.flatMap(humidifier => [humidifier.id, ...humidifier.roomIds])),
];

/** A target rounded to a whole percent and kept within the humidifier's own limits: a slide to 5 % on one that stops at 30 asks for 30. */
export const snapTarget = (humidifier: HumidifierInputs, percent: number): number =>
  Math.min(humidifier.max, Math.max(humidifier.min, Math.round(percent)));

/** What the humidifier shows now: Home Assistant's state and values, or what a command asked for while it is held. */
export function shownHumidifier(humidifier: HumidifierInputs, overlay: Overlay) {
  return {
    state: overlay(deviceKeys.state(humidifier.id), humidifier.state),
    target: humidifier.target === null ? null : overlay(deviceKeys.humidity(humidifier.id), humidifier.target),
    mode: overlay(deviceKeys.mode(humidifier.id), humidifier.mode),
  };
}

/** A raw Home Assistant value sentence-cased ("sleep" reads "Sleep"). */
const sentenceCase = (raw: string): string => raw.charAt(0).toUpperCase() + raw.slice(1).replaceAll('_', ' ');

const MODES = ['normal', 'eco', 'away', 'boost', 'comfort', 'home', 'sleep', 'auto', 'baby'] as const;

/** A mode in words: the ones Home Assistant names (Normal, Eco, Away, Boost, Comfort, Home, Sleep, Auto, Baby), another sentence-cased. */
export function modeWord(mode: string, t: Translate): string {
  return (MODES as readonly string[]).includes(mode)
    ? t(`devices.humidifier.mode.${mode}` as MessageKey)
    : sentenceCase(mode);
}

/** The state in words: Off, the target ("45%"), On with none, or another state sentence-cased. */
function stateWord(state: string, target: number | null, t: Translate): string {
  if (state === 'off') return t('devices.off');
  if (state !== 'on') return sentenceCase(state);
  return target === null ? t('devices.on') : t('devices.humidifier.target', {n: Math.round(target)});
}

export interface HumidifierTile {
  id: string;
  model: TileModel;
  /** What a tap asks for: on or off, or null when it does nothing. */
  tap: boolean | null;
}

/** A humidifier's tile: Off or its target, the target as the level, the room's humidity on the kind line, a slide to set the target. */
export function humidifierTile(humidifier: HumidifierInputs, overlay: Overlay, t: Translate): HumidifierTile {
  const now = shownHumidifier(humidifier, overlay);
  const on = now.state === 'on';
  const known = on || now.state === 'off';
  const kind = t(humidifier.dry ? 'devices.humidifier.kind.dry' : 'devices.humidifier.kind.wet');
  return {
    id: humidifier.id,
    tap: humidifier.available && known ? !on : null,
    model: {
      kind: humidifier.room === null ? kind : t('devices.humidifier.inRoom', {kind, n: Math.round(humidifier.room)}),
      name: humidifier.name,
      state: stateWord(now.state, now.target, t),
      tone: 'air',
      active: on,
      level: now.target === null ? undefined : on ? now.target / 100 : 0,
      icon: 'hum',
      unavailable: !humidifier.available,
      acts: humidifier.available && known,
      slide: humidifier.available && on && now.target !== null,
    },
  };
}

export interface HumidifierSheet {
  heading: string;
  state: string;
  /** The on-off switch. */
  on: boolean;
  enabled: boolean;
  /** The target slider, within the humidifier's limits; `marker` is the room's humidity when it falls on the scale, for the slider to tick. */
  target: {label: string; value: number; text: string; min: number; max: number; marker: number | null} | null;
  /** The modes, when the humidifier has some. */
  modes: {label: string; value: string | null; options: {value: string; label: string}[]} | null;
  /** The room's humidity line, or null. */
  room: string | null;
}

/** The sheet of a humidifier: its switch, its target and the modes it supports. */
export function humidifierSheet(humidifier: HumidifierInputs, overlay: Overlay, t: Translate): HumidifierSheet {
  const now = shownHumidifier(humidifier, overlay);
  const on = now.state === 'on';
  return {
    heading: humidifier.name,
    state: humidifier.available ? stateWord(now.state, now.target, t) : t('ui.tile.unavailable'),
    on,
    enabled: humidifier.available,
    target:
      now.target === null
        ? null
        : {
            label: t('devices.humidifier.targetLabel'),
            value: Math.round(now.target),
            text: t('devices.humidifier.target', {n: Math.round(now.target)}),
            min: humidifier.min,
            max: humidifier.max,
            marker:
              humidifier.room !== null && humidifier.room >= humidifier.min && humidifier.room <= humidifier.max
                ? humidifier.room
                : null,
          },
    modes:
      humidifier.can.modes && humidifier.modes.length
        ? {
            label: t('devices.humidifier.mode'),
            value: now.mode,
            options: humidifier.modes.map(mode => ({value: mode, label: modeWord(mode, t)})),
          }
        : null,
    room: humidifier.room === null ? null : t('devices.humidifier.room', {n: Math.round(humidifier.room)}),
  };
}
