// <hp-whats-new>: What's new (spec 42, Install 16): the kit's <hp-sheet> titled "What's new", each release it is given as its version and its lines, and a Done button.
// The lines are the changelog's own sentences, in English whatever the panel's language, so each is marked `lang="en"` for a screen reader and a French reader's browser.
// Pattern: humble object (Meszaros, xUnit Test Patterns) composing <hp-sheet> for its chrome; properties down (`open`, `releases`), events up (`sheet-close`, from Done, Close, the backdrop and the swipe: the shell
// writes what the person has seen when the sheet closes, whoever closed it). Which releases, and when, are the shell's (`newsFor`, `firstRunDue`).
// Must not: decide which releases are news or when the sheet is due, read or write the person's data, fetch anything, listen for Escape (the sheet host does), or word a line (the changelog does).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import ownCss from './whats-new-sheet.element.css?inline';
import type {Release} from '../../core/whats-new.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {button, common, list} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class WhatsNew extends LitElement {
  static override properties = {open: {type: Boolean, reflect: true}, releases: {attribute: false}};
  /** On screen: the shell binds it to the sheet host's `isOpen`. */
  declare open: boolean;
  /** What to show, newest first: the releases the person has not seen, or the running one. */
  declare releases: readonly Release[];

  static override styles = [common, button, list, unsafeCSS(forShadow(ownCss))];

  private readonly storeController = new StoreController(this, {ids: () => []});
  // `design`, `glass` and `compact` as host attributes, which the kit's list rules and the element's own take
  private readonly appearance = new AppearanceConsumer(this);

  constructor() {
    super();
    this.open = false;
    this.releases = [];
  }

  protected override render() {
    const {t} = this.storeController.store;
    return html`<hp-sheet
      .open=${this.open}
      .icon=${'info'}
      .color=${'var(--c-home)'}
      .heading=${t('whatsNew.title')}
      .closeLabel=${t('whatsNew.close')}
    >
      <div class="body">
        ${this.releases.map(release => this.renderRelease(release))}
        <button class="abtn primary done" type="button" @click=${this.done}>${t('whatsNew.done')}</button>
      </div>
    </hp-sheet>`;
  }

  private renderRelease({version, lines}: Release) {
    const {t} = this.storeController.store;
    const id = `whats-new-${version.replaceAll('.', '-')}`;
    return html`<section class="release" aria-labelledby=${id} data-version=${version}>
      <h3 class="release-heading" id=${id}>${t('whatsNew.version', {version})}</h3>
      ${
        lines.length === 0
          ? nothing
          : html`<ul class="att lines">
              ${lines.map(line => html`<li class="arow" lang="en"><span class="line">${line}</span></li>`)}
            </ul>`
      }
    </section>`;
  }

  // Done is the sheet's own Close under another name: the shell closes the sheet through the host, which writes what has been seen
  private readonly done = (): void => {
    this.dispatchEvent(new CustomEvent('sheet-close', {bubbles: true, composed: true}));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-whats-new': WhatsNew;
  }
}

if (!customElements.get('hp-whats-new')) customElements.define('hp-whats-new', WhatsNew);
