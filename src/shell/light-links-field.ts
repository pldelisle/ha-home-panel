// <hp-light-links-field>: House settings' Linked lights (spec 42, Install 12), read-only: each pair of light cards that move together, by name, with what links them, and the line that says where a link is made.
// Pattern: humble object (Meszaros, xUnit Test Patterns), a presentational component: the rows already worded and the lines down, nothing up. The light sheet of a room edits `light_links`
// (spec 23), and the spec keeps it there, so this field only shows it.
// Must not: change the option, read Home Assistant or the config itself (the sheet hands it the rows), word anything, or import a feature.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import ownCss from './light-links-field.element.css?inline';

/** One link as the field shows it: the pair's names, and what links them. */
export interface LinkRow {
  pair: string;
  line: string;
}

export class LightLinksField extends LitElement {
  static override properties = {
    rows: {attribute: false},
    label: {},
    help: {},
    where: {},
    empty: {},
    problems: {attribute: false},
  };
  declare rows: readonly LinkRow[];
  declare label: string;
  declare help: string;
  /** The line that says where a link is made. */
  declare where: string;
  /** What the field says when no light is linked. */
  declare empty: string;
  /** What is wrong with the option, worded: shown, since this is the one place the config's problem is at. */
  declare problems: readonly string[];

  static override styles = [common, unsafeCSS(forShadow(ownCss))];

  constructor() {
    super();
    this.rows = [];
    this.label = '';
    this.help = '';
    this.where = '';
    this.empty = '';
    this.problems = [];
    new AppearanceConsumer(this);
  }

  protected override render() {
    return html`<div class="links" role="group" aria-labelledby="label" aria-describedby="where">
      <span id="label" class="label">${this.label}</span>
      ${
        this.rows.length === 0
          ? html`<p class="none">${this.empty}</p>`
          : html`<ul role="list">
              ${this.rows.map(r => html`<li><b>${r.pair}</b><small>${r.line}</small></li>`)}
            </ul>`
      }
      <p id="where" class="where">${this.where}</p>
      ${this.help ? html`<p class="help">${this.help}</p>` : nothing}
      ${
        this.problems.length ? html`<p class="problem">${this.problems.map(p => html`<span>${p}</span>`)}</p>` : nothing
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-light-links-field': LightLinksField;
  }
}

if (!customElements.get('hp-light-links-field')) customElements.define('hp-light-links-field', LightLinksField);
