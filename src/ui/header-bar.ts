// <hp-header-bar>: the full-row glass bar a dashboard opens with (spec 44, ADR 0047): the page's badge, its name as the page's `h1`, an optional sub-line, a row of chips and, in the `end` slot, what the shell passes.
// The `chips` slot sits with the chips, after them, for what the page passes that is no figure (the shell's weather chip and live pill); the `range` slot is the page's range choice (`<hp-range-tabs>`), after the chips; the `end` slot is the bar's last column.
// The `popups` slot is outside the glass, drawn after it: what hangs from the bar (the shell's popups) is the host's, a layout container, so it sits under the bar and blurs the page behind it; slotted in the bar's own glass it would blur nothing, a backdrop filter being a root.
// Pattern: humble object (Meszaros, xUnit Test Patterns) with a slot (Lit docs, Shadow DOM: Slots) over the glass recipe (ADR 0042): `icon`, `color`, `heading`, `sub` and `chips` down, whatever sits at the end (range tabs, a pill, the clock, Settings) slotted by the page.
// Slim: one row of 60 to 64 px on a tablet, the chips one row that scrolls sideways and never wraps; under 720 px of width two rows, the name with the end, then the chips with the range (a container query; docs/design.md "Dashboards").
// A chips' row that scrolls is a tab stop of its own (WCAG 2.1.1): its figures take no focus, and a slotted button after them scrolls them out of view when it is focused, so the arrow keys must be able to bring them back.
// A tab stop has a name: the row is a `group` named by `chipsLabel` (the page passes it worded) while it scrolls, and its edge fades only then, so a cut chip reads as more to come and a row that fits is drawn plain (#1025).
// Before the row scrolls, the range's tabs give it their room (`tight`, a narrower inline padding): a row a few pixels too wide fits again; one that does not fit then scrolls.
// Its name is the page's one `h1` (ADR 0047): a pane that draws a bar is a page with no other, so the shell's own hidden `h1` (header.ts) is to give way on such a pane. The `h1` takes focus when the shell asks (`focusHeading`, WCAG 2.4.3).
// A room's bar may have a `photo` (spec 44, Dashboards 13): the picture fills the bar as decoration (`alt=""`), a flat scrim is held over all of it, and the texts are the room's ink (white) on that scrim, never on the picture: the
// bar blurs nothing, the picture is its surface. A picture that cannot be loaded is told upward (`photo-error`), and the owner of the bar then takes `photo` away, so the bar is the glass one again.
// A period stepper (`period`, the Review's ‹ October 2026 ›) sits in the range's column before the range choice: two named buttons round the period's words, a button disabled where the page gives no step; a step is told upward as `bar-change`, so the page asks for its properties again.
// The chips are read-only facts, so they are plain text with a small icon (no fill, no edge: a filled capsule is a button, #1018); what opens something (the live pill, a page's "All off") is slotted as a button of its own.
// Must not: draw a fact as a capsule, word a string (the page passes it worded), know the page it heads or the house, decide where it sits (the page draws it above the grid), or be an item of the grid: it takes no part in edit mode.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {classMap} from 'lit/directives/class-map.js';
import {ifDefined} from 'lit/directives/if-defined.js';
import {styleMap} from 'lit/directives/style-map.js';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {FrameResizeObserver} from './controllers/frame-resize.ts';
import {cardParts, chipsView, type Chip} from './card-parts.ts';
import {BarChangeEvent} from './events.ts';
import type {PeriodStepper} from './feature.ts';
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
    photo: {},
    period: {attribute: false},
    chipsLabel: {},
  };
  /** The badge's icon. */
  declare icon: IconName;
  /** A colour token for the badge (`--acc`), such as `var(--m-blue)`. */
  declare color: string;
  /** The page's name, drawn as its `h1`, already in the panel's language. */
  declare heading: string;
  /** An optional short line under the name. */
  declare sub: string | undefined;
  /** The chips at the right: read-only facts as plain text, each an icon and a figure. */
  declare chips: readonly Chip[];
  /** A picture for the bar to take, behind a scrim (a room's): its URL. Absent means the glass bar. */
  declare photo: string | undefined;
  /** The period stepper, or undefined for a page that has none. */
  declare period: PeriodStepper | undefined;
  /** The name of the chips' row while it scrolls (a tab stop of its own, so a screen reader says what it is), already in the panel's language: "Status chips". */
  declare chipsLabel: string;

  // whether anything is slotted at the end, so an empty end takes no gap
  private ended = false;
  // and whether anything is slotted with the chips, which the shell passes (its weather chip, the live pill)
  private chipped = false;
  // and whether the page slotted a range choice
  private ranged = false;
  // and whether the chips' row is wider than its box, so it scrolls and takes focus to be scrolled with the keys
  private scrolls = false;
  // and whether the range's tabs are drawn tight to give the chips their room, and how wide the range was before it was (what tight gave the chips)
  private tight = false;
  private wideRange = 0;
  // watches the chips' box and what is in it, since a chip's figure or a slotted chip can widen the row without a render of the bar; it tells in the next frame, as what `measure` decides redraws the range's tabs (#988)
  private readonly sizes = new FrameResizeObserver(() => this.measure());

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
    this.photo = undefined;
    this.chipsLabel = '';
  }

  /** Moves focus to the page's heading, which the shell asks for after a tap took the person to the page (WCAG 2.4.3). */
  focusHeading(options?: FocusOptions): void {
    this.renderRoot.querySelector<HTMLElement>('h1')?.focus(options);
  }

  private readonly onEnd = (e: Event): void => {
    const ended = (e.target as HTMLSlotElement).assignedElements().length > 0;
    if (ended !== this.ended) {
      this.ended = ended;
      this.requestUpdate();
    }
  };

  private readonly onChips = (e: Event): void => {
    const assigned = (e.target as HTMLSlotElement).assignedElements();
    for (const el of assigned) this.sizes.observe(el);
    const chipped = assigned.length > 0;
    if (chipped !== this.chipped) {
      this.chipped = chipped;
      this.requestUpdate();
    }
  };

  private measure(): void {
    const box = this.renderRoot.querySelector<HTMLElement>('.chipbox');
    const range = this.renderRoot.querySelector<HTMLElement>('.range');
    const over = box ? box.scrollWidth - box.clientWidth : 0;
    // A row a few pixels too wide (the clock at the end is wider at 10, 11 and 12 o'clock) takes them from the range's tabs before it scrolls: the tabs are drawn tight. They are drawn wide again only when the row
    // would still fit with the room tight gave it, so the bar never goes back and forth. A bar whose chips fit is drawn as it always was.
    if (!this.tight && over > 1 && this.ranged && range) {
      this.wideRange = range.offsetWidth;
      this.tight = true;
      this.requestUpdate(); // measured again once drawn tight (`updated`)
      return;
    }
    if (this.tight && -over > this.wideRange - (range?.offsetWidth ?? 0) + 1) {
      this.tight = false;
      this.requestUpdate();
      return;
    }
    const scrolls = over > 1;
    if (scrolls !== this.scrolls) {
      this.scrolls = scrolls;
      this.requestUpdate();
    }
  }

  // an observed element is measured when it is first observed, so this is the first measure too
  private watch(): void {
    for (const el of this.renderRoot.querySelectorAll('.chipbox, .chiprow')) this.sizes.observe(el);
  }

  protected override updated(): void {
    this.watch();
    // a draw may change what the row is given (tight, a chip more or less) without a size the observer is told of
    this.measure();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // back in the page after it left it (its observer was let go): an element that is not new is not rendered again
    if (this.hasUpdated) this.watch();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.sizes.disconnect();
  }

  // the picture could not be loaded: the owner takes it away (`photo` stays what it was until it does)
  private readonly onPhotoError = (): void => {
    this.dispatchEvent(new CustomEvent('photo-error', {bubbles: true, composed: true}));
  };

  private readonly onRange = (e: Event): void => {
    const ranged = (e.target as HTMLSlotElement).assignedElements().length > 0;
    if (ranged !== this.ranged) {
      this.ranged = ranged;
      this.requestUpdate();
    }
  };

  // a step of the period: the page's own, then the page is asked for the bar again
  private step(go: (() => void) | undefined): void {
    if (!go) return;
    go();
    this.dispatchEvent(new BarChangeEvent());
  }

  private stepper(period: PeriodStepper) {
    return html`<div class="stepper" role="group" aria-label=${period.label}>
      <button
        type="button"
        class="step"
        aria-label=${period.previousLabel}
        ?disabled=${!period.previous}
        @click=${() => this.step(period.previous)}
      >
        ${ico('chevl', 18)}
      </button>
      <span class="period num" aria-live="polite">${period.label}</span>
      <button
        type="button"
        class="step"
        aria-label=${period.nextLabel}
        ?disabled=${!period.next}
        @click=${() => this.step(period.next)}
      >
        ${ico('chev', 18)}
      </button>
    </div>`;
  }

  protected override render() {
    const ranged = this.ranged || !!this.period;
    return html`<div
        class=${classMap({bar: true, 'hp-glass': !this.photo, ranged, photoed: !!this.photo, tight: this.tight})}
      >
        ${
          this.photo
            ? html`<img
                  class="photo"
                  src=${this.photo}
                  alt=""
                  decoding="async"
                  draggable="false"
                  @error=${this.onPhotoError}
                />
                <span class="veil" aria-hidden="true"></span>`
            : nothing
        }<span class="badge" aria-hidden="true" style=${styleMap({'--acc': this.color})}>${ico(this.icon, 26)}</span>
        <div class="who">
          <h1 tabindex="-1">${this.heading}</h1>
          ${this.sub ? html`<p class="sub">${this.sub}</p>` : nothing}
        </div>
        <div
          class=${classMap({chipbox: true, scrolls: this.scrolls})}
          ?hidden=${!this.chips.length && !this.chipped}
          tabindex=${ifDefined(this.scrolls ? 0 : undefined)}
          role=${ifDefined(this.scrolls ? 'group' : undefined)}
          aria-label=${ifDefined(this.scrolls && this.chipsLabel ? this.chipsLabel : undefined)}
        >
          ${chipsView(this.chips)}<slot name="chips" @slotchange=${this.onChips}></slot>
        </div>
        <div class="range" ?hidden=${!ranged}>
          ${this.period ? this.stepper(this.period) : nothing}<slot name="range" @slotchange=${this.onRange}></slot>
        </div>
        <div class="end" ?hidden=${!this.ended}><slot name="end" @slotchange=${this.onEnd}></slot></div>
      </div>
      <slot name="popups"></slot>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-header-bar': HpHeaderBar;
  }
}

if (!customElements.get('hp-header-bar')) customElements.define('hp-header-bar', HpHeaderBar);
