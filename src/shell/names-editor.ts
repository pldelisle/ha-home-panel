// <hp-names-editor>: House settings' Names section (spec 42, Install 13): the `names` option as one table per language the panel has (English, then French), a row per thing renamed in that language with a
// picker of the house's areas, devices and entities (each under the name Home Assistant gives it) and the name the panel shows for it, and Remove; Add opens the picker over the things that language has not
// renamed yet and starts the new row from the thing's own name.
// Pattern: controlled component over a humble object (Meszaros, xUnit Test Patterns), as `<hp-rooms-editor>` is: `value` (the draft's `names` as it is), the things a row may rename, the problems and `disabled`
// down; one `field-change` `{path: 'names', value}` up, the event `<hp-config-form>` says for its own fields. The edits are `src/core/name-entries.ts`'s: a row of one language never touches the thing's name in
// the other, and a thing left with no name goes. `focusPath` puts the focus at a thing's row, for the config card's link.
// Must not: read Home Assistant or the config itself (the sheet hands it the things), resolve a name (the store's resolver does), keep a value, check one, save, or import a feature.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {
  NAME_LANGUAGES,
  nameRows,
  removeName,
  renameThing,
  setName,
  type NameLanguage,
  type NameTarget,
} from '../core/name-entries.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {tabStops} from '../ui/controllers/focus-containment.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import type {PickerChangeDetail} from '../ui/entity-picker.ts';
import '../ui/entity-picker.ts'; // defines <hp-entity-picker>
import type {FieldChangeDetail} from '../ui/field.ts';
import '../ui/field.ts'; // defines <hp-field>
import {ico} from '../ui/icons.ts';
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import ownCss from './names-editor.element.css?inline';

/** A problem of the option, at its place (`names.light.kitchen_island.fr`) and in words. */
export interface NameProblem {
  path: string;
  text: string;
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-names-editor': NamesEditor;
  }
}

export class NamesEditor extends LitElement {
  static override properties = {
    value: {attribute: false},
    targets: {attribute: false},
    label: {},
    help: {},
    problems: {attribute: false},
    disabled: {type: Boolean, reflect: true},
    adding: {state: true},
  };
  /** The draft's `names` as it is: undefined when nothing is renamed. */
  declare value: unknown;
  /** What a row may rename: the areas, the devices and the entities, each with the name Home Assistant gives it. */
  declare targets: readonly NameTarget[];
  declare label: string;
  declare help: string;
  /** What is wrong with the option, at its place. */
  declare problems: readonly NameProblem[];
  /** Read-only: the YAML source. */
  declare disabled: boolean;
  /** The language whose picker Add opened, or null. */
  declare private adding: NameLanguage | null;

  static override styles = [common, button, unsafeCSS(forShadow(ownCss))];

  private readonly store = new StoreController(this, {ids: () => []});

  constructor() {
    super();
    this.value = undefined;
    this.targets = [];
    this.label = '';
    this.help = '';
    this.problems = [];
    this.disabled = false;
    this.adding = null;
    new AppearanceConsumer(this);
  }

  /** What a thing is called in Home Assistant: its name there, else its key (a name the house typed, or an id Home Assistant lacks). */
  private haName(key: string): string {
    return this.targets.find(o => o.id === key)?.name ?? key;
  }

  /** The problems of a thing's row in a language: those at the thing, or at its name in that language. */
  private problemsOf(key: string, language: NameLanguage): string[] {
    const at = `names.${key}`;
    return this.problems.filter(p => p.path === at || p.path === `${at}.${language}`).map(p => p.text);
  }

  /** The problems no row shows: those of the option as a whole, and of a thing no table lists. */
  private get own(): readonly NameProblem[] {
    const shown = NAME_LANGUAGES.flatMap(language =>
      nameRows(this.value, language).flatMap(row => [`names.${row.key}`, `names.${row.key}.${language}`]),
    );
    return this.problems.filter(p => !shown.includes(p.path));
  }

  protected override render() {
    const own = this.own;
    const described = [this.help ? 'help' : '', own.length ? 'problem' : ''].filter(Boolean).join(' ');
    return html`<div class="names" ?data-invalid=${own.length > 0}>
      <span id="label" class="label">${this.label}</span>
      <div class="tables" role="group" aria-labelledby="label" aria-describedby=${described || nothing}>
        ${NAME_LANGUAGES.map(language => this.renderTable(language))}
      </div>
      ${this.help ? html`<p id="help" class="help">${this.help}</p>` : nothing}
      ${own.length ? html`<p id="problem" class="problem">${own.map(p => html`<span>${p.text}</span>`)}</p>` : nothing}
    </div>`;
  }

