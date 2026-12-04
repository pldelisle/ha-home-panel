// <hp-ask-about>: the kit's Ask about button (spec 36, "How a feature asks"; ADR 0057): a round glass button, named "Ask about {name}", that a surface places in the head of the sheet
// showing a sensor's chart or history, and that asks the shell to open the Ask sheet on that sensor with an `AskAboutEvent`.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over a pure rule, `canAskAbout`, fed by a context the shell provides (`askContext`, the W3C Community Group's Context
// Protocol), the rule in ask-about-view.ts; events up, properties down (Lit docs, Events). A house without `ask`, or an excluded entity, draws nothing and the host is hidden, so a slot it sits in keeps no gap.
// Must not: import the Ask feature, know a catalog handle, read an entity or the config, or open a sheet itself (the shell does, through its sheet host).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {StoreController} from './controllers/store-controller.ts';
import {askAboutDetail, canAskAbout} from './ask-about-view.ts';
import {askContext} from './contexts.ts';
import {AskAboutEvent, type AskAboutKind, type AskAboutRange} from './events.ts';
import {ico} from './icons.ts';
import {common} from './styles/index.ts';
import askAboutOwn from './ask-about.element.css?inline';
import {forShadow} from './styles/host.ts';

export class AskAbout extends LitElement {
  static override properties = {
    entity: {},
    name: {},
    kind: {},
    range: {},
  };
  /** The entity the surface shows; null or empty draws nothing. */
  declare entity: string | null;
  /** The name the surface shows for it, already in the panel's language. */
  declare name: string;
  declare kind: AskAboutKind | null;
  declare range: AskAboutRange | null;

  static override styles = [common, unsafeCSS(forShadow(askAboutOwn))];

  // `glass` and `design` as host attributes, which the button's rules test
  protected readonly appearance = new AppearanceConsumer(this);
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly availability = new ContextConsumer(this, {context: askContext, subscribe: true});

  constructor() {
    super();
    this.entity = null;
    this.name = '';
    this.kind = null;
    this.range = null;
  }

  /** Whether the button is drawn: the rule, over the context's last value. */
  private get allowed(): boolean {
    return canAskAbout(this.availability.value, this.entity);
  }

  // the host hides itself when there is nothing to ask, so a sheet's head lays out as it did without it
  protected override willUpdate(): void {
    this.hidden = !this.allowed;
  }

  protected override render() {
    if (!this.allowed) return nothing;
    const {t} = this.storeController.store;
    return html`<button
      class="ask"
      type="button"
      aria-label=${t('ask.about.button', {name: this.name})}
      @click=${this.ask}
    >
      ${ico('ask', 22)}
    </button>`;
  }

  private readonly ask = (): void => {
    if (!this.entity) return;
    this.dispatchEvent(new AskAboutEvent(askAboutDetail(this.entity, this.name, this.kind, this.range)));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-ask-about': AskAbout;
  }
}

if (!customElements.get('hp-ask-about')) customElements.define('hp-ask-about', AskAbout);
