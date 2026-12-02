// <hp-automations-card>: one card of the Automations page (spec 44, Dashboards 12), an item of the page grid: `today` is the Today card (the timeline), `flow` the Last completed card (the flow cards: the selected run, the one running now, the last decision and the
// last completed), `list` the Every automation card (the list). Each is the page's existing element inside a card item, in a full row, which an admin arranges like any other item.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over a view model: the part of `automationsModel` it shows runs in `willUpdate`; the records, the pick and the loading are the page's hub's (hub.ts), which the cards share, so a pick in the list draws its flow in the flow card.
// A store controller on `automationIds` (ADR 0012) and the hub's records pause while the card is off screen; a tick every twenty seconds asks for the runs again and moves the now line. A phone, or a page with no flow card, draws a pick in the flow's sheet (`<hp-automations-sheet>`).
// The flow card says it has nothing to show (`hp-empty`) while the runs are read or refused, and its item is hidden then, as the legacy panel hid a card with nothing in it; the Today card says the loading line and the refusal.
// Must not: read Home Assistant's records itself (the hub does), word anything (the model does), draw a flow (the flow card does), or open a sheet (a pick asks the host).
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import './automation-list.ts'; // defines <hp-automation-list>
import {AutomationsFeed} from './feed.ts';
import type {SelectRunEvent} from './events.ts';
import type {FlowCard} from './flow-card.ts';
import {flowTokensOf} from './flow-mount.ts';
import './flow-card.ts'; // defines <hp-flow-card>
import {automationIds} from './ids.ts';
import {
  NO_TOKENS,
  flowModel,
  readState,
  rowsModel,
  todayModel,
  type AutomationRowView,
  type AutomationsInputs,
  type FlowCardView,
  type TodayView,
} from './model.ts';
import './run-timeline.ts'; // defines <hp-run-timeline>
import shared from './styles.css?inline';
import own from './automations-card.element.css?inline';
import {FLOW_SHEET} from './sheets.ts';
import type {Selection} from './traces.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {ResizeController} from '../../ui/controllers/resize.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {TickController} from '../../ui/controllers/tick.ts';
import {EmptyEvent, SheetRequestEvent} from '../../ui/events.ts';
import {lens} from '../../ui/lens.ts';
import {common, glass, inner} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

/** Which part of the page a card is. */
export type CardKind = 'today' | 'flow' | 'list';

export class AutomationsCard extends LitElement {
  static override properties = {
    kind: {reflect: true},
    active: {type: Boolean, reflect: true},
    flowOpen: {type: Boolean},
  };
  /** Which part of the page this is: the Today card, the flow cards or the list. */
  declare kind: CardKind;
  /** Set by the page: it is on screen. A hidden card listens to nothing and reads no run. */
  declare active: boolean;
  /** Bound by the registry's template to the sheet host's `isOpen('automations.flow')`: the flow's sheet is on screen. */
  declare flowOpen: boolean;

  static override styles = [common, glass, inner, unsafeCSS(forShadow(shared)), unsafeCSS(forShadow(own))];

  private readonly storeController = new StoreController(this, {
    ids: store => automationIds(store),
    onChange: () => this.feed.hub.statesChanged(),
  });
  private readonly feed = new AutomationsFeed(this, () => this.storeController.store);
  private readonly appearance = new AppearanceConsumer(this);
  // the timeline is laid out for the width of the card
  private readonly size = new ResizeController(this);
  private today: TodayView | undefined;
  private cards: readonly FlowCardView[] = [];
  private noRuns: string | null = null;
  private rows: readonly AutomationRowView[] = [];
  private loading = false;
  private refused: string | null = null;
  // whether the card has been worked out once: a page that is off screen keeps what it drew, as a pane does, and one that was never shown draws nothing
  private ready = false;
  // the pick the flow card last scrolled to
  private scrolledTo: Selection | null = null;
  private wasEmpty: boolean | undefined;

  constructor() {
    super();
    this.kind = 'today';
    this.active = false;
    this.flowOpen = false;
    // the runs are asked for again at most every twenty seconds while the card is shown, and the now line moves with them
    new TickController(this, 20_000, () => this.active);
  }

