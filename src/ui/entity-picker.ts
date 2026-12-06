// <hp-entity-picker>: the kit's entity picker: a text box that filters a list of entities as you type, and a button that empties it.
// Pattern: controlled component over a humble object (Meszaros, xUnit Test Patterns), after the WAI-ARIA Authoring Practices' "Editable Combobox With List Autocomplete": a `combobox` input with
// `aria-autocomplete="list"`, a `listbox` of `option`s, the active one named by `aria-activedescendant` (the focus never leaves the box), and Down, Up, Alt+Down, Alt+Up, Enter, Escape (which clears
// the box when the list is shut), Home and End as the pattern has them;
// `entity-picker-keys.ts` decides what a key does and which options a word leaves, `picker-options.ts` is how the owner prepares them. `options`, `value` and `label` down, one `change` up
// (`detail.value` is the entity id, `''` for Clear); the owner holds the value and sets it back, and the box shows the chosen entity's name, or its id when the options do not list it.
// At most fifty rows are drawn, with a line saying how many more match. The row says the display name, then the room and the id, and a search finds any of the three.
// Must not: keep the chosen entity (its owner holds `value`), read the store or Home Assistant, validate the id, or know which field it fills (the owner passes the problems it has), or set `delegatesFocus` on its shadow root (in CI's WebKit a tap on the box then went to the page, #996).
import {LitElement, html, nothing, svg, unsafeCSS, type PropertyValues} from 'lit';
import {ifDefined} from 'lit/directives/if-defined.js';
import {repeat} from 'lit/directives/repeat.js';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {StoreController} from './controllers/store-controller.ts';
import {keyEffect, match} from './entity-picker-keys.ts';
import pickerOwn from './entity-picker.element.css?inline';
import type {PickerOption} from './picker-options.ts';
import {common} from './styles/index.ts';
import {forShadow} from './styles/host.ts';

/** What the picker says when an entity is chosen or Clear is pressed. */
export interface PickerChangeDetail {
  value: string;
}

export class HpEntityPicker extends LitElement {
  static override properties = {
    options: {attribute: false},
    value: {},
    label: {},
    help: {},
    problems: {attribute: false},
    placeholder: {},
    disabled: {type: Boolean, reflect: true},
    open: {type: Boolean, reflect: true},
    text: {state: true},
    active: {state: true},
  };
  /** The entities it lists, as the owner prepared them (`pickerOptions`), in the order to show. */
  declare options: readonly PickerOption[];
  /** The entity id chosen, or `''`. */
  declare value: string;
  /** What the box is called: its visible label and the name a screen reader says. */
  declare label: string;
  /** A line of help under the box; the box is described by it. */
  declare help: string;
  /** What is wrong with the value, in the owner's words, one sentence each; the box is invalid while there are any. */
  declare problems: readonly string[];
  declare placeholder: string;
  declare disabled: boolean;
  /** The list is showing. The picker opens and closes it as the person types; an owner can set it to draw the page open. */
  declare open: boolean;
  /** What the box holds: what is typed, or the chosen entity's name. */
  declare text: string;
  /** The index of the active row, -1 for none. */
  declare active: number;

  static override styles = [common, unsafeCSS(forShadow(pickerOwn))];

  // the words of the clear button and the lines under the list come from the catalog; the store arrives by context
  private readonly storeController = new StoreController(this, {ids: () => []});
  private typing = false;

  constructor() {
    super();
    this.options = [];
    this.value = '';
    this.label = '';
    this.help = '';
    this.problems = [];
    this.placeholder = '';
    this.disabled = false;
    this.open = false;
    this.text = '';
    this.active = -1;
    new AppearanceConsumer(this);
  }

