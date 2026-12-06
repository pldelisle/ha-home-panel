// <hp-tour>: the tour (spec 42, Install 15): one coach mark at a time over the real screen, a veil with a cut-out round the target and a small coach mark beside it with the step's title, its words, "2 of 5", Back, Next and Skip.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `tourSteps` and `cardPlace`, in a native modal `<dialog>` opened with `showModal()` (ADR 0036): the browser gives it the top layer, the inert page (so the target is described, not
// operated), the focus trap and its return, and Escape, which skips. Properties down (`steps`, `open`, `resolve`, the shell's way to find a target's element), one event up (`tour-close`, from the last step's Done, Skip and Escape: all three
// mean the person has been through it). The cut-out glides between targets, and under Reduce Motion it jumps (the stylesheet). Keys: Enter or Space on the focused button, and the arrows, walk it.
// Must not: decide when the tour shows or that it was seen (the shell does, from `tour-close`), measure what is on screen (the shell passes `resolve`), write the person's data, or operate its target.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {styleMap} from 'lit/directives/style-map.js';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {stopEscape} from '../ui/dialogs.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import {cardPlace, cutOut} from './tour-layout.ts';
import type {Step, TourTarget} from './tour-steps.ts';
import ownCss from './tour.element.css?inline';

declare global {
  interface HTMLElementTagNameMap {
    'hp-tour': Tour;
  }
}

/** The person has been through the tour: its last step's Done, Skip or Escape. */
export class TourCloseEvent extends CustomEvent<void> {
  constructor() {
    super('tour-close', {bubbles: true, composed: true});
  }
}

/** The card's width, and how far the cut-out grows past its target. */
const CARD_WIDTH = 320;
const MARGIN = 6;

export class Tour extends LitElement {
  static override properties = {
    steps: {attribute: false},
    open: {type: Boolean, reflect: true},
    resolve: {attribute: false},
    index: {state: true},
  };
  /** The steps to walk, in order (`tourSteps`). */
  declare steps: readonly Step[];
  declare open: boolean;
  /** The element a step points at, or null when it is gone from the screen; the shell's, which knows where each target is drawn. */
  declare resolve: (target: TourTarget) => Element | null;
  declare private index: number;

  static override styles = [common, unsafeCSS(forShadow(ownCss))];

  private readonly store = new StoreController(this, {ids: () => []});
  private readonly appearance = new AppearanceConsumer(this);

  constructor() {
    super();
    this.steps = [];
    this.open = false;
    this.resolve = () => null;
    this.index = 0;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('resize', this.onResize);
  }

  override disconnectedCallback(): void {
    window.removeEventListener('resize', this.onResize);
    super.disconnectedCallback();
  }

  // a turned screen moves the targets: the cut-out follows
  private readonly onResize = (): void => {
    if (this.open) this.requestUpdate();
  };

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has('open') && this.open) this.index = 0;
    if (this.open && (changed.has('open') || changed.has('index'))) this.reveal();
  }

  // the target is brought into view before its rectangle is read (the page scrolls, the dock's row may be off the dock)
  private reveal(): void {
    const step = this.steps[this.index];
    if (step) this.resolve(step.target)?.scrollIntoView({block: 'nearest', inline: 'nearest'});
  }

  protected override render() {
    const step = this.steps[Math.min(this.index, this.steps.length - 1)];
    if (!step) return nothing;
    const {t} = this.store.store;
    const last = this.index >= this.steps.length - 1;
    const rect = this.open ? (this.resolve(step.target)?.getBoundingClientRect() ?? null) : null;
    const screen = {width: window.innerWidth, height: window.innerHeight};
    const place = cardPlace(rect, screen, CARD_WIDTH);
    const hole = rect ? cutOut(rect, MARGIN) : {left: screen.width / 2, top: screen.height / 4, width: 0, height: 0};
    return html`<dialog
      aria-labelledby="tt"
      aria-describedby="tx"
      @keydown=${this.onKey}
      @cancel=${this.onCancel}
      @close=${this.onClose}
    >
      <div
        class="cut"
        data-target=${step.target}
        style=${styleMap({
          left: `${hole.left}px`,
          top: `${hole.top}px`,
          width: `${hole.width}px`,
          height: `${hole.height}px`,
        })}
      ></div>
      <section
        class="coach"
        data-step=${step.id}
        style=${styleMap({
          left: `${place.left}px`,
          width: `${place.width}px`,
          ...(place.edge === 'bottom' ? {bottom: `${place.offset}px`} : {top: `${place.offset}px`}),
        })}
      >
        <h2 id="tt">${step.title}</h2>
        <p id="tx">${step.text}</p>
        <p class="count" aria-live="polite">${t('tour.progress', {n: this.index + 1, total: this.steps.length})}</p>
        <div class="btns">
          <button type="button" class="tbtn skip" data-tour="skip" @click=${this.finish}>${t('tour.skip')}</button>
          <button type="button" class="tbtn" data-tour="back" ?disabled=${this.index === 0} @click=${this.back}>
            ${t('tour.back')}
          </button>
          <button type="button" class="tbtn prim" data-tour="next" .autofocus=${true} @click=${this.next}>
            ${last ? t('tour.done') : t('tour.next')}
          </button>
        </div>
      </section>
    </dialog>`;
  }

  protected override updated(changed: PropertyValues<this>): void {
    // Back pressed on the second step is disabled under the focus: Next takes it, so the keys keep walking the tour
    if ((changed as PropertyValues).has('index') && this.index === 0 && this.renderRoot instanceof ShadowRoot) {
      const back = this.renderRoot.querySelector<HTMLButtonElement>('[data-tour="back"]');
      if (back && this.renderRoot.activeElement === back)
        this.renderRoot.querySelector<HTMLButtonElement>('[data-tour="next"]')?.focus();
    }
    if (!changed.has('open')) return;
    const dialog = this.renderRoot.querySelector<HTMLDialogElement>('dialog');
    if (!dialog) return;
    if (this.open && !dialog.open) dialog.showModal();
    else if (!this.open && dialog.open) dialog.close();
  }

  private readonly next = (): void => {
    if (this.index >= this.steps.length - 1) this.finish();
    else this.index++;
  };

  private readonly back = (): void => {
    if (this.index > 0) this.index--;
  };

  // Escape stops at the dialog (one Escape, one thing: the sheet host does not also hear it); the arrows walk it from anywhere on the card
  private readonly onKey = (e: KeyboardEvent): void => {
    stopEscape(e);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      this.next();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      this.back();
    }
  };

  // Escape skips: the person has been through it as far as they wish
  private readonly onCancel = (e: Event): void => {
    e.preventDefault();
    this.finish();
  };

  // the browser closed it by itself: that is a skip, said once
  private readonly onClose = (): void => {
    if (this.open) this.finish();
  };

  private readonly finish = (): void => {
    if (!this.open) return;
    this.dispatchEvent(new TourCloseEvent());
  };
}

if (!customElements.get('hp-tour')) customElements.define('hp-tour', Tour);
