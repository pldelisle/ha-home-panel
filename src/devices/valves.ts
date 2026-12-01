// The house's valves (spec 31, ticket B9): the `valve` entities the entity-kinds provider counts (a garden or a water-main valve), and what each tile, question and sheet says.
// Pattern: inputs read by a provider (ADR 0025) and pure view functions over them (ADR 0044), table-tested in Node. The tile says Open or Closed (Opening
// and Closing while it moves), and a tap closes an open valve at once and asks before it opens a closed one (spec 31, "A sensitive action asks"); the
// sheet offers Open, Close and, when the valve sets one, its position. A held command (ADR 0023) shows as Opening or Closing.
// Must not: send a command, read the clock or the DOM, or offer a control the valve's `supported_features` does not name.
import type {ResolvedConfig} from '../core/config.ts';
import type {PanelHass} from '../core/hass.ts';
import type {MessageKey} from '../core/i18n/en.ts';
import type {Translate} from '../core/i18n/messages.ts';
import type {Names} from '../core/i18n/names.ts';
import {registriesOf} from '../core/registry.ts';
import {isAvailable, numberAttributeOf} from '../core/states.ts';
import {deviceKeys} from '../providers/device-commands.ts';
import {supports} from '../providers/device-features.ts';
import {entityKinds} from '../providers/entity-kinds.ts';
import type {TileModel} from '../ui/device-tile-view.ts';
import type {Overlay} from '../ui/overlay-store.ts';

/** One valve as the tiles and the sheet read it. */
export interface ValveInputs {
  id: string;
  name: string;
  areaId: string | null;
  /** `open`, `closed`, `opening`, `closing`, or another. */
  state: string;
  available: boolean;
  /** `current_position`, 0 (closed) to 100 (open), or null when the valve does not report one. */
  position: number | null;
  /** The services it has, from `supported_features`. */
  can: {open: boolean; close: boolean; position: boolean};
}

/** The valves that count (entity-kinds), with their names, their position and what they can do. */
export function readValves(
  hass: Pick<PanelHass, 'states' | 'entities' | 'devices' | 'areas'>,
  config: ResolvedConfig,
  names: Names,
): ValveInputs[] {
  const {states} = hass;
  return entityKinds(states, registriesOf(hass), config).valve.map(({id, areaId, nameOwner}) => {
    const entity = states[id];
    return {
      id,
      name: names.name(nameOwner),
      areaId,
      state: entity.state,
      available: isAvailable(entity),
      position: numberAttributeOf(states, id, 'current_position'),
      can: {
        open: supports.valve(entity, 'open'),
        close: supports.valve(entity, 'close'),
        position: supports.valve(entity, 'setPosition'),
      },
    };
  });
}

/** The valves of one area. */
export const valvesInArea = (valves: readonly ValveInputs[], areaId: string): ValveInputs[] =>
  valves.filter(valve => valve.areaId === areaId);

/** The ids the valves read: each valve. */
export const valveIds = (valves: readonly ValveInputs[]): string[] => valves.map(valve => valve.id);

const ON_THE_WAY: Readonly<Record<string, string>> = {open: 'opening', closed: 'closing'};

/** The state to show: Home Assistant's, or Opening or Closing while a command it has not confirmed is held. */
export function shownState(valve: ValveInputs, overlay: Overlay): string {
  const held = overlay(deviceKeys.state(valve.id), valve.state);
  return held === valve.state ? valve.state : (ON_THE_WAY[held] ?? valve.state);
}

/** The position to show: the one the sheet asked for while it is held, else Home Assistant's. */
export const shownPosition = (valve: ValveInputs, overlay: Overlay): number | null =>
  valve.position === null ? null : overlay(deviceKeys.position(valve.id), valve.position);

const WORDS = ['open', 'closed', 'opening', 'closing'] as const;

/** A state in words; another state sentence-cased. */
export function stateWord(state: string, t: Translate): string {
  if ((WORDS as readonly string[]).includes(state)) return t(`devices.valve.state.${state}` as MessageKey);
  const words = state.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** What acts on a valve. */
export type ValveAction = 'open' | 'close';

export interface ValveTile {
  id: string;
  model: TileModel;
  /** What a tap does, or null when it does nothing. */
  tap: ValveAction | null;
}

/** What a tap does: close an open valve, open a closed one, each only when the valve has the service; nothing while it moves. */
function tapOf(valve: ValveInputs, state: string): ValveAction | null {
  if (!valve.available) return null;
  if (state === 'closed') return valve.can.open ? 'open' : null;
  if (state === 'open') return valve.can.close ? 'close' : null;
  return null;
}

/** A valve's tile: Open or Closed, lit while it is open. A tap asks before it opens. */
export function valveTile(valve: ValveInputs, overlay: Overlay, t: Translate): ValveTile {
  const state = shownState(valve, overlay);
  const position = shownPosition(valve, overlay);
  const tap = tapOf(valve, state);
  return {
    id: valve.id,
    tap,
    model: {
      kind: t('devices.valve.kind'),
      name: valve.name,
      state: stateWord(state, t),
      tone: 'energy',
      active: state === 'open' || state === 'opening',
      level: position === null ? undefined : position / 100,
      icon: 'drop',
      unavailable: !valve.available,
      acts: tap !== null,
    },
  };
}

/** Whether an action asks first: opening a valve (spec 31, "A sensitive action asks"); closing never does. */
export const asks = (action: ValveAction): boolean => action === 'open';

/** Whether a slide to `position` asks first: it opens a valve that shows closed (or at 0), the same as Open (spec 31); a slide on an open valve never does. */
export const asksPosition = (valve: ValveInputs, overlay: Overlay, position: number): boolean =>
  position > 0 && (shownState(valve, overlay) === 'closed' || shownPosition(valve, overlay) === 0);

export interface ValveQuestion {
  heading: string;
  line: string;
  confirm: string;
  cancel: string;
}

/** The question before opening, with the device's name and the action as the button. */
export const valveQuestion = (valve: ValveInputs, t: Translate): ValveQuestion => ({
  heading: t('devices.valve.ask.open', {name: valve.name}),
  line: t('devices.valve.ask.openLine'),
  confirm: t('devices.valve.action.open'),
  cancel: t('devices.cancel'),
});

export interface ValveSheet {
  heading: string;
  state: string;
  /** Open and Close, each only when the valve has it, in that order; each disabled while it would do nothing. */
  actions: {action: ValveAction; label: string; enabled: boolean}[];
  /** The position slider, when the valve sets a position. */
  position: {label: string; value: number; text: string; enabled: boolean} | null;
}

/** The sheet of a valve: its state, its buttons and its position. */
export function valveSheet(valve: ValveInputs, overlay: Overlay, t: Translate): ValveSheet {
  const state = shownState(valve, overlay);
  const position = shownPosition(valve, overlay);
  const value = Math.round(position ?? (state === 'open' ? 100 : 0));
  const ok = valve.available;
  const moving = state === 'opening' || state === 'closing';
  const actions: ValveSheet['actions'] = [];
  if (valve.can.open)
    actions.push({action: 'open', label: t('devices.valve.action.open'), enabled: ok && state !== 'open' && !moving});
  if (valve.can.close)
    actions.push({
      action: 'close',
      label: t('devices.valve.action.close'),
      enabled: ok && state !== 'closed' && !moving,
    });
  return {
    heading: valve.name,
    state: ok ? stateWord(state, t) : t('ui.tile.unavailable'),
    actions,
    position: valve.can.position
      ? {label: t('devices.valve.position'), value, text: t('devices.valve.positionValue', {n: value}), enabled: ok}
      : null,
  };
}
