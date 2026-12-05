// A reactive controller that asks its host to redraw once, just after the next deadline its view model gives (the end of a hold, say).
// Pattern: Lit reactive controller (Lit docs, Reactive Controllers): the deadline is the model's, the timer is the humble object's. After each
// update it clears its one timer and, when the deadline is a number still ahead, sets one `setTimeout` to it; it clears it on disconnect.
// Must not: decide a deadline (the host's model does), hold more than one timer, or keep one after the host disconnects.
import type {ReactiveController, ReactiveControllerHost} from 'lit';

/** How long past the deadline the update comes, so the model asked again finds it passed. */
export const DEADLINE_SLACK_MS = 50;

export class DeadlineController implements ReactiveController {
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly host: ReactiveControllerHost,
    /** Read after every update: the instant (ms) the view changes by itself, or null when nothing is pending. */
    private readonly deadline: () => number | null,
  ) {
    host.addController(this);
  }

  hostUpdated(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    const at = this.deadline();
    const wait = at === null ? -1 : at - Date.now();
    if (wait < 0) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.host.requestUpdate();
    }, wait + DEADLINE_SLACK_MS);
  }

  hostDisconnected(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }
}
