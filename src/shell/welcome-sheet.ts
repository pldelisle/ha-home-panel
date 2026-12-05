// <hp-welcome-sheet>: the welcome, a sheet that tells the first admin of a fresh install what the panel found in the house by itself and what it has no source for (spec 42, Install 14): a heading, two lists, "Open House settings" and "Done".
// Pattern: humble object (Meszaros, xUnit Test Patterns) composing the kit's <hp-sheet> for its chrome, as <hp-library-sheet> does; properties down (`lines`, `open`), events up (Lit docs, Events): a missing line's button and "Open House settings"
// ask for House settings as an element asks for a sheet (`SheetRequestEvent`, ADR 0021: the host closes this one and opens that), "Done" and the sheet's own Close say `sheet-close`. It draws the lines the shell made (`discovery`) and counts nothing.
// Must not: draw a sheet's chrome, listen for Escape or know which sheet is open (the shell and its host do), decide when to show (`welcomeDue`), write `welcomed` (the shell does when the sheet closes, however it closes), or import a feature.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetRequestEvent} from '../ui/events.ts';
import {ico} from '../ui/icons.ts';
import '../ui/sheet.ts';
import {button, common, list} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import type {HouseSettingsAt} from './config-card.ts';
import type {Discovery, DiscoveryLine} from './discovery.ts';
import {HOUSE_SETTINGS_SHEET} from './sheets.ts';
import ownCss from './welcome-sheet.element.css?inline';

declare global {
  interface HTMLElementTagNameMap {
    'hp-welcome-sheet': WelcomeSheet;
  }
}

const NOTHING: Discovery = {found: [], missing: []};

export class WelcomeSheet extends LitElement {
  static override properties = {
    lines: {attribute: false},
    open: {type: Boolean, reflect: true},
  };
  /** What the panel found and what it lacks, as the shell made it when the sheet opened (it does not move while the sheet is up). */
  declare lines: Discovery;
  declare open: boolean;

  // `display: contents`: the sheet is `position: fixed`, so the host takes no room in the frame it sits in
  static override styles = [common, list, button, unsafeCSS(forShadow(ownCss))];

  // the sheet's words are catalog messages, so it asks the store for `t`; it reads no entity
  private readonly store = new StoreController(this, {ids: () => []});
  // `compact`, `large-text` and the design as host attributes, which the list's and the button's rules test
  private readonly appearance = new AppearanceConsumer(this);

  constructor() {
    super();
    this.lines = NOTHING;
    this.open = false;
  }

  protected override render() {
    const {t} = this.store.store;
    return html`<hp-sheet
      .open=${this.open}
      .icon=${'house'}
      .color=${'var(--c-home)'}
      .heading=${t('welcome.title')}
      .closeLabel=${t('welcome.close')}
    >
      <div slot="sub">${t('welcome.sub')}</div>
      ${this.open ? this.renderBody() : nothing}
    </hp-sheet>`;
  }

  // The lists and the buttons exist only while the sheet is open, as the library's rows do.
  private renderBody() {
    const {t} = this.store.store;
    const {found, missing} = this.lines;
    return html`<section class="group" aria-labelledby="welcome-found">
        <h3 class="grouphead" id="welcome-found">${t('welcome.found.heading')}</h3>
        ${
          found.length
            ? html`<ul class="att" id="welcome-found-list">
                ${repeat(
                  found,
                  line => line.key,
                  line => html`<li class="arow" data-key=${line.key}>${this.renderRow(line)}</li>`,
                )}
              </ul>`
            : html`<p class="none">${t('welcome.found.none')}</p>`
        }
      </section>
      ${
        missing.length
          ? html`<section class="group" aria-labelledby="welcome-missing">
              <h3 class="grouphead" id="welcome-missing">${t('welcome.missing.heading')}</h3>
              <ul class="att" id="welcome-missing-list">
                ${repeat(
                  missing,
                  line => line.key,
                  line =>
                    html`<li class="arow" data-key=${line.key}>
                      ${this.renderRow(line)}${
                        line.at === null
                          ? nothing
                          : html`<button
                              type="button"
                              class="abtn setup"
                              data-at=${line.at}
                              aria-label=${t('welcome.setUp.label', {name: line.title})}
                              @click=${() => this.openSettings(line.at)}
                            >
                              ${t('welcome.setUp')}
                            </button>`
                      }
                    </li>`,
                )}
              </ul>
            </section>`
          : nothing
      }
      <div class="actions">
        <button type="button" class="abtn" id="welcome-settings" @click=${() => this.openSettings(null)}>
          ${t('welcome.openSettings')}
        </button>
        <button type="button" class="abtn primary" id="welcome-done" @click=${this.onDone}>${t('welcome.done')}</button>
      </div>`;
  }

  private renderRow(line: DiscoveryLine) {
    return html`<span class="ic acc" style="--acc: ${line.color}">${ico(line.icon, 20)}</span>
      <div class="at"><b>${line.text}</b></div>`;
  }

  // House settings, on a field or on its first section: the host closes this sheet as it opens that one
  private openSettings(at: string | null): void {
    this.dispatchEvent(
      new SheetRequestEvent(HOUSE_SETTINGS_SHEET, at === null ? undefined : ({at} satisfies HouseSettingsAt)),
    );
  }

  private readonly onDone = (): void => {
    this.dispatchEvent(new CustomEvent('sheet-close', {bubbles: true, composed: true}));
  };
}

if (!customElements.get('hp-welcome-sheet')) customElements.define('hp-welcome-sheet', WelcomeSheet);
