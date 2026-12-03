// <hp-adaptive-lighting-field>: House settings' Adaptive Lighting field (spec 42, Install 12): a row for each area the config maps to an Adaptive Lighting switch, the area a native select and the
// switch the kit's `<hp-entity-picker>` over the switches the Adaptive Lighting provider recognises, a Remove on each row and an Add that maps the next area not mapped yet.
// Pattern: humble object (Meszaros, xUnit Test Patterns), a controlled component: `value` (the option's map), the areas, the switches, the words and `disabled` down; one `field-change`
// `{path: 'adaptive_lighting_areas', value}` up, the event `<hp-config-form>` says for its own fields, so its owner applies it the same way. The map keeps the rows' order; an area the house no longer
// has lights in stays a row under its id until it is removed. The last row removed takes the option away.
// Must not: read Home Assistant or the config itself (the sheet hands it the areas and the switches), decide which switch is Adaptive Lighting's (`alSwitches` does), keep a value, or import a feature.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import type {LitArea} from '../providers/light-areas.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import type {PickerChangeDetail} from '../ui/entity-picker.ts';
import '../ui/entity-picker.ts'; // defines <hp-entity-picker>
import type {PickerOption} from '../ui/picker-options.ts';
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import ownCss from './adaptive-lighting-field.element.css?inline';

/** The field's words, already in the reader's language. */
export interface AdaptiveLightingWords {
  area: string;
  switch: string;
  add: string;
  none: string;
  /** The Remove button of a row, by the area's name. */
  remove: (area: string) => string;
}

const NO_WORDS: AdaptiveLightingWords = {area: '', switch: '', add: '', none: '', remove: () => ''};

export class AdaptiveLightingField extends LitElement {
  static override properties = {
    value: {attribute: false},
    areas: {attribute: false},
    switches: {attribute: false},
    label: {},
    help: {},
    problems: {attribute: false},
    words: {attribute: false},
    disabled: {type: Boolean, reflect: true},
  };
  /** The option as the draft holds it: an area's id to its switch's. */
  declare value: Readonly<Record<string, string>>;
  /** The areas a row may name: those that have lights. */
  declare areas: readonly LitArea[];
  /** The switches a row may pick. */
  declare switches: readonly PickerOption[];
  declare label: string;
  declare help: string;
  declare problems: readonly string[];
  declare words: AdaptiveLightingWords;
  /** Read-only: the YAML source. */
  declare disabled: boolean;

  static override styles = [common, button, unsafeCSS(forShadow(ownCss))];

  constructor() {
    super();
    this.value = {};
    this.areas = [];
    this.switches = [];
    this.label = '';
    this.help = '';
    this.problems = [];
    this.words = NO_WORDS;
    this.disabled = false;
    new AppearanceConsumer(this);
  }

  private get rows(): [string, string][] {
    return Object.entries(this.value ?? {}).map(([area, id]) => [area, typeof id === 'string' ? id : '']);
  }

  private nameOf(area: string): string {
    return this.areas.find(a => a.id === area)?.name ?? area;
  }

  protected override render() {
    const rows = this.rows;
    const used = new Set(rows.map(([area]) => area));
    const free = this.areas.filter(a => !used.has(a.id));
    const described = [this.help ? 'help' : '', this.problems.length ? 'problem' : ''].filter(Boolean).join(' ');
    return html`<div class="al" ?data-invalid=${this.problems.length > 0}>
      <span id="label" class="label">${this.label}</span>
      <div role="group" aria-labelledby="label" aria-describedby=${described || nothing}>
        ${
          rows.length === 0
            ? html`<p class="none">${this.words.none}</p>`
            : html`<ul role="list">
                ${repeat(
                  rows,
                  ([area]) => area,
                  ([area, id], index) =>
                    html`<li>
                      <label class="area">
                        <span>${this.words.area}</span>
                        <select data-index=${index} ?disabled=${this.disabled} @change=${this.onArea}>
                          ${[{id: area, name: this.nameOf(area)}, ...free].map(
                            a => html`<option value=${a.id} ?selected=${a.id === area}>${a.name}</option>`,
                          )}
                        </select>
                      </label>
                      <hp-entity-picker
                        .options=${this.switches}
                        .value=${id}
                        .label=${this.words.switch}
                        .disabled=${this.disabled}
                        data-index=${index}
                        @change=${this.onSwitch}
                      ></hp-entity-picker>
                      <button
                        type="button"
                        class="abtn remove"
                        data-index=${index}
                        ?disabled=${this.disabled}
                        @click=${this.onRemove}
                      >
                        ${this.words.remove(this.nameOf(area))}
                      </button>
                    </li>`,
                )}
              </ul>`
        }
        <button type="button" class="abtn add" ?disabled=${this.disabled || free.length === 0} @click=${this.onAdd}>
          ${this.words.add}
        </button>
      </div>
      ${this.help ? html`<p id="help" class="help">${this.help}</p>` : nothing}
      ${
        this.problems.length
          ? html`<p id="problem" class="problem">${this.problems.map(p => html`<span>${p}</span>`)}</p>`
          : nothing
      }
    </div>`;
  }

  private readonly onArea = (e: Event): void => {
    const select = e.currentTarget as HTMLSelectElement;
    const at = Number(select.dataset.index);
    this.say(this.rows.map(([area, id], i) => [i === at ? select.value : area, id]));
  };

  private readonly onSwitch = (e: CustomEvent<PickerChangeDetail>): void => {
    e.stopPropagation();
    const at = Number((e.currentTarget as HTMLElement).dataset.index);
    this.say(this.rows.map(([area, id], i) => [area, i === at ? e.detail.value : id]));
  };

  private readonly onRemove = (e: Event): void => {
    const at = Number((e.currentTarget as HTMLElement).dataset.index);
    this.say(this.rows.filter((_, i) => i !== at));
  };

  // a new row for the first area that has lights and no row yet, its switch still to pick
  private readonly onAdd = (): void => {
    const used = new Set(this.rows.map(([area]) => area));
    const next = this.areas.find(a => !used.has(a.id));
    if (next) this.say([...this.rows, [next.id, '']]);
  };

  private say(rows: readonly (readonly [string, string])[]): void {
    const value = Object.fromEntries(rows);
    this.dispatchEvent(
      new CustomEvent('field-change', {
        bubbles: true,
        composed: true,
        detail: {path: 'adaptive_lighting_areas', value},
      }),
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-adaptive-lighting-field': AdaptiveLightingField;
  }
}

if (!customElements.get('hp-adaptive-lighting-field'))
  customElements.define('hp-adaptive-lighting-field', AdaptiveLightingField);
