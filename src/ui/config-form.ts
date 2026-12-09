// <hp-config-form>: the kit's form: one section of a settings model drawn with the kit's field elements, saying each change once.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over a view model, events up (Lit docs, Events): `section` down, one `field-change` `{path, value}` up, where `path` is the field's own, as the model gave it.
// It holds no draft, checks nothing and saves nothing: the owner applies the change (`setAt(draft, path, value)`), checks the draft and hands the section back with the new values and problems. The model's
// shape is `form-view.ts`, which `formModel(...)`'s output (src/core/config-fields.ts) satisfies; the form does not import the config module. A section's subjects are drawn under their titles, each a card of rows
// (HIG, Lists and tables: an inset grouped list), a field handed what is in force while it holds nothing (`inForce`). A `readonly` form draws every field
// disabled (the YAML source's House settings). A `custom` field is a slot named by its path (`climate_station` is `slot="climate_station"`), for an element the owner brings. A `list` is the kit's
// `<hp-reorder-list>`, each element's own fields drawn in its row; a move, a remove or an add says the whole new list at the list's path, and an element's field says its own path (`pins[1].entity`).
// An entity field asks `entityOptions` for the options its domains and device classes allow (the owner closes over `pickerOptions`). `focusField(path)` puts the focus in the field a problem's place is at
// (the config card's link, Install 13): each field carries its path as `data-path`, and a custom field's element is asked first (`focusPath`), else its first tab stop takes it.
// Must not: keep a value, validate, save, import the shell, a feature or the config module, or read Home Assistant.
import {LitElement, html, nothing, unsafeCSS, type TemplateResult} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {tabStops} from './controllers/focus-containment.ts';
import configFormOwn from './config-form.element.css?inline';
import type {FieldChangeDetail} from './field.ts';
import type {FieldView, FormSection, GroupView, ItemView} from './form-view.ts';
import type {PickerFilter, PickerOption} from './picker-options.ts';
import type {MoveDetail, ReorderItem} from './reorder-list.ts';
import {common} from './styles/index.ts';
import {forShadow} from './styles/host.ts';
import './field.ts'; // defines <hp-field>
import './reorder-list.ts'; // defines <hp-reorder-list>

/** A field's value changed: where it is, and what it is now. */
export interface FieldChangeEvent {
  path: string;
  value: unknown;
}

