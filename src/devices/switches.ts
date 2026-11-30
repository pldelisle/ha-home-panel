// The house's switches, outlets and `input_boolean` helpers (spec 31, ticket B6), read from the entity-kinds provider, and what each tile says.
// Pattern: inputs read by a provider (ADR 0025) and a pure view function over them (ADR 0044), table-tested in Node. The object is the plug unless
// the entity's icon says a lamp or a fan; the power figure is a `sensor` of class `power` on the same device. A switch has no sheet.
// Must not: send a command, read the clock or the DOM, or word a state outside the catalog.
import type {ResolvedConfig} from '../core/config.ts';
import type {PanelHass} from '../core/hass.ts';
import type {Translate} from '../core/i18n/messages.ts';
import type {Names} from '../core/i18n/names.ts';
import {entitiesByDevice, registriesOf} from '../core/registry.ts';
import {isAvailable, numberOf, textAttributeOf} from '../core/states.ts';
import {deviceKeys} from '../providers/device-commands.ts';
import {entityKinds} from '../providers/entity-kinds.ts';
import type {TileModel} from '../ui/device-tile-view.ts';
import type {ObjectKey} from '../ui/object-keys.ts';
import type {Overlay} from '../ui/overlay-store.ts';

/** One switch, outlet or helper as its tile reads it. */
export interface SwitchInputs {
  id: string;
  name: string;
  areaId: string | null;
  /** `on`, `off`, or another. */
  state: string;
  available: boolean;
  /** An `input_boolean`: a helper, not a device. */
  helper: boolean;
  /** The entity's `icon` attribute (`mdi:lamp`), or null. */
  icon: string | null;
  /** The power its device draws, in watts, or null with no power sensor. */
  power: number | null;
  powerId: string | null;
}

/** The switches that count (entity-kinds), with their names and their device's power sensor. */
export function readSwitches(
  hass: Pick<PanelHass, 'states' | 'entities' | 'devices' | 'areas'>,
  config: ResolvedConfig,
  names: Names,
): SwitchInputs[] {
  const registries = registriesOf(hass);
  const byDevice = entitiesByDevice(registries);
  const {states} = hass;
  return entityKinds(states, registries, config).switch.map(({id, areaId, deviceId, nameOwner}) => {
    const powerId =
      (deviceId ? byDevice.get(deviceId) : undefined)?.find(
        sibling => sibling.startsWith('sensor.') && states[sibling]?.attributes.device_class === 'power',
      ) ?? null;
    return {
      id,
      name: names.name(nameOwner),
      areaId,
      state: states[id].state,
      available: isAvailable(states[id]),
      helper: id.startsWith('input_boolean.'),
      icon: textAttributeOf(states, id, 'icon'),
      power: numberOf(states, powerId),
      powerId,
    };
  });
}

/** The switches of one area. */
export const switchesInArea = (switches: readonly SwitchInputs[], areaId: string): SwitchInputs[] =>
  switches.filter(s => s.areaId === areaId);

/** The ids the switches read: each switch and its power sensor. */
export const switchIds = (switches: readonly SwitchInputs[]): string[] =>
  switches.flatMap(s => (s.powerId ? [s.id, s.powerId] : [s.id]));

/** The drawn object: a lamp or a fan when the icon says so, the plug otherwise; a helper draws none. */
function objectOf(s: SwitchInputs): ObjectKey | undefined {
  if (s.helper) return undefined;
  if (s.icon && /lamp|lightbulb|ceiling-light|floor-lamp/.test(s.icon)) return 'lamp';
  if (s.icon && /fan/.test(s.icon)) return 'fan';
  return 'plug';
}

/** The state to show: Home Assistant's, or the one a tap asked for while it is held. */
export const shownSwitch = (s: SwitchInputs, overlay: Overlay): string => overlay(deviceKeys.state(s.id), s.state);

export interface SwitchTile {
  id: string;
  model: TileModel;
  /** What a tap asks for: on or off, or null when it does nothing. */
  tap: boolean | null;
}

/** A switch's tile: On or Off, with the power drawn while it is on and its device measures it. */
export function switchTile(s: SwitchInputs, overlay: Overlay, t: Translate): SwitchTile {
  const state = shownSwitch(s, overlay);
  const on = state === 'on';
  const known = state === 'on' || state === 'off';
  const word = on
    ? t('devices.on')
    : state === 'off'
      ? t('devices.off')
      : state.charAt(0).toUpperCase() + state.slice(1);
  return {
    id: s.id,
    tap: s.available && known ? !on : null,
    model: {
      kind: s.helper ? t('devices.switch.toggle') : undefined,
      name: s.name,
      state:
        on && s.power !== null && s.power > 0
          ? t('devices.switch.power', {state: word, power: Math.round(s.power)})
          : word,
      tone: 'energy',
      active: on,
      object: objectOf(s),
      icon: s.helper ? 'check' : undefined,
      unavailable: !s.available,
      acts: s.available && known,
    },
  };
}
