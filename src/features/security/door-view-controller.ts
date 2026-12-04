// DoorViewController: the panel's one door view (spec 32, ADR 0065): it reads the paired doors and their cameras, asks `doorOpenings` which door opened,
// feeds `nextDoorView` the events with the time handed in, and keeps the one timer that ends the view. The shell makes one, whatever tab is shown, and
// provides its state by a context; the Home card draws it.
// Pattern: a Lit reactive controller (Lit docs, Reactive Controllers) over the store's observer (ADR 0012), filtered as `AskWatch` is, around a pure
// reducer; its timer comes through the `Timers` seam of src/core/timing.ts, so a test needs no fake clock.
// Must not: read a camera's motion (only a paired door starts a view), act while the browser tab is hidden, draw, call a service, or keep a subscription
// or a timer once its host left.
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import type {PanelStore} from '../../core/store.ts';
import {isAvailable} from '../../core/states.ts';
import {PLATFORM_TIMERS, type Timers} from '../../core/timing.ts';
import {
  doorOpenings,
  nextDoorView,
  type DoorPairing,
  type DoorReading,
  type DoorView,
  type DoorViewEvent,
} from './door-view.ts';

export interface DoorViewOptions {
  store: Pick<PanelStore, 'config' | 'generation' | 'state' | 'subscribe'>;
  /** The view changed (never called for a stay). */
  onChange: (view: DoorView) => void;
  /** A view started (an `opened` that was accepted): the shell wakes an asleep screen on Home here. */
  onStart?: (view: NonNullable<DoorView>) => void;
  /** Whether the browser tab is hidden; an opening seen then is dropped. Defaults to `document.hidden`. */
  hidden?: () => boolean;
  /** The clock; defaults to `Date.now`. */
  now?: () => number;
  /** Defaults to the platform's timers. */
  timers?: Timers;
}

export class DoorViewController implements ReactiveController {
  private current: DoorView = null;
  private off: (() => void) | undefined;
  private timer: {handle: unknown} | undefined;
  /** The last reading of the paired doors, which the next one is compared with. */
  private previous: DoorReading = {};
  private pairings: readonly DoorPairing[] = [];
  private generation = -1;
  private connected = false;
  private readonly hidden: () => boolean;
  private readonly now: () => number;
  private readonly timers: Timers;

  constructor(
    private readonly host: ReactiveControllerHost,
    private readonly options: DoorViewOptions,
  ) {
    this.hidden = options.hidden ?? (() => document.hidden);
    this.now = options.now ?? Date.now;
    this.timers = options.timers ?? PLATFORM_TIMERS;
    host.addController(this);
  }

  /** The view shown now, or null at rest. */
  get view(): DoorView {
    return this.current;
  }

  /** Hide, or the camera's sheet opened: the view ends at once. */
  dismiss(): void {
    this.send({type: 'dismissed'});
  }

  hostConnected(): void {
    this.connected = true;
    this.watch();
  }

  /** The config may pair other doors after a change: the subscription follows it. */
  hostUpdate(): void {
    if (this.connected && this.options.store.generation !== this.generation) this.watch();
  }

  hostDisconnected(): void {
    this.connected = false;
    this.off?.();
    this.off = undefined;
    this.clearTimer();
  }

  private watch(): void {
    const {store} = this.options;
    this.off?.();
    this.off = undefined;
    this.generation = store.generation;
    this.pairings = store.config.doorCameras;
    this.previous = this.read();
    // a view whose pairing left the config ends
    const view = this.current;
    if (view && !this.pairings.some(p => p.door === view.door && p.camera === view.camera)) this.send({type: 'gone'});
    if (!this.pairings.length) return;
    const ids = [...new Set(this.pairings.flatMap(p => [p.door, p.camera]))];
    this.off = store.subscribe(ids, () => this.notify());
  }

  /** Each paired door Home Assistant has, on or not; a door it does not have is left out, so its first state never counts as an opening. */
  private read(): DoorReading {
    const reading: Record<string, boolean> = {};
    for (const {door} of this.pairings) {
      const entity = this.options.store.state(door);
      if (entity) reading[door] = entity.state === 'on';
    }
    return reading;
  }

  private cameraOn(camera: string): boolean {
    return isAvailable(this.options.store.state(camera));
  }

  private notify(): void {
    const next = this.read();
    const openings = doorOpenings(this.previous, next, this.pairings);
    this.previous = next;
    // the camera of the view went off the air: the card only glows, as it would have at the opening
    if (this.current && !this.cameraOn(this.current.camera)) this.send({type: 'gone'});
    const opening = openings.filter(p => this.cameraOn(p.camera)).at(-1);
    if (!opening || this.hidden()) return;
    const since = Date.parse(this.options.store.state(opening.door)?.last_changed ?? '');
    const at = this.now();
    this.send({type: 'opened', ...opening, since: Number.isNaN(since) ? at : since, at});
  }

  private send(event: DoorViewEvent): void {
    const next = nextDoorView(this.current, event);
    if (next === this.current) {
      // a timer that ran early: the rest is waited for
      if (event.type === 'elapsed') this.schedule();
      return;
    }
    this.current = next;
    this.schedule();
    this.host.requestUpdate();
    this.options.onChange(next);
    if (next && event.type === 'opened') this.options.onStart?.(next);
  }

  // one timer, to the end of the view shown
  private schedule(): void {
    this.clearTimer();
    const view = this.current;
    if (!view) return;
    this.timer = {
      handle: this.timers.set(() => {
        this.timer = undefined;
        this.send({type: 'elapsed', at: this.now()});
      }, view.until - this.now()),
    };
  }

  private clearTimer(): void {
    if (this.timer) this.timers.clear(this.timer.handle);
    this.timer = undefined;
  }
}
