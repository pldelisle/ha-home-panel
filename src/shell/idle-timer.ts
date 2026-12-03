// The idle timer: after This screen's Sleep after without a touch (five minutes by default, ADR 0051) the tablet sleeps; a touch wakes it, and so
// does a presence sensor outside the night window. A state machine
// (`nextIdle`, a pure transition table) inside a Lit reactive controller that owns the timers and the four listeners.
// Pattern: State, in its table form (Gamma et al., Design Patterns); reactive controller (Lit docs, Reactive Controllers).
// The table below is the specification and the code; the shell draws the state and the idle screen (#276).
// Must not: touch the DOM beyond its listeners, know what the shell draws, or draw (the shell does, on change).

import type {ReactiveController, ReactiveControllerHost} from 'lit';

export type IdleState = 'active' | 'idle' | 'waking';

/** `wakeDone` is internal: the controller sends it when the wake timer runs out. */
export type IdleEvent =
  | {type: 'touch'}
  | {type: 'timeout'}
  | {type: 'sleepNow'}
  | {type: 'compactChanged'; compact: boolean}
  | {type: 'presence'}
  | {type: 'wakeDone'};

/** What the table reads besides the state and the event: whether the screen is a phone's, and whether now is in the night window (none by default). */
export interface IdleEnv {
  compact: boolean;
  night?: boolean;
}

/** What the controller does with its timers: run the idle timer, stop it, or run the wake timer; null leaves both alone. */
type TimerCommand = 'start' | 'stop' | 'wake' | null;

export interface IdleStep {
  state: IdleState;
  timer: TimerCommand;
}

const TOUCHES = ['pointerdown', 'wheel', 'keydown'] as const;
const stay = (state: IdleState): IdleStep => ({state, timer: null});
// a tablet runs the idle timer, a phone never does
const arming = (compact: boolean): TimerCommand => (compact ? 'stop' : 'start');

/**
 * The transition table. `compact` is whether the screen is a phone's; for `compactChanged` it is the event's. `night` is whether now is in
 * This screen's night window.
 *
 * | State    | touch                       | timeout      | sleepNow     | compact: true   | compact: false  | presence                          | wakeDone                    |
 * | -------- | --------------------------- | ------------ | ------------ | --------------- | --------------- | --------------------------------- | --------------------------- |
 * | `active` | `active`, start or stop \*  | `idle`, stop | `idle`, stop | `active`, stop  | `active`, start | `active`, start or stop \*        | `active`, nothing           |
 * | `idle`   | `waking`, wake              | nothing      | nothing      | `waking`, wake  | `waking`, wake  | `waking`, wake; at night, nothing | nothing                     |
 * | `waking` | nothing                     | nothing      | nothing      | nothing         | nothing         | nothing                           | `active`, start or stop \*  |
 *
 * \* Start on a tablet, stop on a phone, which never goes idle by itself. "Nothing" is the same state and no timer
 * command. `compact: true` and `compact: false` are the event `compactChanged`. `presence` is a chosen presence sensor seeing
 * someone: in a room with people in it the screen does not fall asleep, and it wakes a sleeping one, except in the night
 * window, where only a touch wakes it (a touch wakes at night as always). Start runs the timer of This screen's Sleep after again,
 * stop clears it, wake runs the 400 ms timer whose end is `wakeDone`. A tap that wakes the panel is swallowed because
 * the overlay stays on screen, faded out, until the wake ends. A change of shape wakes an idle panel like a touch, as
 * the legacy panel's `compactChanged` did by arming the timer; the wake then ends in start or stop for the new shape.
 */
export function nextIdle(state: IdleState, event: IdleEvent, env: IdleEnv): IdleStep {
  if (state === 'waking') {
    return event.type === 'wakeDone' ? {state: 'active', timer: arming(env.compact)} : stay('waking');
  }
  if (state === 'idle') {
    const wakes =
      event.type === 'touch' || event.type === 'compactChanged' || (event.type === 'presence' && !env.night);
    return wakes ? {state: 'waking', timer: 'wake'} : stay('idle');
  }
  switch (event.type) {
    case 'touch':
    case 'presence':
      return {state: 'active', timer: arming(env.compact)};
    case 'timeout':
    case 'sleepNow':
      return {state: 'idle', timer: 'stop'};
    case 'compactChanged':
      return {state: 'active', timer: arming(event.compact)};
    case 'wakeDone':
      return stay('active');
  }
}

/** Timers behind a seam so a test needs no fake clock; at runtime the page's globals, read when called, so a faked clock applies. */
export interface Timers {
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
}

export const pageTimers: Timers = {
  setTimeout: (run, ms) => globalThis.setTimeout(run, ms),
  clearTimeout: id => globalThis.clearTimeout(id as ReturnType<typeof setTimeout>),
};

