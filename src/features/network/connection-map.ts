// <hp-connection-map>: the connection map's sheet (spec 54, tickets 3 and 5): every device of the house and the path it takes to reach Home Assistant. On a tablet it is drawn by <hp-connection-drawing>, with the search and the filter chips above it and the path strip below;
// on a phone (the appearance's `compact`) the same tree is an outline: Home Assistant, then one collapsible group for each branch (`outlineOf`), a row for each device, and under the row of the device chosen a card with its path as a vertical chain.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the pure model (`connectionView`, `connectionLayout`, `stripOf`, `chipsOf`) on the kit's `<hp-sheet>` (ADR 0021): the descriptor's `dashboard.sheets` draws it only while the sheet host has it open, so a closed one holds nothing and
// listens to no entity (the access point's sheet is drawn the same way). One store controller on its own ids (`connectionIds`, ADR 0012): one device's change redraws this sheet and nothing else. The manifests come through the API client once for each panel (`manifestLoaderFor`).
// What the household chose (the chips, the search, the devices of a hub shown, the groups of the outline opened or closed, the device whose path is lit) is this element's own state, kept while the sheet is open: counts are the house's, so a chip keeps its number under a filter, and a path is read on the whole tree, so a device a count node hides has one.
// The outline is a real list (ul and li, a button for each group and row with its open state), which the drawing's one-sentence image cannot be: the drawing lives in a shadow root of its own, so it cannot point to the list by id, and a screen reader on a tablet has the sentence.
// The partial states are `sheetStateOf`'s (`states.ts`): until the registries have arrived the sheet says the devices are being read and draws no picture; while the manifests are on their way the picture is drawn from the tables with the same line; a house with no equipment layer or no device says so under the picture.
// Must not: read an entity but through `source.ts` (the model's tree), place or draw a box (the layout and <hp-connection-drawing> do), send a command (this map is for monitoring), import another feature (a device's own sheet is asked for through the usual sheet event, with the ids `open.ts` names), or hold a string the household reads.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, svg, unsafeCSS, type PropertyValues, type TemplateResult} from 'lit';
import type {PanelApi} from '../../core/api.ts';
import {registriesOf} from '../../core/registry.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {ResizeController} from '../../ui/controllers/resize.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {apiContext} from '../../ui/contexts.ts';
import {SheetDismissEvent, SheetRequestEvent} from '../../ui/events.ts';
import {ico, type IconName} from '../../ui/icons.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {forShadow} from '../../ui/styles/host.ts';
import {common, glass} from '../../ui/styles/index.ts';
import ownCss from './connection-map.element.css?inline';
import linesCss from './connection-lines.element.css?inline';
import outlineCss from './connection-outline.element.css?inline';
import {FOLD, type NodePickEvent} from './connection-drawing.ts';
import './connection-drawing.ts'; // defines <hp-connection-drawing>
import {chipsOf, linksOf, pressChip, summaryOf, type Chip, type Selection} from './connections/controls.ts';
import {nodeIcons} from './connections/icons.ts';
import {connectionLayout} from './connections/layout.ts';
import {keptFor, outlineOf, type OutlineGroup, type OutlineRow} from './connections/outline.ts';
import {connectionView, searchOf, type ConnectionModel, type EdgeKind} from './connections/model.ts';
import {connectionIds, connectionTreeOf, manifestLoaderFor, type ManifestLoader} from './connections/source.ts';
import {sheetStateOf, type SheetState} from './connections/states.ts';
import {stripOf, type StripView} from './connections/strip.ts';
import {captionWord, connectionSentence, linkWord, nodeWords, type NodeWords} from './connections/words.ts';
import {pathOf} from './connections/model.ts';
import {CONNECTIONS_SHEET} from './sheets.ts';

/** The CSS class of a line, by its kind, as the drawing's: the legend and the strip draw the same samples. */
const LINE_CLASS: Record<EdgeKind, string> = {
  ethernet: 'eth',
  wifi: 'wifi',
  thread: 'thread',
  zigbee: 'zigbee',
  zwave: 'zwave',
  bluetooth: 'bt',
  cloud: 'cloud',
  network: 'net',
  unknown: 'unk',
};

