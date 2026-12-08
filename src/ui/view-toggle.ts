// <hp-view-toggle>: the round button at the end of a dashboard's bar that shows the page's things as one list, or as tiles again (a person's view of the page, core/page-view.ts).
// Pattern: humble object (Meszaros, xUnit Test Patterns), a toggle button (WAI-ARIA Authoring Practices, Button: `aria-pressed`): `list` and `label` down, `view-change` up with the view now asked for (Lit docs, Events: properties down, events up).
// It is one 44 px round button on the glass recipe (ADR 0042), as the bar's Settings button is, its icon the list's rows; pressed, it wears a wash. A change asks for a `selection` haptic.
// Must not: keep the view itself (its owner holds `list`), save anything, word a string (the label comes worded), or know the page it is on.
import {LitElement, html, unsafeCSS} from 'lit';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {haptic} from './haptics.ts';
import {ico} from './icons.ts';
import {common, glass} from './styles/index.ts';
import {forShadow} from './styles/host.ts';
import viewToggleOwn from './view-toggle.element.css?inline';

/** What the toggle says when it is pressed: the view now asked for. */
export interface ViewChangeDetail {
  view: 'tiles' | 'list';
}

export class HpViewToggle extends LitElement {
  static override properties = {
    list: {type: Boolean},
    label: {},
  };
  /** The page shows its list: the button is pressed. */
  declare list: boolean;
  /** The button's name and tooltip, worded ("Show as a list"). */
  declare label: string;

  static override styles = [common, glass, unsafeCSS(forShadow(viewToggleOwn))];

  constructor() {
    super();
    // design and glass come from the shell as host attributes the rules test
    new AppearanceConsumer(this);
    this.list = false;
    this.label = '';
  }

  protected override render() {
    return html`<button
      type="button"
      class="toggle hp-glass"
      aria-pressed=${this.list ? 'true' : 'false'}
      aria-label=${this.label}
      title=${this.label}
      @click=${this.press}
    >
      ${ico('rows', 20)}
    </button>`;
  }

  private readonly press = (e: Event): void => {
    e.stopPropagation();
    haptic('selection');
    this.dispatchEvent(
      new CustomEvent<ViewChangeDetail>('view-change', {detail: {view: this.list ? 'tiles' : 'list'}}),
    );
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-view-toggle': HpViewToggle;
  }
  interface HTMLElementEventMap {
    'view-change': CustomEvent<ViewChangeDetail>;
  }
}

if (!customElements.get('hp-view-toggle')) customElements.define('hp-view-toggle', HpViewToggle);
