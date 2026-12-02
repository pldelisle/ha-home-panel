// <hp-automations-sheet>: the Automations flow's sheet (`automations.flow`): the selected automation's flow card, `framed` (the sheet says the name and closes), over the screen on a phone, where a row of the list opens it, and on a page with no flow card to draw the pick in.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the flow model and the page's hub (hub.ts): the descriptor binds the sheet host's answer to `flowOpen` (ADR 0021); the card exists only while the sheet is open, so a closed sheet holds no drawing, and no flow
// is drawn (or Mermaid fetched) before a row opens it. The pick goes when the sheet closes (its Close, its backdrop, Escape, or the shape changing); a sheet asked for with nothing picked is closed at once.
// Must not: read Home Assistant's records itself (the hub does), word anything (the model does), draw a flow (the flow card does), or open a sheet (a pick asks the host).
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {AutomationsFeed} from './feed.ts';
import './flow-card.ts'; // defines <hp-flow-card>
import {flowTokensOf} from './flow-mount.ts';
import {automationIds} from './ids.ts';
import {AUTOMATIONS_COLOR, AUTOMATIONS_ICON} from './identity.ts';
import {flowModel, type AutomationsInputs, type FlowCardView} from './model.ts';
import own from './automations-sheet.element.css?inline';
import {FLOW_SHEET} from './sheets.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {common, glass, inner} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class AutomationsSheet extends LitElement {
  static override properties = {flowOpen: {type: Boolean}};
  /** Bound by the registry's template to the sheet host's `isOpen('automations.flow')`: the flow's sheet is on screen. */
  declare flowOpen: boolean;

  static override styles = [common, glass, inner, unsafeCSS(forShadow(own))];

  // the sheet listens to the automations only while it is open
  private readonly storeController = new StoreController(this, {ids: store => automationIds(store)});
  private readonly feed = new AutomationsFeed(this, () => this.storeController.store);
  private readonly appearance = new AppearanceConsumer(this);
  private card: FlowCardView | undefined;

  constructor() {
    super();
    this.flowOpen = false;
    this.storeController.pause();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    const {hub} = this.feed;
    if (changed.has('flowOpen')) {
      if (this.flowOpen) this.storeController.resume();
      else this.storeController.pause();
      // the sheet closed (its Close, its backdrop, Escape, or the shape changed): nothing is picked any more
      if (changed.get('flowOpen') === true && hub.selection) hub.clear();
    }
    this.card = undefined;
    const {store} = this.storeController;
    const {hass} = store;
    if (!this.flowOpen || !hass || !hub.selection) return;
    const inputs: AutomationsInputs = {
      automations: hub.automations(),
      states: hass.states,
      now: Date.now(),
      width: 0,
      compact: this.appearance.value?.compact === true,
      tokens: flowTokensOf(this),
    };
    this.card = flowModel(inputs, hub.data, hub.selection, {t: store.t, fmt: store.fmt, names: store.names}).cards.find(
      c => c.kind === 'selected',
    );
  }

  protected override render() {
    if (!this.storeController.store.hass) return nothing;
    const {t} = this.storeController.store;
    const {card} = this;
    return html`<hp-sheet
      .open=${this.flowOpen}
      .icon=${AUTOMATIONS_ICON}
      .color=${AUTOMATIONS_COLOR}
      .heading=${card?.name ?? t('auto.title')}
      .closeLabel=${t('automations.card.close')}
      @sheet-close=${this.dismiss}
    >
      ${card ? html`<hp-flow-card .view=${card} .framed=${true}></hp-flow-card>` : nothing}
    </hp-sheet>`;
  }

  // the host says the flow's sheet is open but nothing is picked (a request from elsewhere): it is closed, and nothing is drawn
  protected override updated(): void {
    if (this.flowOpen && !this.feed.hub.selection) this.dispatchEvent(new SheetDismissEvent(FLOW_SHEET));
  }

  // the sheet's Close, its backdrop and its swipe: the host closes it, the sheet only says so (the pick goes when `flowOpen` does)
  private readonly dismiss = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(FLOW_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-automations-sheet': AutomationsSheet;
  }
}

if (!customElements.get('hp-automations-sheet')) customElements.define('hp-automations-sheet', AutomationsSheet);
