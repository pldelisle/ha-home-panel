// The device tile's gestures as pure functions: a press becomes a tap, a sideways slide that sets a level, or a vertical move the page keeps;
// and the keys of its slider. Pattern: a state machine as a pure transition function (ADR 0005, the humble object): the element forwards pointer
// positions and keys and draws what comes back, as the kit's `seg-keys.ts` does for a radio group; the WAI-ARIA Authoring Practices' slider keys.
// The slide also says when it ticks (`slideDetent`): at each tenth of the level and at both ends, by `detent` (./detent.ts), or at each step of a level on a grid (`snapLevel`: a thermostat's
// setpoint); the element asks for the haptic.
// Must not: read an element, a pointer event or the clock, send a command (the tile's owner does, from `level-change`), ask for a haptic, or know what a level stands for.
import {detent, type DetentRange} from './detent.ts';

/** How far a press may move, in either direction, before it is no longer a tap (spec 30, "Gestures"). */
export const TAP_SLOP = 10;

/** A slide's detents: every tenth of the level, and the two ends. */
export const SLIDE_DETENTS: DetentRange = {min: 0, max: 1, step: 0.1};

/**
 * Whether a slide that moved the level from `from` to `to` crossed a detent or reached 0 or 1, so the tile ticks once for the move. A tile whose level is on a grid
 * (a thermostat's setpoint, `step` the fraction of the whole one step is) ticks at each step; any other ticks at each tenth.
 */
export const slideDetent = (from: number, to: number, step?: number): boolean =>
  detent(from, to, step !== undefined && step > 0 ? {...SLIDE_DETENTS, step} : SLIDE_DETENTS);

/** What a finger on the tile is doing. */
export type Gesture =
  | {phase: 'idle'}
  /** Down, not yet past the slop: a tap if it lifts here. */
  | {phase: 'pressed'; x: number; y: number; level: number}
  /** Sideways: the level moves with `x` from where the slide was decided. */
  | {phase: 'sliding'; x: number; level: number}
  /** Vertical: the page's; the tile takes no more of it. */
  | {phase: 'paging'};

export interface Moved {
  gesture: Gesture;
  /** The level the slide is at now; undefined when the move sets none. */
  level: number | undefined;
  /** The press can no longer be a tap. */
  tapCancelled: boolean;
}

const clamp = (level: number): number => Math.min(1, Math.max(0, level));

// a float error of a step (0.1 + 0.2) must not show: levels are kept to a millionth
const tidy = (level: number): number => Math.round(level * 1e6) / 1e6;

/** The level on the grid of `step` (a fraction of the whole) nearest to `level`, kept in 0 to 1; a `step` that is not positive is no grid, and the level is only kept in range. */
export const snapLevel = (level: number, step?: number): number =>
  step !== undefined && step > 0 ? clamp(tidy(Math.round(level / step) * step)) : clamp(level);

/** A finger goes down at (x, y) on a tile whose level is `level` (0 for a tile with none). */
export const press = (x: number, y: number, level: number): Gesture => ({phase: 'pressed', x, y, level});

/** The finger is at (x, y) now, on a tile `width` pixels wide. */
export function move(gesture: Gesture, x: number, y: number, width: number): Moved {
  switch (gesture.phase) {
    case 'idle':
      return {gesture, level: undefined, tapCancelled: false};
    case 'paging':
      return {gesture, level: undefined, tapCancelled: true};
    case 'sliding':
      return {
        gesture,
        level: width > 0 ? clamp(gesture.level + (x - gesture.x) / width) : gesture.level,
        tapCancelled: true,
      };
    case 'pressed': {
      const dx = Math.abs(x - gesture.x);
      const dy = Math.abs(y - gesture.y);
      if (Math.max(dx, dy) < TAP_SLOP) return {gesture, level: undefined, tapCancelled: false};
      // a slide starts where it was decided, so the level does not jump by the slop; a tie is the page's
      if (dx > dy)
        return {gesture: {phase: 'sliding', x, level: gesture.level}, level: gesture.level, tapCancelled: true};
      return {gesture: {phase: 'paging'}, level: undefined, tapCancelled: true};
    }
  }
}

/** The finger lifts (or the browser takes the gesture): a tap, a committed level, or neither. */
export function release(gesture: Gesture): {tap: boolean; change: boolean} {
  return {tap: gesture.phase === 'pressed', change: gesture.phase === 'sliding'};
}

/** The step of an arrow key and of a page key, as a fraction of the whole. */
const STEP = 0.05;
const PAGE = 0.1;
const DELTA: Readonly<Record<string, number>> = {
  ArrowRight: STEP,
  ArrowUp: STEP,
  ArrowLeft: -STEP,
  ArrowDown: -STEP,
  PageUp: PAGE,
  PageDown: -PAGE,
};

/**
 * The level a key on the slider asks for, or null for a key that is not the slider's. Rounded to hundredths, so a float error never reaches the owner. A tile whose level
 * is on a grid (`step`, a fraction of the whole) moves by one step for an arrow and by five for a page key, and stays on the grid.
 */
export function levelByKey(level: number, key: string, step?: number): number | null {
  if (key === 'Home') return 0;
  if (key === 'End') return 1;
  const delta = DELTA[key];
  if (delta === undefined) return null;
  if (step !== undefined && step > 0) {
    const steps = Math.abs(delta) === PAGE ? 5 : 1;
    return snapLevel(snapLevel(level, step) + Math.sign(delta) * steps * step, step);
  }
  return clamp(Math.round((level + delta) * 100) / 100);
}
