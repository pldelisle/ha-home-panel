// <hp-lights-pane>: the Lights tab: the header with its line; the Adaptive Lighting card; then the rooms as tiles on the page grid, a linked pair side by side as one wide block, in rows on a tablet (with All off)
// and two to a row on a phone; a room's sheet.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over view models: `lightsModel` and `sheetModel` run in `willUpdate`, keyed by room (Lit docs, repeat); a store controller on `lightIds` paused off screen
// (ADR 0012) and held under a slider's finger; the commands run by the kit's `CommandRunner` (ADR 0023). The page is arrangeable (spec 40, C11) as Home is, by the shell's edit mode: the shell says `editing`
// (a property, as the appearance is handed down, ADR 0018: a feature never imports the shell), the tiles are the grid's children, the kit's `DragReorderController` lifts one, `<hp-item-controls>` draws the size
// handle and the menu, and each change is `layouts.lights.<class>` of the system data through `SystemDataController` (`light_order` is read as a layout until one is saved, and never written). A linked pair is one block
// and moves as one (`move`'s units). The links are the system data's `light_links`.
// Must not: call the API but through its controllers, read an entity itself (`readLights` does), import the shell, hold a string the household reads, or keep edit mode's state (the shell does).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {ifDefined} from 'lit/directives/if-defined.js';
import {repeat} from 'lit/directives/repeat.js';
import {
  allOff,
  isAdapting,
  isNight,
  link,
  pairOf,
  setAdapt,
  setBrightness,
  setColorTemp,
  setColour,
  setNight,
  toggleOne,
  type LightServices,
} from './commands.ts';
import {lightIds} from './ids.ts';
import {SYSTEM_DATA_KEY, withLayout, withoutLayout} from '../../core/system-data.ts';
import {readLights, type LightsInputs, type LightTile as Room} from './inputs.ts';
import {LIGHT_RULES, lightKey, lightsColumns, lightsResetPlan, lightUnits, pairsBeside} from './layout.ts';
import {lightsModel, sheetModel, type LightsViewModel, type PlacedUnit, type SheetView} from './model.ts';
import {LightsCommands, lightServices} from './lights-commands.ts';
import type {AreaLevelEvent, AreaToggleEvent} from './light-tile.ts';
import type {ColourPickEvent, ColourStopEvent} from './colour-row.ts';
import type {SheetIntentEvent, SliderWords} from './light-sheet.ts';
import type {SliderChangeEvent} from './light-slider.ts';
import type {LinkPickEvent} from './link-picker.ts';
import {ROOM_SHEET} from './sheets.ts';
import './light-sheet.ts'; // defines <hp-light-sheet>
import './al-strip.ts'; // defines <hp-al-strip>
import {renderUnit} from './unit-rows.ts';
import paneOwn from './lights-pane.element.css?inline';
import unitRows from './unit-rows.css?inline';
import {rejectionReason, type PanelApi} from '../../core/api.ts';
import {movedItem, removedLayout, reorderedLayout, type LayoutSnapshot} from '../../core/arrange.ts';
import type {MessageKey} from '../../core/i18n/en.ts';
import {
  keepingSaved,
  layoutClass,
  materialise,
  nextSize,
  resize,
  type LayoutClass,
  type SavedLayout,
  type Size,
} from '../../core/layout.ts';
import {registriesOf} from '../../core/registry.ts';
import {sunToday} from '../../providers/sun.ts';
import {DragReorderController, moveBy} from '../../ui/controllers/drag-reorder.ts';
import {apiContext} from '../../ui/contexts.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SystemDataController} from '../../ui/controllers/system-data.ts';
import {TickController} from '../../ui/controllers/tick.ts';
import {EditAnnounceEvent, EditBusyEvent, EditDragEvent, EditSavedEvent} from '../../ui/edit-events.ts';
import {SheetDismissEvent, ToastEvent, type ItemControlEvent} from '../../ui/events.ts';
import '../../ui/item-controls.ts'; // defines <hp-item-controls>
import type {ItemControl, ItemControlLabels} from '../../ui/item-controls.ts';
import {ItemSlide} from '../../ui/item-slide.ts';
import {lens} from '../../ui/lens.ts';
import '../../ui/page-grid.ts'; // defines <hp-page-grid>
import '../../ui/pane-header.ts'; // defines <hp-pane-header>
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

