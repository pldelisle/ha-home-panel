// The house's fans (spec 31, ticket B6): ceiling and standing fans the entity-kinds provider counts (a purifier's fan is Air's), and what each tile and sheet says.
// Pattern: inputs read by a provider (ADR 0025) and pure view functions over them (ADR 0044), table-tested in Node. A tap turns it on or off, a slide
// sets the speed (`fan.set_percentage`, in the fan's own steps); the sheet offers the speed, the presets, oscillation and direction, each only when supported.
// Must not: send a command, read the clock or the DOM, or offer a control the fan's `supported_features` does not name.
import type {ResolvedConfig} from '../core/config.ts';
import type {PanelHass} from '../core/hass.ts';
import type {Translate} from '../core/i18n/messages.ts';
import type {Names} from '../core/i18n/names.ts';
import {registriesOf} from '../core/registry.ts';
import {attributeOf, isAvailable, numberAttributeOf, textAttributeOf} from '../core/states.ts';
import {deviceKeys} from '../providers/device-commands.ts';
import {supports} from '../providers/device-features.ts';
import {entityKinds} from '../providers/entity-kinds.ts';
import type {TileModel} from '../ui/device-tile-view.ts';
import type {Overlay} from '../ui/overlay-store.ts';

/** One fan as the tiles and the sheet read it. */
export interface FanInputs {
  id: string;
  name: string;
  areaId: string | null;
  /** `on`, `off`, or another. */
  state: string;
  available: boolean;
  /** 0 to 100, or null when the fan has no speed. */
  percentage: number | null;
  /** The fan's own step (`percentage_step`): a three-speed fan steps by 33.3. */
  step: number;
  preset: string | null;
  presets: string[];
  oscillating: boolean | null;
  direction: 'forward' | 'reverse' | null;
  can: {speed: boolean; oscillate: boolean; direction: boolean; preset: boolean};
}

/** The fans that count (entity-kinds), with their names and what they can do. */
export function readFans(
  hass: Pick<PanelHass, 'states' | 'entities' | 'devices' | 'areas'>,
  config: ResolvedConfig,
  names: Names,
): FanInputs[] {
  const {states} = hass;
  return entityKinds(states, registriesOf(hass), config).fan.map(({id, areaId, nameOwner}) => {
    const entity = states[id];
    const presets = attributeOf(states, id, 'preset_modes');
    const oscillating = attributeOf(states, id, 'oscillating');
    const direction = textAttributeOf(states, id, 'direction');
    return {
      id,
      name: names.name(nameOwner),
      areaId,
      state: entity.state,
      available: isAvailable(entity),
      percentage: numberAttributeOf(states, id, 'percentage'),
      step: numberAttributeOf(states, id, 'percentage_step') ?? 1,
      preset: textAttributeOf(states, id, 'preset_mode'),
      presets: Array.isArray(presets) ? presets.filter((p): p is string => typeof p === 'string') : [],
      oscillating: typeof oscillating === 'boolean' ? oscillating : null,
      direction: direction === 'forward' || direction === 'reverse' ? direction : null,
      can: {
        speed: supports.fan(entity, 'setSpeed'),
        oscillate: supports.fan(entity, 'oscillate'),
        direction: supports.fan(entity, 'direction'),
        preset: supports.fan(entity, 'presetMode'),
      },
    };
  });
}

/** The fans of one area. */
export const fansInArea = (fans: readonly FanInputs[], areaId: string): FanInputs[] =>
  fans.filter(fan => fan.areaId === areaId);

/** The ids the fans read: each fan. */
export const fanIds = (fans: readonly FanInputs[]): string[] => fans.map(fan => fan.id);

/** A speed rounded to the fan's own step, kept in 0 to 100: a slide to 47 % on a three-speed fan asks for 33. */
export function snapSpeed(fan: FanInputs, percentage: number): number {
  const step = fan.step > 0 ? fan.step : 1;
  return Math.round(Math.min(100, Math.max(0, Math.round(percentage / step) * step)));
}

/** What the fan shows now: Home Assistant's state and values, or what a command asked for while it is held. */
export function shownFan(fan: FanInputs, overlay: Overlay) {
  return {
    state: overlay(deviceKeys.state(fan.id), fan.state),
    percentage: fan.percentage === null ? null : overlay(deviceKeys.percentage(fan.id), fan.percentage),
    preset: overlay(deviceKeys.preset(fan.id), fan.preset),
    oscillating: fan.oscillating === null ? null : overlay(deviceKeys.oscillating(fan.id), fan.oscillating),
    direction: fan.direction === null ? null : overlay(deviceKeys.direction(fan.id), fan.direction),
  };
}

