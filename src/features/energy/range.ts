// EnergyRangeHub and SharedRange: the one range the Energy page's chart card and its sheets share (Now, Today, Week, Month, Year), kept for the panel's life as the legacy pane kept its own.
// Pattern: a mediator (Gamma et al., Design Patterns) with a registry of its subscribers, one for each panel store (`rangeHubFor`: a store never changes for a given tree, ADR 0018, so two panels share nothing), as the Automations page's hub is; `SharedRange` is the Lit
// reactive controller an element adds to read it and to choose another, so a chip tapped on the chart card is the tab the sheet opens on, and a tab chosen in the sheet is the chip the card shows (ADR 0047: the page's range is one choice).
// The bar has no range of its own on this page (the dashboard pane's context is the kit's four ranges, and Energy's are not): the choice lives here.
// Must not: draw, word anything, read an entity or the history, or hold more than the one range.
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import type {PanelStore} from '../../core/store.ts';
import type {EnergyRange} from './charts.ts';

/** What a new page's range is: today's hours, which the card is named for. */
export const DEFAULT_RANGE: EnergyRange = 'today';

export class EnergyRangeHub {
  value: EnergyRange = DEFAULT_RANGE;
  private readonly subscribers = new Set<() => void>();

  /** Chooses a range and tells every card and sheet that follows it. */
  set(range: EnergyRange): void {
    if (range === this.value) return;
    this.value = range;
    for (const redraw of this.subscribers) redraw();
  }

  /** Calls `redraw` whenever the range changes; returns the way to stop. */
  subscribe(redraw: () => void): () => void {
    this.subscribers.add(redraw);
    return () => this.subscribers.delete(redraw);
  }
}

const hubs = new WeakMap<PanelStore, EnergyRangeHub>();

/** The page's range for this panel's store: the same one for every card and sheet. */
export function rangeHubFor(store: PanelStore): EnergyRangeHub {
  let hub = hubs.get(store);
  if (!hub) hubs.set(store, (hub = new EnergyRangeHub()));
  return hub;
}

/** An element's reading of the shared range: it draws again when another is chosen, wherever. */
export class SharedRange implements ReactiveController {
  private unsubscribe: (() => void) | undefined;

  constructor(
    private readonly host: ReactiveControllerHost,
    private readonly store: () => PanelStore,
  ) {
    host.addController(this);
  }

  hostConnected(): void {
    this.unsubscribe = rangeHubFor(this.store()).subscribe(() => this.host.requestUpdate());
  }

  hostDisconnected(): void {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }

  get value(): EnergyRange {
    return rangeHubFor(this.store()).value;
  }

  set(range: EnergyRange): void {
    rangeHubFor(this.store()).set(range);
  }
}
