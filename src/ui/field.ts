// <hp-field>: the kit's labelled field: one setting drawn as a text box, a number box with its unit, a switch row, a choice, a time, a web address, a colour, an entity or a list of entities.
// Pattern: controlled component over a humble object (Meszaros, xUnit Test Patterns): the `kind` says which control, `value` down, one `change` up (`detail.value`, the control's new value; a number box says
// `null` when emptied). Every control has a visible label and is described by its help line and its problem line (`aria-describedby`; `aria-invalid` while there are problems). It is drawn as a settings row
// (HIG, Lists and tables: the label and its line at the start, the control at the end), and says what is in force while it holds nothing (`inForce`: a switch drawn on, the menu on its option, a box's placeholder).
// The choice is a native `<select>` (one option alone is a switch), the yes or no the kit's `<hp-switch>`, the time is the native time field, the colour is the native picker beside a hex text box, an entity is `<hp-entity-picker>`, a list of entities the kit's
// `<hp-reorder-list>` with the picker opening under its Add. Text, number, time, web address and the hex box say each keystroke (the owner's draft, and its problems, follow the typing); the others say once.
// Must not: keep the value (its owner does and sets it back), check it (the problems come from its owner), or know which setting it is.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues, type TemplateResult} from 'lit';
import {ifDefined} from 'lit/directives/if-defined.js';
import {live} from 'lit/directives/live.js';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import fieldOwn from './field.element.css?inline';
import type {PickerOption} from './picker-options.ts';
import type {MoveDetail, RemoveDetail} from './reorder-list.ts';
import {common} from './styles/index.ts';
import {forShadow} from './styles/host.ts';
import './entity-picker.ts'; // defines <hp-entity-picker>
import './reorder-list.ts'; // defines <hp-reorder-list>
import './switch.ts'; // defines <hp-switch>
import type {PickerChangeDetail} from './entity-picker.ts';
import type {SwitchChangeDetail} from './switch.ts';

/** The kinds of control a field draws. */
export type FieldKind = 'text' | 'url' | 'number' | 'yesno' | 'choice' | 'time' | 'color' | 'entity' | 'entities';

/** What the field says when its value changes: the new value (a string, a number or `null`, a boolean, or a list of entity ids by kind). */
export interface FieldChangeDetail {
  value: unknown;
}

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
/** What a native colour picker takes: `#rrggbb`; a short hex is widened, anything else is black. */
const pickerColour = (value: string): string =>
  HEX.test(value)
    ? value.length === 4
      ? `#${[...value.slice(1)].map(c => c + c).join('')}`.toLowerCase()
      : value.toLowerCase()
    : '#000000';

export class HpField extends LitElement {
  static override properties = {
    kind: {},
    label: {},
    help: {},
    problems: {attribute: false},
    value: {attribute: false},
    inForce: {attribute: false},
    unit: {},
    min: {type: Number},
    max: {type: Number},
    step: {type: Number},
    options: {attribute: false},
    entities: {attribute: false},
    disabled: {type: Boolean, reflect: true},
    adding: {state: true},
    raw: {state: true},
  };
  declare kind: FieldKind;
  declare label: string;
  /** A line under the control that says what it is for. */
  declare help: string;
  /** What is wrong with the value, one sentence each, in the owner's words. */
  declare problems: readonly string[];
  /** The value, by kind: a string, a number or `null`, a boolean, or a list of entity ids. */
  declare value: unknown;
  /** What applies while `value` says nothing (a default, a sensor found by itself): a switch and a choice draw it, a box shows it as its placeholder. It is never said back. */
  declare inForce: unknown;
  /** The unit a number is in, drawn after the box. */
  declare unit: string | undefined;
  declare min: number | undefined;
  declare max: number | undefined;
  declare step: number | undefined;
  /** The options of a choice. */
  declare options: readonly {value: string; label: string}[];
  /** The entities an entity field or a list of them may pick from (`pickerOptions`). */
  declare entities: readonly PickerOption[];
  /** Read-only: the control is drawn disabled. */
  declare disabled: boolean;
  /** An entities list's Add was pressed: the picker shows under the list. */
  declare adding: boolean;
  /** What a number box holds as typed (`1.` while the person is on the way to `1.5`). */
  declare raw: string;

  static override styles = [common, unsafeCSS(forShadow(fieldOwn))];

  constructor() {
    super();
    this.kind = 'text';
    this.label = '';
    this.help = '';
    this.problems = [];
    this.value = '';
    this.inForce = undefined;
    this.unit = undefined;
    this.min = undefined;
    this.max = undefined;
    this.step = undefined;
    this.options = [];
    this.entities = [];
    this.disabled = false;
    this.adding = false;
    this.raw = '';
    new AppearanceConsumer(this);
  }

  // a number the owner sets is shown as typed when it is the number the box already holds
  protected override willUpdate(changed: PropertyValues<this>): void {
    if (this.kind !== 'number' || !changed.has('value')) return;
    const held = this.raw === '' ? null : Number(this.raw);
    if (held !== this.value) this.raw = typeof this.value === 'number' ? String(this.value) : '';
  }