/** The preset's word: Home Assistant's own name, sentence-cased ("breeze" reads "Breeze"), or Normal with none. */
const presetWord = (preset: string | null, t: Translate): string =>
  preset ? preset.charAt(0).toUpperCase() + preset.slice(1).replaceAll('_', ' ') : t('devices.fan.presetNone');

/** The state in words: Off, the speed ("60%"), the preset when it has no speed, or On. */
function stateWord(on: boolean, state: string, percentage: number | null, preset: string | null, t: Translate): string {
  if (state === 'off') return t('devices.off');
  if (!on) return state.charAt(0).toUpperCase() + state.slice(1);
  if (percentage !== null && percentage > 0) return `${Math.round(percentage)}%`;
  return preset ? presetWord(preset, t) : t('devices.on');
}

export interface FanTile {
  id: string;
  model: TileModel;
  /** What a tap asks for: on or off, or null when it does nothing. */
  tap: boolean | null;
}

/** A fan's tile: Off or its speed, the speed as the level, a slide when the fan sets a speed. */
export function fanTile(fan: FanInputs, overlay: Overlay, t: Translate): FanTile {
  const now = shownFan(fan, overlay);
  const on = now.state === 'on';
  const known = on || now.state === 'off';
  return {
    id: fan.id,
    tap: fan.available && known ? !on : null,
    model: {
      name: fan.name,
      state: stateWord(on, now.state, now.percentage, now.preset, t),
      tone: 'air',
      active: on,
      level: on && now.percentage !== null ? now.percentage / 100 : fan.can.speed ? 0 : undefined,
      object: 'fan',
      unavailable: !fan.available,
      acts: fan.available && known,
      slide: fan.available && fan.can.speed,
    },
  };
}

/** Where a fan's speed slider ticks: at the fan's own steps when they are coarser than a tenth of the scale would be (a three-speed fan's 33), else every ten percent, as any level does. */
export function speedDetents(fan: FanInputs): number {
  return fan.step > 1 ? fan.step : 10;
}

export interface FanSheet {
  heading: string;
  state: string;
  /** The on-off switch. */
  on: boolean;
  enabled: boolean;
  /** The speed slider, when the fan sets a speed: `step` is the fan's own, and `detents` where the slider ticks under a finger. */
  speed: {label: string; value: number; step: number; detents: number} | null;
  /** The presets, when the fan has some; none chosen reads Normal. */
  presets: {label: string; value: string | null; options: {value: string; label: string}[]} | null;
  oscillate: {label: string; line: string; on: boolean} | null;
  direction: {
    label: string;
    value: 'forward' | 'reverse';
    options: {value: 'forward' | 'reverse'; label: string}[];
  } | null;
}

/** The sheet of a fan: its switch and the controls it supports. */
export function fanSheet(fan: FanInputs, overlay: Overlay, t: Translate): FanSheet {
  const now = shownFan(fan, overlay);
  const on = now.state === 'on';
  return {
    heading: fan.name,
    state: fan.available ? stateWord(on, now.state, now.percentage, now.preset, t) : t('ui.tile.unavailable'),
    on,
    enabled: fan.available,
    speed: fan.can.speed
      ? {
          label: t('devices.fan.speed'),
          value: Math.round(on ? (now.percentage ?? 0) : 0),
          step: fan.step,
          detents: speedDetents(fan),
        }
      : null,
    presets:
      fan.can.preset && fan.presets.length
        ? {
            label: t('devices.fan.preset'),
            value: now.preset,
            options: fan.presets.map(p => ({value: p, label: presetWord(p, t)})),
          }
        : null,
    oscillate:
      fan.can.oscillate && now.oscillating !== null
        ? {label: t('devices.fan.oscillate'), line: t('devices.fan.oscillateLine'), on: now.oscillating}
        : null,
    direction:
      fan.can.direction && now.direction !== null
        ? {
            label: t('devices.fan.direction'),
            value: now.direction,
            options: [
              {value: 'forward', label: t('devices.fan.forward')},
              {value: 'reverse', label: t('devices.fan.reverse')},
            ],
          }
        : null,
  };
}
