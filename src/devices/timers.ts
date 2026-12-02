// The house's timer helpers (spec 31, ticket B10): what the entity-kinds provider counts, and what each tile and sheet says, with the time left counting down.
// Pattern: inputs read by a provider (ADR 0025) and pure view functions over them (ADR 0044), table-tested in Node with a fixed `now`. The time left of a
// running timer is `finishes_at` minus `now`, worked out here on every draw; Home Assistant is asked nothing each second. A paused timer says its `remaining`,
// an idle one says Idle, and a timer that has run out stays at 0:00 until the entity reports it idle. A tap starts an idle or paused timer and pauses a running
// one. The sheet has Start, Pause, Cancel and Finish, each enabled only when it would do something. A held command (ADR 0023) shows its state at once.
// Must not: send a command, read the clock (the element hands `now` down) or the DOM, or word a string outside the catalog.
import type {ResolvedConfig} from '../core/config.ts';
import type {PanelHass} from '../core/hass.ts';
import type {MessageKey} from '../core/i18n/en.ts';
import type {Translate} from '../core/i18n/messages.ts';
import type {Names} from '../core/i18n/names.ts';
import {registriesOf} from '../core/registry.ts';
import {isAvailable, textAttributeOf} from '../core/states.ts';
import {deviceKeys} from '../providers/device-commands.ts';
import {entityKinds} from '../providers/entity-kinds.ts';
import type {TileModel} from '../ui/device-tile-view.ts';
import type {Overlay} from '../ui/overlay-store.ts';

/** One timer as the tiles and the sheet read it. */
export interface TimerInputs {
  id: string;
  name: string;
  areaId: string | null;
  /** `idle`, `active`, `paused`, or another. */
  state: string;
  available: boolean;
  /** When a running timer ends, in milliseconds since the epoch: the entity's `finishes_at`, or null. */
  finishesAt: number | null;
  /** What a paused timer has left, in seconds: the entity's `remaining`, or null. */
  remaining: number | null;
  /** What the timer is set for, in seconds: the entity's `duration`, or null. */
  duration: number | null;
}

/** Home Assistant's text for a span, `0:10:00` (or `1 day, 2:00:00`, with fractions of a second at times), in seconds; null when it is not one. */
export function spanSeconds(text: string | null): number | null {
  const match = /^(?:(\d+) days?, )?(\d+):(\d{2}):(\d{2})(?:\.\d+)?$/.exec(text ?? '');
  if (!match) return null;
  const [, days = '0', hours, minutes, seconds] = match;
  return ((Number(days) * 24 + Number(hours)) * 60 + Number(minutes)) * 60 + Number(seconds);
}

/** The timers that count (entity-kinds), with their names, their end and what they have left. */
export function readTimers(
  hass: Pick<PanelHass, 'states' | 'entities' | 'devices' | 'areas'>,
  config: ResolvedConfig,
  names: Names,
): TimerInputs[] {
  const {states} = hass;
  return entityKinds(states, registriesOf(hass), config).timer.map(({id, areaId, nameOwner}) => {
    const finishes = Date.parse(textAttributeOf(states, id, 'finishes_at') ?? '');
    return {
      id,
      name: names.name(nameOwner),
      areaId,
      state: states[id].state,
      available: isAvailable(states[id]),
      finishesAt: Number.isNaN(finishes) ? null : finishes,
      remaining: spanSeconds(textAttributeOf(states, id, 'remaining')),
      duration: spanSeconds(textAttributeOf(states, id, 'duration')),
    };
  });
}

/** The timers of one area. */
export const timersInArea = (timers: readonly TimerInputs[], areaId: string): TimerInputs[] =>
  timers.filter(timer => timer.areaId === areaId);

/** The ids the timers read: each timer. */
export const timerIds = (timers: readonly TimerInputs[]): string[] => timers.map(timer => timer.id);

/** The state to show: Home Assistant's, or the one a command asked for while it is held. */
export const shownState = (timer: TimerInputs, overlay: Overlay): string =>
  overlay(deviceKeys.state(timer.id), timer.state);

/**
 * The seconds a timer has left at `now`, or null when it has none to show (idle, unavailable, another state). A running entity counts down from `finishes_at`,
 * rounded up so a timer says 0:00 only once it has run out; before the entity reports a start or a pause that a command asked for, it says what it had left:
 * its `remaining`, else the whole duration.
 */
