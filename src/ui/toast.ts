// <hp-toast>: the short message at the bottom of the screen: a done toast in the frame's colours, a failure in red with Dismiss, and, when it offers one, an action (Undo).
// Pattern: humble object (Meszaros, xUnit Test Patterns): it draws `message` and `sticky` and says a tap by `toast-dismiss`
// (Lit docs, Events), and a tap on the action by `toast-action`; when it goes is the shell's, through the pure schedule in toast-schedule.ts.
// A toast with an action is no live region (its owner says the same, once, in its own); the Material design draws it as a snackbar (toast.element.css): a failure leads with the warn icon, which the Apple look hides.
// Must not: run a timer, hide itself, word a message, or listen for `ToastEvent` (the shell does); take the focus from the page on a press of the action (the toast moves with the page's hint row).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {ico} from './icons.ts';
import {common} from './styles/index.ts';
import {forShadow} from './styles/host.ts';
import toastOwn from './toast.element.css?inline';

export class HpToast extends LitElement {
  static override properties = {
    open: {type: Boolean, reflect: true},
    message: {},
    sticky: {type: Boolean, reflect: true},
    dismissLabel: {attribute: 'dismiss-label'},
    actionLabel: {attribute: 'action-label'},
  };
  /** On screen; the owner sets it from its schedule. */
  declare open: boolean;
  /** Already in the panel's language. */
  declare message: string;
  /** A failure: red, with the role alert (politely announced, as the legacy toast was) and a Dismiss button; it stays until it is tapped. */
  declare sticky: boolean;
  /** The Dismiss button's text, already in the panel's language. */
  declare dismissLabel: string;
  /** The action's text ("Undo"), already in the panel's language; empty for a toast with none. */
  declare actionLabel: string;

  // `display: contents`, and `position: fixed` inside: the host takes no room where the shell puts it.
  // The element's own rules, in the frame's terms (`.app.gl`), are in toast.element.css; AppearanceConsumer reflects the frame's state.
  static override styles = [common, unsafeCSS(forShadow(toastOwn))];

  constructor() {
    super();
    // `glass` and `compact` come from the shell as host attributes: the glass toast's look and its place above the phone's bar test them
    new AppearanceConsumer(this);
    this.open = false;
    this.message = '';
    this.sticky = false;
    this.dismissLabel = '';
    this.actionLabel = '';
  }

  // A tap anywhere on it dismisses it, a done one too, as the legacy toast did; the button is there to say so.
  protected override render() {
    return html`<div
      class="toast ${this.sticky ? 'err' : ''}"
      id="toast"
      role=${this.sticky ? 'alert' : this.actionLabel ? 'group' : 'status'}
      aria-live=${this.actionLabel && !this.sticky ? 'off' : 'polite'}
      ?hidden=${!this.open}
      @click=${this.dismiss}
    >
      ${
        this.sticky
          ? html`<span class="tic">${ico('warn', 18)}</span><span>${this.message}</span
              ><button type="button" class="tdis">${this.dismissLabel}</button>`
          : html`${this.message}${
              this.actionLabel
                ? html`<button type="button" class="tact" @mousedown=${this.keepFocus} @click=${this.act}>
                    ${this.actionLabel}
                  </button>`
                : nothing
            }`
      }
    </div>`;
  }

  // A press on the action leaves the focus where it was. The press would take the focus from the item the person was on, which takes the keys' hint away,
  // and the toast rises by that hint's row (`--toast-lift`): it drops from under the finger between the press and the lift, and the lift lands beside the button.
  // Chromium's press and lift come too close together to show it; WebKit's do not (#997). Keyboard focus is untouched: Tab and Enter reach the button as before.
  private readonly keepFocus = (e: MouseEvent): void => e.preventDefault();

  // the action is a tap of its own: it is not also a dismissal (the shell dismisses the toast once it has run it)
  private readonly act = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new CustomEvent('toast-action', {bubbles: true, composed: true}));
  };

  private readonly dismiss = (): void => {
    this.dispatchEvent(new CustomEvent('toast-dismiss', {bubbles: true, composed: true}));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-toast': HpToast;
  }
  interface HTMLElementEventMap {
    /** A tap on the toast or its Dismiss button; the shell drops it from its schedule. */
    'toast-dismiss': CustomEvent<undefined>;
    /** A tap on the toast's action button (Undo); the shell runs the action it offered and drops the toast. */
    'toast-action': CustomEvent<undefined>;
  }
}

if (!customElements.get('hp-toast')) customElements.define('hp-toast', HpToast);