  // the box shows the chosen entity again whenever the owner changes it or the options arrive, unless a word is being typed
  protected override willUpdate(changed: PropertyValues<this>): void {
    if ((changed.has('value') || changed.has('options')) && !this.typing) this.text = this.nameOf(this.value);
    if (changed.has('options') || changed.has('text')) this.active = Math.min(this.active, this.rows.rows.length - 1);
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has('active') && this.active >= 0)
      this.renderRoot.querySelector(`#o-${this.active}`)?.scrollIntoView({block: 'nearest'});
  }

  // the rows for what is typed; a chosen name shown as it is (not typed) lists everything, as the pattern's list does on open
  private get rows(): {rows: PickerOption[]; more: number} {
    return match(this.options, this.typing ? this.text : '');
  }

  private nameOf(id: string): string {
    return id === '' ? '' : (this.options.find(o => o.id === id)?.name ?? id);
  }

  protected override render() {
    const {t} = this.storeController.store;
    const {rows, more} = this.rows;
    const open = this.open && !this.disabled;
    const invalid = this.problems.length > 0;
    const described = [this.help ? 'help' : '', invalid ? 'problem' : ''].filter(Boolean).join(' ');
    const count = rows.length + more;
    return html`<div class="field">
      <label id="label" for="box">${this.label}</label>
      <div class="combo" @focusout=${this.onFocusOut}>
        <input
          id="box"
          class="box"
          type="text"
          role="combobox"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          aria-autocomplete="list"
          aria-expanded=${open ? 'true' : 'false'}
          aria-controls="list"
          aria-activedescendant=${open && this.active >= 0 ? `o-${this.active}` : nothing}
          aria-describedby=${described || nothing}
          aria-invalid=${invalid ? 'true' : 'false'}
          placeholder=${ifDefined(this.placeholder || undefined)}
          ?disabled=${this.disabled}
          .value=${this.text}
          @input=${this.onInput}
          @keydown=${this.onKey}
          @click=${this.onOpen}
        />
        ${
          (this.value !== '' || this.text !== '') && !this.disabled
            ? html`<button type="button" class="erase" aria-label=${t('form.picker.clear')} @click=${this.onClear}>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  ${svg`<path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>`}
                </svg>
              </button>`
            : nothing
        }
        <div class="popup" tabindex="0" ?hidden=${!open} @mousedown=${this.keepFocus}>
          <ul id="list" role="listbox" aria-labelledby="label">
            ${repeat(
              rows,
              o => o.id,
              (o, index) =>
                html`<li
                  id="o-${index}"
                  role="option"
                  aria-selected=${index === this.active ? 'true' : 'false'}
                  ?data-chosen=${o.id === this.value}
                  @click=${() => this.accept(o)}
                >
                  <b>${o.name}</b><small>${o.room ? `${o.room} · ${o.id}` : o.id}</small>
                </li>`,
            )}
          </ul>
          ${more > 0 ? html`<p class="rest">${t('form.picker.more', {n: more})}</p>` : nothing}
          ${count === 0 ? html`<p class="rest">${t('form.picker.none')}</p>` : nothing}
        </div>
      </div>
      <span class="sr" role="status" aria-live="polite"
        >${open && this.typing ? (count === 0 ? t('form.picker.none') : t('form.picker.count', {n: count})) : ''}</span
      >
      ${this.help ? html`<p id="help" class="help">${this.help}</p>` : nothing}
      ${
        invalid ? html`<p id="problem" class="problem">${this.problems.map(p => html`<span>${p}</span>`)}</p>` : nothing
      }
    </div>`;
  }

  // `focus()` on the tag puts the focus in the text box. It is said here and not by `delegatesFocus` on the shadow root: CI's WebKit runs answered the page's host element for a point on the box under such a host, so a tap never reached it (#996); the focus still moves by `focus()`, by the label and by Tab as before
  override focus(options?: FocusOptions): void {
    this.renderRoot.querySelector<HTMLInputElement>('#box')?.focus(options);
  }

  private get box(): HTMLInputElement {
    return this.renderRoot.querySelector<HTMLInputElement>('#box')!;
  }

  // a press on the list must not take the focus from the box (a blur would close the list before the click lands)
  private readonly keepFocus = (e: Event): void => e.preventDefault();

  private readonly onOpen = (): void => {
    if (this.disabled || this.open) return;
    this.open = true;
  };

  private readonly onInput = (e: Event): void => {
    this.typing = true;
    this.text = (e.target as HTMLInputElement).value;
    this.open = true;
    this.active = -1;
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    const rows = this.rows.rows;
    // Tab leaves the box: the list shuts as it goes (the focus may land on the clear button, still inside the picker)
    if (e.key === 'Tab') {
      this.open = false;
      this.active = -1;
      return;
    }
    const empty = this.text === '' && this.value === '';
    const effect = keyEffect(e.key, e.altKey, {open: this.open, active: this.active, count: rows.length, empty});
    if (!effect) return;
    if (!effect.native) e.preventDefault();
    // an Escape that closes the list or clears the box is not the sheet's or the dialog's
    if (e.key === 'Escape') e.stopPropagation();
    if (effect.accept) {
      this.accept(rows[this.active]);
      return;
    }
    if (effect.clear) {
      this.onClear();
      return;
    }
    this.open = effect.open;
    this.active = effect.active;
  };

  // focus left the picker: the list shuts and the box shows the chosen entity again
  private readonly onFocusOut = (e: FocusEvent): void => {
    const to = e.relatedTarget as Node | null;
    if (to && this.renderRoot.contains(to)) return;
    this.open = false;
    this.active = -1;
    this.typing = false;
    this.text = this.nameOf(this.value);
  };

  private accept(option: PickerOption): void {
    this.typing = false;
    this.text = option.name;
    this.open = false;
    this.active = -1;
    this.dispatchEvent(new CustomEvent<PickerChangeDetail>('change', {detail: {value: option.id}}));
    this.box.focus();
  }

  private readonly onClear = (): void => {
    this.typing = false;
    this.text = '';
    this.open = false;
    this.active = -1;
    if (this.value !== '') this.dispatchEvent(new CustomEvent<PickerChangeDetail>('change', {detail: {value: ''}}));
    this.box.focus();
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-entity-picker': HpEntityPicker;
  }
}

if (!customElements.get('hp-entity-picker')) customElements.define('hp-entity-picker', HpEntityPicker);
