// TodoItemsController: holds the items of the to-do lists its host reads, each subscribed through the API client (`todo/item/subscribe`).
// Pattern: Lit reactive controller (Lit docs, Reactive Controllers) owning one subscription per list, as the weather's `ForecastController` owns its two:
// it subscribes when the host connects and the house is live, lets go of a list the host stops asking for, and updates the host on each message.
// A list's entity says only how many items are left; the items themselves are a subscription's, and this is the one place the device layer asks.
// Must not: word or order an item (the model does), send a command, or keep an item of a list it no longer follows.
import {ContextConsumer} from '@lit/context';
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import type {PanelApi, TodoItem} from '../core/api.ts';
import type {PanelStore} from '../core/store.ts';
import {apiContext, storeContext} from '../ui/contexts.ts';

interface Subscription {
  /** The unsubscribe function, once the subscription is made; null when it could not be. */
  end: Promise<(() => void) | null>;
}

export class TodoItemsController implements ReactiveController {
  private store: PanelStore | undefined;
  private api: PanelApi | undefined;
  private readonly lists = new Map<string, readonly TodoItem[]>();
  private readonly subscriptions = new Map<string, Subscription>();
  // lists whose subscription failed: not asked again until the host stops reading them, so a failure is not retried on every update
  private readonly failures = new Set<string>();

  /** `ids` says which lists the host reads now, asked again before each update. */
  constructor(
    private readonly host: ReactiveControllerHost & HTMLElement,
    private readonly ids: (store: PanelStore) => readonly string[],
  ) {
    host.addController(this);
    // a store and a client never change for a given tree: one answer each, at connection
    new ContextConsumer(host, {
      context: storeContext,
      subscribe: false,
      callback: store => {
        this.store = store;
        this.sync();
      },
    });
    new ContextConsumer(host, {
      context: apiContext,
      subscribe: false,
      callback: api => {
        this.api = api;
        this.sync();
      },
    });
  }

  /** The items of a list as its last message gave them, or undefined before the first. */
  items(id: string): readonly TodoItem[] | undefined {
    return this.lists.get(id);
  }

  /** Whether the list's subscription failed, so its items will not come. */
  failed(id: string): boolean {
    return this.failures.has(id);
  }

  hostConnected(): void {
    this.sync();
  }

  hostUpdate(): void {
    this.sync();
  }

  hostDisconnected(): void {
    for (const id of [...this.subscriptions.keys()]) this.stop(id);
  }

  // the lists to follow: those the host reads, while the house is live
  private sync(): void {
    const {store, api} = this;
    if (!store || !api || !this.host.isConnected) return;
    const wanted = new Set(store.hass?.connection ? this.ids(store) : []);
    for (const id of [...this.subscriptions.keys()]) if (!wanted.has(id)) this.stop(id);
    for (const id of [...this.failures]) if (!wanted.has(id)) this.failures.delete(id);
    for (const id of wanted) if (!this.subscriptions.has(id) && !this.failures.has(id)) this.start(api, id);
  }

  private start(api: PanelApi, id: string): void {
    // registered before the call: the first message may arrive before `subscribeTodoItems` returns
    const subscription: Subscription = {end: Promise.resolve(null)};
    this.subscriptions.set(id, subscription);
    subscription.end = api
      .subscribeTodoItems(id, items => {
        // a message of a subscription that was let go of, on its way
        if (this.subscriptions.get(id) !== subscription) return;
        this.lists.set(id, items);
        this.host.requestUpdate();
      })
      .catch((error: unknown) => {
        console.warn('home-panel to-do', id, error);
        // a subscription that never was must not stay as the list's: the sheet says it could not load
        if (this.subscriptions.get(id) === subscription) {
          this.subscriptions.delete(id);
          this.failures.add(id);
          this.host.requestUpdate();
        }
        return null;
      });
  }

  private stop(id: string): void {
    const subscription = this.subscriptions.get(id);
    this.subscriptions.delete(id);
    // the items of a list the host no longer follows are not shown the next time it does
    this.lists.delete(id);
    if (subscription) void subscription.end.then(unsubscribe => Promise.resolve(unsubscribe?.())).catch(() => {});
  }
}
