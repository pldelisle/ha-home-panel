// <hp-page-editor>: the editor of a custom page (spec 40, "The dock and custom pages"): a name field and a grid of the kit's icons as a radio group, with Cancel and Save. The dock's + button opens it for a new page and a page's menu opens it to rename.
// Pattern: an editor holding a draft in a dialog (ADR 0036): the draft (the name and the icon) is this element's own state, begun when the dialog opens and dropped when it closes; the kit's `<hp-dialog>` is the modal, with `keep-draft` (a stray tap on the
// backdrop would drop the draft) and Save disabled until the name is one (`cleanPageName`). Properties down (`open`, `page`), events up (`page-save` with the name and the icon, `page-cancel`). The name is a text field's value, never markup.
// Must not: save anything (the shell writes the page), make or hold an id, check the number of pages, or draw the name as HTML.
import {LitElement, html, unsafeCSS, type PropertyValues} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {cleanPageName, type CustomPage} from '../core/pages.ts';
import {MAX_PAGE_NAME} from '../core/system-data.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import '../ui/dialog.ts'; // defines <hp-dialog>
import {DEFAULT_PAGE_ICON, PAGE_ICONS, ico} from '../ui/icons.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import editorOwn from './page-editor.element.css?inline';

/** What the editor says when Save is pressed: the name trimmed and the icon chosen. */
export class PageSaveEvent extends CustomEvent<{name: string; icon: string}> {
  constructor(name: string, icon: string) {
    super('page-save', {bubbles: true, composed: true, detail: {name, icon}});
  }
}

export class PageEditor extends LitElement {
  static override properties = {
    open: {type: Boolean, reflect: true},
    page: {attribute: false},
    name: {state: true},
    icon: {state: true},
  };
  /** On screen. The owner binds it; the editor says Save or Cancel by an event and the owner turns it false. */
  declare open: boolean;
  /** The page being renamed, or null for a new one. */
  declare page: CustomPage | null;
  // the draft: what the person typed and chose, and has not saved
  declare private name: string;
  declare private icon: string;

  // `display: contents`: the dialog is in the top layer. The element's own rules, its `:host` and what only its tree has, are in page-editor.element.css.
  static override styles = [common, unsafeCSS(forShadow(editorOwn))];

  private readonly store = new StoreController(this, {ids: () => []});

  constructor() {
    super();
    this.open = false;
    this.page = null;
    this.name = '';
    this.icon = DEFAULT_PAGE_ICON;
  }

  // the draft begins when the dialog opens, from the page's own name and icon (or empty, with the first icon), so a cancelled draft is never seen again
  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('open') && this.open) {
      this.name = this.page?.name ?? '';
      // the saved icon is kept as it is, one the grid does not offer too (another version's), until the person picks another
      this.icon = this.page?.icon ?? DEFAULT_PAGE_ICON;
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (!changed.has('open') || !this.open) return;
    // the name field takes the focus as the dialog opens, not the heading: the person came to type
    const dialog = this.renderRoot.querySelector('hp-dialog');
    void dialog?.updateComplete.then(() => this.renderRoot.querySelector<HTMLInputElement>('#pagename')?.select());
  }

  private get cleaned(): string | null {
    return cleanPageName(this.name);
  }

  private readonly onInput = (e: Event): void => {
    this.name = (e.target as HTMLInputElement).value;
  };

  // Enter in the field saves, when there is a name to save
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      this.save();
    }
  };

  private readonly save = (): void => {
    const name = this.cleaned;
    if (name !== null) this.dispatchEvent(new PageSaveEvent(name, this.icon));
  };

  private readonly cancel = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new CustomEvent('page-cancel', {bubbles: true, composed: true}));
  };

  protected override render() {
    const {t} = this.store.store;
    const valid = this.cleaned !== null;
    return html`<hp-dialog
      .open=${this.open}
      .heading=${t(this.page ? 'pages.edit.title' : 'pages.new.title')}
      .cancelLabel=${t('pages.cancel')}
      .confirmLabel=${t('pages.save')}
      .confirmDisabled=${!valid}
      keep-draft
      @dialog-confirm=${(e: Event) => {
        e.stopPropagation();
        this.save();
      }}
      @dialog-cancel=${this.cancel}
    >
      <div class="field">
        <label for="pagename">${t('pages.name')}</label>
        <input
          id="pagename"
          type="text"
          autocomplete="off"
          autocapitalize="sentences"
          spellcheck="false"
          translate="no"
          aria-describedby="pagehint"
          aria-invalid=${valid || this.name === '' ? 'false' : 'true'}
          .value=${this.name}
          @input=${this.onInput}
          @keydown=${this.onKey}
        />
        <small id="pagehint">${t('pages.name.hint', {max: MAX_PAGE_NAME})}</small>
      </div>
      <fieldset class="icons" role="radiogroup" aria-labelledby="pageicon">
        <legend id="pageicon">${t('pages.icon')}</legend>
        <div class="grid">
          ${repeat(
            PAGE_ICONS,
            name => name,
            name =>
              html`<label class="ic" title=${t(`pages.icon.${name}`)}>
                <input
                  type="radio"
                  name="icon"
                  value=${name}
                  aria-label=${t(`pages.icon.${name}`)}
                  .checked=${this.icon === name}
                  @change=${() => (this.icon = name)}
                />
                <span aria-hidden="true">${ico(name, 24)}</span>
              </label>`,
          )}
        </div>
      </fieldset>
    </hp-dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-page-editor': PageEditor;
  }
}

if (!customElements.get('hp-page-editor')) customElements.define('hp-page-editor', PageEditor);