  protected override render() {
    const invalid = this.problems.length > 0;
    const described = [
      this.kind === 'number' && this.unit ? 'unit' : '',
      this.help ? 'help' : '',
      invalid ? 'problem' : '',
    ]
      .filter(Boolean)
      .join(' ');
    switch (this.kind) {
      case 'yesno':
        return this.renderSwitch(invalid);
      case 'entity':
        return html`<hp-entity-picker
          .options=${this.entities}
          .value=${this.text}
          .label=${this.label}
          .help=${this.help}
          .problems=${this.problems}
          .placeholder=${this.nameInForce}
          ?disabled=${this.disabled}
          @change=${this.onPicked}
        ></hp-entity-picker>`;
      case 'entities':
        return this.renderEntities(invalid, described);
      case 'choice':
        // one option is on or off: a switch, off taking the option away
        return this.options.length === 1
          ? this.renderSwitch(invalid)
          : this.frame(this.renderSelect(invalid, described), invalid);
      case 'color':
        return this.frame(this.renderColour(invalid, described), invalid);
      default:
        return this.frame(this.renderBox(invalid, described), invalid);
    }
  }

  // a string value as the controls take it: anything else is an empty box
  private get text(): string {
    return typeof this.value === 'string' ? this.value : '';
  }

  // what applies while the field holds nothing, as a box shows it in its placeholder
  private get placeholder(): string | undefined {
    const applies = this.inForce;
    return typeof applies === 'string' || typeof applies === 'number' ? String(applies) : undefined;
  }

  // the entity in force by the name the picker lists it under
  private get nameInForce(): string {
    const id = this.inForce;
    return typeof id === 'string' ? (this.entities.find(o => o.id === id)?.name ?? id) : '';
  }

  // the row: the label and its help line at the start, the control at the end (under them where the row is narrow), and the problem line across
  private frame(control: TemplateResult, invalid: boolean) {
    return html`<div class="field" ?data-invalid=${invalid}>
      <div class="tx">
        <label id="label" class="label" for="ctl">${this.label}</label>
        ${this.help ? html`<p id="help" class="help">${this.help}</p>` : nothing}
      </div>
      <div class="end">${control}</div>
      ${invalid ? html`<p id="problem" class="problem">${this.problems.map(p => html`<span>${p}</span>`)}</p>` : nothing}
    </div>`;
  }

  // text, web address, number and time: one native box
  private renderBox(invalid: boolean, described: string) {
    const number = this.kind === 'number';
    const type: 'text' | 'url' | 'number' | 'time' =
      this.kind === 'number' ? 'number' : this.kind === 'url' || this.kind === 'time' ? this.kind : 'text';
    // a time field has no placeholder: left empty, it shows the time in force, dimmed, and says a time only once one is typed
    const shown = number ? this.raw : this.text;
    const dimmed = this.kind === 'time' && shown === '' && typeof this.inForce === 'string';
    const input = html`<input
      id="ctl"
      class="ctl"
      type=${type}
      inputmode=${ifDefined(this.kind === 'url' ? 'url' : number ? 'decimal' : undefined)}
      autocomplete="off"
      spellcheck="false"
      min=${ifDefined(number ? this.min : undefined)}
      max=${ifDefined(number ? this.max : undefined)}
      placeholder=${ifDefined(this.placeholder)}
      ?data-in-force=${dimmed}
      .step=${number ? String(this.step ?? 'any') : ''}
      .value=${live(dimmed ? (this.inForce as string) : shown)}
      aria-describedby=${described || nothing}
      aria-invalid=${invalid ? 'true' : 'false'}
      ?disabled=${this.disabled}
      @input=${this.onInput}
    />`;
    return number && this.unit
      ? html`<div class="withunit">${input}<span id="unit" class="unit">${this.unit}</span></div>`
      : input;
  }

  // a native pop-up menu, on the option in force while the field holds none; an option with no default has an empty first line
  private renderSelect(invalid: boolean, described: string) {
    const chosen = this.text || (typeof this.inForce === 'string' ? this.inForce : '');
    return html`<select
      id="ctl"
      class="ctl"
      aria-describedby=${described || nothing}
      aria-invalid=${invalid ? 'true' : 'false'}
      ?disabled=${this.disabled}
      @change=${this.onInput}
    >
      ${chosen === '' ? html`<option value="" selected></option>` : nothing}
      ${this.options.map(o => html`<option value=${o.value} ?selected=${o.value === chosen}>${o.label}</option>`)}
    </select>`;
  }

