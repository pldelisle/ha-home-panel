// RepairsWatch: the shell's one subscription to Home Assistant's repairs, for an admin only (spec 49, ADR 0070).
// Pattern: a Lit reactive controller (Lit docs, Reactive Controllers) owning one subscription, as `TodoItemsController` owns its lists; the value goes down by context, as the forecast does (ADR 0030).
// Must not: subscribe for a non-admin, word or judge a repair, or keep a subscription once the host left or the person stopped being an admin.
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import type {ContextProvider} from '@lit/context';
import type {PanelApi} from '../core/api.ts';
import type {PanelStore} from '../core/store.ts';
import type {repairsContext} from '../ui/contexts.ts';

export class RepairsWatch implements ReactiveController {
  /** The connection the subscription was made over, and whether it was an admin's: a change of either is a new subscription. */
  private subscribedOn: object | null = null;
  private off: (() => void) | undefined;
  /** Counts the subscriptions begun, so one that settles after it was let go of is let go of too. */
  private turn = 0;
  private connected = false;

  constructor(
    host: ReactiveControllerHost,
    private readonly api: Pick<PanelApi, 'subscribeRepairs'>,
    private readonly store: Pick<PanelStore, 'hass' | 'isAdmin'>,
    private readonly provider: Pick<ContextProvider<typeof repairsContext>, 'setValue'>,
  ) {
    host.addController(this);
  }

  hostConnected(): void {
    this.connected = true;
    this.follow();
  }

  hostUpdate(): void {
    this.follow();
  }

  hostDisconnected(): void {
    this.connected = false;
    this.letGo();
  }

  /** The connection while the person is an admin; null otherwise. */
  private get wanted(): object | null {
    return this.connected && this.store.isAdmin ? (this.store.hass?.connection ?? null) : null;
  }

  private follow(): void {
    const wanted = this.wanted;
    if (wanted === this.subscribedOn) return;
    this.letGo();
    if (wanted === null) return;
    // a subscription that is refused is not tried again until the connection or the person's rights change
    this.subscribedOn = wanted;
    const turn = ++this.turn;
    this.api
      .subscribeRepairs(issues => {
        if (turn === this.turn) this.provider.setValue(issues);
      })
      .then(
        off => {
          if (turn === this.turn) this.off = off;
          else off();
        },
        () => {
          if (turn === this.turn) this.provider.setValue(null);
        },
      );
  }

  private letGo(): void {
    const had = this.subscribedOn !== null;
    this.turn++;
    this.subscribedOn = null;
    this.off?.();
    this.off = undefined;
    if (had) this.provider.setValue(null);
  }
}
