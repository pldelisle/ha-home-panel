// <hp-split-areas-field>: House settings' Split areas field (spec 42, Install 12): every area of the house that has lights, a check box each, checked when the Lights tab gives its groups a card each.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `splitChoices` (src/providers/light-areas.ts), a controlled component: `choices`, the words and `disabled` down; one `field-change`
// `{path: 'split_light_areas', value}` up, the event `<hp-config-form>` says for its own fields, so its owner applies it the same way. A listed area the house has no light in stays a row, checked, with a line
// that says so, until it is unchecked; nothing checked takes the option away.
// Must not: read Home Assistant or the config itself (the sheet hands it the choices), keep a value, save, or import a feature.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {live} from 'lit/directives/live.js';
import {repeat} from 'lit/directives/repeat.js';
import type {SplitChoice} from '../providers/light-areas.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import ownCss from './split-areas-field.element.css?inline';

export class SplitAreasField extends LitElement {
  static override properties = {
    choices: {attribute: false},
    label: {},
    help: {},
    problems: {attribute: false},
    unlit: {},
    empty: {},
    disabled: {type: Boolean, reflect: true},
  };
  /** The rows, in order: the areas that have lights, then the listed areas that have none. */
  declare choices: readonly SplitChoice[];
  declare label: string;
  declare help: string;
  /** What is wrong with the option, worded. */
  declare problems: readonly string[];
  /** The line under an area the house has no light in, already worded. */
  declare unlit: string;
  /** What the field says when no area has lights and nothing is listed. */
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
    this.unlit = '';
    this.empty = '';
    this.disabled = false;
    new AppearanceConsumer(this);
  }

  protected override render() {
    const described = [this.help ? 'help' : '', this.problems.length ? 'problem' : ''].filter(Boolean).join(' ');
    return html`<div class="checks" ?data-invalid=${this.problems.length > 0}>
      <span id="label" class="label">${this.label}</span>
      <div role="group" aria-labelledby="label" aria-describedby=${described || nothing}>
        ${
          this.choices.length === 0
            ? html`<p class="none">${this.empty}</p>`
            : repeat(
                this.choices,
                c => c.id,
                (c, index) =>
                  html`<label class="check">
                    <input
                      type="checkbox"
                      .checked=${live(c.split)}
                      ?disabled=${this.disabled}
                      data-index=${index}
                      @change=${this.onCheck}
                    />
                    <span class="what"><b>${c.name}</b>${c.lit ? nothing : html`<small>${this.unlit}</small>`}</span>
                  </label>`,
              )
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

  // the ids of the rows checked, in their order: what `split_light_areas` holds
  private readonly onCheck = (e: Event): void => {
    const box = e.currentTarget as HTMLInputElement;
    const at = Number(box.dataset.index);
    const value = this.choices.filter((c, i) => (i === at ? box.checked : c.split)).map(c => c.id);
    this.dispatchEvent(
      new CustomEvent('field-change', {bubbles: true, composed: true, detail: {path: 'split_light_areas', value}}),
    );
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-split-areas-field': SplitAreasField;
  }
}

if (!customElements.get('hp-split-areas-field')) customElements.define('hp-split-areas-field', SplitAreasField);
