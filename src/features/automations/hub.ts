// AutomationsHub: what the cards of the Automations page share (spec 44, Dashboards 12): the stored runs and the configs read once (`TracesLoader`), the automation or run the person picked, and which cards are on screen. The page is three cards on the page grid
// (Today, Last completed, Every automation), each its own element in the grid, and a pick in one draws the flow in another; this is the one place they meet.
// Pattern: a mediator (Gamma et al., Design Patterns) with a registry of its subscribers, one for each panel store (`hubFor`: a store never changes for a given tree, ADR 0018), so the page's cards read the house once, and the records are asked for while some card is on
// screen and not at all while none is (ADR 0012). It tells a card to draw again when the records arrived or the pick changed, and the page's bar when the records it counts arrived (`BarChangeEvent`).
// Must not: draw, word anything, read an entity but through the provider, hold a card's own view, or open a sheet (a card asks the host).
import type {ReactiveControllerHost} from 'lit';
import type {PanelApi} from '../../core/api.ts';
import type {PanelStore} from '../../core/store.ts';
import {automationsOf, type Automation} from '../../providers/automations.ts';
import {BarChangeEvent} from '../../ui/events.ts';
import {TracesLoader} from './loader.ts';
import {fingerprint, midnightOf, type Selection, type TracesData} from './traces.ts';

/** A card, or the flow's sheet: an element the hub tells to draw again. */
export type Subscriber = ReactiveControllerHost & HTMLElement;

export class AutomationsHub {
  private readonly loader: TracesLoader;
  private picked: Selection | null = null;
  private readonly subscribers = new Set<Subscriber>();
  // the cards on screen, and which of them draw the flow: a pick on a page with none draws it in the sheet
  private readonly shown = new Map<Subscriber, boolean>();
  private seen = '';

  constructor(private readonly store: PanelStore) {
    this.loader = new TracesLoader(
      {
        automations: () => this.automations(),
        selection: () => this.picked,
        midnight: () => midnightOf(Date.now(), this.store.fmt),
      },
      () => this.arrived(),
    );
  }

  /** What the loader holds of the records. */
  get data(): TracesData {
    return this.loader.data;
  }

  /** What the person picked, or null. */
  get selection(): Selection | null {
    return this.picked;
  }

  /** Whether a card that draws the flow is on screen. */
  get flowShown(): boolean {
    return [...this.shown.values()].some(Boolean);
  }

  /** The house's automations, as the provider reads them. */
  automations(): Automation[] {
    const {hass, names} = this.store;
    return hass ? automationsOf(hass.states, names) : [];
  }

  setApi(api: PanelApi): void {
    this.loader.setApi(api);
  }

  join(subscriber: Subscriber): void {
    this.subscribers.add(subscriber);
  }

  leave(subscriber: Subscriber): void {
    this.shown.delete(subscriber);
    this.subscribers.delete(subscriber);
    if (!this.shown.size) this.loader.pause();
    if (!this.subscribers.size) this.loader.dispose();
  }

  /** A card is on screen (`on`), and whether it draws the flow; or it is not, and the records are not asked for while no card is. */
  show(subscriber: Subscriber, on: boolean, flow = false): void {
    if (on) {
      this.shown.set(subscriber, flow);
      this.loader.resume();
    } else {
      this.shown.delete(subscriber);
      if (!this.shown.size) this.loader.pause();
    }
  }

  /** The automations now, and the records asked for when none were: what a card reads before it draws. */
  read(): Automation[] {
    const automations = this.automations();
    if (!this.seen) this.seen = fingerprint(automations);
    void this.loader.load(this.loader.data.list === null && this.loader.data.error === null);
    return automations;
  }

  /** A change of the automations (one ran, started, ended or was switched) asks for the runs again once it has settled. */
  statesChanged(): void {
    const {hass} = this.store;
    if (!hass) return;
    const now = fingerprint(this.automations());
    if (now === this.seen) return;
    const first = !this.seen;
    this.seen = now;
    if (!first) this.loader.changed();
  }

  /** A dot, a chip or a row picked this: its flow is read at once, and every card draws it. */
  select(selection: Selection): void {
    this.picked = selection;
    void this.loader.load(true);
    this.redraw();
  }

  /** The selected card was closed, or the sheet that held it was: nothing is picked. */
  clear(): void {
    this.picked = null;
    void this.loader.load(true);
    this.redraw();
  }

  /** The records are asked for again, whatever was read less than twenty seconds ago. */
  reload(): Promise<void> {
    return this.loader.load(true);
  }

  private redraw(): void {
    for (const subscriber of this.subscribers) subscriber.requestUpdate();
  }

  // the records arrived: the cards draw them, and the bar that counts them is asked again
  private arrived(): void {
    this.redraw();
    const [first] = this.shown.size ? this.shown.keys() : this.subscribers;
    first?.dispatchEvent(new BarChangeEvent());
  }
}

const hubs = new WeakMap<PanelStore, AutomationsHub>();

/** The page's hub for this panel's store: the same one for every card. */
export function hubFor(store: PanelStore): AutomationsHub {
  let hub = hubs.get(store);
  if (!hub) hubs.set(store, (hub = new AutomationsHub(store)));
  return hub;
}