/** The now mark moves each minute. */
const TICK_MS = 60_000;
/** After a slider's release the pills settle this long before the house's state draws them again, as the legacy sheet let them. */
const SETTLE_MS = 60;
/** A block takes this long to fade out before it is saved as removed (none under Reduce Motion). */
const FADE_MS = 180;

export class LightsPane extends LitElement {
  static override properties = {
    active: {type: Boolean, reflect: true},
    editing: {type: Boolean, reflect: true},
    roomKey: {},
    leaving: {state: true},
  };
  /** Set by the shell: this pane is the tab on screen. A hidden pane listens to no entity and keeps what it drew. */
  declare active: boolean;
  /** Set by the shell: edit mode is on. The tiles wobble and take no taps, a drag or an arrow key moves one, and each wears its controls. */
  declare editing: boolean;
  /** The room whose sheet is open, bound by the descriptor from the sheet host's detail; undefined while none is. */
  declare roomKey: string | undefined;
  /** The blocks fading out on their way to being removed: their controls are gone, and a second press on one does nothing. */
  declare private leaving: ReadonlySet<string>;

  // The element's own rules, its `:host` and what only its tree has, are in lights-pane.element.css.
  static override styles = [common, unsafeCSS(forShadow(unitRows)), unsafeCSS(forShadow(paneOwn))];

