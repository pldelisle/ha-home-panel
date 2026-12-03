// <hp-dialog>: the kit's confirmation: a title, a line, optional slotted content, Cancel and a named action, in a native `<dialog>` opened with `showModal()` (ADR 0036).
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the platform's modal `<dialog>`: the browser gives the top layer, the inert page, the focus trap and its return; properties down (`open`, the words),
// events up (`dialog-confirm`, `dialog-cancel`), the owner holding what is asked (Lit docs, Events). Escape and a tap on the backdrop cancel; the shared rules are in dialogs.ts.
// Its title is an `h4`, under a row's `h3` heading; an owner whose dialog follows the page's `h1` with no heading between (a device alone as an item of a page) sets `level`, the level the title is announced at (`aria-level`), so the outline keeps its order.
// An editor whose owner holds the draft (the page editor's name and icon, slotted in) sets `keep-draft`, so a tap on the backdrop never cancels it, and `confirm-disabled` while its Save has nothing valid to send.
// Must not: send a service call, know what it confirms, open a sheet or another dialog, or hold a draft (the owner does; an editor that wants more than a slot owns its own `<dialog>` and takes the look and `stopEscape` from dialogs.ts).
import {LitElement, html, nothing, type PropertyValues, type TemplateResult} from 'lit';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {Exit} from './controllers/exit.ts';
import {dialogLook, stopEscape, tappedBackdrop} from './dialogs.ts';
import {enterDialog, leaveDialog} from './sheet-motion.ts';
import {common} from './styles/index.ts';

export class HpDialog extends LitElement {
  static override properties = {
    open: {type: Boolean, reflect: true},
    heading: {},
    line: {},
    confirmLabel: {attribute: 'confirm-label'},
    cancelLabel: {attribute: 'cancel-label'},
    confirmDisabled: {type: Boolean, attribute: 'confirm-disabled'},
    keepDraft: {type: Boolean, attribute: 'keep-draft'},
    level: {type: Number},
  };
  /** On screen. Its owner binds it to what it asks; the dialog turns it false itself when a button, Escape or the backdrop closes it, and says so by an event. */
  declare open: boolean;
  /** The question, already in the panel's language. */
  declare heading: string | TemplateResult;
  declare line: string;
  /** The primary button: the action named, not "OK" (HIG, Alerts). */
  declare confirmLabel: string;
  declare cancelLabel: string;
  /** The primary button cannot be pressed: an editor's Save while its draft is not valid. */
  declare confirmDisabled: boolean;
  /** The owner holds a draft: a tap on the backdrop does not cancel (ADR 0036: a stray tap would drop it). Escape and Cancel still do. */
  declare keepDraft: boolean;
  /** The title's heading level as a screen reader hears it (`aria-level`); unset, it is the `h4`'s own. */
  declare level: number | undefined;

  // `display: contents` and the look are in dialog.element.css; the dialog is in the top layer, so the host takes no room.
  static override styles = [common, dialogLook];

  constructor() {
    super();
    this.open = false;
    this.heading = '';
    this.line = '';
    this.confirmLabel = '';
    this.cancelLabel = '';
    this.confirmDisabled = false;
    this.keepDraft = false;
    this.level = undefined;
    // `glass` and `compact` come from the shell as host attributes the rules test
    new AppearanceConsumer(this);
  }

  protected override render() {
    const level = this.level ? String(this.level) : nothing;
    return html`<dialog
      aria-labelledby="t"
      @keydown=${stopEscape}
      @cancel=${this.onCancel}
      @click=${this.onBackdrop}
      @close=${this.onClose}
    >
      <h4 id="t" tabindex="-1" aria-level=${level} .autofocus=${true}>${this.heading}</h4>
      ${this.line ? html`<p>${this.line}</p>` : nothing}
      <slot></slot>
      <div class="btns">
        <button type="button" class="dbtn" @click=${() => this.finish('dialog-cancel')}>${this.cancelLabel}</button
        ><button
          type="button"
          class="dbtn prim"
          ?disabled=${this.confirmDisabled}
          @click=${() => this.finish('dialog-confirm')}
        >
          ${this.confirmLabel}
        </button>
      </div>
    </dialog>`;
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (!changed.has('open')) return;
    const dialog = this.renderRoot.querySelector<HTMLDialogElement>('dialog');
    if (!dialog) return;
    if (this.open && !dialog.open) {
      dialog.showModal();
      if (!this.isMaterial()) enterDialog(dialog); // Material's is its stylesheet's
    }
    // its owner closed it (no event to send): it leaves, and closes unless it was asked for again meanwhile, when it rises again (its leave holds it shrunk and clear)
    else if (!this.open && dialog.open)
      void this.exit.run(() => {
        if (!this.open) dialog.close();
        else if (!this.isMaterial()) enterDialog(dialog);
      });
  }

  // Escape and a tap on the backdrop cancel, as before, but through `finish`, so that the dialog can leave first
  private readonly onCancel = (e: Event): void => {
    e.preventDefault();
    this.finish('dialog-cancel');
  };

  private readonly onBackdrop = (e: MouseEvent): void => {
    if (!this.keepDraft && tappedBackdrop(e)) this.finish('dialog-cancel');
  };

  // the browser closed it (Escape, or the backdrop's `close()`): that is a cancel, said once; a close this element asked for already turned `open` false
  private readonly onClose = (): void => {
    if (this.open) this.finish('dialog-cancel');
  };

  // The dialog says it is closed after it has left (a shrink and a fade under Liquid Glass, Material's fade), so that an owner who takes the dialog out of its template
  // on the event does not cut the fade; a button tapped twice, or Escape on top of a tap, finds it leaving and does nothing.
  private finish(event: 'dialog-confirm' | 'dialog-cancel'): void {
    const dialog = this.renderRoot.querySelector<HTMLDialogElement>('dialog');
    void this.exit.run(() => {
      this.open = false;
      dialog?.close();
      this.dispatchEvent(new CustomEvent(event, {bubbles: true, composed: true}));
    });
  }

  // the dialog's own `.leaving` look (dialog.element.css, Material's), and the animations it starts: Liquid Glass's are sheet-motion.ts's, played once the dialog is marked
  private readonly exit = new Exit({
    animated: () => true,
    target: () => this.renderRoot.querySelector<HTMLDialogElement>('dialog'),
    mark: on => this.renderRoot.querySelector('dialog')?.classList.toggle('leaving', on),
    drawn: () => {
      const dialog = this.renderRoot.querySelector<HTMLDialogElement>('dialog');
      if (dialog && !this.isMaterial()) leaveDialog(dialog);
      return Promise.resolve();
    },
  });

  private isMaterial(): boolean {
    return this.getAttribute('design') === 'material';
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-dialog': HpDialog;
  }
}

if (!customElements.get('hp-dialog')) customElements.define('hp-dialog', HpDialog);
