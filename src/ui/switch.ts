// <hp-switch>: the kit's on/off switch, a `button[role=switch]` in its own shadow root.
// Pattern: controlled component over a humble object (Meszaros, xUnit Test Patterns): it draws `checked` and tells its
// owner what a tap asks for by `change` (Lit docs, Events); the owner holds the optimistic value and sets `checked` back.
// On a look-only screen (the appearance's `lookOnly`, ADR 0052) a switch that commands is drawn as a well with `aria-disabled`; a tap still says `change`, and the API client refuses
// the command. One whose choice is the screen's own (`local`: a setting of the popup, a form's field) stays a control.
// Must not: flip `checked` itself, send a service call, or know what it stands for (a light, a charger, a purifier).
import {LitElement, html, unsafeCSS} from 'lit';
import {ifDefined} from 'lit/directives/if-defined.js';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {haptic} from './haptics.ts';
import {ico} from './icons.ts';
import {common, glass} from './styles/index.ts';
import {forShadow} from './styles/host.ts';
import switchOwn from './switch.element.css?inline';

/** What the switch says when it is tapped, or Space or Enter is pressed on it: the state it asks for. */
export interface SwitchChangeDetail {
  checked: boolean;
}

export class HpSwitch extends LitElement {
  static override properties = {
    checked: {type: Boolean, reflect: true},
    disabled: {type: Boolean, reflect: true},
    label: {},
    local: {type: Boolean},
  };
  /** On or off, as the owner says; reflected, so the owner's own markup and the tests can read it. */
  declare checked: boolean;
  declare disabled: boolean;
  /** What a screen reader calls the switch (its `aria-label`): the owner words it, since the switch knows no subject. */
  declare label: string | undefined;
  /** The choice is the screen's own (a setting, a form's field), not a command: a look-only screen leaves it a control. */
  declare local: boolean;

  // `display: contents`: the host has no box of its own, so the button is a child of whatever lays the row out
  // The handle's check is the panel's own icon, drawn for both designs and shown by Material only.
  // The element's own rules, its `:host` and what only its tree has, are in switch.element.css.
  static override styles = [common, glass, unsafeCSS(forShadow(switchOwn))];

  constructor() {
    super();
    this.checked = false;
    this.disabled = false;
    this.local = false;
  }

  // `design` and `look-only` come from the shell as host attributes the rules test
  private readonly appearance = new AppearanceConsumer(this);

  /** A switch that commands, on a look-only screen: a well. */
  private get looks(): boolean {
    return !this.local && this.appearance.value?.lookOnly === true;
  }

  protected override render() {
    return html`<button
      type="button"
      class="switch sink ${this.looks ? 'looks' : ''}"
      role="switch"
      aria-checked=${this.checked ? 'true' : 'false'}
      aria-label=${ifDefined(this.label)}
      aria-disabled=${ifDefined(this.looks ? 'true' : undefined)}
      ?disabled=${this.disabled}
      @click=${this.toggle}
    >
      <span class="chk">${ico('check', 16)}</span>
    </button>`;
  }

  // The button turns Space and Enter into a click, so this one listener covers a tap and the keyboard. The event leaves the
  // shadow root (`composed`) and says the state asked for, where the platform's own `change` has no detail.
  private readonly toggle = (): void => {
    haptic('selection'); // one tick for a change the switch asks for; `checked` set from outside never comes here
    this.dispatchEvent(
      new CustomEvent<SwitchChangeDetail>('change', {bubbles: true, composed: true, detail: {checked: !this.checked}}),
    );
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-switch': HpSwitch;
  }
}

if (!customElements.get('hp-switch')) customElements.define('hp-switch', HpSwitch);
