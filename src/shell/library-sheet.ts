// <hp-library-sheet>: the library, a sheet listing what can be put on the page by group (Cards, Rooms, Scenes), with a search field at its top; a tap on an item the page does not have asks for it to be added.
// Pattern: humble object (Meszaros, xUnit Test Patterns) composing the kit's <hp-sheet> for its chrome, as <hp-more-sheet> does; properties down (`groups`, `open`, `announcement`), events up (Lit docs, Events):
// the tap is a `LibraryAddEvent`, the sheet's `sheet-close` passes through. It lists what `library` made of the page (`src/shell/library.ts`) and narrows it with `filterLibrary`; it knows no page.
// An item the page has shows a check mark and is no button. After an add the sheet stays open: focus goes to the next item that can still be added (else the search field), the row that was pressed having stopped
// being a button. Its own live region says what the page said ("Added Kitchen"), and so does the "nothing matches" line, which is there before it has anything to say: a sheet is modal, so a region outside it is not heard.
// The Sensors, when there are many (a big house has hundreds), are folded: its heading is a button, and its rows are drawn once it is opened or a search is typed, so that the sheet draws what is open and nothing more. Devices come under their room's heading.
// Must not: draw a sheet's chrome, listen for Escape or know which sheet is open (the shell and its host do), add an item itself, read an entity, or import a feature.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {ico, type IconName} from '../ui/icons.ts';
import '../ui/sheet.ts';
import {common, list} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import type {ItemGroup} from '../ui/feature.ts';
import {filterLibrary, isFolded, type LibraryEntry, type LibraryGroup} from './library.ts';
import ownCss from './library-sheet.element.css?inline';

/** No group opened: `isFolded` over it says whether a group is one that folds, with nothing searched for. */
const NOT_OPENED: ReadonlySet<ItemGroup> = new Set();

/** A tap on an item the page does not have: the shell adds it. */
export class LibraryAddEvent extends CustomEvent<{key: string}> {
  constructor(key: string) {
    super('library-add', {bubbles: true, composed: true, detail: {key}});
  }
}

declare global {
  interface HTMLElementEventMap {
    'library-add': LibraryAddEvent;
  }
  interface HTMLElementTagNameMap {
    'hp-library-sheet': LibrarySheet;
  }
}

/** The icon each group's rows wear. */
const ICONS: Record<ItemGroup | 'room', IconName> = {
  room: 'house',
  cards: 'grip',
  rooms: 'door',
  devices: 'bulb',
  scenes: 'moon',
  cameras: 'cam',
  sensors: 'therm',
};

export class LibrarySheet extends LitElement {
  static override properties = {
    groups: {attribute: false},
    open: {type: Boolean, reflect: true},
    announcement: {},
    query: {state: true},
    opened: {state: true},
  };
  /** What the page can have, from the shell (`library`): the whole list, which the search narrows. */
  declare groups: readonly LibraryGroup[];
  declare open: boolean;
  /** What the page last said of an add, already worded: the sheet's own polite live region. */
  declare announcement: string;
  /** What the search field holds. */
  declare private query: string;
  /** The long groups the person has opened. */
  declare private opened: ReadonlySet<ItemGroup>;

  // `display: contents`: the sheet is `position: fixed`, so the host takes no room in the frame it sits in
  static override styles = [common, list, unsafeCSS(forShadow(ownCss))];

  // the sheet's words are catalog messages, so it asks the store for `t`; it reads no entity
  private readonly store = new StoreController(this, {ids: () => []});
  // `compact`, `large-text` and the design as host attributes, which the list's rules test
  private readonly appearance = new AppearanceConsumer(this);
  // the key of the next item that can be added, where focus goes once the item that was pressed has become a check mark (null: the search field); undefined: nothing pending
  private focusAfter: string | null | undefined;

  constructor() {
    super();
    this.groups = [];
    this.open = false;
    this.announcement = '';
    this.query = '';
    this.opened = new Set();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    // the search starts empty each time the library opens
    if (changed.has('open') && !this.open) {
      this.query = '';
      this.opened = new Set();
      this.focusAfter = undefined;
    }
  }

  protected override updated(): void {
    if (this.focusAfter === undefined) return;
    // focus is still on a control (the add was refused, so the row is a button still): nothing to take back
    if (this.renderRoot.querySelector(':focus')) {
      this.focusAfter = undefined;
      return;
    }
    const next =
      this.focusAfter === null
        ? undefined
        : this.renderRoot.querySelector<HTMLElement>(`button.arow[data-key="${CSS.escape(this.focusAfter)}"]`);
    (next ?? this.renderRoot.querySelector<HTMLElement>('.field'))?.focus();
    this.focusAfter = undefined;
  }

