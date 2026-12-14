// <hp-thread-sheet>: the Thread sheet (spec 56): every Thread device by router, by its weakest link or by room, with search, an Issues toggle and the legend; a row opens the device's sheet.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `threadSheet`, on the kit's `<hp-sheet>` (ADR 0021): the descriptor's `dashboard.sheets` draws it only while the sheet host has it open (`env.sheetOpen`, `env.sheetDetail`), so a closed one does not exist and listens to no entity.
// The arrangement (By router, Weakest first, Rooms), the Issues toggle and the search are the sheet's own and start from the request's detail (`{mode, issues}`: the card's Issues chip opens it with Issues on; Back from a device returns to where it was). A border router the integration could only
// give as an address carries Name, for an admin: it opens a small field over the group and asks the shell to write `network.thread.names.<address>` (`ConfigEditEvent`: the writer House settings uses, ADR 0079); a person who is not an admin has no button.
// Must not: read an entity but through `inputs.ts` (`networkOf`), write the config itself (the shell does), open another sheet but by asking, hold a string the household reads, or rate a link.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {AppearanceConsumer} from '../../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../../ui/controllers/store-controller.ts';
import {ConfigEditEvent, SheetDismissEvent, SheetRequestEvent} from '../../../ui/events.ts';
import {ico} from '../../../ui/icons.ts';
import '../../../ui/seg.ts'; // defines <hp-seg>
import type {SegChangeDetail} from '../../../ui/seg.ts';
import '../../../ui/sheet.ts'; // defines <hp-sheet>
import {forShadow} from '../../../ui/styles/host.ts';
import {button, common} from '../../../ui/styles/index.ts';
import {threadIds} from '../ids.ts';
import {networkOf} from '../inputs.ts';
import {THREAD_DEVICE_SHEET, THREAD_SHEET, threadViewOf} from '../sheets.ts';
import {threadSheet, type ThreadGroup, type ThreadMode, type ThreadSheetView} from './model.ts';
import {threadRow} from './rows.ts';
import rowsCss from './rows.css?inline';
import './signal-bars.ts'; // defines <hp-signal-bars>
import sheetOwn from './thread-sheet.element.css?inline';

export class ThreadSheetElement extends LitElement {
  static override properties = {
    detail: {attribute: false},
    mode: {state: true},
    issues: {state: true},
    query: {state: true},
    naming: {state: true},
  };
  /** What the sheet host was asked to show (`{mode, issues}`): where the sheet opens. */
  declare detail: unknown;
  declare private mode: ThreadMode;
  declare private issues: boolean;
  declare private query: string;
  /** The group whose Name field is open (its router's id), and what is typed in it. */
  declare private naming: {id: string; address: string; text: string} | null;

  // The kit's common rules and pill button; the rows' rules are rows.css, the sheet's own (its tools, its groups and the Name field) thread-sheet.element.css.
  static override styles = [common, button, unsafeCSS(forShadow(rowsCss)), unsafeCSS(forShadow(sheetOwn))];

  private readonly storeController = new StoreController(this, {ids: store => threadIds(store)});
  // reflects the design, the theme and the glass onto the host, which the sheet's cards read
  private readonly appearance = new AppearanceConsumer(this);
  private view: ThreadSheetView | null = null;

  constructor() {
    super();
    this.detail = undefined;
    this.mode = 'router';
    this.issues = false;
    this.query = '';
    this.naming = null;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    // a new request starts the sheet on its arrangement; the person's own choices after that are kept until the next one
    if (changed.has('detail')) {
      const start = threadViewOf(this.detail);
      this.mode = start.mode;
      this.issues = start.issues;
      this.query = '';
      this.naming = null;
    }
    const {store} = this.storeController;
    const inputs = networkOf(store);
    this.view = inputs
      ? threadSheet(
          inputs.thread,
          {mode: this.mode, issues: this.issues, query: this.query, isAdmin: store.isAdmin},
          {t: store.t, fmt: store.fmt, now: Date.now()},
        )
      : null;
  }

  // a house that lost the integration has nothing to show: the host is asked to close the sheet
  protected override updated(): void {
    if (!this.view && networkOf(this.storeController.store)) this.dispatchEvent(new SheetDismissEvent(THREAD_SHEET));
  }

  private group(group: ThreadGroup) {
    const {t} = this.storeController.store;
    const words = {
      parent: t('network.thread.parent'),
      silent: t('network.thread.silent'),
      lan: t('network.thread.signal.lan'),
    };
    const naming = this.naming?.id === group.id ? this.naming : null;
    return html`<section class="th-group" data-group=${group.id} aria-label=${group.title || nothing}>
      ${
        group.title || group.nameable
          ? html`<header class="th-ghead">
              ${
                group.kind === 'room'
                  ? nothing
                  : html`<span class="th-gic" aria-hidden="true"
                      >${ico(group.kind === 'border' ? 'router' : group.kind === 'router' ? 'bulb' : 'thread', 20)}</span
                    >`
              }
              <div class="th-gtitle">
                <h3>${group.title}</h3>
                ${group.sub ? html`<p>${group.sub}</p>` : nothing}
              </div>
              ${
                group.nameable && !naming
                  ? html`<button
                      type="button"
                      class="th-name"
                      data-name=${group.nameable.address}
                      @click=${() => this.startNaming(group)}
                    >
                      ${ico('pen', 16)}${t('network.thread.name')}
                    </button>`
                  : nothing
              }
            </header>`
          : nothing
      }
      ${naming ? this.namer(naming) : nothing}
      <ul class="th-list">
        ${repeat(
          group.rows,
          row => row.key,
          row => html`<li>${threadRow(row, {via: false, words, open: () => this.openDevice(row.key)})}</li>`,
        )}
      </ul>
    </section>`;
  }

