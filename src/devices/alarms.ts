// The house's alarm panels (spec 31, ticket B8): what the entity-kinds provider counts, and what each tile, question and sheet says.
// Pattern: inputs read by a provider (ADR 0025) and pure view functions over them (ADR 0044), table-tested in Node. The tile says the state and a
// tap opens the sheet; Triggered is the panel's strongest attention (the tile in the alarm's tone, the dock's Security entry and the live pill).
// The sheet offers the modes `supported_features` names and Disarm. Disarming always asks; arming asks only for the code, when
// `code_arm_required` says the panel wants one. `code_format` decides whether the question has a field, and whether it is a keypad (`number`).
// Must not: send a command, keep or word a code, read the clock or the DOM, or offer a mode the panel does not support.
import type {ResolvedConfig} from '../core/config.ts';
import type {PanelHass} from '../core/hass.ts';
import type {MessageKey} from '../core/i18n/en.ts';
import type {Translate} from '../core/i18n/messages.ts';
import type {Names} from '../core/i18n/names.ts';
import {registriesOf} from '../core/registry.ts';
import {attributeOf, isAvailable, textAttributeOf} from '../core/states.ts';
import type {ArmMode} from '../providers/device-commands.ts';
import {deviceKeys} from '../providers/device-commands.ts';
import {supports} from '../providers/device-features.ts';
import {entityKinds} from '../providers/entity-kinds.ts';
import type {TileModel} from '../ui/device-tile-view.ts';
import type {Overlay} from '../ui/overlay-store.ts';
import type {Question} from './ask.ts';

/** One alarm panel as the tiles and the sheet read it. */
export interface AlarmInputs {
  id: string;
  name: string;
  areaId: string | null;
  /** `disarmed`, `armed_home`, `armed_away`, `armed_night`, `arming`, `pending`, `triggered`, or another. */
  state: string;
  available: boolean;
  /** `code_format`: a number (a keypad), a text (a field), or null when the panel takes no code. */
  codeFormat: 'number' | 'text' | null;
  /** Arming wants the code too (`code_arm_required`, which Home Assistant sets true by default when there is a code). */
  codeToArm: boolean;
  /** The modes it arms in, from `supported_features`, in the order home, away, night. */
  modes: ArmMode[];
}

const MODES: readonly ArmMode[] = ['home', 'away', 'night'];
const FEATURE = {home: 'armHome', away: 'armAway', night: 'armNight'} as const;

/** The alarm panels that count (entity-kinds), with their names, their code rules and their modes. */
export function readAlarms(
  hass: Pick<PanelHass, 'states' | 'entities' | 'devices' | 'areas'>,
  config: ResolvedConfig,
  names: Names,
): AlarmInputs[] {
  const {states} = hass;
  return entityKinds(states, registriesOf(hass), config).alarm.map(({id, areaId, nameOwner}) => {
    const entity = states[id];
    const format = textAttributeOf(states, id, 'code_format');
    const codeFormat = format === 'number' || format === 'text' ? format : null;
    return {
      id,
      name: names.name(nameOwner),
      areaId,
      state: entity.state,
      available: isAvailable(entity),
      codeFormat,
      codeToArm: codeFormat !== null && attributeOf(states, id, 'code_arm_required') !== false,
      modes: MODES.filter(mode => supports.alarm_control_panel(entity, FEATURE[mode])),
    };
  });
}

/** The alarms of one area. */
export const alarmsInArea = (alarms: readonly AlarmInputs[], areaId: string): AlarmInputs[] =>
  alarms.filter(alarm => alarm.areaId === areaId);

/** The ids the alarms read: each alarm. */
export const alarmIds = (alarms: readonly AlarmInputs[]): string[] => alarms.map(alarm => alarm.id);

/** Whether any alarm of the house is going off: the dock's Security entry and the live pill say so. */
export const anyTriggered = (alarms: readonly AlarmInputs[]): boolean =>
  alarms.some(alarm => alarm.state === 'triggered');

/** The state to show: Home Assistant's, or Arming or Disarming while a command it has not confirmed is held. */
export function shownState(alarm: AlarmInputs, overlay: Overlay): string {
  const held = overlay(deviceKeys.state(alarm.id), alarm.state);
  if (held === alarm.state) return alarm.state;
  return held === 'disarmed' ? 'disarming' : 'arming';
}

