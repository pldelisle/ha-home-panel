// <hp-device-list-field>: House settings' Hide and Show of the device tiles (spec 42, Install 12): the option's entries as the kit's `<hp-reorder-list>`, each named by its device and its id, or by its glob
// and how many devices the glob matches; Add opens the kit's `<hp-entity-picker>` over the entities the device tiles choose among and, for Hide, a box for a glob such as `switch.plug_*` with its count as it is typed.
// Pattern: humble object (Meszaros, xUnit Test Patterns), a controlled component: `path`, `value`, the options, the counter, the words and `disabled` down; one `field-change` `{path, value}` up, the event
// `<hp-config-form>` says for its own fields, so its owner applies it the same way. The count is the owner's (`matchCount` over `deviceCandidates`, src/providers/entity-kinds.ts).
// Must not: read Home Assistant or the config itself, match a glob itself, keep the option's value (only what is typed in the glob box), save, or import a feature.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {live} from 'lit/directives/live.js';
import {repeat} from 'lit/directives/repeat.js';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import type {PickerChangeDetail} from '../ui/entity-picker.ts';
import '../ui/entity-picker.ts'; // defines <hp-entity-picker>
import type {PickerOption} from '../ui/picker-options.ts';
import type {MoveDetail, RemoveDetail, ReorderItem} from '../ui/reorder-list.ts';
import '../ui/reorder-list.ts'; // defines <hp-reorder-list>
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import ownCss from './device-list-field.element.css?inline';

/** The field's words, already in the reader's language. */
export interface DeviceListWords {
  pick: string;
  globLabel: string;
  globHelp: string;
  globAdd: string;
  /** How many devices a glob matches, as a line. */
  matches: (count: number) => string;
}

const NO_WORDS: DeviceListWords = {pick: '', globLabel: '', globHelp: '', globAdd: '', matches: () => ''};

/** A list as the config reads it: a lone value stands for a list of one, and nothing for an empty list. */
const asList = (v: unknown): string[] =>
  (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]).filter((e): e is string => typeof e === 'string');

export class DeviceListField extends LitElement {
  static override properties = {
    path: {},
    value: {attribute: false},
    options: {attribute: false},
    count: {attribute: false},
    globs: {type: Boolean},
    label: {},
    help: {},
    problems: {attribute: false},
    words: {attribute: false},
    disabled: {type: Boolean, reflect: true},
    adding: {state: true},
    glob: {state: true},
  };
  /** The option's place: `devices.hide` or `devices.show`. */
  declare path: string;
  /** The option as the draft holds it. */
  declare value: unknown;
  /** The entities the picker lists: those the device tiles choose among. */
  declare options: readonly PickerOption[];
  /** How many of those devices an entry matches. */
  declare count: (pattern: string) => number;
  /** The option takes globs (Hide): Add has a box for one. */
  declare globs: boolean;
  declare label: string;
  declare help: string;
  declare problems: readonly string[];
  declare words: DeviceListWords;
  /** Read-only: the YAML source. */
  declare disabled: boolean;
  /** Add was pressed: the picker and the glob box show under the list. */
  declare adding: boolean;
  /** What the glob box holds. */
  declare glob: string;

  static override styles = [common, button, unsafeCSS(forShadow(ownCss))];

  constructor() {
    super();
    this.path = '';
    this.value = undefined;
    this.options = [];
    this.count = () => 0;
    this.globs = false;
    this.label = '';
    this.help = '';
    this.problems = [];
    this.words = NO_WORDS;
    this.disabled = false;
    this.adding = false;
    this.glob = '';
    new AppearanceConsumer(this);
  }

  private nameOf(entry: string): string | null {
    return this.options.find(o => o.id === entry)?.name ?? null;
  }

  protected override render() {
    const entries = asList(this.value);
    const items: ReorderItem[] = entries.map(e => ({key: e, label: this.nameOf(e) ?? e, own: true}));
    const described = [this.help ? 'help' : '', this.problems.length ? 'problem' : ''].filter(Boolean).join(' ');
    const typed = this.glob.trim();
    return html`<div class="devices" ?data-invalid=${this.problems.length > 0}>
      <span id="label" class="label">${this.label}</span>
      <div role="group" aria-labelledby="label" aria-describedby=${described || nothing}>
        <hp-reorder-list
          .items=${items}
          .label=${this.label}
          .disabled=${this.disabled}
          @move=${this.onMove}
          @remove=${this.onRemove}
          @add=${this.onAdd}
        >
          ${repeat(
            entries,
            e => e,
            e => {
              const name = this.nameOf(e);
              return html`<span slot=${e} class="entry"
                ><b>${name ?? e}</b><small>${e.includes('*') ? this.words.matches(this.count(e)) : e}</small></span
              >`;
            },
          )}
        </hp-reorder-list>
        ${
          this.adding && !this.disabled
            ? html`<div class="adders">
                <hp-entity-picker
                  .options=${this.options.filter(o => !entries.includes(o.id))}
                  .label=${this.words.pick}
                  @change=${this.onPicked}
                ></hp-entity-picker>
                ${
                  this.globs
                    ? html`<form class="glob" @submit=${this.onGlob}>
                        <label for="glob" class="label">${this.words.globLabel}</label>
                        <div class="row">
                          <input
                            id="glob"
                            type="text"
                            autocomplete="off"
                            spellcheck="false"
                            placeholder="switch.plug_*"
                            aria-describedby="globhelp globcount"
                            .value=${live(this.glob)}
                            @input=${this.onType}
                          />
                          <button type="submit" class="abtn" ?disabled=${typed === '' || entries.includes(typed)}>
                            ${this.words.globAdd}
                          </button>
                        </div>
                        <p id="globcount" class="count" aria-live="polite">
                          ${typed ? this.words.matches(this.count(typed)) : ''}
                        </p>
                        <p id="globhelp" class="help">${this.words.globHelp}</p>
                      </form>`
                    : nothing
                }
              </div>`
            : nothing
        }
      </div>
      ${this.help ? html`<p id="help" class="help">${this.help}</p>` : nothing}
      ${
        this.problems.length
          ? html`<p id="problem" class="problem">${this.problems.map(p => html`<span>${p}</span>`)}</p>`
          : nothing
      }
    </div>`;
  }

  private say(value: readonly string[]): void {
    this.dispatchEvent(
      new CustomEvent('field-change', {bubbles: true, composed: true, detail: {path: this.path, value}}),
    );
  }

  private readonly onMove = (e: CustomEvent<MoveDetail>): void => {
    e.stopPropagation();
    const next = asList(this.value);
    next.splice(e.detail.to, 0, ...next.splice(e.detail.from, 1));
    this.say(next);
  };

  private readonly onRemove = (e: CustomEvent<RemoveDetail>): void => {
    e.stopPropagation();
    this.say(asList(this.value).filter(entry => entry !== e.detail.key));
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

  private readonly onPicked = (e: CustomEvent<PickerChangeDetail>): void => {
    e.stopPropagation();
    if (!e.detail.value) return;
    this.adding = false;
    this.say([...asList(this.value), e.detail.value]);
  };

  private readonly onType = (e: Event): void => {
    this.glob = (e.currentTarget as HTMLInputElement).value;
  };

  private readonly onGlob = (e: Event): void => {
    e.preventDefault();
    const typed = this.glob.trim();
    const entries = asList(this.value);
    if (!typed || entries.includes(typed)) return;
    this.glob = '';
    this.adding = false;
    this.say([...entries, typed]);
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-device-list-field': DeviceListField;
  }
}

if (!customElements.get('hp-device-list-field')) customElements.define('hp-device-list-field', DeviceListField);
