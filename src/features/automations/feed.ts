// AutomationsFeed: a card's, or the flow sheet's, hold on the page's hub (hub.ts): it joins the hub while the element is connected and gives the hub the connection's client the records are read through.
// Pattern: Lit reactive controller (Lit docs, Reactive Controllers) over `hubFor` (one hub for each panel store) and a context consumer for the client (ADR 0018); the element owns when it is on screen (`hub.show`).
// Must not: draw, read an entity, or keep a hub past its host's disconnection.
import {ContextConsumer} from '@lit/context';
import type {ReactiveController} from 'lit';
import type {PanelApi} from '../../core/api.ts';
import type {PanelStore} from '../../core/store.ts';
import {apiContext} from '../../ui/contexts.ts';
import {hubFor, type AutomationsHub, type Subscriber} from './hub.ts';

export class AutomationsFeed implements ReactiveController {
  private api: PanelApi | undefined;

  constructor(
    private readonly host: Subscriber,
    /** The host's store, which its store controller resolves when it connects. */
    private readonly store: () => PanelStore,
  ) {
    host.addController(this);
    new ContextConsumer(host, {
      context: apiContext,
      subscribe: false,
      callback: api => {
        this.api = api;
        this.hub.setApi(api);
      },
    });
  }

  /** The page's hub. */
  get hub(): AutomationsHub {
    return hubFor(this.store());
  }

  hostConnected(): void {
    this.hub.join(this.host);
    if (this.api) this.hub.setApi(this.api);
  }

  hostDisconnected(): void {
    this.hub.leave(this.host);
  }
}