  // held while a finger is on a slider: a change of the house then waits for the release, so the pill stays under the finger
  private readonly storeController = new StoreController(this, {
    ids: store => lightIds(store),
    held: () => this.sliding,
  });
  private readonly appearance = new AppearanceConsumer(this);
  // the optimistic values and the runner, which <hp-lights-room> shares (ADR 0039)
  private readonly commands = new LightsCommands(this, () => this.storeController.store.t);
  private api: PanelApi | undefined;
  // the api arrives with the connection; the system data is read once the pane has both
  private readonly apiConsumer = new ContextConsumer(this, {
    context: apiContext,
    subscribe: false,
    callback: api => {
      this.api = api;
    },
  });
  private readonly systemData = new SystemDataController(
    this,
    () => (this.api ? {api: this.api, store: this.storeController.store} : null),
    SYSTEM_DATA_KEY,
  );
  private inputs: LightsInputs | undefined;
  private view: LightsViewModel | undefined;
  private sheet: SheetView | null = null;
  /** The room's sheet that has closed and is still going back into its tile: drawn, `leaving`, until it says `sheet-left`. */
  private leavingSheet: SheetView | null = null;
  // Edit mode: a block follows the pointer, the one under it gives way, an arrow key moves the focused one, and the layout is saved
  private readonly reorder = new DragReorderController(this, {
    enabled: () => this.editing,
    keys: () => this.shownKeys(),
    keyOf: unit => unit.dataset.key,
    onReorder: keys => this.onReorder(keys),
  });
  // the blocks slide to their places when an action reflows the grid
  private readonly slide = new ItemSlide({
    items: () => [...this.renderRoot.querySelectorAll<HTMLElement>('.lgrid > .lunit:not([hidden])')],
    controls: () => this.renderRoot.querySelector('hp-item-controls'),
  });
  // the block the hand is on: the one lifted by a finger, or the one an arrow key was pressed on
  private grabbed: string | undefined;
  // the layout class the page had when editing began, kept until it ends, so a resize never changes what is being arranged
  private editedClass: LayoutClass | undefined;
  /** A finger is on a slider of the sheet, or it was released less than `SETTLE_MS` ago. */
  private sliding = false;
  private settle: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    super();
    this.active = false;
    this.editing = false;
    this.roomKey = undefined;
    this.leaving = new Set();
    new TickController(this, TICK_MS, () => this.active);
  }

  /**
   * "Link with": the pairs are saved for every screen and said once Home Assistant accepts them, and a new partner's lights are set at
   * once, as the legacy panel did, whether or not the save is accepted.
   */
  private link(key: string, partnerKey: string): void {
    const rooms = this.read()?.tiles ?? [];
    const tile = rooms.find(room => room.key === key);
    const change = tile && link(tile, partnerKey, rooms);
    if (!change) return;
    // the save goes out first and the copy right after it, without waiting for the answer, as the legacy panel sent them
    void this.save({light_links: change.pairs}, change.toast, 'lights.linkNotSaved');
    void this.commands.runAll(change.commands);
  }

  // The pause and the resume sit in willUpdate: a resume asks for an update, and one asked for here is this one.
  protected override willUpdate(changed: PropertyValues<this>): void {
    // the pane listens while it is the tab, and while its room's sheet is open over another view (a room view's tile asks for it, ADR 0039):
    // the sheet's sliders and switches read the house as it changes
    if (changed.has('active') || changed.has('roomKey')) {
      if (this.active || this.roomKey) this.storeController.resume();
      else this.storeController.pause();
    }
    // the class is taken as editing begins and let go as it ends, when it is read again
    if (changed.has('editing')) this.editedClass = this.editing ? this.layoutClass : undefined;
    // a sheet closed under the finger (Escape, the scrim, a room gone) says no `drag-end`: the hold ends with it
    if (changed.has('roomKey') && !this.roomKey && this.sliding) {
      clearTimeout(this.settle);
      this.sliding = false;
      this.storeController.release();
    }
    // the sheet that closes stays drawn while it leaves (its element says when it has); one that opens takes its place
    if (changed.has('roomKey') && !this.roomKey && this.sheet) {
      this.leavingSheet = this.sheet;
      this.sheet = null;
    }
    if (!this.active && !this.roomKey) return;
    const inputs = this.read();
    if (!inputs) return;
    const {store} = this.storeController;
    this.inputs = inputs;
    this.sheet = this.roomKey ? sheetModel(this.roomKey, inputs, {t: store.t, isAdmin: store.isAdmin}) : null;
    if (this.sheet) this.leavingSheet = null;
    // behind another view's sheet the pane is not on screen: only the sheet is drawn, so the rest of the model is left
    if (!this.active) return;
    const {hass, fmt} = store;
    const now = Date.now();
    // the one pair every tab says; a noon is only drawn between a rise and a set, so a house with neither has none to give
    const today = sunToday(hass!.states, store.config, {
      latitude: hass!.config.latitude,
      longitude: hass!.config.longitude,
      day: fmt.isoDay(now),
    });
    const sun = {rise: today.rise, set: today.set, noon: today.noon ?? now};
    this.view = lightsModel(inputs, {
      t: store.t,
      fmt,
      now,
      sun,
      compact: this.appearance.value?.compact === true,
      isAdmin: store.isAdmin,
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.settle);
    this.sliding = false;
  }

  // a room Home Assistant no longer lists has no sheet to show: the host is asked to close it
  protected override updated(): void {
    if (this.roomKey && this.inputs && !this.sheet) this.dispatchEvent(new SheetDismissEvent(ROOM_SHEET));
    this.slide.play();
  }

  /** The layout class of this screen: a phone's, a tablet's or a wide one's; fixed for as long as the page is edited. */
  private get layoutClass(): LayoutClass {
    return (
      this.editedClass ??
      layoutClass({compact: this.appearance.value?.compact === true, wide: this.appearance.value?.wide === true})
    );
  }

  private read(): LightsInputs | undefined {
    const {store} = this.storeController;
    const {hass} = store;
    if (!hass) return undefined;
    return readLights(
      hass.states,
      registriesOf(hass),
      store.names,
      store.config,
      this.systemData.value,
      this.layoutClass,
    );
  }

  protected override render() {
    // behind a room view's sheet (not the tab, its room's sheet open): the sheet alone
    if (!this.active && (this.roomKey || this.leavingSheet)) return this.renderSheet();
    const view = this.view;
    if (!view) return nothing;
    const {t} = this.storeController.store;
    const compact = this.appearance.value?.compact === true;
    return html`<hp-pane-header .icon=${'bulb'} .color=${'var(--warn)'} .heading=${t('lights.title')}>
        <div slot="sub">${view.summary}</div>
      </hp-pane-header>
      ${view.strip ? html`<hp-al-strip .strip=${view.strip}></hp-al-strip>` : nothing}
      ${compact ? this.renderTiles(view) : this.renderRows(view)}${this.renderSheet()}${lens}`;
  }

  // the room's sheet, over the page while it is open and while it leaves; what it asks comes back here
  private renderSheet() {
    const view = this.sheet ?? this.leavingSheet;
    if (!view) return nothing;
    const {t} = this.storeController.store;
    const words: SliderWords = {
      br: v => (v ? t('lights.percent', {n: String(v)}) : t('lights.off')),
      ct: k => t('lights.kelvin', {k: String(k)}),
    };
    return html`<hp-light-sheet
      .view=${view}
      .leaving=${!this.sheet}
      @sheet-left=${this.onSheetLeft}
      .words=${words}
      .doneLabel=${t('lights.done')}
      @area-toggle=${this.onToggle}
      @slider-change=${this.onSlider}
      @sheet-intent=${this.onIntent}
      @colour-pick=${this.onColour}
      @colour-stop=${this.onColourStop}
      @link-pick=${this.onLinkPick}
      @drag-start=${this.onSlideStart}
      @drag-end=${this.onSlideEnd}
    ></hp-light-sheet>`;
  }

  // the tablet's card: its line and All off, then the rows
  private renderRows(view: LightsViewModel) {
    const {card, allOff: off} = view;
    return html`<div class="lcard" id="lights">
      <div class="top">
        <span class="lbl">${card.title}</span
        ><span class="right"
          >${card.right}${
            off.show
              ? html`<button type="button" class="lbtn" data-l="alloff" @click=${this.onAllOff}>${off.label}</button>`
              : nothing
          }</span
        >
      </div>
      ${card.empty ? nothing : this.renderUnits(view, 'lrows')}
    </div>`;
  }

  // the phone's grid, or its hint when the house has no light
  private renderTiles(view: LightsViewModel) {
    return view.emptyHint
      ? html`<div class="ltiles" id="ltiles"><p class="hint">${view.emptyHint}</p></div>`
      : this.renderUnits(view, 'ltiles');
  }

  // The page grid and its blocks, in the drag's order while one is under way. The grid is `plain`: the pane's blocks are groups of a page being edited and a button's tile otherwise, not list items.
  private renderUnits(view: LightsViewModel, kind: 'lrows' | 'ltiles') {
    const units = this.reorder.arrange(view.units, unit => lightKey(unit.key));
    const {reorder} = this;
    return html`<hp-page-grid
      class="lgrid"
      id=${ifDefined(kind === 'ltiles' ? 'ltiles' : undefined)}
      plain
      .columns=${lightsColumns(this.layoutClass)}
      ?data-arranging=${this.editing}
      @area-toggle=${this.onToggle}
      @area-level=${this.onLevel}
      @pointerdown=${this.onPointerDown}
      @pointermove=${reorder.onPointerMove}
      @pointerup=${this.onPointerUp}
      @pointercancel=${this.onPointerUp}
      @keydown=${this.onKeyDown}
      @keyup=${this.onKeyUp}
      @click=${this.onClick}
      >${this.renderItemHint()}${repeat(
        units,
        unit => unit.key,
        unit => this.renderBlock(unit),
      )}${this.renderControls(view)}</hp-page-grid
    >`;
  }

  // One block of the grid: a tile, or a linked pair, in a box that is the item (its key and size), the one stop of the keyboard and the one thing a finger lifts while the page is edited.
  private renderBlock(unit: PlacedUnit) {
    const key = lightKey(unit.key);
    const {editing} = this;
    return html`<div
      class="lunit"
      data-key=${key}
      data-size=${unit.size}
      data-lifted=${ifDefined(editing && this.reorder.lifted === key ? '' : undefined)}
      tabindex=${ifDefined(editing ? 0 : undefined)}
      role=${ifDefined(editing ? 'group' : undefined)}
      aria-label=${ifDefined(editing ? this.unitName(unit) : undefined)}
      aria-describedby=${ifDefined(editing ? 'lights-hint' : undefined)}
    >
      ${renderUnit(unit, {editing, inert: editing})}
    </div>`;
  }

  // ---- edit mode ----

  // What a screen reader calls a block: the room, or the two rooms of a pair.
  private unitName(unit: PlacedUnit): string {
    const {t} = this.storeController.store;
    const [first, second] = unit.tiles;
    return second ? t('lights.pairName', {first: first.name, second: second.name}) : first.name;
  }

  // The keys of the blocks drawn, in the page's order: what a drag or an arrow key reorders.
  private shownKeys(): string[] {
    return (this.view?.units ?? []).map(unit => lightKey(unit.key));
  }

  // The controls of every block, one overlay over the grid, while the page is edited; it steps aside while a finger holds a block.
  private renderControls(view: LightsViewModel) {
    if (!this.editing) return nothing;
    const {t} = this.storeController.store;
    const items: ItemControl[] = view.units.map(unit => {
      const name = this.unitName(unit);
      return {
        key: lightKey(unit.key),
        menuLabel: t('arrange.itemMenu', {name}),
        resizeLabel: t('arrange.resize', {name, size: t(`arrange.size.${unit.size}`)}),
        size: unit.size,
        // a pair is one wide block of two small tiles, and has no other size; it is removed whole
        sizes: unit.tiles.length > 1 ? [unit.size] : LIGHT_RULES.sizes,
        canRemove: true,
        removeLabel: t('arrange.remove', {name}),
        leaving: this.leaving.has(lightKey(unit.key)),
      };
    });
    const labels: ItemControlLabels = {
      earlier: t('arrange.moveEarlier'),
      later: t('arrange.moveLater'),
      remove: t('arrange.menu.remove'),
      sizes: {s: t('arrange.size.s'), w: t('arrange.size.w'), l: t('arrange.size.l'), row: t('arrange.size.row')},
    };
    return html`<hp-item-controls
      .items=${items}
      .labels=${labels}
      ?hidden=${this.reorder.lifted !== null}
      @item-control=${this.onItemControl}
    ></hp-item-controls>`;
  }

  // The layout an edit starts from: what the page shows (the saved layout, or the old order read as one, over today's order), a pair side by side, and what the house hid kept hidden.
  private startLayout(inputs: LightsInputs): SavedLayout {
    const {page} = inputs;
    const layout = materialise(page.defaults, page.saved, keepingSaved(page.known, page.saved));
    return {...layout, items: pairsBeside(layout.items, lightUnits(inputs.tiles))};
  }

  // A drop or an arrow key: the layout the page shows, with the block placed where the drag left it, is saved for every screen, and the move is said.
  private onReorder(order: string[]): void {
    const inputs = this.inputs;
    // a drop that lands after edit mode ended (a Done, an idle or a section change while a finger was down) is not saved and not said: the page is no longer being arranged
    if (!inputs || !this.editing) return;
    const shown = this.shownKeys();
    const layout = reorderedLayout(this.startLayout(inputs), shown, order, this.grabbed, inputs.page.units);
    const moved = movedItem(shown, order, this.grabbed);
    if (!layout || !moved) return;
    void this.saveLayout(layout);
    const unit = this.view?.units.find(u => lightKey(u.key) === moved.key);
    const {t} = this.storeController.store;
    if (unit)
      this.dispatchEvent(
        new EditAnnounceEvent(
          t('arrange.moved', {name: this.unitName(unit), position: order.indexOf(moved.key) + 1, total: order.length}),
        ),
      );
  }

  // A press on a block's controls: a move of one place (the menu's), or a size (the handle's, the next one; the menu's, the one chosen).
  private readonly onItemControl = (e: ItemControlEvent): void => {
    e.stopPropagation();
    const {key, action, size} = e.detail;
    if (action === 'resize') this.onResize(key, size);
    else if (action === 'remove') void this.removeItem(key);
    else if (action === 'earlier' || action === 'later') {
      const order = moveBy(this.shownKeys(), key, action === 'earlier' ? -1 : 1);
      if (!order) return;
      this.grabbed = key;
      this.slide.remember();
      this.onReorder(order);
    }
  };

  // A tile at another size: saved for every screen like a drop, and said ("Kitchen, wide"). A pair has only its one size.
  private onResize(key: string, to?: Size): void {
    const inputs = this.inputs;
    const unit = this.view?.units.find(u => lightKey(u.key) === key);
    if (!inputs || !this.editing || !unit || unit.tiles.length > 1) return;
    const size = to && LIGHT_RULES.sizes.includes(to) ? to : nextSize(LIGHT_RULES.sizes, unit.size);
    if (size === unit.size) return;
    this.slide.remember();
    void this.saveLayout(resize(this.startLayout(inputs), key, size));
    const {t} = this.storeController.store;
    this.dispatchEvent(
      new EditAnnounceEvent(
        t('arrange.resized', {name: this.unitName(unit), size: t(`arrange.size.${size}`).toLowerCase()}),
      ),
    );
  }

  // Writes the layout, or, for null, takes the page's saved layout away (the key removed); the raw value is what a save merges into, so another page's keys, a newer panel's and `light_order` stay. A refusal puts the
  // old one back and says why, until dismissed. The controller sends the saves one at a time; the shell hears when one is waiting (Undo is off meanwhile). Never rejects: whether it was saved is the answer.
  private async saveSnapshot(snapshot: LayoutSnapshot): Promise<boolean> {
    const {page, cls, layout} = snapshot;
    this.dispatchEvent(new EditBusyEvent(true));
    try {
      await this.systemData.set(fresh =>
        layout ? withLayout(fresh, page, cls, layout) : withoutLayout(fresh, page, cls),
      );
      return true;
    } catch (error) {
      const {t} = this.storeController.store;
      this.dispatchEvent(new ToastEvent(t('arrange.notSaved', {reason: rejectionReason(error)}), true));
      return false;
    } finally {
      this.dispatchEvent(new EditBusyEvent(this.systemData.busy));
    }
  }

  // What is saved for a class now, as the pane reads it (not what the page shows: the old `light_order` is no layout of the class): what Undo gives back.
  private savedFor(cls: LayoutClass): LayoutSnapshot {
    return {page: 'lights', cls, layout: this.systemData.parsed.layouts?.lights?.[cls] ?? null};
  }

  // A change the household made: saved, and, once Home Assistant has it, told to the shell with what was saved before, which is what Undo gives back.
  private async change(layout: SavedLayout | null, cls: LayoutClass, removed = false): Promise<boolean> {
    const before = this.savedFor(cls);
    const saved = await this.saveSnapshot({page: 'lights', cls, layout});
    if (saved) this.dispatchEvent(new EditSavedEvent(before, removed));
    return saved;
  }

  private saveLayout(layout: SavedLayout): Promise<boolean> {
    return this.change(layout, this.layoutClass);
  }

  /** Undo: puts a saved layout back (null: none was saved). Not a change of its own, so the shell's stack does not grow. Whether Home Assistant accepted it. */
  restore(snapshot: LayoutSnapshot): Promise<boolean> {
    return this.saveSnapshot(snapshot);
  }

  /**
   * Reset this page: the page shows today's order by area, every tile small and none hidden (`lightsResetPlan`: `none` when it shows that already, and nothing is written; an empty layout of the class's
   * own where the old `light_order` or the tablet's layout would show through). The links are left as they are. Resolves `none`, `done` or `failed`.
   */
  async resetPage(): Promise<'none' | 'done' | 'failed'> {
    const cls = this.layoutClass;
    const plan = lightsResetPlan(this.systemData.parsed, cls);
    if (plan === 'none') return 'none';
    return (await this.change(plan === 'remove' ? null : {items: [], hidden: []}, cls)) ? 'done' : 'failed';
  }

  /**
   * Takes a block off the Lights page: out of the layout and hidden, so that it stays removed when the house gains a light. A linked pair is one block and goes whole, both rooms (their link is kept: the room
   * views still show them, and Undo brings the block back). It fades out first (not under Reduce Motion), its controls gone.
   */
  async removeItem(key: string): Promise<void> {
    if (!this.inputs || !this.editing || this.leaving.has(key)) return;
    const unit = this.blockOfKey(key);
    const fade = unit && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.leaving = new Set([...this.leaving, key]);
    try {
      if (fade) {
        unit.setAttribute('data-leaving', '');
        await new Promise(done => setTimeout(done, FADE_MS));
      }
      // edit mode ended during the fade (Done, a section, the idle clock): the block stays
      const inputs = this.inputs;
      if (!this.editing || !inputs) return;
      const order = this.shownKeys();
      const layout = removedLayout(this.startLayout(inputs), key, inputs.page.defaults, inputs.page.units);
      // focus was on the block or its controls, which are gone: it goes to the block that takes the place
      const at = order.indexOf(key);
      const next = order[at + 1] ?? order[at - 1];
      if (await this.change(layout, this.layoutClass, true)) {
        await this.updateComplete;
        if (next !== undefined) this.blockOfKey(next)?.focus();
      }
    } finally {
      unit?.removeAttribute('data-leaving');
      this.leaving = new Set([...this.leaving].filter(k => k !== key));
    }
  }

  // the grid's block of a key
  private blockOfKey(key: string): HTMLElement | undefined {
    return [...this.renderRoot.querySelectorAll<HTMLElement>('.lgrid > .lunit')].find(b => b.dataset.key === key);
  }

  // the drag's start and its end are told to the shell, whose edit state has a `dragging` between them
  private readonly onPointerDown = (e: PointerEvent): void => {
    this.reorder.onPointerDown(e);
    this.grabbed = this.reorder.lifted ?? undefined;
    if (this.reorder.lifted !== null) this.dispatchEvent(new EditDragEvent('start'));
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    const lifted = this.reorder.lifted !== null;
    this.reorder.onPointerUp(e);
    if (lifted) this.dispatchEvent(new EditDragEvent('drop'));
  };

  // the block a key is pressed on, which a swap of two neighbours is named for
  private blockOf(e: KeyboardEvent): HTMLElement | undefined {
    return e
      .composedPath()
      .find((n): n is HTMLElement => n instanceof HTMLElement && n.parentElement === e.currentTarget);
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const unit = this.blockOf(e);
    this.grabbed = unit?.dataset.key;
    // Enter or Space on a block opens its menu, so that the menu is a key from the block and not a Tab through every block first. Space opens it when the key is let go (`onKeyUp`): opened on the press, the
    // release would press the entry that took the focus.
    if ((e.key === 'Enter' || e.key === ' ') && this.editing && unit && this.grabbed && e.composedPath()[0] === unit) {
      e.preventDefault();
      if (e.key === 'Enter') this.renderRoot.querySelector('hp-item-controls')?.openMenu(this.grabbed, unit);
      return;
    }
    this.reorder.onKeyDown(e);
  };

  // A click that stops here is the start of a drag that did not move. A click with no pointer (`detail` 0) is a screen reader's activation of the focused block, which a browse mode's Enter is: it opens the menu as Enter does.
  private readonly onClick = {
    handleEvent: (e: MouseEvent): void => {
      this.reorder.onClickCapture.handleEvent(e);
      if (e.detail !== 0 || !this.editing) return;
      const unit = e
        .composedPath()
        .find((n): n is HTMLElement => n instanceof HTMLElement && n.parentElement === e.currentTarget);
      if (unit?.dataset.key) this.renderRoot.querySelector('hp-item-controls')?.openMenu(unit.dataset.key, unit);
    },
    capture: true,
  };

  // The words every block is described by while the page is edited, in the tree the blocks are in; the shell shows the same words above the edit bar while a block has the focus.
  private renderItemHint() {
    if (!this.editing) return nothing;
    return html`<span id="lights-hint" hidden>${this.storeController.store.t('arrange.itemHint')}</span>`;
  }

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    const block = e.composedPath()[0];
    const key = block instanceof HTMLElement && block.parentElement === e.currentTarget ? block.dataset.key : undefined;
    if (e.key === ' ' && this.editing && key !== undefined) {
      e.preventDefault();
      this.renderRoot.querySelector('hp-item-controls')?.openMenu(key, block as HTMLElement);
    }
  };

  // ---- what a tap asks ----

  private readonly onToggle = (e: AreaToggleEvent): void => {
    e.stopPropagation();
    void this.commands.toggleArea(this.inputs?.tiles ?? [], e.detail.key);
  };

  // a slide on a tile ended: the room is set to that brightness by hand, through the sheet's own command
  private readonly onLevel = (e: AreaLevelEvent): void => {
    e.stopPropagation();
    void this.commands.dim(this.inputs?.tiles ?? [], e.detail.key, e.detail.percent, this.services());
  };

  /** The sheet's room and its partner, which act as one room; empty when the room is gone. */
  private sheetPair(): Room[] {
    // the house as it is now, not as the last draw read it: a release follows a hold that drew nothing
    const rooms = this.read()?.tiles ?? [];
    const room = rooms.find(r => r.key === this.roomKey);
    return room ? pairOf(room, rooms) : [];
  }

  private services(): LightServices {
    return lightServices(this.storeController.store.hass?.services);
  }

  // a release or an arrow key: the level by hand, which takes the room off Auto
  private readonly onSlider = (e: SliderChangeEvent): void => {
    e.stopPropagation();
    const pair = this.sheetPair();
    if (!pair.length) return;
    const {kind, value} = e.detail;
    const set = kind === 'br' ? setBrightness : setColorTemp;
    void this.commands.runAll(set(pair, value, this.services()));
  };

  // Auto brightness, Auto colour or Night the other way from what the pair is in, or one bulb switched
  private readonly onIntent = (e: SheetIntentEvent): void => {
    e.stopPropagation();
    const intent = e.detail;
    if (intent.kind === 'bulb') {
      void this.commands.runAll(toggleOne(intent.id));
      return;
    }
    const pair = this.sheetPair();
    if (!pair.length) return;
    const commands =
      intent.kind === 'night'
        ? setNight(pair, !isNight(pair[0]), this.services())
        : setAdapt(pair, intent.kind, !isAdapting(pair, intent.kind), this.services());
    void this.commands.runAll(commands);
  };

  // a swatch, the wheel or one of its sliders: the colour by hand, which takes the room off Auto
  private readonly onColour = (e: ColourPickEvent): void => {
    e.stopPropagation();
    const pair = this.sheetPair();
    if (pair.length) void this.commands.runAll(setColour(pair, e.detail.hs, this.services(), e.detail.kelvin));
  };

  // the switch of the line that says Adaptive Lighting sets the colour: it stops adapting the colour, which brings the swatches
  private readonly onColourStop = (e: ColourStopEvent): void => {
    e.stopPropagation();
    const pair = this.sheetPair();
    if (pair.length) void this.commands.runAll(setAdapt(pair, 'colour', false, this.services()));
  };

  private readonly onLinkPick = (e: LinkPickEvent): void => {
    e.stopPropagation();
    if (this.roomKey) this.link(this.roomKey, e.detail.key);
  };

  // the closed sheet has gone back into its tile: it is taken away (unless it was opened again meanwhile, when it is the open one)
  private readonly onSheetLeft = (): void => {
    this.leavingSheet = null;
    this.requestUpdate();
  };

  private readonly onSlideStart = (): void => {
    clearTimeout(this.settle);
    this.sliding = true;
  };

  // the pills settle a moment, then the sheet is drawn again from the house, in one update, as the legacy sheet's tick drew it: what
  // came meanwhile, or the state as it was when the call was refused or changed nothing
  private readonly onSlideEnd = (): void => {
    clearTimeout(this.settle);
    this.settle = setTimeout(() => {
      this.sliding = false;
      this.storeController.release();
      this.requestUpdate();
    }, SETTLE_MS);
  };

  private readonly onAllOff = (): void => {
    void this.commands.runAll(allOff(this.inputs?.tiles ?? []));
  };

  /** Writes the system data, then says `done`; a refusal puts the old value back and says why, until dismissed. Never rejects. */
  private save(patch: {light_links: string[][]}, done: MessageKey, failed: MessageKey): Promise<void> {
    const {t} = this.storeController.store;
    return this.systemData.set(patch).then(
      () => void this.dispatchEvent(new ToastEvent(t(done))),
      (e: unknown) => void this.dispatchEvent(new ToastEvent(t(failed, {reason: rejectionReason(e)}), true)),
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-lights-pane': LightsPane;
  }
}

if (!customElements.get('hp-lights-pane')) customElements.define('hp-lights-pane', LightsPane);
