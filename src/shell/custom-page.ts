// <hp-custom-page>: a custom page of the house (spec 40, "The dock and custom pages"): the page's name as its title, then the page grid of the items an admin put on it, or, while there are none, one line and, to an admin, an Add button.
// Pattern: an `ArrangedPane` (arranged-pane.ts) whose layout is `layouts["page:<id>"]` over no default items: edit mode, its saves, Undo, Reset and the library's add are the base's, as a dashboard's and Home's are. The shell draws one of
// it at a time, keyed on the page, the way it draws one room view for every room, so a hidden page listens to nothing. The name is the admin's own text: it is drawn as text, never as HTML, and `translate="no"` keeps a browser from translating it.
// Light DOM (ADR 0032), as Home's pane: the items are the grid's children, styled by home-pane.css (the grid wears the dashboards' class).
// Must not: know what an item is (the registry does), read an entity, draw the page's name anywhere but its title, or decide whether the user may arrange (the store says who is an admin, and only an admin is offered Add).
import {html, nothing} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {ArrangedPane} from './arranged-pane.ts';
import {itemKind} from './items.ts';
import type {Item, PageId} from '../core/layout.ts';
import {pageKey} from '../core/pages.ts';
import {EditStartEvent} from '../ui/edit-events.ts';
import {pageIcon} from '../ui/icons.ts';
import '../ui/pane-header.ts'; // defines <hp-pane-header>

export class CustomPage extends ArrangedPane {
  static override properties = {
    ...ArrangedPane.properties,
    pageId: {},
    name: {},
    icon: {},
    color: {},
  };
  /** The page's id: its layouts are `page:<id>`. */
  declare pageId: string;
  /** The page's name, the admin's own text. */
  declare name: string;
  /** The icon the page was saved with; the grid's default when it is not one the panel draws. */
  declare icon: string;
  /** The colour token of the header's badge: Home's, which is the house's own. */
  declare color: string;

  constructor() {
    super();
    this.pageId = '';
    this.name = '';
    this.icon = '';
    this.color = 'var(--c-grid)';
  }

  protected get page(): PageId {
    return pageKey(this.pageId) as PageId;
  }

  protected get gridId(): string {
    return 'hpage';
  }

  // the dashboards' grid rules (home-pane.css) are the page's
  protected override get gridClass(): string {
    return 'hdash';
  }

  // the items are any kind's, which read their own entities: the page draws again on any change while it is on screen
  protected storeIds(): '*' {
    return '*';
  }

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    super.willUpdate(changed);
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
  }

  // a custom page starts empty: what is on it is what the admin added
  protected defaults(): Item[] {
    return [];
  }

  /** Moves focus to the page's title: the shell calls it after a tap of the page's button took the person here (WCAG 2.4.3). */
  focusHeading(): void {
    this.querySelector<HTMLElement>('h2')?.focus();
  }

  private readonly onAdd = (): void => {
    this.dispatchEvent(new EditStartEvent());
  };

  private renderEmpty() {
    const {t, isAdmin} = this.storeController.store;
    return html`<div class="pageempty" id="pageempty">
      <p>${t('pages.empty')}</p>
      ${
        isAdmin && !this.editing
          ? html`<button type="button" class="editbtn pageadd" @click=${this.onAdd}>${t('arrange.add')}</button>`
          : nothing
      }
    </div>`;
  }

  protected override render() {
    const {env} = this;
    const header = html`<hp-pane-header .icon=${pageIcon(this.icon)} .color=${this.color}>
      <h2 slot="title" tabindex="-1" translate="no">${this.name}</h2>
    </hp-pane-header>`;
    if (!env) return header;
    const items = this.arranged(env);
    // the saved layout is awaited for a moment, as every arranged page does, so an empty page is not announced before the house's items arrive
    if (items.length === 0)
      return html`${header}${this.systemData.settled || this.waited ? this.renderEmpty() : nothing}`;
    const ctx = Object.assign(this.context, {compact: this.compact, active: this.active});
    return html`${header}${this.renderGrid(
      repeat(
        items,
        item => item.key,
        item => itemKind(item.key, env)!.template(item.key, item.size, env, ctx),
      ),
      env,
    )}`;
  }
}

if (!customElements.get('hp-custom-page')) customElements.define('hp-custom-page', CustomPage);

declare global {
  interface HTMLElementTagNameMap {
    'hp-custom-page': CustomPage;
  }
}
