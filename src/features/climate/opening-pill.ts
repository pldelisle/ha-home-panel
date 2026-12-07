// <hp-climate-opening>: the opening pill of the Climate bar (spec 48): "Front door open 12 min while the heat runs", or "Last door closed 3 min ago"; drawn only while there is something to say.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `openingFact` and `openingLine`, with its own store controller (ADR 0012) and a 30 s `TickController`, because the bar is a pure function of the house and must not read
// the clock (ADR 0073); the shell slots it in the bar (`HeaderBarView.pills`), as Lights does its All off.
// Must not: send a command, open a sheet, be a live region, or hold a string the household reads (the catalog does).
import {LitElement, nothing, unsafeCSS} from 'lit';
import {openTimeMs} from '../../core/comfort.ts';
import {openingFact} from '../../providers/openings.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {TickController} from '../../ui/controllers/tick.ts';
import {cardParts, chipsView} from '../../ui/card-parts.ts';
import {common, glass} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {climateIds} from './ids.ts';
import {climateOf, openingIds, openingsOf} from './inputs.ts';
import {openingLine} from './opening-line.ts';
import own from './opening-pill.element.css?inline';

const TICK_MS = 30_000;

export class ClimateOpening extends LitElement {
  static override styles = [common, glass, cardParts, unsafeCSS(forShadow(own))];

  private readonly storeController = new StoreController(this, {
    ids: store => [...climateIds(store), ...openingIds(openingsOf(store))],
  });

  constructor() {
    super();
    // the minutes are counted again every 30 seconds while the page is in view
    new TickController(this, TICK_MS, () => !document.hidden);
    new AppearanceConsumer(this);
  }

  protected override render() {
    const {store} = this.storeController;
    const climate = climateOf(store);
    const now = Date.now();
    const fact = climate
      ? openingFact(openingsOf(store), now, openTimeMs(store.config.comfort.openMinutes, climate.outside, climate.unit))
      : null;
    const text = openingLine(fact, now, store.t);
    if (text === null || !fact) {
      this.removeAttribute('data-state');
      return nothing;
    }
    this.setAttribute('data-state', fact.kind);
    return chipsView([{icon: 'door', text}]);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-climate-opening': ClimateOpening;
  }
}

if (!customElements.get('hp-climate-opening')) customElements.define('hp-climate-opening', ClimateOpening);
