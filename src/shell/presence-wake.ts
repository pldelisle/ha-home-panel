// Wake when someone is near (spec 41, D13): the shell listens to the presence sensors This screen chose, and those only, and says `presence` when
// one of them turns `on`. The idle timer's table decides what that does: it wakes a sleeping screen outside the night window and keeps an awake one
// from falling asleep.
// Pattern: Lit reactive controller (Lit docs, Reactive Controllers) composing a `StoreController` on exactly the chosen ids (ADR 0012); the rule of
// which sensor may wake a screen is the core's (`mayWake`, `core/sleep.ts`).
// Must not: draw, or ask its host to (a sensor's change is noted and the host is never updated for it), listen to an entity it was not given,
// let a camera's sensor wake the screen, or know the idle timer (it says `presence` to whoever the shell names).

import type {ReactiveControllerHost} from 'lit';
import type {PanelStore} from '../core/store.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';

export interface PresenceWakeOptions {
  /** The shell's store: a context provider never answers its own element, so it is passed. */
  store: PanelStore;
  /** This screen's Wake when someone is near, asked again at each update of the host; an id the house no longer has never changes, so it is ignored. */
  ids: () => readonly string[];
  /** Whether the sensor may wake a screen now (`mayWake`): never one on a camera's device. */
  mayWake: (id: string) => boolean;
  /** A chosen sensor turned `on`. */
  onPresence: () => void;
}

export class PresenceWake {
  // each chosen sensor's state as last heard, so a change of its attributes while it stays `on` says nothing
  private readonly last = new Map<string, string | undefined>();

  constructor(
    host: ReactiveControllerHost & HTMLElement,
    private readonly options: PresenceWakeOptions,
  ) {
    new StoreController(host, {
      store: options.store,
      ids: store => {
        const ids = options.ids();
        // a sensor newly chosen is heard from its state now: being on already is not someone arriving
        for (const id of ids) if (!this.last.has(id)) this.last.set(id, store.state(id)?.state);
        return ids;
      },
      // the shell draws nothing of a sensor: a change is noted, never drawn
      held: () => true,
      onChange: () => this.heard(),
    });
  }

  private heard(): void {
    const {store, ids, mayWake, onPresence} = this.options;
    let arrived = false;
    for (const id of ids()) {
      const now = store.state(id)?.state;
      const before = this.last.get(id);
      this.last.set(id, now);
      if (now === 'on' && before !== 'on' && mayWake(id)) arrived = true;
    }
    if (arrived) onPresence();
  }
}