export function secondsLeft(timer: TimerInputs, shown: string, now: number): number | null {
  if (shown !== 'active' && shown !== 'paused') return null;
  if (timer.state === 'active' && timer.finishesAt !== null) {
    return Math.max(0, Math.ceil((timer.finishesAt - now) / 1000));
  }
  return timer.remaining ?? timer.duration;
}

/** The count is drawn again this often, in milliseconds: it moves by the second. */
export const COUNT_MS = 1_000;

/** How long past `finishes_at` a timer still counts, so a drifted tick still draws 0:00. */
const COUNT_GRACE_MS = 2_000;

/**
 * Whether the time left is still moving at `now`: a timer shown running and reported running, from the moment it starts until the draw after its end that says 0:00
 * (up to two seconds past `finishes_at`, so a late tick still reaches it). The elements tick while one is on screen and stop when none is; a timer left at 0:00 waits for the entity to say it is idle.
 */
export const isCounting = (timer: TimerInputs, overlay: Overlay, now: number): boolean =>
  shownState(timer, overlay) === 'active' &&
  timer.state === 'active' &&
  timer.finishesAt !== null &&
  timer.finishesAt + COUNT_GRACE_MS > now;

/** Seconds as a clock face: `6:05`, or `1:02:03` from an hour on. The same in every language. */
export function clockFace(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = String(total % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${secs}` : `${minutes}:${secs}`;
}

const WORDS = ['idle', 'active', 'paused'] as const;

/** A word sentence-cased, its underscores as spaces: Home Assistant's own word for a state it has no translation of here. */
const sentence = (word: string): string => {
  const words = word.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** The state in words: Idle, Running or Paused. */
export function stateWord(state: string, t: Translate): string {
  return (WORDS as readonly string[]).includes(state)
    ? t(`devices.timer.state.${state}` as MessageKey)
    : sentence(state);
}

/** What a tap does: start (an idle or paused timer), pause (a running one), or nothing. */
export type TimerTap = 'start' | 'pause' | null;

export interface TimerTile {
  id: string;
  model: TileModel;
  tap: TimerTap;
}

/** A timer's tile: Idle, or the time left (a paused one says so on its kind line). A tap starts an idle or paused timer and pauses a running one. */
export function timerTile(timer: TimerInputs, overlay: Overlay, t: Translate, now: number): TimerTile {
  const state = shownState(timer, overlay);
  const left = secondsLeft(timer, state, now);
  const known = (WORDS as readonly string[]).includes(state);
  const tap: TimerTap = timer.available && known ? (state === 'active' ? 'pause' : 'start') : null;
  return {
    id: timer.id,
    tap,
    model: {
      kind: state === 'paused' ? t('devices.timer.kindPaused') : t('devices.timer.kind'),
      name: timer.name,
      state: left === null ? stateWord(state, t) : clockFace(left),
      tone: 'ok',
      active: state === 'active',
      icon: state === 'paused' ? 'pause' : 'clock',
      counting: isCounting(timer, overlay, now),
      unavailable: !timer.available,
      acts: tap !== null,
      hint: tap === null ? undefined : t(`devices.timer.hint.${tap}`),
    },
  };
}

/** What acts on a timer from its sheet. */
export type TimerAction = 'start' | 'pause' | 'cancel' | 'finish';

export interface TimerSheet {
  heading: string;
  /** Idle, Running or Paused; the unavailable line while it cannot be reached. */
  state: string;
  /** The time left as a clock face, or null while there is none (idle). */
  left: string | null;
  /** Start, Pause, Cancel and Finish, in that order; each disabled while it would do nothing. `destructive` is Cancel's alone: it throws the time left away, with no question. */
  actions: {action: TimerAction; label: string; enabled: boolean; destructive: boolean}[];
}

/** The sheet of a timer: its state, its time left and its four buttons. */
export function timerSheet(timer: TimerInputs, overlay: Overlay, t: Translate, now: number): TimerSheet {
  const state = shownState(timer, overlay);
  const ok = timer.available;
  const enabled: Record<TimerAction, boolean> = {
    start: ok && state !== 'active',
    pause: ok && state === 'active',
    cancel: ok && state !== 'idle',
    finish: ok && state === 'active',
  };
  const left = secondsLeft(timer, state, now);
  return {
    heading: timer.name,
    state: ok ? stateWord(state, t) : t('ui.tile.unavailable'),
    left: ok && left !== null ? clockFace(left) : null,
    actions: (['start', 'pause', 'cancel', 'finish'] as const).map(action => ({
      action,
      label: t(`devices.timer.action.${action}`),
      enabled: enabled[action],
      destructive: action === 'cancel',
    })),
  };
}