export interface IdleTimerOptions {
  /** This screen's Sleep after, in minutes, or null for never (the timer is not armed); asked each time the timer starts. */
  delayMinutes: () => number | null;
  /** Whether now is in This screen's night window; asked at each event. None when not given. */
  night?: () => boolean;
  /** How long the wake lasts, the overlay's fade-out (400 ms). */
  wakeMs: number;
  /** Whether the screen is a phone's; asked at each event, never kept. */
  compact: () => boolean;
  /** Whether Home Assistant has handed over `hass`: before it there is no clock to show, so the idle moment is a touch. */
  ready: () => boolean;
  /** The state changed (never called for a stay); the shell draws it. */
  onChange: (state: IdleState) => void;
  /** Defaults to the page's timers. */
  timers?: Timers;
}

/** The host: a Lit element, whose render root hears the touches. */
export type IdleHost = ReactiveControllerHost & {readonly renderRoot: EventTarget};

export class IdleTimer implements ReactiveController {
  private current: IdleState = 'active';
  private idleId: unknown;
  private wakeId: unknown;
  private readonly touchListeners = new Set<() => void>();
  private readonly timers: Timers;

  constructor(
    private readonly host: IdleHost,
    private readonly options: IdleTimerOptions,
  ) {
    this.timers = options.timers ?? pageTimers;
    host.addController(this);
  }

  // The same four touches the legacy panel heard: three on the root, the scroll on the window (capturing, so a scroll inside a
  // pane counts); all passive.
  private readonly touched = (): void => {
    for (const listener of this.touchListeners) listener();
    this.send({type: 'touch'});
  };

  /** Hears every touch the controller hears, so the appearance controller registers no listeners of its own; returns the way out. */
  onTouch(listener: () => void): () => void {
    this.touchListeners.add(listener);
    return () => this.touchListeners.delete(listener);
  }

  /** A touch that did not come from the pointer, such as the frame drawing again or a tab shown by code. */
  arm(): void {
    this.send({type: 'touch'});
  }

  /** "Sleep now": the clock at once, on a phone too. */
  sleepNow(): void {
    this.sendWhenReady({type: 'sleepNow'});
  }

  compactChanged(compact: boolean): void {
    this.send({type: 'compactChanged', compact});
  }

  /** A chosen presence sensor saw someone. */
  presence(): void {
    this.send({type: 'presence'});
  }

  /** Sleep after changed: an active screen's timer runs again with the new delay (or stops, for never); an idle or waking one is left alone. */
  delayChanged(): void {
    if (this.current === 'active') this.send({type: 'touch'});
  }

  hostConnected(): void {
    const {renderRoot} = this.host;
    for (const type of TOUCHES) renderRoot.addEventListener(type, this.touched, {passive: true});
    window.addEventListener('scroll', this.touched, {passive: true, capture: true});
    // the first arm; a panel that was idle when it left is idle still, and a touch wakes it
    if (this.current === 'active') this.arm();
  }

  hostDisconnected(): void {
    const {renderRoot} = this.host;
    for (const type of TOUCHES) renderRoot.removeEventListener(type, this.touched);
    window.removeEventListener('scroll', this.touched, {capture: true});
    this.clearIdle();
    this.clearWake();
    // nothing would end a wake now that its timer is gone
    if (this.current === 'waking') this.move('active');
  }

  private send(event: IdleEvent): void {
    const step = nextIdle(this.current, event, {
      compact: this.options.compact(),
      night: this.options.night?.() ?? false,
    });
    switch (step.timer) {
      case 'start': {
        this.clearIdle();
        const minutes = this.options.delayMinutes();
        // never: the timer is not armed, and only Sleep now puts the screen to sleep
        if (minutes === null) break;
        this.idleId = this.timers.setTimeout(() => {
          this.idleId = undefined;
          this.sendWhenReady({type: 'timeout'});
        }, minutes * 60_000);
        break;
      }
      case 'stop':
        this.clearIdle();
        break;
      case 'wake':
        this.clearIdle();
        this.clearWake();
        this.wakeId = this.timers.setTimeout(() => {
          this.wakeId = undefined;
          this.send({type: 'wakeDone'});
        }, this.options.wakeMs);
        break;
      case null:
        break;
    }
    this.move(step.state);
  }

  // Before the first hass there is no clock to draw: the moment passes as a touch and the timer runs again.
  private sendWhenReady(event: IdleEvent): void {
    this.send(this.options.ready() ? event : {type: 'touch'});
  }

  private move(next: IdleState): void {
    if (next === this.current) return;
    this.current = next;
    this.options.onChange(next);
  }

  private clearIdle(): void {
    if (this.idleId !== undefined) this.timers.clearTimeout(this.idleId);
    this.idleId = undefined;
  }

  private clearWake(): void {
    if (this.wakeId !== undefined) this.timers.clearTimeout(this.wakeId);
    this.wakeId = undefined;
  }
}
