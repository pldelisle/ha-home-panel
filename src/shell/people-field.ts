// <hp-people-field>: House settings' People field (spec 42, Install 9): every person of Home Assistant and every configured first name, a check box each for who's home, in the order who's home shows them.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `personChoices` (src/providers/people.ts), a controlled component: `choices`, the words and `disabled` down; one `field-change` `{path: 'people', value}` up,
// the event `<hp-config-form>` says for its own fields, so its owner applies it the same way. The order is the kit's `<hp-reorder-list>` (`fixed`: no Remove and no Add), whose rows hold the check boxes.
// The `people` option holds first names, so the field maps between them and the entities: a check, an uncheck or a move says the first names of the rows checked, in order, and a configured name no entity has stays a row, checked,
// until it is unchecked. The last row checked cannot be unchecked: an empty list is no option, and who's home would show everyone.
// Must not: read Home Assistant or the config itself (the sheet hands it the choices), keep a value, save, or import a feature.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {live} from 'lit/directives/live.js';
import {repeat} from 'lit/directives/repeat.js';
import type {PersonChoice} from '../providers/people.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import type {MoveDetail, ReorderItem} from '../ui/reorder-list.ts';
import '../ui/reorder-list.ts'; // defines <hp-reorder-list>
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import ownCss from './people-field.element.css?inline';

export class PeopleField extends LitElement {
  static override properties = {
    choices: {attribute: false},
    label: {},
    help: {},
    problems: {attribute: false},
    noEntity: {attribute: false},
    empty: {},
    disabled: {type: Boolean, reflect: true},
  };
  /** The rows, in order: the configured names, then the person entities not shown. */
  declare choices: readonly PersonChoice[];
  declare label: string;
  declare help: string;
  /** What is wrong with the option, worded. */
  declare problems: readonly string[];
  /** The line under a name that matches no person entity, already worded. */
  declare noEntity: string;
  /** What the field says when Home Assistant has no person and nothing is configured. */
  declare empty: string;
  /** Read-only: the YAML source. */
  declare disabled: boolean;

  static override styles = [common, unsafeCSS(forShadow(ownCss))];

  constructor() {
    super();
    this.choices = [];
    this.label = '';
    this.help = '';
    this.problems = [];
    this.noEntity = '';
    this.empty = '';
    this.disabled = false;
    new AppearanceConsumer(this);
  }

  protected override render() {
    const rows: ReorderItem[] = this.choices.map((c, index) => ({key: String(index), label: c.name, own: true}));
    const shown = this.choices.filter(c => c.shown).length;
    const described = [this.help ? 'help' : '', this.problems.length ? 'problem' : ''].filter(Boolean).join(' ');
    return html`<div class="people" ?data-invalid=${this.problems.length > 0}>
      <span id="label" class="label">${this.label}</span>
      <div role="group" aria-labelledby="label" aria-describedby=${described || nothing}>
        ${
          rows.length === 0
            ? html`<p class="none">${this.empty}</p>`
            : html`<hp-reorder-list
                .fixed=${true}
                .items=${rows}
                .label=${this.label}
                .disabled=${this.disabled}
                @move=${this.onMove}
              >
                ${repeat(
                  this.choices,
                  // a row is its person's: unchecked, it moves under the ones shown with its own box, so no box is left showing another person's state
                  c => c.id ?? `name:${c.name}`,
                  (c, index) =>
                    html`<label slot=${String(index)} class="person">
                      <input
                        type="checkbox"
                        .checked=${live(c.shown)}
                        ?disabled=${this.disabled || (c.shown && shown === 1)}
                        data-index=${index}
                        @change=${this.onCheck}
                      />
                      <span class="who"
                        ><b>${c.name}</b>${c.id === null ? html`<small>${this.noEntity}</small>` : nothing}</span
                      >
                    </label>`,
                )}
              </hp-reorder-list>`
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

  private readonly onCheck = (e: Event): void => {
    const box = e.currentTarget as HTMLInputElement;
    const at = Number(box.dataset.index);
    this.say(this.choices.map((c, i) => (i === at ? {...c, shown: box.checked} : c)));
  };

  private readonly onMove = (e: CustomEvent<MoveDetail>): void => {
    e.stopPropagation();
    const next = [...this.choices];
    next.splice(e.detail.to, 0, ...next.splice(e.detail.from, 1));
    this.say(next);
  };

  // the first names of the rows checked, in their order: what the `people` option holds
  private say(choices: readonly PersonChoice[]): void {
    const value = choices.filter(c => c.shown).map(c => c.name);
    this.dispatchEvent(
      new CustomEvent('field-change', {bubbles: true, composed: true, detail: {path: 'people', value}}),
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-people-field': PeopleField;
  }
}

if (!customElements.get('hp-people-field')) customElements.define('hp-people-field', PeopleField);