  protected override render() {
    const {t} = this.store.store;
    return html`<hp-sheet
      .open=${this.open}
      .icon=${'grip'}
      .color=${'var(--c-home)'}
      .heading=${t('library.title')}
      .closeLabel=${t('library.close')}
    >
      <div slot="sub">${t('library.sub')}</div>
      ${this.open ? this.renderBody() : nothing}
      <div class="sr" role="status" aria-live="polite" aria-atomic="true">${this.announcement}</div>
    </hp-sheet>`;
  }

  // The search and the groups exist only while the sheet is open, as the More sheet's tiles do.
  private renderBody() {
    const {t} = this.store.store;
    const groups = filterLibrary(this.groups, this.query);
    return html`<label class="sr" for="library-search">${t('library.search')}</label>
      <input
        id="library-search"
        class="field"
        type="search"
        autocomplete="off"
        spellcheck="false"
        placeholder=${t('library.search')}
        .value=${this.query}
        @input=${this.onInput}
      />
      <p class="none" role="status">${groups.length === 0 ? t('library.none', {query: this.query.trim()}) : ''}</p>
      ${repeat(
        groups,
        group => group.group,
        group => this.renderGroup(group),
      )}`;
  }

  private renderGroup(group: LibraryGroup) {
    const id = `library-${group.group}`;
    const folded = isFolded(group, this.query, this.opened);
    // a long group has a button for a heading until a search is typed: the search opens every group it finds something in
    const foldable = isFolded(group, this.query, NOT_OPENED);
    const head = foldable
      ? html`<h3 class="grouphead" id=${id}>
          <button
            type="button"
            class="fold"
            aria-expanded=${folded ? 'false' : 'true'}
            aria-controls="${id}-rows"
            data-group=${group.group}
            @click=${this.onFold}
          >
            ${group.label} <span class="count">${group.entries.length}</span>${ico('chev', 16)}
          </button>
        </h3>`
      : html`<h3 class="grouphead" id=${id}>${group.label}</h3>`;
    return html`<div class="group" role="group" aria-labelledby=${id}>
      ${head}${folded ? nothing : html`<div class="rows" id="${id}-rows">${this.renderRows(group)}</div>`}
    </div>`;
  }

  // the rows, under a heading for each room where the group is split by room (a list of its own for each, so that the kit's rows keep their spacing)
  private renderRows(group: LibraryGroup) {
    const runs: {room: string | undefined; entries: LibraryEntry[]}[] = [];
    for (const entry of group.entries) {
      const last = runs.at(-1);
      if (last && last.room === entry.room) last.entries.push(entry);
      else runs.push({room: entry.room, entries: [entry]});
    }
    return repeat(
      runs,
      run => run.room ?? '',
      run =>
        html`${run.room === undefined ? nothing : html`<h4 class="roomhead">${run.room}</h4>`}
          <div class="att">
            ${repeat(
              run.entries,
              entry => entry.key,
              entry => this.renderRow(group, entry),
            )}
          </div>`,
    );
  }

  private renderRow(group: LibraryGroup, entry: LibraryEntry) {
    const {t} = this.store.store;
    const icon = html`<span class="ic acc" style="--acc: var(--c-home)">${ico(ICONS[group.group], 20)}</span>`;
    const text = html`<div class="at"><b>${entry.name}</b><span>${entry.detail}</span></div>`;
    return entry.onPage
      ? html`<div class="arow on" data-key=${entry.key}>
          ${icon}${text}<span class="tick">${ico('check', 20)}<span class="sr">${t('library.onPage')}</span></span>
        </div>`
      : html`<button type="button" class="arow" data-key=${entry.key} @click=${this.onAdd}>${icon}${text}</button>`;
  }

  private readonly onFold = (e: Event): void => {
    const group = (e.currentTarget as HTMLElement).dataset.group as ItemGroup;
    const next = new Set(this.opened);
    if (!next.delete(group)) next.add(group);
    this.opened = next;
  };

  private readonly onInput = (e: Event): void => {
    this.query = (e.currentTarget as HTMLInputElement).value;
  };

  // A tap adds the item and leaves the sheet open; the row stops being a button once the page has it, so focus is promised to the next one
  private readonly onAdd = (e: Event): void => {
    const button = e.currentTarget as HTMLButtonElement;
    const key = button.dataset.key!;
    const buttons = [...this.renderRoot.querySelectorAll<HTMLButtonElement>('button.arow')];
    const at = buttons.indexOf(button);
    this.focusAfter = (buttons[at + 1] ?? buttons[at - 1])?.dataset.key ?? null;
    this.dispatchEvent(new LibraryAddEvent(key));
  };
}

if (!customElements.get('hp-library-sheet')) customElements.define('hp-library-sheet', LibrarySheet);
