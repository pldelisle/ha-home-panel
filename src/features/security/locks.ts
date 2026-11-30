// The house's locks (spec 31, ticket B4): which ones Security shows, read from the entity-kinds provider, and what each tile, question and sheet says.
// Pattern: inputs read by a provider (ADR 0025) and pure view functions over them (ADR 0044, "the model is computed by a pure function"), table-tested in Node.
// A held command (ADR 0023) shows as Home Assistant's own transient word: the overlay holds the end state (`locked`), the tile says Locking until the lock agrees.
// The lock lives in Security, its home (spec 31, "Where a tile shows"): a feature may not import another, so the Devices subject will compose it, not copy it.
// Must not: send a command, read the clock or the DOM, keep a code, or word a state outside the catalog (a state Home Assistant adds later is shown sentence-cased).
import {capitalise} from '../../core/figures.ts';
import type {ResolvedConfig} from '../../core/config.ts';
import type {PanelHass} from '../../core/hass.ts';
import type {MessageKey} from '../../core/i18n/en.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {Names} from '../../core/i18n/names.ts';
import {entitiesByDevice, registriesOf} from '../../core/registry.ts';
import {isAvailable, numberOf, textAttributeOf} from '../../core/states.ts';
import {deviceKeys} from '../../providers/device-commands.ts';
import {supports} from '../../providers/device-features.ts';
import {entityKinds} from '../../providers/entity-kinds.ts';
import type {TileModel} from '../../ui/device-tile-view.ts';
import type {Overlay} from '../../ui/overlay-store.ts';

/** One lock as the tiles and the sheet read it. */
export interface LockInputs {
  id: string;
  name: string;
  areaId: string | null;
  /** Home Assistant's state: `locked`, `unlocked`, `locking`, `unlocking`, `jammed`, `open`, `opening`, or another. */
  state: string;
  available: boolean;
  /** It has a latch to open (`LockEntityFeature.OPEN`). */
  latch: boolean;
  /** It asks for a code (`code_format` is set): every action then asks, with a field for it. */
  needsCode: boolean;
  /** The battery of its device, in percent, or null. */
  battery: number | null;
  batteryId: string | null;
}

/** The locks that count (entity-kinds), with their names and their device's battery. */
export function readLocks(
  hass: Pick<PanelHass, 'states' | 'entities' | 'devices' | 'areas'>,
  config: ResolvedConfig,
  names: Names,
): LockInputs[] {
  const registries = registriesOf(hass);
  const byDevice = entitiesByDevice(registries);
  const {states} = hass;
  return entityKinds(states, registries, config).lock.map(({id, areaId, deviceId, nameOwner}) => {
    const batteryId =
      (deviceId ? byDevice.get(deviceId) : undefined)?.find(
        sibling => sibling.startsWith('sensor.') && states[sibling]?.attributes.device_class === 'battery',
      ) ?? null;
    return {
      id,
      name: names.name(nameOwner),
      areaId,
      state: states[id].state,
      available: isAvailable(states[id]),
      latch: supports.lock(states[id], 'open'),
      needsCode: textAttributeOf(states, id, 'code_format') !== null,
      battery: numberOf(states, batteryId),
      batteryId,
    };
  });
}

/** The locks of one area. */
export const locksInArea = (locks: readonly LockInputs[], areaId: string): LockInputs[] =>
  locks.filter(lock => lock.areaId === areaId);

/** The ids the locks read: each lock and its battery. */
export const lockIds = (locks: readonly LockInputs[]): string[] =>
  locks.flatMap(lock => (lock.batteryId ? [lock.id, lock.batteryId] : [lock.id]));

/** What a lock is about to do, while a command it was sent is held: the end state asked for, and the word Home Assistant gives the way there. */
const ON_THE_WAY: Readonly<Record<string, string>> = {locked: 'locking', unlocked: 'unlocking', open: 'opening'};

/** The state to show: Home Assistant's, or the transient word while a command it has not confirmed is held. */
export function shownState(lock: LockInputs, overlay: Overlay): string {
  const held = overlay(deviceKeys.state(lock.id), lock.state);
  return held === lock.state ? lock.state : (ON_THE_WAY[held] ?? lock.state);
}

