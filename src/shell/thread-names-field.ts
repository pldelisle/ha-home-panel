// <hp-thread-names-field>: House settings' names for the Thread border routers the integration can only give as an address (spec 56, `network.thread.names`): a row for each name, its address (the last 16 hex
// digits) over a box to rename it and a Remove button, and a small form to add one.
// Pattern: humble object (Meszaros, xUnit Test Patterns), a controlled component like `<hp-device-list-field>`: `path`, `value`, the words and `disabled` down; one `field-change` `{path, value}` up, which
// its owner applies as it does for the form's own fields. The Thread sheet's Name button writes the same option (`ConfigEditEvent`), so the two never disagree about where a name is kept.
// Must not: read Home Assistant or the config itself, save, keep the option's value (only what is typed in the add form), reduce an address any other way than `threadAddress`, or import a feature.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {live} from 'lit/directives/live.js';
import {repeat} from 'lit/directives/repeat.js';
import {threadAddress} from '../core/config.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import ownCss from './thread-names-field.element.css?inline';

/** The field's words, already in the reader's language. */
export interface ThreadNamesWords {
  address: string;
  name: string;
  add: string;
  remove: string;
}

const NO_WORDS: ThreadNamesWords = {address: '', name: '', add: '', remove: ''};

/** The option as the config holds it: the names by address; anything else is no names. */
const namesOf = (value: unknown): Record<string, string> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(
        Object.entries(value as Record<string, unknown>).filter(
          (entry): entry is [string, string] => typeof entry[1] === 'string',
        ),
      )
    : {};

export class ThreadNamesField extends LitElement {
  static override properties = {
    path: {},
    value: {attribute: false},
    label: {},
    help: {},
    problems: {attribute: false},
    words: {attribute: false},
    disabled: {type: Boolean, reflect: true},
    address: {state: true},
    name: {state: true},
  };
  /** The option's place: `network.thread.names`. */
  declare path: string;
  /** The option as the draft holds it. */
  declare value: unknown;
  declare label: string;
  declare help: string;
  declare problems: readonly string[];
  declare words: ThreadNamesWords;
  /** Read-only: the YAML source. */
  declare disabled: boolean;
  /** What the add form's address box holds. */
  declare address: string;
  /** What the add form's name box holds. */
  declare name: string;

  static override styles = [common, button, unsafeCSS(forShadow(ownCss))];

  constructor() {
    super();
    this.path = '';
    this.value = undefined;
    this.label = '';
    this.help = '';
    this.problems = [];
    this.words = NO_WORDS;
    this.disabled = false;
    this.address = '';
    this.name = '';
    new AppearanceConsumer(this);
  }

  protected override render() {
    const names = namesOf(this.value);
    const rows = Object.keys(names).sort();
    const described = [this.help ? 'help' : '', this.problems.length ? 'problem' : ''].filter(Boolean).join(' ');
    const address = threadAddress(this.address);
    const ready = address !== null && this.name.trim() !== '';
    return html`<div class="tn" ?data-invalid=${this.problems.length > 0}>
      <span id="label" class="tn-label">${this.label}</span>
      <div role="group" aria-labelledby="label" aria-describedby=${described || nothing}>
        <ul class="tn-list">
          ${repeat(
            rows,
            key => key,
            key =>
              html`<li class="tn-row">
                <code class="tn-address">${key}</code>
                <input
                  type="text"
                  class="tn-input"
                  autocomplete="off"
                  aria-label=${`${this.words.name}: ${key}`}
                  .value=${live(names[key] ?? '')}
                  ?disabled=${this.disabled}
                  @change=${(e: Event) => this.onRename(key, e)}
                />
                <button
                  type="button"
                  class="abtn"
                  data-address=${key}
                  ?disabled=${this.disabled}
                  @click=${this.onRemove}
                >
                  ${this.words.remove}
                </button>
              </li>`,
          )}
        </ul>
        ${
          this.disabled
            ? nothing
            : html`<form class="tn-add" @submit=${this.onAdd}>
                <input
                  type="text"
                  class="tn-input"
                  autocomplete="off"
                  spellcheck="false"
                  placeholder="3a1f2b4c5d6e7f80"
                  aria-label=${this.words.address}
                  .value=${live(this.address)}
                  @input=${this.onAddress}
                />
                <input
                  type="text"
                  class="tn-input"
                  autocomplete="off"
                  aria-label=${this.words.name}
                  .value=${live(this.name)}
                  @input=${this.onName}
                />
                <button type="submit" class="abtn" ?disabled=${!ready}>${this.words.add}</button>
              </form>`
        }
      </div>
      ${this.help ? html`<p id="help" class="tn-help">${this.help}</p>` : nothing}
      ${
        this.problems.length
          ? html`<p id="problem" class="tn-problem">${this.problems.map(p => html`<span>${p}</span>`)}</p>`
          : nothing
      }
    </div>`;
  }

  /** The option as one `field-change`; no names at all is the option left out. */
  private say(names: Record<string, string>): void {
    const value = Object.keys(names).length ? names : undefined;
    this.dispatchEvent(
      new CustomEvent('field-change', {bubbles: true, composed: true, detail: {path: this.path, value}}),
    );
  }

  private readonly onRename = (key: string, e: Event): void => {
    e.stopPropagation();
    const text = (e.target as HTMLInputElement).value.trim();
    const names = namesOf(this.value);
    // an emptied box takes the name away, as Remove does
    if (text === '') delete names[key];
    else names[key] = text;
    this.say(names);
  };

  private readonly onRemove = (e: Event): void => {
    const key = (e.currentTarget as HTMLElement).dataset.address ?? '';
    const names = namesOf(this.value);
    delete names[key];
    this.say(names);
  };

  private readonly onAddress = (e: Event): void => {
    this.address = (e.target as HTMLInputElement).value;
  };

  private readonly onName = (e: Event): void => {
    this.name = (e.target as HTMLInputElement).value;
  };

  private readonly onAdd = (e: Event): void => {
    e.preventDefault();
    const address = threadAddress(this.address);
    const name = this.name.trim();
    if (address === null || name === '') return;
    this.say({...namesOf(this.value), [address]: name});
    this.address = '';
    this.name = '';
  };
}

customElements.define('hp-thread-names-field', ThreadNamesField);

declare global {
  interface HTMLElementTagNameMap {
    'hp-thread-names-field': ThreadNamesField;
  }
}