/** The line types the legend names, in order (Z-Wave only in a house that has one). */
const LEGEND: readonly EdgeKind[] = [
  'ethernet',
  'wifi',
  'thread',
  'zigbee',
  'zwave',
  'bluetooth',
  'cloud',
  'network',
  'unknown',
];

export class ConnectionMapElement extends LitElement {
  static override properties = {
    detail: {attribute: false},
    selection: {state: true},
    query: {state: true},
    shown: {state: true},
    chosen: {state: true},
    groups: {state: true},
  };
  /** What the sheet host was asked to show: `{links: ['thread']}` opens with that link type's chip pressed (the Thread card's On the map); none for the Whole house button. */
  declare detail: unknown;
  /** The chips pressed. */
  declare private selection: Selection;
  /** The search field's text. */
  declare private query: string;
  /** The hubs whose devices are shown (a count node opened, the cloud group opened). */
  declare private shown: ReadonlySet<string>;
  /** The device whose path is lit, or undefined. */
  declare private chosen: string | undefined;
  /** The phone's groups the household opened (true) or closed (false); one it has not touched is open while a search or a filter is on, else closed. */
  declare private groups: ReadonlyMap<string, boolean>;

  // The lines and the link palette are in connection-lines.element.css, the sheet's own rules in connection-map.element.css, the phone's outline in connection-outline.element.css.
  static override styles = [
    common,
    glass,
    unsafeCSS(forShadow(linesCss)),
    unsafeCSS(forShadow(ownCss)),
    unsafeCSS(forShadow(outlineCss)),
  ];

  private readonly storeController = new StoreController(this, {ids: store => connectionIds(store)});
  // reflects the design, the theme and the glass onto the host, which the sheet's wells read
  private readonly appearance = new AppearanceConsumer(this);
  private loader: ManifestLoader | undefined;
  // the api arrives with the connection; the manifests are asked for once it has
  private readonly apiConsumer = new ContextConsumer(this, {
    context: apiContext,
    subscribe: false,
    callback: (api: PanelApi) => {
      this.loader = manifestLoaderFor(api);
      this.requestUpdate();
    },
  });
  // the row of the type chips fades at its end only while there is more of it to scroll to: its width is watched, and its scroll
  private readonly chipRow = new ResizeController(this, () => this.renderRoot.querySelector('.filters .scroll'));
  // what the last update worked out
  private tree: ConnectionModel | null = null;
  private view: ConnectionModel | null = null;
  private found: string[] = [];
  private state: SheetState = {reading: true, settling: false, equipmentUnknown: false, empty: false};

  constructor() {
    super();
    this.detail = undefined;
    this.selection = {links: new Set(), offline: false};
    this.query = '';
    this.shown = new Set();
    this.chosen = undefined;
    this.groups = new Map();
  }

  override disconnectedCallback(): void {
    this.loader?.leave(this);
    super.disconnectedCallback();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    // a request that names link types opens the sheet with their chips pressed
    if (changed.has('detail')) this.selection = {links: new Set(linksOf(this.detail)), offline: false};
    const {store} = this.storeController;
    const answer = this.loader?.get(this);
    this.tree = connectionTreeOf(store, answer ?? null);
    this.state = sheetStateOf(store.hass ? registriesOf(store.hass) : {}, answer, this.tree);
    this.view = null;
    this.found = [];
    const {tree} = this;
    if (!tree || this.state.reading) return;
    this.found = searchOf(tree, this.query);
    // a match a count node hides is shown: the hubs above each match are opened; the outline folds nothing, its groups are what close
    const open = new Set(this.phone ? tree.nodes.map(({id}) => id) : this.shown);
    for (const id of this.found)
      for (let at = tree.byId.get(id)?.parent; at; at = tree.byId.get(at)?.parent) open.add(at);
    this.view = connectionView(tree, {filter: this.selection, open});
  }

  // the phone's shape: an outline, not a drawing
  private get phone(): boolean {
    return this.appearance.value?.compact === true;
  }

  protected override updated(): void {
    this.fade();
  }