const STATE_KEYS: Readonly<Record<string, MessageKey>> = {
  locked: 'devices.lock.state.locked',
  unlocked: 'devices.lock.state.unlocked',
  locking: 'devices.lock.state.locking',
  unlocking: 'devices.lock.state.unlocking',
  jammed: 'devices.lock.state.jammed',
  open: 'devices.lock.state.open',
  opening: 'devices.lock.state.opening',
};

/** A state in words; one the catalog does not know is Home Assistant's own, sentence-cased (`some_state` reads "Some state"). */
export function stateWord(state: string, t: Translate): string {
  const key = STATE_KEYS[state];
  return key ? t(key) : capitalise(state.replaceAll('_', ' '));
}

/** What a tap does: lock an open, unlocked or jammed lock, unlock a locked one (after asking), nothing while it moves. */
export type LockTap = 'lock' | 'unlock' | null;

export interface LockTile {
  id: string;
  model: TileModel;
  tap: LockTap;
}

/** A lock's tile: the state in words, the lock or open padlock, the security tone while it is open, the attention glow while jammed. */
export function lockTile(lock: LockInputs, overlay: Overlay, t: Translate): LockTile {
  const state = shownState(lock, overlay);
  const tap: LockTap = !lock.available
    ? null
    : state === 'locked'
      ? 'unlock'
      : state === 'unlocked' || state === 'open' || state === 'jammed'
        ? 'lock'
        : null;
  const secured = state === 'locked' || state === 'locking';
  return {
    id: lock.id,
    tap,
    model: {
      kind: t('devices.lock.kind'),
      name: lock.name,
      state: stateWord(state, t),
      tone: 'security',
      active: state === 'unlocked' || state === 'open' || state === 'unlocking' || state === 'opening',
      attention: state === 'jammed',
      object: 'door',
      icon: secured ? 'lock' : 'unlock',
      unavailable: !lock.available,
      acts: tap !== null,
    },
  };
}

/** What asks: unlocking and opening the latch always, locking only when the lock wants a code. */
export type LockAction = 'lock' | 'unlock' | 'open';

export interface LockQuestion {
  action: LockAction;
  heading: string;
  line: string;
  confirm: string;
  cancel: string;
  /** The field for the code, when the lock asks for one: its label. */
  codeLabel: string | null;
}

/** Whether `action` on `lock` asks first. */
export const asks = (lock: LockInputs, action: LockAction): boolean => action !== 'lock' || lock.needsCode;

/** The question before an action, with the device's name and the action as the button (spec 31, "A sensitive action asks"). */
export function lockQuestion(lock: LockInputs, action: LockAction, t: Translate): LockQuestion {
  const values = {name: lock.name};
  return {
    action,
    heading: t(`devices.lock.ask.${action}`, values),
    line: t(`devices.lock.ask.${action}Line`, values),
    confirm: t(`devices.lock.action.${action}`),
    cancel: t('devices.cancel'),
    codeLabel: lock.needsCode ? t('devices.lock.code') : null,
  };
}

export interface LockSheet {
  heading: string;
  state: string;
  /** The actions offered, in order: Lock and Unlock always, Open when the lock has a latch; each disabled while it would do nothing. */
  actions: {action: LockAction; label: string; enabled: boolean}[];
  /** "Battery 85 %", or null without a battery. */
  battery: string | null;
}

/** The sheet of a lock: its state, its actions and its battery. */
export function lockSheet(lock: LockInputs, overlay: Overlay, t: Translate): LockSheet {
  const state = shownState(lock, overlay);
  const moving = state === 'locking' || state === 'unlocking' || state === 'opening';
  const can = lock.available && !moving;
  return {
    heading: lock.name,
    state: lock.available ? stateWord(state, t) : t('ui.tile.unavailable'),
    actions: [
      {action: 'lock' as const, label: t('devices.lock.action.lock'), enabled: can && state !== 'locked'},
      {action: 'unlock' as const, label: t('devices.lock.action.unlock'), enabled: can && state !== 'unlocked'},
      ...(lock.latch ? [{action: 'open' as const, label: t('devices.lock.action.open'), enabled: can}] : []),
    ],
    battery: lock.battery === null ? null : t('devices.battery', {n: Math.round(lock.battery)}),
  };
}
