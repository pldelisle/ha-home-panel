// <hp-field>: the kit's labelled field: one setting drawn as a text box, a number box with its unit, a switch row, a choice, a time, a web address, a colour, an entity or a list of entities.
// Pattern: controlled component over a humble object (Meszaros, xUnit Test Patterns): the `kind` says which control, `value` down, one `change` up (`detail.value`, the control's new value; a number box says
// `null` when emptied). Every control has a visible label and is described by its help line and its problem line (`aria-describedby`; `aria-invalid` while there are problems); the choice is the kit's `<hp-seg>`
// up to four options and a native `<select>` beyond, the time is the native time field, the colour is the native picker beside a hex text box, an entity is `<hp-entity-picker>`, a list of entities the kit's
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
import './seg.ts'; // defines <hp-seg>
import './switch-row.ts'; // defines <hp-switch-row>
import type {PickerChangeDetail} from './entity-picker.ts';
import type {SegChangeDetail} from './seg.ts';
import type {SwitchChangeDetail} from './switch.ts';

/** The kinds of control a field draws. */
export type FieldKind = 'text' | 'url' | 'number' | 'yesno' | 'choice' | 'time' | 'color' | 'entity' | 'entities';

/** What the field says when its value changes: the new value (a string, a number or `null`, a boolean, or a list of entity ids by kind). */
export interface FieldChangeDetail {
  value: unknown;
}

/** A choice of up to this many options is the segmented control; more are a native select. */
export const SEG_MAX = 4;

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
          ?disabled=${this.disabled}
          @change=${this.onPicked}
        ></hp-entity-picker>`;
      case 'entities':
        return this.renderEntities(invalid, described);
      case 'choice':
        return this.options.length <= SEG_MAX
          ? this.renderSeg(invalid, described)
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

  // the label, the control, the help line and the problem line
  private frame(control: TemplateResult, invalid: boolean) {
    return html`<div class="field" ?data-invalid=${invalid}>
      <label id="label" class="label" for="ctl">${this.label}</label>
      ${control}${this.help ? html`<p id="help" class="help">${this.help}</p>` : nothing}${
        invalid ? html`<p id="problem" class="problem">${this.problems.map(p => html`<span>${p}</span>`)}</p>` : nothing
      }
    </div>`;
  }

  // text, web address, number and time: one native box
  private renderBox(invalid: boolean, described: string) {
    const number = this.kind === 'number';
    const type: 'text' | 'url' | 'number' | 'time' =
      this.kind === 'number' ? 'number' : this.kind === 'url' || this.kind === 'time' ? this.kind : 'text';
    const input = html`<input
      id="ctl"
      class="ctl"
      type=${type}
      inputmode=${ifDefined(this.kind === 'url' ? 'url' : number ? 'decimal' : undefined)}
      autocomplete="off"
      spellcheck="false"
      min=${ifDefined(number ? this.min : undefined)}
      max=${ifDefined(number ? this.max : undefined)}
      .step=${number ? String(this.step ?? 'any') : ''}
      .value=${live(number ? this.raw : this.text)}
      aria-describedby=${described || nothing}
      aria-invalid=${invalid ? 'true' : 'false'}
      ?disabled=${this.disabled}
      @input=${this.onInput}
    />`;
    return number && this.unit
      ? html`<div class="withunit">${input}<span id="unit" class="unit">${this.unit}</span></div>`
      : input;
  }

  private renderSelect(invalid: boolean, described: string) {
    return html`<select
      id="ctl"
      class="ctl"
      aria-describedby=${described || nothing}
      aria-invalid=${invalid ? 'true' : 'false'}
      ?disabled=${this.disabled}
      @change=${this.onInput}
    >
      ${this.options.map(o => html`<option value=${o.value} ?selected=${o.value === this.value}>${o.label}</option>`)}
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

  // up to four options: the kit's segmented control, in a group the help and problem lines describe
  private renderSeg(invalid: boolean, described: string) {
    return html`<div class="field" ?data-invalid=${invalid}>
      <span id="label" class="label">${this.label}</span>
      <div role="group" aria-labelledby="label" aria-describedby=${described || nothing}>
        <hp-seg
          .options=${this.options}
          .value=${this.text}
          .label=${this.label}
          ?disabled=${this.disabled}
          local
          @change=${this.onSeg}
        ></hp-seg>
      </div>
      ${this.help ? html`<p id="help" class="help">${this.help}</p>` : nothing}${
        invalid ? html`<p id="problem" class="problem">${this.problems.map(p => html`<span>${p}</span>`)}</p>` : nothing
      }
    </div>`;
  }

  // the kit's switch row: the label is its heading and the help its line; the problem is said with the switch's name, since a switch has no description to point at across the row's root
  private renderSwitch(invalid: boolean) {
    return html`<div class="field" ?data-invalid=${invalid}>
      <hp-switch-row
        .heading=${this.label}
        .line=${this.help}
        .label=${invalid ? `${this.label}. ${this.problems.join(' ')}` : this.label}
        .checked=${this.value === true}
        ?disabled=${this.disabled}
        local
        @change=${this.onSwitch}
      ></hp-switch-row>
      ${invalid ? html`<p id="problem" class="problem">${this.problems.map(p => html`<span>${p}</span>`)}</p>` : nothing}
    </div>`;
  }

  // a list of entity ids: the list names each by its display name; Add opens a picker of the ones not in it yet
  private renderEntities(invalid: boolean, described: string) {
    const ids = (Array.isArray(this.value) ? this.value : []) as string[];
    const items = ids.map(id => ({key: id, label: this.entities.find(o => o.id === id)?.name ?? id}));
    return html`<div class="field" ?data-invalid=${invalid}>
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

  private readonly onSeg = (e: CustomEvent<SegChangeDetail>): void => {
    e.stopPropagation();
    this.say(e.detail.value);
  };

  private readonly onSwitch = (e: CustomEvent<SwitchChangeDetail>): void => {
    e.stopPropagation();
    this.say(e.detail.checked);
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