/** A list as the config reads it: a lone value stands for a list of one, and nothing for an empty list. */
const asList = (v: unknown): unknown[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

/** An element the owner slots for a custom field may put the focus at a place under it itself (a row of its own), and says whether it did. */
export interface FocusesPath {
  focusPath(path: string): boolean;
}

/** Whether a field at `field` holds the place `path`: the field itself, or a key or an element under it. */
const covers = (field: string, path: string): boolean =>
  path === field || path.startsWith(`${field}.`) || path.startsWith(`${field}[`);

/** Every problem path a field's elements show themselves, so the list's own line does not say them twice. */
const shownBelow = (items: readonly ItemView[]): Set<string> => {
  const paths = new Set<string>();
  const walk = (f: FieldView): void => {
    if (f.field.kind === 'list') f.items?.forEach(i => i.fields.forEach(walk));
    else if (f.field.kind !== 'custom') f.problems.forEach(p => paths.add(p.path));
  };
  items.forEach(i => i.fields.forEach(walk));
  return paths;
};

/** The words a list's row is named by (its buttons say them): a list of values says the value; a block says its first text, else its first entity, else its place. */
const rowName = (list: FieldView, item: ItemView): string => {
  const said = (kind: string) =>
    item.fields.find(f => f.field.kind === kind && typeof f.value === 'string' && f.value.trim() !== '')?.value;
  const name = said('text') ?? said('entity');
  return typeof name === 'string' ? name : `${list.label} ${item.index + 1}`;
};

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
    return html`<div class="form" role="group" aria-label=${section.title}>
      ${repeat(
        section.groups,
        g => g.id ?? '',
        g => this.renderGroup(g),
      )}
    </div>`;
  }

  private renderGroup(group: GroupView) {
    const fields = this.renderFields(group.fields);
    if (!group.title) return html`<div class="fields cf-card">${fields}</div>`;
    return html`<section class="group" aria-labelledby="g-${group.id}">
      <h3 id="g-${group.id}" class="title">${group.title}</h3>
      <div class="fields cf-card">${fields}</div>
    </section>`;
  }

  private renderFields(fields: readonly FieldView[]): unknown {
    return repeat(
      fields,
      f => f.path,
      f => this.renderField(f),
    );
  }

  private renderField(f: FieldView): TemplateResult {
    const {field} = f;
    if (field.kind === 'custom')
      return html`<div class="custom" data-path=${f.path}><slot name=${f.path}></slot></div>`;
    if (field.kind === 'list') return this.renderList(f);
    const picks = field.kind === 'entity' || field.kind === 'entities';
    return html`<hp-field
      data-path=${f.path}
      .kind=${field.kind}
      .label=${f.label}
      .help=${f.help}
      .problems=${f.problems.map(p => p.text)}
      .value=${f.value}
      .inForce=${f.inForce}
      .unit=${field.kind === 'number' ? field.unit : undefined}
      .min=${field.kind === 'number' ? field.min : undefined}
      .max=${field.kind === 'number' ? field.max : undefined}
      .step=${field.kind === 'number' ? field.step : undefined}
      .options=${field.kind === 'choice' ? (f.options ?? []) : []}
      .entities=${picks ? this.entityOptions({domains: field.domains ?? [], deviceClasses: field.deviceClasses ?? []}) : []}
      ?disabled=${this.readonly}
      @change=${(e: CustomEvent<FieldChangeDetail>) => {
        e.stopPropagation();
        this.say(f.path, e.detail.value);
      }}
    ></hp-field>`;
  }

  // a list: its label, the rows (each element's fields in its row, named by its value or its first text), Add, and its help and the problems its elements do not say
  private renderList(f: FieldView): TemplateResult {
    const items = f.items ?? [];
    const below = shownBelow(items);
    const own = f.problems.filter(p => !below.has(p.path));
    const id = `l-${f.path}`;
    const rows: ReorderItem[] = items.map(item => ({key: String(item.index), label: rowName(f, item), own: true}));
    return html`<div class="listfield" data-path=${f.path} ?data-invalid=${own.length > 0}>
      <span id="${id}-label" class="label">${f.label}</span>
      <div
        role="group"
        aria-labelledby="${id}-label"
        aria-describedby=${
          [f.help ? `${id}-help` : '', own.length ? `${id}-problem` : ''].filter(Boolean).join(' ') || nothing
        }
      >
        <hp-reorder-list
          .items=${rows}
          .label=${f.label}
          ?disabled=${this.readonly}
          @move=${(e: CustomEvent<MoveDetail>) => this.moveIn(e, f)}
          @remove=${(e: CustomEvent<{key: string}>) => this.removeIn(e, f)}
          @add=${(e: Event) => this.addTo(e, f)}
        >
          ${repeat(
            items,
            item => item.index,
            item => html`<div slot=${String(item.index)} class="item">${this.renderFields(item.fields)}</div>`,
          )}
        </hp-reorder-list>
      </div>
      ${f.help ? html`<p id="${id}-help" class="help">${f.help}</p>` : nothing}${
        own.length
          ? html`<p id="${id}-problem" class="problem">${own.map(p => html`<span>${p.text}</span>`)}</p>`
          : nothing
      }
    </div>`;
  }

  /**
   * Puts the focus in the field that holds `path` (the deepest one drawn), else in the section's first field, and brings it into view; a custom field's element puts it at the place
   * itself when it can. False when the section draws nothing that takes the focus.
   */
  focusField(path: string): boolean {
    const fields = [...this.renderRoot.querySelectorAll<HTMLElement>('[data-path]')];
    const field =
      fields
        .filter(f => covers(f.dataset.path ?? '', path))
        .sort((a, b) => (b.dataset.path ?? '').length - (a.dataset.path ?? '').length)[0] ?? fields[0];
    if (!field) return false;
    field.scrollIntoView({block: 'center'});
    const own = field.classList.contains('custom') ? field.querySelector('slot')?.assignedElements()[0] : undefined;
    if (own && 'focusPath' in own && (own as unknown as FocusesPath).focusPath(path)) return true;
    const stop = tabStops(own ?? field)[0];
    stop?.focus();
    return stop !== undefined;
  }

  private moveIn(e: CustomEvent<MoveDetail>, f: FieldView): void {
    e.stopPropagation();
    const list = [...asList(f.value)];
    list.splice(e.detail.to, 0, ...list.splice(e.detail.from, 1));
    this.say(f.path, list);
  }

  private removeIn(e: CustomEvent<{key: string}>, f: FieldView): void {
    e.stopPropagation();
    const at = Number(e.detail.key);
    this.say(
      f.path,
      asList(f.value).filter((_, i) => i !== at),
    );
  }

  // a new element at the end: an empty block for a list of blocks (its descriptor's `of` is a list), an empty value otherwise
  private addTo(e: Event, f: FieldView): void {
    e.stopPropagation();
    this.say(f.path, [...asList(f.value), Array.isArray(f.field.of) ? {} : '']);
  }

  private say(path: string, value: unknown): void {
    this.dispatchEvent(
      new CustomEvent<FieldChangeEvent>('field-change', {bubbles: true, composed: true, detail: {path, value}}),
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-config-form': HpConfigForm;
  }
}

if (!customElements.get('hp-config-form')) customElements.define('hp-config-form', HpConfigForm);
