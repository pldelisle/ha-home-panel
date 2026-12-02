// <hp-config-form>: the kit's form: one section of a settings model drawn with the kit's field elements, saying each change once.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over a view model, events up (Lit docs, Events): `section` down, one `field-change` `{path, value}` up, where `path` is the field's own, as the model gave it.
// It holds no draft, checks nothing and saves nothing: the owner applies the change, checks the draft and hands the section back with the new values and problems. The model's shape is `form-view.ts`, which #732's
// `formModel(...)` output must satisfy; the form does not import the config schema. A `readonly` form draws every field disabled (the YAML source's House settings). A `custom` field is a slot named by its path
// (`['people', 'photo']` is `slot="people.photo"`), for an element the owner brings. An entity field asks `entityOptions` for the options its domains and device classes allow (the owner closes over `pickerOptions`).
// Must not: keep a value, validate, save, import the shell, a feature or the config module, or read Home Assistant.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import configFormOwn from './config-form.element.css?inline';
import type {FieldChangeDetail} from './field.ts';
import {fieldKey, type FieldPath, type FormField, type FormSection} from './form-view.ts';
import type {PickerFilter, PickerOption} from './picker-options.ts';
import {common} from './styles/index.ts';
import {forShadow} from './styles/host.ts';
import './field.ts'; // defines <hp-field>

/** A field's value changed: where it is, and what it is now. */
export interface FieldChangeEvent {
  path: FieldPath;
  value: unknown;
}

export class HpConfigForm extends LitElement {
  static override properties = {
    section: {attribute: false},
    readonly: {type: Boolean, reflect: true},
    entityOptions: {attribute: false},
  };
  /** The section to draw, from the model. */
  declare section: FormSection | undefined;
  /** Every field is drawn disabled. */
  declare readonly: boolean;
  /** The entities an entity field may pick from, for its domains and device classes. */
  declare entityOptions: (filter: PickerFilter) => readonly PickerOption[];

  static override styles = [common, unsafeCSS(forShadow(configFormOwn))];

  constructor() {
    super();
    this.section = undefined;
    this.readonly = false;
    this.entityOptions = () => [];
    new AppearanceConsumer(this);
  }

  protected override render() {
    const section = this.section;
    if (!section) return nothing;
    return html`<div class="form" role="group" aria-label=${section.label}>
      ${repeat(
        section.fields,
        f => fieldKey(f.path),
        f => this.renderField(f),
      )}
    </div>`;
  }

  private renderField(f: FormField) {
    if (f.kind === 'custom') return html`<div class="custom"><slot name=${fieldKey(f.path)}></slot></div>`;
    return html`<hp-field
      .kind=${f.kind}
      .label=${f.label}
      .help=${f.help}
      .problems=${f.problems}
      .value=${f.value}
      .unit=${f.kind === 'number' ? f.unit : undefined}
      .min=${f.kind === 'number' ? f.min : undefined}
      .max=${f.kind === 'number' ? f.max : undefined}
      .step=${f.kind === 'number' ? f.step : undefined}
      .options=${f.kind === 'choice' ? f.options : []}
      .entities=${f.kind === 'entity' || f.kind === 'entities' ? this.entityOptions(f) : []}
      ?disabled=${this.readonly}
      @change=${(e: CustomEvent<FieldChangeDetail>) => this.say(f, e)}
    ></hp-field>`;
  }

  private say(field: FormField, e: CustomEvent<FieldChangeDetail>): void {
    e.stopPropagation();
    this.dispatchEvent(
      new CustomEvent<FieldChangeEvent>('field-change', {
        bubbles: true,
        composed: true,
        detail: {path: field.path, value: e.detail.value},
      }),
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-config-form': HpConfigForm;
  }
}

if (!customElements.get('hp-config-form')) customElements.define('hp-config-form', HpConfigForm);
