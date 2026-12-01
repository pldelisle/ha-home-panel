// <hp-row-card>: a full-row glass strip with a title at the left and a row of pills (scenes, quick actions) that scrolls sideways when it overflows.
// Pattern: humble object (Meszaros, xUnit Test Patterns): it draws the pills its owner passes and tells it which was pressed, by index, as `pill-tap` (Lit docs, Events: properties down, events up);
// the scroller carries `data-no-swipe` so a sideways drag in it is the row's, not the phone's swipe between sections (ui/controllers/section-swipe.ts).
// Must not: run what a pill does (the owner does), hold which pill is active (`active` comes with the pill), word a string, or know the scenes or actions it holds.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {ifDefined} from 'lit/directives/if-defined.js';
import {repeat} from 'lit/directives/repeat.js';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {ico, type IconName} from './icons.ts';
import {common, glass} from './styles/index.ts';
import {forShadow} from './styles/host.ts';
import rowCardOwn from './row-card.element.css?inline';

/** A pill: its word, an optional icon, and whether it is the one in effect. A pill with `active` set is a toggle (`aria-pressed`); one without is a plain button. */
export interface RowPill {
  label: string;
  icon?: IconName;
  active?: boolean;
}

/** What the card says when a pill is pressed: its place in `pills`. */
export interface PillTapDetail {
  index: number;
}

export class HpRowCard extends LitElement {
  static override properties = {
    heading: {},
    pills: {attribute: false},
  };
  /** The title at the left ("Scenes"), already in the panel's language. It names the card's region. */
  declare heading: string;
  declare pills: readonly RowPill[];

  // The host is a block as tall as its content, and an inline-size container: under 480 px the title sits over the pills.
  static override styles = [common, glass, unsafeCSS(forShadow(rowCardOwn))];

  constructor() {
    super();
    // data-theme, design, compact and glass come from the shell as host attributes the rules test
    new AppearanceConsumer(this);
    this.heading = '';
    this.pills = [];
  }

  private press(index: number, e: Event): void {
    e.stopPropagation();
    this.dispatchEvent(new CustomEvent<PillTapDetail>('pill-tap', {bubbles: true, composed: true, detail: {index}}));
  }

  protected override render() {
    return html`<section class="rw-card hp-glass" aria-label=${this.heading || nothing}>
      ${this.heading ? html`<h2 class="title">${this.heading}</h2>` : nothing}
      <div class="pills" data-no-swipe>
        ${repeat(
          this.pills,
          (p, i) => `${i}:${p.label}`,
          (p, i) =>
            html`<button
              type="button"
              class="pill ${p.active ? 'on' : ''}"
              aria-pressed=${ifDefined(p.active === undefined ? undefined : p.active ? ('true' as const) : ('false' as const))}
              @click=${(e: Event) => this.press(i, e)}
            >
              ${p.icon ? ico(p.icon, 18) : nothing}<span>${p.label}</span>
            </button>`,
        )}
      </div>
    </section>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-row-card': HpRowCard;
  }
  interface HTMLElementEventMap {
    'pill-tap': CustomEvent<PillTapDetail>;
  }
}

if (!customElements.get('hp-row-card')) customElements.define('hp-row-card', HpRowCard);