  // the small field over a group: a name for the border router, saved with Enter or Save
  private namer(naming: NonNullable<ThreadSheetElement['naming']>) {
    const {t} = this.storeController.store;
    return html`<form class="th-namer" @submit=${this.onSave}>
      <label for="th-name-input">${t('network.thread.nameLabel')}</label>
      <div class="th-namerow">
        <input
          id="th-name-input"
          type="text"
          autocomplete="off"
          autofocus
          .value=${naming.text}
          @input=${this.onType}
          @keydown=${this.onNameKey}
        />
        <button type="submit" class="abtn primary" ?disabled=${naming.text.trim() === ''}>
          ${t('network.thread.nameSave')}
        </button>
        <button type="button" class="abtn" @click=${this.onCancel}>${t('network.thread.nameCancel')}</button>
      </div>
    </form>`;
  }

  protected override render() {
    const {view} = this;
    if (!view) return nothing;
    const {t} = this.storeController.store;
    return html`<hp-sheet
      .open=${true}
      .fullScreen=${true}
      .icon=${'thread'}
      .color=${'var(--m-amber)'}
      .heading=${view.title}
      .closeLabel=${t('network.close')}
      @sheet-close=${this.dismiss}
    >
      <div slot="sub">${view.sub}</div>
      <label slot="actions" class="th-search">
        ${ico('search', 18)}
        <input
          type="search"
          .value=${this.query}
          placeholder=${t('network.thread.search')}
          aria-label=${t('network.thread.search')}
          @input=${this.onSearch}
        />
      </label>
      <div class="th-tools">
        <hp-seg
          .label=${t('network.thread.arrange')}
          .options=${view.modes}
          .value=${this.mode}
          local
          @change=${this.onMode}
        ></hp-seg>
        <span class="th-spacer"></span>
        <button
          type="button"
          class="abtn th-issues"
          aria-pressed=${this.issues ? 'true' : 'false'}
          @click=${this.onIssues}
        >
          ${view.issues.label}<span class="th-count num">${view.issues.count}</span>
        </button>
        <ul class="th-legend" aria-label=${t('network.thread.legend')}>
          ${view.legend.map(
            entry =>
              html`<li><hp-signal-bars .rating=${entry.rating}></hp-signal-bars><span>${entry.label}</span></li>`,
          )}
        </ul>
      </div>
      ${
        view.empty
          ? html`<p class="th-empty">${view.empty}</p>`
          : html`<div class="th-groups" data-mode=${this.mode}>
              ${repeat(
                view.groups,
                group => group.id,
                group => this.group(group),
              )}
            </div>`
      }
    </hp-sheet>`;
  }

  // arrow fields, so the template hands the same functions at every render

  private readonly onMode = (event: CustomEvent<SegChangeDetail>): void => {
    event.stopPropagation();
    this.mode = event.detail.value as ThreadMode;
  };

  private readonly onIssues = (): void => {
    this.issues = !this.issues;
  };

  private readonly onSearch = (event: Event): void => {
    this.query = (event.currentTarget as HTMLInputElement).value;
  };

  // a device's sheet, with Back returning to this arrangement
  private openDevice(key: string): void {
    this.dispatchEvent(new SheetRequestEvent(THREAD_DEVICE_SHEET, {key, back: {mode: this.mode, issues: this.issues}}));
  }

  private startNaming(group: ThreadGroup): void {
    if (group.nameable) this.naming = {id: group.id, address: group.nameable.address, text: group.nameable.name};
    void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLInputElement>('#th-name-input')?.focus());
  }

  private readonly onType = (event: Event): void => {
    if (this.naming) this.naming = {...this.naming, text: (event.currentTarget as HTMLInputElement).value};
  };

  // Escape in the field closes the field, not the sheet
  private readonly onNameKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    this.naming = null;
  };

  private readonly onCancel = (): void => {
    this.naming = null;
  };

  private readonly onSave = (event: Event): void => {
    event.preventDefault();
    const {naming} = this;
    if (!naming || naming.text.trim() === '') return;
    this.dispatchEvent(new ConfigEditEvent(`network.thread.names.${naming.address}`, naming.text.trim()));
    this.naming = null;
  };

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the sheet only says so
  private readonly dismiss = (event: Event): void => {
    event.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(THREAD_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-thread-sheet': ThreadSheetElement;
  }
}

if (!customElements.get('hp-thread-sheet')) customElements.define('hp-thread-sheet', ThreadSheetElement);