  // a card moved in the grid leaves the page and comes back (the hub forgot it on leaving): it says again that it is on screen, and whether it draws the flow
  override connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) this.feed.hub.show(this, this.active, this.kind === 'flow');
  }

  private get phone(): boolean {
    return this.appearance.value?.compact === true;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    const {hub} = this.feed;
    if (changed.has('active') || changed.has('kind')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
      hub.show(this, this.active, this.kind === 'flow');
    }
    if (!this.active) return;
    const {store} = this.storeController;
    const {hass} = store;
    if (!hass) return;
    const automations = hub.read();
    const {data, selection} = hub;
    const deps = {t: store.t, fmt: store.fmt, names: store.names};
    const state = readState(data, store.t);
    this.loading = state.loading;
    this.refused = state.refused;
    // the card shows its own part of the page, and the others' are not worked out for it
    const inputs: AutomationsInputs = {
      automations,
      states: hass.states,
      now: Date.now(),
      width: this.size.width,
      compact: this.phone,
      tokens: this.kind === 'flow' ? flowTokensOf(this) : NO_TOKENS,
    };
    this.ready = true;
    if (this.kind === 'today') this.today = todayModel(inputs, data, deps);
    else if (this.kind === 'flow') ({cards: this.cards, empty: this.noRuns} = flowModel(inputs, data, selection, deps));
    else this.rows = rowsModel(inputs, selection, deps);
  }

  protected override render() {
    if (!this.ready) return nothing;
    const {t} = this.storeController.store;
    if (this.kind === 'list')
      return html`<hp-automation-list
        .rows=${this.rows}
        .heading=${t('automations.chips.title')}
        .caption=${t(this.phone ? 'automations.chips.captionPhone' : 'automations.chips.caption')}
        @select-run=${this.onSelect}
      ></hp-automation-list>`;
    if (this.kind === 'flow') {
      // nothing to draw while the runs are read or refused: the Today card says so, and this one is hidden
      if (this.loading || this.refused) return nothing;
      return html`<div class="column" @select-run=${this.onSelect} @close-selection=${this.onClose}>
          ${repeat(
            this.cards,
            card => card.key,
            card => html`<hp-flow-card .view=${card}></hp-flow-card>`,
          )}
          ${this.noRuns ? html`<section class="aubox hp-glass"><p class="hint">${this.noRuns}</p></section>` : nothing}
        </div>
        ${lens}`;
    }
    if (this.loading) return html`<p class="loading">${t('automations.loading')}</p>`;
    if (this.refused)
      return html`<section class="aubox hp-glass">
        <div class="top"><span class="aulbl">${t('auto.title')}</span></div>
        <p class="hint">${this.refused}</p>
      </section>`;
    return html`<hp-run-timeline .view=${this.today} @select-run=${this.onSelect}></hp-run-timeline>`;
  }

  protected override updated(): void {
    // the flow card says whether it has something to show, so that its item is hidden when it has not
    if (this.kind === 'flow') {
      const empty = !this.ready || this.loading || this.refused !== null;
      if (empty !== this.wasEmpty) {
        this.wasEmpty = empty;
        this.dispatchEvent(new EmptyEvent(empty));
      }
      this.scrollToPick();
    }
  }

  // a pick draws its card first; on a screen with the flow beside the page it is scrolled to
  private scrollToPick(): void {
    const {selection} = this.feed.hub;
    if (selection === this.scrolledTo) return;
    this.scrolledTo = selection;
    if (!selection) return;
    void this.updateComplete.then(() => {
      const card = [...this.renderRoot.querySelectorAll<FlowCard>('hp-flow-card')].find(
        c => c.view?.kind === 'selected',
      );
      card?.renderRoot.querySelector('.ausel')?.scrollIntoView({behavior: 'smooth', block: 'start'});
    });
  }

  // a dot, a chip or a row of the list: the page's hub draws its flow in the flow card, or, on a phone or a page with no flow card, in the flow's sheet
  private readonly onSelect = (e: SelectRunEvent): void => {
    e.stopPropagation();
    const {hub} = this.feed;
    hub.select(e.selection);
    if (this.phone || !hub.flowShown) {
      if (!this.flowOpen) this.dispatchEvent(new SheetRequestEvent(FLOW_SHEET)); // a run of the open sheet's picker only redraws it
    }
  };

  private readonly onClose = (e: Event): void => {
    e.stopPropagation();
    this.feed.hub.clear();
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-automations-card': AutomationsCard;
  }
}

if (!customElements.get('hp-automations-card')) customElements.define('hp-automations-card', AutomationsCard);
