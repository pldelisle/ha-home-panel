// TourController: whether the signed-in person has been through the tour (`tour: "done"` in their user data, spec 42, Install 15), when it is due and the write that records it.
// Pattern: a Lit reactive controller (Lit docs, Reactive Controllers) over the shell element's `UserDataController` (the look's, `LookController.userData`, as What's new's is): the value is the person's, the same on every device,
// and sharing the controller queues its saves with the look's and What's new's, each reading the key again first, so a key this screen never saw is kept.
// Due is the data read and saying no tour yet, two seconds on: the tour does not meet a person's first frame (the clock is the controller's own timer, so a test's fake one runs it).
// Must not: open the tour or decide that the screen is quiet (the shell does, with `firstRunDue`), measure the screen, draw anything, or write before the person's data has been read (a failed read is no answer).
import type {ReactiveController} from 'lit';
import type {RemoteDataHost} from '../ui/controllers/remote-data.ts';
import type {UserDataController, UserDataDeps} from '../ui/controllers/user-data.ts';

/** How long after the person's data is read the tour may start: not on a first frame. */
export const TOUR_WAIT_MS = 2000;

export interface TourOptions {
  /** The person's user data, as the shell holds it (the look controller's). */
  user: UserDataController;
  /** What the person's user data is read and written through; null until the panel has Home Assistant. */
  deps: () => UserDataDeps | null;
}

export class TourController implements ReactiveController {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private waited = false;

  constructor(
    private readonly host: RemoteDataHost,
    private readonly options: TourOptions,
  ) {
    // the user data's own read comes first in each update (its controller was added to the host before this one)
    host.addController(this);
  }

  /** The person's user data has been read, and the read answered: what it says about the tour is Home Assistant's. */
  get known(): boolean {
    return this.options.deps() !== null && this.options.user.settled && !this.options.user.failed;
  }

  /** The person has been through the tour, or skipped it. */
  get done(): boolean {
    return this.options.user.parsed.tour === 'done';
  }

  /** The person has not seen the tour, and the first two seconds are over. */
  get due(): boolean {
    return this.known && !this.done && this.waited;
  }

  hostUpdate(): void {
    if (this.waited || this.timer !== undefined || !this.known) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.waited = true;
      this.host.requestUpdate();
    }, TOUR_WAIT_MS);
  }

  hostDisconnected(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  /** The tour was walked to its last step, or skipped: it is on record. */
  markDone(): void {
    this.options.user.set({tour: 'done'}).catch(() => {});
  }
}
