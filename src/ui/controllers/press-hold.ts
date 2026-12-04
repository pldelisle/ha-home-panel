// The kit's press-and-hold: a finger or a mouse button held 800 ms on a page without moving more than the tap slop, or a right click, or the menu key, asks the owner for what a hold means.
// Pattern: a state machine as a pure transition function over a clock the caller passes (`nextHold`, ADR 0005, as `tile-slide.ts` is for a tile's gestures) inside a Lit reactive controller (Lit docs,
// Reactive Controllers) that owns the one timer; the owner binds the handlers on the element that holds the page. Spec 40, "Edit mode: Entering" and "The hold and the slide"; spec 36's Ask about
// menu is its second user, with the same interface and a shorter hold (`ms`).
// A hold that completes cancels the tap that follows it (one click is swallowed), and the browser's own menu is kept away while the hold is the owner's (a long press on a phone, a right click).
// Must not: know what a hold is for, read an element, draw, or fire while the owner says no (`enabled`: a page that cannot be arranged, a non-admin).
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import {TAP_SLOP} from '../tile-slide.ts';

/** How long a press lasts before it is a hold (spec 40). */
export const HOLD_MS = 800;
/** How far it may move and still be a hold: the tile's tap slop. */
export const HOLD_SLOP = TAP_SLOP;

/** What a press has become: nothing, a press that may yet be a hold, or a hold that has completed. */
export type HoldState = {phase: 'idle'} | {phase: 'pressed'; x: number; y: number; at: number} | {phase: 'held'};

export type HoldEvent =
  | {type: 'down'; x: number; y: number; at: number}
  | {type: 'move'; x: number; y: number}
  | {type: 'up'}
  | {type: 'scroll'}
  | {type: 'time'; at: number};

/**
 * The next state. A press is a hold when `time` finds it `ms` old (800 ms unless the owner chose another length) and it never moved more than 10 px from where it began (the distance in a straight line);
 * a pointer up, a scroll or a move past the slop ends a press that is not a hold yet, and a hold ends at the pointer up.
 */
export function nextHold(state: HoldState, event: HoldEvent, ms = HOLD_MS): HoldState {
  switch (event.type) {
    case 'down':
      return {phase: 'pressed', x: event.x, y: event.y, at: event.at};
    case 'move':
      return state.phase === 'pressed' && Math.hypot(event.x - state.x, event.y - state.y) > HOLD_SLOP
        ? {phase: 'idle'}
        : state;
    case 'up':
      return {phase: 'idle'};
    case 'scroll':
      return state.phase === 'pressed' ? {phase: 'idle'} : state;
    case 'time':
      return state.phase === 'pressed' && event.at - state.at >= ms ? {phase: 'held'} : state;
  }
}

export interface PressHoldOptions {
  /** Whether a hold may start, and fire, now: asked at the press, at the end of the 800 ms, and for a right click or a key. */
  enabled: () => boolean;
  /** A hold completed: after 800 ms, or at once for a right click or the menu key. */
  onHold: () => void;
  /** How long a press lasts before it is a hold; `HOLD_MS` unless given (Ask about's is shorter, spec 36). */
  ms?: number;
}

/** A press swallows its click for this long after the pointer lifts: the click follows the lift at once. */
const CLICK_WINDOW_MS = 500;

export class PressHold implements ReactiveController {
  private state: HoldState = {phase: 'idle'};
  private pointerId: number | undefined;
  private pointerType = '';
  private timer: ReturnType<typeof setTimeout> | undefined;
  private swallow: ReturnType<typeof setTimeout> | undefined;
  private swallowing = false;
  private readonly ms: number;

  constructor(
    private readonly host: ReactiveControllerHost,
    private readonly options: PressHoldOptions,
  ) {
    this.ms = options.ms ?? HOLD_MS;
    host.addController(this);
  }

  // a scroll anywhere (the page, a pane, a scroller) cancels a press: capturing, as the idle timer hears it
  hostConnected(): void {
    window.addEventListener('scroll', this.onScroll, {passive: true, capture: true});
  }

  hostDisconnected(): void {
    window.removeEventListener('scroll', this.onScroll, {capture: true});
    this.cancel();
    clearTimeout(this.swallow);
    this.swallowing = false;
  }

  readonly onPointerDown = (e: PointerEvent): void => {
    // a second finger is a pinch or a two-handed gesture: whatever began is dropped
    if (this.state.phase === 'pressed' && e.pointerId !== this.pointerId) return this.cancel();
    this.cancel();
    this.swallowing = false;
    if (!this.options.enabled() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    this.pointerId = e.pointerId;
    this.pointerType = e.pointerType;
    this.state = nextHold(this.state, {type: 'down', x: e.clientX, y: e.clientY, at: Date.now()});
    this.arm(this.ms);
  };

  readonly onPointerMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    this.send({type: 'move', x: e.clientX, y: e.clientY});
  };

  readonly onPointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    const held = this.state.phase === 'held';
    this.cancel();
    // the tap that a completed hold would have been is not one
    if (held) this.swallowClick();
  };

  /** The browser's menu: a touch's long press makes one before the 800 ms are up, and it is kept away; a right click (or a menu key that makes one) is a hold at once. */
  readonly onContextMenu = (e: MouseEvent): void => {
    if (!this.options.enabled()) return;
    e.preventDefault();
    if (this.state.phase === 'idle') this.fire();
  };

  /** The menu key and Shift+F10, where a keyboard has no right click. */
  readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!(e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) || !this.options.enabled()) return;
    e.preventDefault();
    this.fire();
  };

  /** Capturing, on the element that holds the page: the click after a completed hold goes no further, once. */
  readonly onClickCapture = {
    handleEvent: (e: Event): void => {
      if (!this.swallowing) return;
      this.swallowing = false;
      clearTimeout(this.swallow);
      e.stopPropagation();
      e.preventDefault();
    },
    capture: true,
  };

  private readonly onScroll = (): void => {
    if (this.state.phase === 'pressed') this.cancel();
  };

  private send(event: HoldEvent): void {
    this.state = nextHold(this.state, event, this.ms);
    if (this.state.phase === 'idle') this.cancel();
  }

  // The timer is the clock's alarm, not its reading: when it goes off the pure function is asked, and a press that is not 800 ms old yet (a timer a little early) is waited for.
  private arm(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (this.state.phase !== 'pressed') return;
      const waited = this.state.at + this.ms - Date.now();
      this.send({type: 'time', at: Date.now()});
      const phase = this.phase(); // the event moved it, which the narrowing above cannot see
      if (phase === 'held') this.fire();
      else if (phase === 'pressed') this.arm(Math.max(waited, 1));
    }, ms);
  }

  private phase(): HoldState['phase'] {
    return this.state.phase;
  }

  private fire(): void {
    if (!this.options.enabled()) return this.cancel();
    this.options.onHold();
  }

  private cancel(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.state = {phase: 'idle'};
    this.pointerId = undefined;
    this.pointerType = '';
  }

  private swallowClick(): void {
    this.swallowing = true;
    clearTimeout(this.swallow);
    this.swallow = setTimeout(() => (this.swallowing = false), CLICK_WINDOW_MS);
  }
}
