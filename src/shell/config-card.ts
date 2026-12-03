// <hp-config-card>: the card across the top of the Home pane that tells an admin what in the panel's config could not be used
// (spec 13): a heading, how many settings, one line per problem with its path in code type, and the footer. Under the saved source (spec 42, Install 13) each line whose option House settings
// edits is a link that opens the sheet on its section with its field focused, and the footer says so; under the YAML source the card is as it always was.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the store's `configProblems` and `configSource`, worded by the catalog; the legacy `renderConfigCard`'s
// aside, drawn in the Home pane's light DOM like the pane (ADR 0032), so home-pane.css styles it. Its host is the `.cfgerrh` slot, hidden while there is nothing to say, and carries `translate="no"`.
// A link asks the shell for House settings with a `SheetRequestEvent` whose detail is the problem's place; the core's `sectionOf` says which lines have a section.
// Must not: check the config (the resolver does), show itself to a user who is not an admin, write the config, or open House settings itself.
import {LitElement, html, nothing} from 'lit';
import type {ConfigProblem} from '../core/config.ts';
import {sectionOf} from '../core/config-fields.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetRequestEvent} from '../ui/events.ts';
import {HOUSE_SETTINGS_SHEET} from './sheets.ts';

/** What the card asks House settings to open on: the place a problem names. */
export interface HouseSettingsAt {
  at: string;
}

export class ConfigCard extends LitElement {
  // the problems change with the config, which tells every subscriber; no entity is read
  private readonly storeController = new StoreController(this, {ids: () => []});

  /** Light DOM: the pane's tests and the panel's sheet find the aside where the legacy card was (ADR 0032). */
  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.classList.add('cfgerrh');
    this.id = 'cfgerr';
    this.setAttribute('translate', 'no');
  }

  /** The problems an admin is shown; none for another user, so the card is not drawn. */
  get problems(): readonly ConfigProblem[] {
    const {store} = this.storeController;
    return store.isAdmin ? store.configProblems : [];
  }

  protected override willUpdate(): void {
    this.hidden = this.problems.length === 0;
  }

  protected override render() {
    const problems = this.problems;
    if (!problems.length) return nothing;
    const {t, configSource} = this.storeController.store;
    const saved = configSource === 'saved';
    // every message opens with its path (`rooms[1].icon: ...`): the path is set in <code>, the rest is the message
    const words = (p: ConfigProblem) => {
      const message = t(p.key, p.values);
      return message.startsWith(p.path) ? html`<code>${p.path}</code>${message.slice(p.path.length)}` : message;
    };
    // under the saved source, a line House settings edits opens it there
    const line = (p: ConfigProblem) =>
      saved && sectionOf(p.path) !== null
        ? html`<li>
            <button type="button" class="cfglink" data-path=${p.path} @click=${() => this.open(p.path)}>
              ${words(p)}
            </button>
          </li>`
        : html`<li>${words(p)}</li>`;
    return html`<aside class="card cfgerr" aria-labelledby="cfgerr-h">
      <h3 id="cfgerr-h">${t('config.title')}</h3>
      <p>${t('config.intro', {n: problems.length})}</p>
      <ul>
        ${problems.map(line)}
      </ul>
      <p class="s">${t(saved ? 'config.footer.saved' : 'config.footer')}</p>
    </aside>`;
  }

  private open(at: string): void {
    this.dispatchEvent(new SheetRequestEvent(HOUSE_SETTINGS_SHEET, {at} satisfies HouseSettingsAt));
  }
}

if (!customElements.get('hp-config-card')) customElements.define('hp-config-card', ConfigCard);