const WORDS = [
  'disarmed',
  'armed_home',
  'armed_away',
  'armed_night',
  'armed_vacation',
  'armed_custom_bypass',
  'arming',
  'disarming',
  'pending',
  'triggered',
];

/** A state in words; another one sentence-cased. */
export function stateWord(state: string, t: Translate): string {
  if (WORDS.includes(state)) return t(`devices.alarm.state.${state}` as MessageKey);
  const words = state.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export interface AlarmTile {
  id: string;
  model: TileModel;
}

/** An alarm's tile: the state; lit while armed or arming; Triggered and Pending ask for a look, Triggered in the alarm's red. A tap opens the sheet. */
export function alarmTile(alarm: AlarmInputs, overlay: Overlay, t: Translate): AlarmTile {
  const state = shownState(alarm, overlay);
  const triggered = state === 'triggered';
  return {
    id: alarm.id,
    model: {
      name: alarm.name,
      state: stateWord(state, t),
      tone: triggered ? 'bad' : 'security',
      active: state.startsWith('armed_') || state === 'arming',
      attention: triggered || state === 'pending',
      object: 'alarm',
      unavailable: !alarm.available,
      acts: alarm.available,
      hint: t('devices.alarm.hint'),
    },
  };
}

/** What acts on an alarm: arming in a mode, or disarming. */
export type AlarmAction = ArmMode | 'disarm';

/** Whether an action asks first: disarming always (spec 31, "A sensitive action asks"); arming only to take the code the panel wants. */
export const asks = (alarm: AlarmInputs, action: AlarmAction): boolean => action === 'disarm' || alarm.codeToArm;

/** The question before an action: the alarm's name, the action as the button, and the code's field when the action takes one. */
export function alarmQuestion(alarm: AlarmInputs, action: AlarmAction, t: Translate): Question {
  const wantsCode = action === 'disarm' ? alarm.codeFormat !== null : alarm.codeToArm;
  const code = wantsCode
    ? {
        codeLabel: t('devices.alarm.code'),
        keypad:
          alarm.codeFormat === 'number'
            ? {label: t('devices.keypad'), clear: t('devices.keypad.clear'), back: t('devices.keypad.back')}
            : null,
      }
    : {codeLabel: null, keypad: null};
  if (action === 'disarm')
    return {
      heading: t('devices.alarm.ask.disarm', {name: alarm.name}),
      line: t(wantsCode ? 'devices.alarm.ask.disarmCodeLine' : 'devices.alarm.ask.disarmLine'),
      confirm: t('devices.alarm.action.disarm'),
      cancel: t('devices.cancel'),
      ...code,
    };
  return {
    heading: t('devices.alarm.ask.arm', {name: alarm.name}),
    line: t('devices.alarm.ask.armLine', {mode: t(`devices.alarm.mode.${action}`)}),
    confirm: t(`devices.alarm.action.${action}`),
    cancel: t('devices.cancel'),
    ...code,
  };
}

export interface AlarmSheet {
  heading: string;
  state: string;
  /** Whether the alarm is going off: the sheet's state takes the alarm's colour. */
  triggered: boolean;
  /** The modes it supports, then Disarm; each disabled while it would do nothing. */
  actions: {action: AlarmAction; label: string; enabled: boolean}[];
}

/** The sheet of an alarm: its state, the modes it arms in and Disarm. */
export function alarmSheet(alarm: AlarmInputs, overlay: Overlay, t: Translate): AlarmSheet {
  const state = shownState(alarm, overlay);
  const ok = alarm.available;
  const moving = state === 'arming' || state === 'disarming';
  return {
    heading: alarm.name,
    state: ok ? stateWord(state, t) : t('ui.tile.unavailable'),
    triggered: state === 'triggered',
    actions: [
      ...alarm.modes.map(mode => ({
        action: mode,
        label: t(`devices.alarm.action.${mode}`),
        enabled: ok && !moving && state !== `armed_${mode}`,
      })),
      {
        action: 'disarm',
        label: t('devices.alarm.action.disarm'),
        enabled: ok && state !== 'disarmed' && state !== 'disarming',
      },
    ],
  };
}