  // the native picker for a swatch and a hex box for the exact word; the box is the field's label's control
  private renderColour(invalid: boolean, described: string) {
    const value = this.text;
    return html`<div class="colour">
      <input
        type="color"
        class="swatch"
        aria-labelledby="label"
        .value=${pickerColour(value)}
        ?disabled=${this.disabled}
        @change=${this.onInput}
      />
      <input
        id="ctl"
        class="ctl"
        type="text"
        autocomplete="off"
        spellcheck="false"
        maxlength="7"
        placeholder="#rrggbb"
        .value=${live(value)}
        aria-describedby=${described || nothing}
        aria-invalid=${invalid ? 'true' : 'false'}
        ?disabled=${this.disabled}
        @input=${this.onInput}
      />
    </div>`;
  }

  // the switch at the row's end: on when the field says so, or says nothing and it is on in force. A choice of one option is on when it holds it.
  // The problem is said with the switch's name, since a switch has no description to point at across its root.
  private renderSwitch(invalid: boolean) {
    const only = this.kind === 'choice' ? this.options[0]?.value : undefined;
    const on =
      only !== undefined ? this.value === only : typeof this.value === 'boolean' ? this.value : this.inForce === true;
    return html`<div class="field" ?data-invalid=${invalid}>
      <div class="tx">
        <span id="label" class="label">${this.label}</span>
        ${this.help ? html`<p id="help" class="help">${this.help}</p>` : nothing}
      </div>
      <div class="end fit">
        <hp-switch
          .checked=${on}
          .disabled=${this.disabled}
          .label=${invalid ? `${this.label}. ${this.problems.join(' ')}` : this.label}
          local
          @change=${this.onSwitch}
        ></hp-switch>
      </div>
      ${invalid ? html`<p id="problem" class="problem">${this.problems.map(p => html`<span>${p}</span>`)}</p>` : nothing}
    </div>`;
  }

  // a list of entity ids: the list names each by its display name; Add opens a picker of the ones not in it yet
  private renderEntities(invalid: boolean, described: string) {
    const ids = (Array.isArray(this.value) ? this.value : []) as string[];
    const items = ids.map(id => ({key: id, label: this.entities.find(o => o.id === id)?.name ?? id}));
    return html`<div class="field block" ?data-invalid=${invalid}>
      <span id="label" class="label">${this.label}</span>
      <div role="group" aria-labelledby="label" aria-describedby=${described || nothing}>
        <hp-reorder-list
          .items=${items}
          .label=${this.label}
          ?disabled=${this.disabled}
          @move=${this.onMove}
          @remove=${this.onRemove}
          @add=${this.onAdd}
        ></hp-reorder-list>
        ${
          this.adding && !this.disabled
            ? html`<hp-entity-picker
                class="adder"
                .options=${this.entities.filter(o => !ids.includes(o.id))}
                .label=${this.label}
                @change=${this.onAdded}
              ></hp-entity-picker>`
            : nothing
        }
      </div>
      ${this.help ? html`<p id="help" class="help">${this.help}</p>` : nothing}${
        invalid ? html`<p id="problem" class="problem">${this.problems.map(p => html`<span>${p}</span>`)}</p>` : nothing
      }
    </div>`;
  }

  private say(value: unknown): void {
    this.dispatchEvent(new CustomEvent<FieldChangeDetail>('change', {detail: {value}}));
  }

  private readonly onInput = (e: Event): void => {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    if (this.kind === 'number') {
      this.raw = el.value;
      const n = el.value === '' ? null : Number(el.value);
      this.say(n === null || Number.isNaN(n) ? null : n);
    } else this.say(el.value);
  };

  private readonly onSwitch = (e: CustomEvent<SwitchChangeDetail>): void => {
    e.stopPropagation();
    const only = this.kind === 'choice' ? this.options[0]?.value : undefined;
    this.say(only === undefined ? e.detail.checked : e.detail.checked ? only : '');
  };

  private readonly onPicked = (e: CustomEvent<PickerChangeDetail>): void => {
    e.stopPropagation();
    this.say(e.detail.value);
  };

  private readonly onMove = (e: CustomEvent<MoveDetail>): void => {
    e.stopPropagation();
    const ids = [...((this.value as string[] | undefined) ?? [])];
    const {from, to} = e.detail;
    ids.splice(to, 0, ...ids.splice(from, 1));
    this.say(ids);
  };

  private readonly onRemove = (e: CustomEvent<RemoveDetail>): void => {
    e.stopPropagation();
    this.say(((this.value as string[] | undefined) ?? []).filter(id => id !== e.detail.key));
  };

  private readonly onAdd = (e: Event): void => {
    e.stopPropagation();
    this.adding = true;
    void this.updateComplete.then(async () => {
      const picker = this.renderRoot.querySelector('hp-entity-picker');
      await picker?.updateComplete;
      picker?.focus();
    });
  };

  private readonly onAdded = (e: CustomEvent<PickerChangeDetail>): void => {
    e.stopPropagation();
    this.adding = false;
    if (e.detail.value) this.say([...((this.value as string[] | undefined) ?? []), e.detail.value]);
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-field': HpField;
  }
}

if (!customElements.get('hp-field')) customElements.define('hp-field', HpField);