  private renderTable(language: NameLanguage) {
    const {t} = this.store.store;
    const rows = nameRows(this.value, language);
    const listed = new Set(rows.map(r => r.key));
    const unlisted = this.targets.filter(o => !listed.has(o.id));
    const heading = `names-${language}`;
    return html`<section class="table" data-language=${language} aria-labelledby=${heading}>
      <h4 id=${heading}>${t(`houseSettings.names.language.${language}`)}</h4>
      ${rows.length === 0 ? html`<p class="none">${t('houseSettings.names.none')}</p>` : nothing}
      <ul role="list">
        ${repeat(
          rows,
          row => row.key,
          row => {
            const problems = this.problemsOf(row.key, language);
            const shown = row.name.trim() || this.haName(row.key);
            // the thing may be changed to one this language has not renamed yet
            const options = this.targets.filter(o => o.id === row.key || !listed.has(o.id));
            return html`<li class="row" data-key=${row.key}>
              <hp-entity-picker
                class="thing"
                .options=${options}
                .value=${row.key}
                .label=${t('houseSettings.names.thing')}
                ?disabled=${this.disabled}
                @change=${(e: CustomEvent<PickerChangeDetail>) => {
                  e.stopPropagation();
                  this.say(renameThing(this.value, language, row.key, e.detail.value));
                }}
              ></hp-entity-picker>
              <hp-field
                class="name"
                .kind=${'text'}
                .label=${t(`houseSettings.names.name.${language}`)}
                .help=${t('houseSettings.names.haName', {name: this.haName(row.key)})}
                .value=${row.name}
                .problems=${problems}
                ?disabled=${this.disabled}
                @change=${(e: CustomEvent<FieldChangeDetail>) => {
                  e.stopPropagation();
                  this.say(
                    setName(this.value, language, row.key, typeof e.detail.value === 'string' ? e.detail.value : ''),
                  );
                }}
              ></hp-field>
              <button
                type="button"
                class="remove"
                aria-label=${t('form.list.remove', {name: shown})}
                ?disabled=${this.disabled}
                @click=${() => this.say(removeName(this.value, language, row.key))}
              >
                ${ico('minus', 18)}
              </button>
            </li>`;
          },
        )}
      </ul>
      ${
        this.adding === language && !this.disabled
          ? html`<hp-entity-picker
              class="adder"
              .options=${unlisted}
              .label=${t('houseSettings.names.addPick')}
              @change=${(e: CustomEvent<PickerChangeDetail>) => this.onAdded(e, language)}
            ></hp-entity-picker>`
          : html`<button type="button" class="abtn add" ?disabled=${this.disabled} @click=${() => this.onAdd(language)}>
              ${t(`houseSettings.names.add.${language}`)}
            </button>`
      }
    </section>`;
  }

  /** Puts the focus at the row of the thing `path` names (`names.light.kitchen_island.fr`), in its language's table when it names one; false when no row has it. */
  focusPath(path: string): boolean {
    const language = path.split('.').at(-1);
    const rows = [...this.renderRoot.querySelectorAll<HTMLElement>('.row')].filter(
      r => path === `names.${r.dataset.key}` || path.startsWith(`names.${r.dataset.key}.`),
    );
    const row = rows.find(r => r.closest<HTMLElement>('.table')?.dataset.language === language) ?? rows[0];
    const stop = row ? tabStops(row.querySelector('hp-field.name') ?? row)[0] : undefined;
    stop?.focus();
    return stop !== undefined;
  }

  private onAdd(language: NameLanguage): void {
    this.adding = language;
    void this.updateComplete.then(async () => {
      const picker = this.renderRoot.querySelector<HTMLElement & {updateComplete: Promise<unknown>}>(
        'hp-entity-picker.adder',
      );
      await picker?.updateComplete;
      picker?.focus();
    });
  }

  // the thing picked starts its row under its own name, and the focus goes to that name; nothing picked (Clear) closes the picker
  private onAdded(e: CustomEvent<PickerChangeDetail>, language: NameLanguage): void {
    e.stopPropagation();
    this.adding = null;
    const key = e.detail.value;
    if (!key) return;
    this.say(setName(this.value, language, key, this.haName(key)));
    requestAnimationFrame(() => void this.updateComplete.then(() => this.focusPath(`names.${key}.${language}`)));
  }

  // the whole option as it is now; the owner's `setAt` takes an empty one away
  private say(value: unknown): void {
    this.dispatchEvent(
      new CustomEvent('field-change', {bubbles: true, composed: true, detail: {path: 'names', value}}),
    );
  }
}

if (!customElements.get('hp-names-editor')) customElements.define('hp-names-editor', NamesEditor);