  // the class is the row's own (its template binds none), so setting it draws nothing again
  private readonly fade = (): void => {
    const row = this.renderRoot.querySelector<HTMLElement>('.filters .scroll');
    row?.classList.toggle('more', row.scrollLeft + row.clientWidth < row.scrollWidth - 1);
  };

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the element only says so
  private readonly dismiss = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(CONNECTIONS_SHEET));
  };

  private readonly onPick = (e: NodePickEvent): void => {
    const {view} = this;
    const id = e.detail.id;
    if (!view) return;
    if (id.startsWith(FOLD)) {
      const shown = new Set(this.shown);
      shown.delete(id.slice(FOLD.length));
      this.shown = shown;
      return;
    }
    const node = view.byId.get(id);
    if (!node) return;
    // a count node opens its hub; so does a folded group; a piece of equipment is a device to choose, and its clients open from their count node
    if (node.role === 'count' || (node.fold === 'closed' && node.role !== 'equipment')) {
      this.shown = new Set(this.shown).add(node.opens ?? node.id);
    } else if (node.role === 'device' || node.role === 'equipment') this.chosen = this.chosen === id ? undefined : id;
  };

  private readonly onSearch = (e: Event): void => {
    this.query = (e.target as HTMLInputElement).value;
  };

  // Enter in the search field chooses the first match, which is the one the drawing has centred
  private readonly onSearchKey = (e: KeyboardEvent): void => {
    if (e.key === 'Enter' && this.found[0]) this.chosen = this.found[0];
  };

  private readonly openElsewhere = (strip: StripView): void => {
    if (strip.open) this.dispatchEvent(new SheetRequestEvent(strip.open.sheet, strip.open.detail));
  };

  protected override render() {
    const {tree, view, state} = this;
    const {t} = this.storeController.store;
    // one sheet for every state, so the one that said "Reading the devices…" is the one the picture fills: a second sheet would come in again and lose the opener the focus goes back to.
    // Until the registries are here it says so and draws no picture (never Home Assistant alone)
    const ready = tree && view && !state.reading;
    return html`<hp-sheet
      .open=${true}
      .icon=${'map'}
      .color=${'var(--nav-sel-fg)'}
      .heading=${t('network.connections.title')}
      .closeLabel=${t('network.close')}
      @sheet-close=${this.dismiss}
    >
      ${ready ? html`<div slot="sub">${summaryOf(tree.counts, t)}</div>` : nothing}
      <div class="body">
        ${
          ready
            ? html`${this.phone ? this.outline(tree, view) : this.drawing(tree, view)} ${this.notes(state)}`
            : html`<p class="reading" role="status">${t('network.connections.loading')}</p>`
        }
      </div>
    </hp-sheet>`;
  }

  // a tablet: the search and chips, the drawing, the strip and the legend
  private drawing(tree: ConnectionModel, view: ConnectionModel) {
    const {store} = this.storeController;
    const {t} = store;
    const icons = nodeIcons(view, store.hass ? registriesOf(store.hass) : {}, store.hass?.states ?? {});
    const words = new Map<string, NodeWords>(view.nodes.map(node => [node.id, nodeWords(node, t)]));
    const layout = connectionLayout(view, 0);
    const path = new Set(this.chosen ? pathOf(tree, this.chosen).map(step => step.id) : []);
    const lit = this.query.trim() ? new Set(this.found.filter(id => view.byId.has(id))) : null;
    return html` ${this.tools(tree)}
      <div class="map hp-glass-well">
        <hp-connection-drawing
          .layout=${layout}
          .nodes=${view.byId}
          .icons=${icons}
          .words=${words}
          .captions=${layout.captions.map(caption => captionWord(caption.caption, t))}
          .selected=${this.chosen}
          .path=${path}
          .lit=${lit}
          .focusId=${lit?.size ? this.found.find(id => lit.has(id)) : undefined}
          .label=${connectionSentence(tree.counts, t)}
          .zoomLabels=${{
            in: t('network.connections.zoom.in'),
            out: t('network.connections.zoom.out'),
            fit: t('network.connections.zoom.fit'),
          }}
          @node-pick=${this.onPick}
        ></hp-connection-drawing>
        ${lit && !lit.size ? html`<p class="none" role="status">${t('network.connections.empty')}</p>` : nothing}
      </div>
      ${this.strip(tree)} ${this.legend(tree)}`;
  }

  // a phone: the search with Offline beside it, a scrolling row of the link chips, and the outline
  private outline(tree: ConnectionModel, view: ConnectionModel) {
    const {store} = this.storeController;
    const {t} = store;
    const chips = chipsOf(tree.counts, this.selection, t);
    const filtering = this.selection.links.size > 0 || this.selection.offline;
    const keep = this.query.trim() ? keptFor(view, this.found) : undefined;
    const icons = nodeIcons(view, store.hass ? registriesOf(store.hass) : {}, store.hass?.states ?? {});
    const outline = outlineOf(view, icons, t, keep);
    const strip =
      this.chosen && store.hass
        ? stripOf(tree, this.chosen, registriesOf(store.hass), store.hass.states, {t, fmt: store.fmt, now: Date.now()})
        : null;
    return html` <div class="tools">
        ${this.searchField()}
        ${chips.filter(chip => chip.id === 'offline').map(chip => this.chip({...chip, label: t('network.connections.outline.offline')}))}
      </div>
      <div class="filters ${filtering ? '' : 'rest'}" role="group" aria-label=${t('network.connections.filters')}>
        <div class="scroll" @scroll=${this.fade}>
          ${chips.filter(chip => chip.id !== 'offline').map(chip => this.chip(chip))}
        </div>
      </div>
      <ul class="ol" aria-label=${t('network.connections.outline.list')}>
        <li class="ol-home hp-glass-well" style="--lc: var(--nav-sel-fg)">
          ${this.icon('house')}
          <span class="ol-name">${outline.home.title}<small>${outline.home.sub}</small></span>
        </li>
        ${outline.groups.map(group => this.group(group, filtering || !!keep, strip, tree))}
      </ul>
      ${keep && !keep.size ? html`<p class="ol-none" role="status">${t('network.connections.empty')}</p>` : nothing}`;
  }

  // the partial states, in one place for both shapes (spec 54): no equipment layer, no device to draw, the rest still on its way
  private notes(state: SheetState) {
    const {t} = this.storeController.store;
    return html`${state.empty ? html`<p class="unknown-note">${t('network.connections.sentence.none')}</p>` : nothing}${
      state.equipmentUnknown ? html`<p class="unknown-note">${t('network.connections.equipmentUnknown')}</p>` : nothing
    }${state.settling ? html`<p class="reading" role="status">${t('network.connections.loading')}</p>` : nothing}`;
  }

  // a group: its head is a button that opens and closes it (a search or a filter opens the groups it keeps, until the household closes one)
  private group(group: OutlineGroup, auto: boolean, strip: StripView | null, tree: ConnectionModel) {
    const open = this.groups.get(group.id) ?? auto;
    return html`<li class="ol-group hp-glass-well" style="--lc: var(--l-${LINE_CLASS[group.link]})">
      <button
        type="button"
        class="ol-head"
        data-group=${group.key}
        aria-expanded=${open ? 'true' : 'false'}
        @click=${() => (this.groups = new Map(this.groups).set(group.id, !open))}
      >
        ${this.icon(group.icon)}<span class="ol-name">${group.title}</span>${' '}<span class="ol-count"
          >${group.count}</span
        >${ico(open ? 'chevd' : 'chev', 16)}
      </button>
      ${open ? this.rows(group.rows, LINE_CLASS[group.line], strip, tree) : nothing}
    </li>`;
  }

  // a list of rows under a line of the link that joins them to what is above; a device's own devices are nested under its row
  private rows(
    rows: readonly OutlineRow[],
    line: string,
    strip: StripView | null,
    tree: ConnectionModel,
  ): TemplateResult {
    return html`<ul class="ol-kids ol-${line}">
      ${rows.map(row => {
        const chosen = strip?.id === row.id ? strip : null;
        return html`<li>
          ${this.row(row, chosen, tree)} ${chosen ? this.card(chosen) : nothing}
          ${row.rows.length ? this.rows(row.rows, LINE_CLASS[row.rows[0].via], strip, tree) : nothing}
        </li>`;
      })}
    </ul>`;
  }

  // a row: the link's icon, the name with what it is, and the state; the one chosen says more under its name and has no state beside it
  private row(row: OutlineRow, chosen: StripView | null, tree: ConnectionModel) {
    const {t} = this.storeController.store;
    const seen = tree.byId.get(row.id)?.lastSeen ?? null;
    const sub = chosen
      ? [
          chosen.link,
          chosen.signal,
          chosen.stateWord,
          seen === null ? '' : t('network.connections.outline.seen', {when: chosen.seen}),
        ]
          .filter(Boolean)
          .join(' · ')
      : row.sub;
    return html`<button
      type="button"
      class="ol-row ${chosen ? 'sel' : ''} ${row.state === 'offline' ? 'off' : ''}"
      data-id=${row.id}
      style="--lc: var(--l-${LINE_CLASS[row.link]})"
      aria-expanded=${chosen ? 'true' : 'false'}
      @click=${() => (this.chosen = this.chosen === row.id ? undefined : row.id)}
    >
      ${this.icon(row.icon ?? 'more')}<span class="ol-name">${row.name}<small>${sub}</small></span
      >${chosen ? nothing : html`<span class="ol-st">${row.stateWord}</span>`}
    </button>`;
  }

  // the card under the row chosen: its path to Home Assistant as a vertical chain (each hop's icon and name, the word of the line to the next, drawn as that line), and the buttons it has
  private card(strip: StripView) {
    const {t} = this.storeController.store;
    return html`<section class="ol-card" aria-label=${t('network.connections.strip.path')}>
      <h3>${t('network.connections.strip.path')}</h3>
      <ol class="ol-chain">
        ${strip.hops.map(
          hop =>
            html`<li>
              <span class="ol-hop">${this.icon(hop.icon)}${hop.title}</span>${
                hop.via === null ? nothing : html`<span class="ol-via ol-${LINE_CLASS[hop.via]}">${hop.viaWord}</span>`
              }
            </li>`,
        )}
      </ol>
      <div class="ol-acts">
        ${
          strip.open
            ? html`<button type="button" class="btn open" @click=${() => this.openElsewhere(strip)}>
                ${t(strip.open.label)}
              </button>`
            : nothing
        }
        ${
          strip.haPath
            ? html`<a class="btn link2" href=${strip.haPath} target="_top">${t('network.connections.outline.inHa')}</a>`
            : nothing
        }
      </div>
    </section>`;
  }

  // the search field
  private searchField() {
    const {t} = this.storeController.store;
    return html`<label class="search">
      ${this.icon('search')}
      <input
        type="search"
        .value=${this.query}
        placeholder=${t('network.connections.search')}
        aria-label=${t('network.connections.search')}
        @input=${this.onSearch}
        @keydown=${this.onSearchKey}
      />
    </label>`;
  }

  // the search field and the filter chips, as toggle buttons
  private tools(tree: ConnectionModel) {
    const {t} = this.storeController.store;
    const chips = chipsOf(tree.counts, this.selection, t);
    return html`<div class="tools">
      ${this.searchField()}
      <div
        class="filters ${this.selection.links.size || this.selection.offline ? '' : 'rest'}"
        role="group"
        aria-label=${t('network.connections.filters')}
      >
        <div class="scroll" @scroll=${this.fade}>
          ${chips.filter(chip => chip.id !== 'offline').map(chip => this.chip(chip))}
        </div>
        ${chips.filter(chip => chip.id === 'offline').map(chip => this.chip(chip))}
      </div>
    </div>`;
  }

  // a chip is pressed: a filter asks to see its matches, so the cloud group, which folds into itself, is opened with it (the household may close it again)
  private press(id: Chip['id']): void {
    this.selection = pressChip(this.selection, id);
    if (this.selection.links.size || this.selection.offline) this.shown = new Set(this.shown).add('@group:cloud');
  }

  // a chip is a toggle button: its pressed state is the selection's
  private chip(chip: Chip) {
    return html`<button
      type="button"
      class="chip ${chip.id === 'all' ? 'all' : chip.id === 'offline' ? 'off' : ''}"
      data-chip=${chip.id}
      style=${chip.id === 'all' || chip.id === 'offline' ? '' : `--lc: var(--l-${LINE_CLASS[chip.id]})`}
      aria-pressed=${chip.pressed ? 'true' : 'false'}
      @click=${() => this.press(chip.id)}
    >
      ${chip.id === 'offline' ? html`<span class="dot"></span>` : chip.icon ? this.icon(chip.icon) : nothing}${chip.label}
      <span class="n">${chip.count}</span>
    </button>`;
  }

  private icon(name: IconName) {
    return ico(name, 18);
  }

  // the path of the device chosen, in boxes and lines, with its link, state and last seen, and what it can open
  private strip(tree: ConnectionModel) {
    const {store} = this.storeController;
    const {t} = store;
    const strip =
      this.chosen && store.hass
        ? stripOf(tree, this.chosen, registriesOf(store.hass), store.hass.states, {t, fmt: store.fmt, now: Date.now()})
        : null;
    if (!strip)
      return html`<section class="strip hp-glass-well idle" aria-live="polite">
        <p class="strip-hint">${t('network.connections.strip.hint')}</p>
      </section>`;
    return html`<section
      class="strip hp-glass-well"
      aria-label=${t('network.connections.strip.path')}
      aria-live="polite"
    >
      <div class="lead">
        <h3>${strip.name} <span class="tag">${t('network.connections.strip.selected')}</span></h3>
        <p class="say">${strip.sentence}</p>
        <div class="chain" aria-hidden="true">
          ${strip.hops.map(
            (hop, index) =>
              html`<span class="hop ${index === 0 ? 'sel' : ''}">${this.icon(hop.icon)}${hop.title}</span>${
                  hop.via === null
                    ? nothing
                    : html`<span class="link">${hop.viaWord}<span class="ln ${LINE_CLASS[hop.via]}"></span></span>`
                }`,
          )}
        </div>
      </div>
      <dl class="facts">
        <dt>${t('network.connections.strip.link')}</dt>
        <dd>${strip.link}</dd>
        ${
          strip.signal
            ? html`<dt>${t('network.connections.strip.signal')}</dt>
                <dd>${strip.signal}</dd>`
            : nothing
        }
        <dt>${t('network.connections.strip.state')}</dt>
        <dd>${strip.stateWord}</dd>
        <dt>${t('network.connections.strip.seen')}</dt>
        <dd>${strip.seen}</dd>
      </dl>
      <div class="acts">
        ${
          strip.open
            ? html`<button type="button" class="btn open" @click=${() => this.openElsewhere(strip)}>
                ${t(strip.open.label)}
              </button>`
            : nothing
        }
        ${
          strip.haPath
            ? html`<a class="btn link2" href=${strip.haPath} target="_top"
                >${t('network.connections.openHa')}${this.icon('ext')}</a
              >`
            : nothing
        }
      </div>
    </section>`;
  }

  // what each kind of line looks like
  private legend(tree: ConnectionModel) {
    const {t} = this.storeController.store;
    const word = (kind: EdgeKind): string =>
      kind === 'unknown'
        ? t('network.connections.pathUnknown')
        : kind === 'network'
          ? t('network.connections.legend.network')
          : linkWord(kind, t);
    return html`<ul class="key" aria-label=${t('network.connections.legend')}>
      ${LEGEND.filter(kind => kind !== 'zwave' || tree.counts.byLink.zwave > 0).map(
        kind =>
          html`<li>
            <svg width="34" height="8" aria-hidden="true">
              ${svg`<path class="edge ${LINE_CLASS[kind]}" d="M2 4H32" style="opacity: 1" />`}</svg
            >${word(kind)}
          </li>`,
      )}
    </ul>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-connection-map': ConnectionMapElement;
  }
}

if (!customElements.get('hp-connection-map')) customElements.define('hp-connection-map', ConnectionMapElement);
