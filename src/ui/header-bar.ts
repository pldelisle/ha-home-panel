// <hp-header-bar>: the full-row glass bar a dashboard opens with (spec 44, ADR 0047): the page's badge, its name as the page's `h1`, an optional sub-line, a row of chips and, in the `end` slot, what the shell passes.
// Pattern: humble object (Meszaros, xUnit Test Patterns) with a slot (Lit docs, Shadow DOM: Slots) over the glass recipe (ADR 0042): `icon`, `color`, `heading`, `sub` and `chips` down, whatever sits at the end (range tabs, a pill, the clock, Settings) slotted by the page.
// Phone: under 560 px of width the chips wrap under the name (a container query; docs/design.md "Dashboards").
// Its name is the page's one `h1` (ADR 0047): a pane that draws a bar is a page with no other, so the shell's own hidden `h1` (header.ts) is to give way on such a pane.
// Must not: word a string (the page passes it worded), know the page it heads or the house, decide where it sits (the page draws it above the grid), or be an item of the grid: it takes no part in edit mode.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {styleMap} from 'lit/directives/style-map.js';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {cardParts, chipsView, type Chip} from './card-parts.ts';
import {ico, type IconName} from './icons.ts';
import {common, glass} from './styles/index.ts';
import {forShadow} from './styles/host.ts';
import headerBarOwn from './header-bar.element.css?inline';

export class HpHeaderBar extends LitElement {
  static override properties = {
    icon: {},
    color: {},
    heading: {},
    sub: {},
    chips: {attribute: false},
  };
  /** The badge's icon. */
  declare icon: IconName;
  /** A colour token for the badge (`--acc`), such as `var(--m-blue)`. */
  declare color: string;
  /** The page's name, drawn as its `h1`, already in the panel's language. */
  declare heading: string;
  /** An optional short line under the name. */
  declare sub: string | undefined;
  /** The chips at the right: small glass capsules, each an icon and a figure. */
  declare chips: readonly Chip[];

  // whether anything is slotted at the end, so an empty end takes no gap
  private ended = false;

  // The host is a block and an inline-size container: the bar is as tall as its content, so its parts give way by the width it is given.
  static override styles = [common, glass, cardParts, unsafeCSS(forShadow(headerBarOwn))];

  constructor() {
    super();
    // data-theme, design, compact and glass come from the shell as host attributes the rules test
    new AppearanceConsumer(this);
    this.icon = 'house';
    this.color = 'var(--fg3)';
    this.heading = '';
    this.chips = [];
  }

  private readonly onEnd = (e: Event): void => {
    const ended = (e.target as HTMLSlotElement).assignedElements().length > 0;
    if (ended !== this.ended) {
      this.ended = ended;
      this.requestUpdate();
    }
  };

  protected override render() {
    return html`<div class="bar hp-glass">
      <span class="badge" aria-hidden="true" style=${styleMap({'--acc': this.color})}>${ico(this.icon, 26)}</span>
      <div class="who">
        <h1>${this.heading}</h1>
        ${this.sub ? html`<p class="sub">${this.sub}</p>` : nothing}
      </div>
      ${chipsView(this.chips)}
      <div class="end" ?hidden=${!this.ended}><slot name="end" @slotchange=${this.onEnd}></slot></div>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-header-bar': HpHeaderBar;
  }
}

if (!customElements.get('hp-header-bar')) customElements.define('hp-header-bar', HpHeaderBar);
