// This screen's night window as the shell lives it (spec 41, D13): whether now is night, asked of `inNight` in Home Assistant's time zone, and one
// timer that runs to the window's next end, `nightFrom` or `nightTo`, says so, and runs to the one after. An asleep screen turns black as the night
// begins and back to its While asleep as it ends without being touched.
// Pattern: Lit reactive controller (Lit docs, Reactive Controllers) over the functional core's rules (`core/sleep.ts`: `inNight`, `untilNightEdge`);
// the clock and the timers are parameters, so a test, and the page's faked clock, decide the time.
// Must not: read storage or `hass` itself, keep whether it is night (it is asked anew each time), hold more than one timer, or draw.

import type {ReactiveController, ReactiveControllerHost} from 'lit';
import {inNight, untilNightEdge} from '../core/sleep.ts';
import {pageTimers, type Timers} from './idle-timer.ts';

export interface NightWindowOptions {
  /** This screen's window as the settings hold it now; either end empty is no night. */
  window: () => {nightFrom: string; nightTo: string};
  /** Home Assistant's time zone. */
  timeZone: () => string;
  /** The window began or ended. */
  onEdge: () => void;
  /** Defaults to `Date.now`, read when called, so a faked clock applies. */
  now?: () => number;
  /** Defaults to the page's timers. */
  timers?: Timers;
}

export class NightWindow implements ReactiveController {
  private timer: unknown;
  private readonly timers: Timers;
  private readonly now: () => number;

  constructor(
    host: ReactiveControllerHost,
    private readonly options: NightWindowOptions,
  ) {
    this.timers = options.timers ?? pageTimers;
    this.now = options.now ?? (() => Date.now());
    host.addController(this);
  }

  /** Whether now is in the night window. */
  get night(): boolean {
    const {nightFrom, nightTo} = this.options.window();
    return inNight(nightFrom, nightTo, this.now(), this.options.timeZone());
  }

  /** The window or the time zone changed: the one timer runs again to the next end, or stops when there is no window. */
  reschedule(): void {
    this.clear();
    const {nightFrom, nightTo} = this.options.window();
    const wait = untilNightEdge(nightFrom, nightTo, this.now(), this.options.timeZone());
    if (wait === null) return;
    this.timer = this.timers.setTimeout(() => {
      this.timer = undefined;
      this.options.onEdge();
      this.reschedule();
    }, wait);
  }

  hostConnected(): void {
    this.reschedule();
  }

  hostDisconnected(): void {
    this.clear();
  }

  private clear(): void {
    if (this.timer !== undefined) this.timers.clearTimeout(this.timer);
    this.timer = undefined;
  }
}
