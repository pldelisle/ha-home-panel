// ArrangedPane: what a page of the page grid that an admin arranges is (spec 40, edit mode), under whatever sits above its grid: Home's status view and a dashboard pane (spec 44) are two of it.
// Pattern: template method (Gamma et al., Design Patterns) on a Lit element: the base holds the grid's edit mode (the layout the page shows, the drag, the size handle and the menu, the one-at-a-time saves of
// `SystemDataController`, Undo's snapshots, Reset, the removal and the library's add), and a page says only which `page` it is, its `defaults`, and what it draws above the grid. It was `<hp-home-pane>`'s own code until the dashboards (#788).
// The layout is `resolveLayout` over the defaults and the item registry (`items.ts`, spec 40), each item is its feature's element on its own ids (ADR 0012), drawn in light DOM (ADR 0032) so the pane's parts are the grid's
// children. While the shell says `editing` an item is lifted by the kit's `DragReorderController` and a drop is saved through `SystemDataController` under the page's key (a refusal puts the old order back and toasts); the items'
// own taps are stopped and their content is `inert`; the shell owns the edit state and the words a screen reader hears. Each item also wears, in edit mode, one overlay of controls (`<hp-item-controls>`, a child of the grid that
// is no item): the size handle and the menu; the grid reflows with a short slide of each item from where it was (none under Reduce Motion).
// A person's own layout (spec 41, D10): the page shows the person's saved layout for its class when they have one (their user data, `UserDataController`), else the house's; while it is
// edited, whose layout an edit writes is the edit bar's choice (`layoutOwnerContext`: For everyone or Just me), and Undo's snapshots say whose they were. Reset becomes "Use the house's" for the person's.
// Must not: know a page (its key, its defaults and what it draws above the grid are the subclass's), read an entity, word anything the catalog does not, or change what edit mode does.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, type PropertyDeclarations, type TemplateResult} from 'lit';
import {movedItem, removedLayout, reorderedLayout, resetPlan, type LayoutSnapshot} from '../core/arrange.ts';
import {EditAnnounceEvent, EditBusyEvent, EditDragEvent, EditSavedEvent, SystemDataEvent} from '../ui/edit-events.ts';
import {homeColumns} from './home-defaults.ts';
import {itemKind, itemKnown, itemName, libraryKinds, type HomeItemContext} from './items.ts';
import {library, type LibraryGroup} from './library.ts';
import {pageLayout, type PageLayout} from './page-layout.ts';
import {rejectionReason, type PanelApi} from '../core/api.ts';
import type {PanelSystemData, PanelUserData} from '../core/ha.ts';
import {
  add,
  keepingSaved,
  layoutClass,
  materialise,
  layoutFor,
  type LayoutOwner,
  nextSize,
  resize,
  type Item,
  type LayoutClass,
  type PageId,
  type SavedLayout,
  type Size,
} from '../core/layout.ts';
import {SYSTEM_DATA_KEY, USER_DATA_KEY, withLayout, withoutLayout} from '../core/system-data.ts';
import type {PanelStore} from '../core/store.ts';
import {DragReorderController, moveBy} from '../ui/controllers/drag-reorder.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SystemDataController} from '../ui/controllers/system-data.ts';
import {UserDataController} from '../ui/controllers/user-data.ts';
import {appearanceContext, apiContext, layoutOwnerContext} from '../ui/contexts.ts';
import {ToastEvent, type ItemControlEvent} from '../ui/events.ts';
import '../ui/item-controls.ts'; // defines <hp-item-controls>
import type {ItemControl, ItemControlLabels} from '../ui/item-controls.ts';
import '../ui/page-grid.ts'; // defines <hp-page-grid>
import type {FeatureEnv} from '../ui/feature.ts';

/** How long a page waits for the saved layout before it draws the default one. */
const SETTLE_MS = 500;
/** A reflow slides each item from where it was for this long; the slide waits at most as long again for the layout to change. */
const FLIP_MS = 240;
const FLIP_WAIT_MS = 1_000;
/** An item takes this long to fade out before it is saved as removed (none under Reduce Motion). */
const FADE_MS = 180;

/** An item's box in the grid, in pixels, as the layout has it (a wobble or a slide does not move it). */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const boxOf = (el: HTMLElement): Box => ({x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight});

export abstract class ArrangedPane extends LitElement {
  static override properties: PropertyDeclarations = {
    active: {type: Boolean, reflect: true},
    editing: {type: Boolean, reflect: true},
    env: {attribute: false},
    seed: {attribute: false},
    filled: {state: true},
    leaving: {state: true},
  };
  /** Set by the shell: this pane is the tab on screen. */
  declare active: boolean;
  /** Set by the shell: edit mode is on. The items take no taps of their own, wobble, and a drag or an arrow key moves one. */
  declare editing: boolean;
  /** What a descriptor may read, from the shell. */
  declare env: FeatureEnv | undefined;
  /**
   * What the shell already has of the house's system data, once it has read it (null: the house has none saved; undefined: not read yet). A page built after that opens settled from it, and draws what the house saved in its first
   * frame; its own read still follows and replaces it if the house says otherwise.
   */
  declare seed: PanelSystemData | null | undefined;
  /** The keys of the cards (the stack, the scenes row) that said they have something: a card that has not is hidden, as the legacy panel hid it. */
  declare protected filled: ReadonlySet<string>;
  /** The items fading out on their way to being removed: their controls are gone, and a second press on one does nothing. */
  declare protected leaving: ReadonlySet<string>;

  /** The page this pane shows: the key its layouts are saved under (`layouts.<page>` of the system data, ADR 0046). */
  protected abstract get page(): PageId;
  /** The id of the page grid this pane draws, which the grid's rules and the pane's queries name (`hhome`, `hdash-climate`). */
  protected abstract get gridId(): string;
  /** The items the page shows with nothing saved, for a class, in order. */
  protected abstract defaults(env: FeatureEnv, cls: LayoutClass): Item[];
  /** The class of the page grid, which the shared rules of edit mode (home-pane.css) name beside the grid's id. */
  protected get gridClass(): string {
    return '';
  }
  /**
   * The items of a page that are one block, each as its keys, the first's first (a linked pair of lights): the grid draws a unit as one child, which a drag lifts, a key moves, the menu removes and a screen reader names whole.
   * None by default.
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the arguments are the override's
  protected units(_env: FeatureEnv, _cls: LayoutClass): string[][] {
    return [];
  }
  /** The keys of children of the grid that are no item (a title the page draws between its items): never lifted, never given a control. None by default. */
  protected get fixedKeys(): readonly string[] {
    return [];
  }

  /** What the store controller listens to: the page's own entities, or `'*'`. */
  protected abstract storeIds(store: PanelStore): readonly string[] | '*';
  protected readonly storeController = new StoreController(this, {ids: store => this.storeIds(store)});
  protected readonly appearance = new ContextConsumer(this, {context: appearanceContext, subscribe: true});
  protected api: PanelApi | undefined;
  // the api arrives with the connection; the layout is read once the pane has both it and `hass`
  protected readonly apiConsumer = new ContextConsumer(this, {
    context: apiContext,
    subscribe: false,
    callback: api => {
      this.api = api;
    },
  });
  // the house's layouts: one value for every screen, read when the page is shown and written through by an admin's drop
  protected readonly systemData = new SystemDataController(
    this,
    () => (this.api && this.storeController.store.hass ? {api: this.api, store: this.storeController.store} : null),
    SYSTEM_DATA_KEY,
  );
  // the person's own layouts (spec 41, D10): theirs alone, on every device they sign in to, read and written through as the house's are
  protected readonly userData = new UserDataController(
    this,
    () => (this.api && this.storeController.store.hass ? {api: this.api, store: this.storeController.store} : null),
    USER_DATA_KEY,
  );
  // whose layout an edit writes, as the edit bar chose it; the shell provides it
  protected readonly ownerChoice = new ContextConsumer(this, {context: layoutOwnerContext, subscribe: true});
  protected readonly reorder = new DragReorderController(this, {
    enabled: () => this.editing,
    keys: () => this.shownKeys(),
    keyOf: unit => this.unitKey(unit),
    onReorder: keys => this.onReorder(keys),
  });
  // the items this pane has given a focus stop, a name and an `inert` content in edit mode, so that leaving it takes back only those
  protected readonly marked = new WeakSet<HTMLElement>();
  // the house's layout is awaited for at most this long before the page is drawn with what it has: it would otherwise flash the default order first
  protected waited = false;
  protected waitTimer: ReturnType<typeof setTimeout> | undefined;
  // the parts of an item's content this pane made `inert`, so that leaving takes back no `inert` that was there before
  protected readonly inerted = new WeakSet<Element>();
  // the item the hand is on: the one lifted by a finger, or the one an arrow key was pressed on
  protected grabbed: string | undefined;
  // where each item stood before an action that reflows the grid (a resize, a move from the menu), and until when the slide may still start: the grid reflows on the next draw
  protected flipFrom: {boxes: Map<string, Box>; until: number} | null = null;
  // the item the library is adding, and whether it said it has nothing to show once drawn (a card that hides itself: the smart stack, the scenes row)
  protected adding: {key: string; empty: boolean} | undefined;
  // the system data last told to the shell
  protected announced: PanelSystemData | null | undefined;
  // the document's scroll before edit mode began or ended, until the draw that follows has put it back if it moved (#999)
  private scrolledFrom: number | undefined;
  // the layout class the page had when editing began, kept until it ends
  protected editedClass: LayoutClass | undefined;

  constructor() {
    super();
    this.active = false;
    this.editing = false;
    this.env = undefined;
    this.seed = undefined;
    this.filled = new Set();
    this.leaving = new Set();
  }

  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  protected get compact(): boolean {
    return this.appearance.value?.compact ?? false;
  }

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    // what the shell has read of the house's system data settles the page before its own read answers
    if (changed.has('seed') && this.seed !== undefined && !this.systemData.settled) this.systemData.adopt(this.seed);
    // the class is taken as editing begins and let go as it ends, when it is read again
    if (changed.has('editing')) this.editedClass = undefined;
    if (changed.has('editing') && this.editing) this.editedClass = this.layoutClass;
    // where the page was scrolled before the grid takes or loses its controls: see `updated`
    // (set on every update, so a draw that never reached `updated` leaves no stale scroll for a later one to put back over the person's own)
    this.scrolledFrom = changed.has('editing') && this.hasUpdated ? window.scrollY : undefined;
  }

  // What a template asks of the pane: its live state and what the cards say upward; a page adds what its own kinds read.
  protected readonly context: HomeItemContext = {
    compact: false,
    active: false,
    deps: {history: null, now: 0},
    // a card is hidden until it says it has something, as the stack and the scenes row were
    empty: key => !this.filled.has(key),
    setEmpty: (key, empty) => {
      // a card the library has just added says it has nothing: it will stay hidden, which `addItem` tells
      if (this.adding?.key === key) this.adding.empty = empty;
      if (this.filled.has(key) === !empty) return;
      const next = new Set(this.filled);
      if (empty) next.delete(key);
      else next.add(key);
      this.filled = next;
    },
    roomView: () => undefined,
  };

  /** The layout class of this screen: a phone's, a tablet's or, from 1500 px of the panel, a wide screen's; fixed for as long as the page is edited, so a resize never changes what is being arranged. */
  protected get layoutClass(): LayoutClass {
    return this.editedClass ?? layoutClass({compact: this.compact, wide: this.appearance.value?.wide ?? false});
  }

  /** The person's own saved layouts of this page, by class (spec 41, D10). */
  protected get personByClass() {
    return this.userData.parsed.layouts?.[this.page];
  }

  /** Whose layout the page shows for its class when it is not being edited: the person's own when they saved one (`layoutFor`), else the house's. The shell starts the edit bar on it. */
  ownerShown(): LayoutOwner {
    return layoutFor(this.page, this.layoutClass, this.userData.parsed.layouts, this.systemData.parsed.layouts).owner;
  }

  /** Whose layout the page shows and an edit writes: while it is edited, the edit bar's choice; else the one shown. */
  protected get owner(): LayoutOwner {
    return this.editing ? (this.ownerChoice.value ?? 'house') : this.ownerShown();
  }

  /**
   * The saved layouts of this page, by class, as the pane reads them: the person's own while theirs is shown, else the house's. In Just me with nothing of their own saved yet, the house's: the first
   * edit starts from what is on screen (`materialise`), so nothing jumps.
   */
  protected get savedByClass() {
    return this.owner === 'person' && this.ownerShown() === 'person'
      ? this.personByClass
      : this.systemData.parsed.layouts?.[this.page];
  }

  // What the page shows: its defaults, with the house's saved layout on top of them.
  protected layoutOf(env: FeatureEnv, cls: LayoutClass): PageLayout {
    return pageLayout(this.defaults(env, cls), this.savedByClass, env, cls, this.units(env, cls));
  }

  /** The keys of the items a unit draws with its first (a linked pair's second): they are no child of the grid, and no control of their own. */
  protected followers(units: readonly (readonly string[])[]): Set<string> {
    return new Set(units.flatMap(unit => unit.slice(1)));
  }

  /** What an item is called, and a unit by all its items (`lights.pairName`: "Island and Sink"). */
  protected nameOf(key: string, env: FeatureEnv, units: readonly (readonly string[])[]): string {
    const unit = units.find(u => u[0] === key);
    const name = (k: string) => itemName(k, env);
    return unit && unit.length > 1
      ? this.storeController.store.t('lights.pairName', {first: name(unit[0]), second: name(unit[1])})
      : name(key);
  }

  /** The page grid with its items, its controls and the pointer and key handlers of edit mode: what the page draws below whatever it puts above it. */
  protected renderGrid(items: unknown, env: FeatureEnv): TemplateResult {
    return html`<hp-page-grid
      id=${this.gridId}
      class=${this.gridClass}
      plain
      .columns=${homeColumns(this.layoutClass)}
      ?data-arranging=${this.editing}
      ?data-unsettled=${!(this.systemData.settled && this.userData.settled) && !this.waited}
      @pointerdown=${this.onPointerDown}
      @pointermove=${this.reorder.onPointerMove}
      @pointerup=${this.onPointerUp}
      @pointercancel=${this.onPointerUp}
      @keydown=${this.onKeyDown}
      @keyup=${this.onKeyUp}
      @click=${this.onClick}
      >${this.renderItemHint()}${items}${this.renderControls(env)}</hp-page-grid
    >`;
  }

  /** The grid's children in the grid's order (a drag's while one is under way). */
  protected arranged(env: FeatureEnv): Item[] {
    const {items, units} = this.layoutOf(env, this.layoutClass);
    const followers = this.followers(units);
    return this.reorder.arrange(
      items.filter(item => !followers.has(item.key)),
      item => item.key,
    );
  }

  // ---- edit mode ----

  // The controls of every item, one overlay over the grid, while the page is edited; it steps aside while a finger holds an item.
  protected renderControls(env: FeatureEnv) {
    if (!this.editing) return nothing;
    return html`<hp-item-controls
      .items=${this.controlsOf(env)}
      .labels=${this.controlLabels}
      ?hidden=${this.reorder.lifted !== null}
      @item-control=${this.onItemControl}
    ></hp-item-controls>`;
  }

  // The key of a child of the grid that is an item a drag may lift: not the Rooms title, not a card that is hidden for having nothing to say.
  protected unitKey(unit: HTMLElement): string | undefined {
    const key = unit.dataset.key;
    return key === undefined || this.fixedKeys.includes(key) || unit.hidden ? undefined : key;
  }

  // The keys of the items drawn, in the layout's order: what a drag or an arrow key reorders. A card with nothing to say (its item is `hidden`) is not one of them, so a key never steps over what is not there.
  protected shownKeys(): string[] {
    const {env} = this;
    if (!env) return [];
    const hidden = new Set(
      [...this.querySelectorAll(`${this.gridSelector} > [data-key][hidden]`)].map(el => el.getAttribute('data-key')),
    );
    const {items, units} = this.layoutOf(env, this.layoutClass);
    const followers = this.followers(units);
    return items.map(item => item.key).filter(key => !hidden.has(key) && !followers.has(key));
  }

  // The kit's drag asks its host's render root for the element under the pointer; this pane draws in the light DOM, so its root is the shell's shadow root it sits in.
  elementFromPoint(x: number, y: number): Element | null {
    return (this.getRootNode() as ShadowRoot | Document).elementFromPoint(x, y);
  }

  // A drop or an arrow key: the layout the page shows, with the item placed where the drag left it, is saved for every screen, and the move is said.
  protected onReorder(order: string[]): void {
    const {env} = this;
    // a drop that lands after edit mode ended (a Done, an idle or a section change while a finger was down) is not saved and not said: the page is no longer being arranged
    if (!env || !this.editing) return;
    const cls = this.layoutClass;
    const {defaults, known, saved, units} = this.layoutOf(env, cls);
    const shown = this.shownKeys();
    const layout = reorderedLayout(
      materialise(defaults, saved, keepingSaved(known, saved)),
      shown,
      order,
      this.grabbed,
      units,
    );
    const moved = movedItem(shown, order, this.grabbed);
    if (!layout || !moved) return;
    void this.change(layout, cls);
    const {t} = this.storeController.store;
    const position = order.indexOf(moved.key) + 1;
    this.dispatchEvent(
      new EditAnnounceEvent(
        t('arrange.moved', {name: this.nameOf(moved.key, env, units), position, total: order.length}),
      ),
    );
  }

  // ---- sizes and the menu ----

  // The overlay's items: each one of the layout, with its names, its size and the sizes its kind allows. Which of them are drawn, and so whether one can go earlier or later, the overlay sees for itself.
  protected controlsOf(env: FeatureEnv): ItemControl[] {
    const {t} = this.storeController.store;
    const {items, units} = this.layoutOf(env, this.layoutClass);
    const followers = this.followers(units);
    return items
      .filter(item => !followers.has(item.key))
      .map(item => {
        const name = this.nameOf(item.key, env, units);
        // a unit is one wide block of its small items, and has no other size
        const whole = units.some(unit => unit[0] === item.key);
        return {
          key: item.key,
          menuLabel: t('arrange.itemMenu', {name}),
          resizeLabel: t('arrange.resize', {name, size: t(`arrange.size.${whole ? 'w' : item.size}`)}),
          size: whole ? ('w' as const) : item.size,
          sizes: whole ? ['w' as const] : (itemKind(item.key, env)?.sizes ?? [item.size]),
          canRemove: true,
          removeLabel: t('arrange.remove', {name}),
          leaving: this.leaving.has(item.key),
        };
      });
  }

  protected get controlLabels(): ItemControlLabels {
    const {t} = this.storeController.store;
    return {
      earlier: t('arrange.moveEarlier'),
      later: t('arrange.moveLater'),
      remove: t('arrange.menu.remove'),
      sizes: {
        s: t('arrange.size.s'),
        w: t('arrange.size.w'),
        t: t('arrange.size.t'),
        l: t('arrange.size.l'),
        x: t('arrange.size.x'),
        row: t('arrange.size.row'),
      },
    };
  }

  // A press on an item's controls: a move of one place (the menu's), or a size (the handle's, the next one; the menu's, the one chosen).
  protected readonly onItemControl = (e: ItemControlEvent): void => {
    e.stopPropagation();
    const {key, action, size} = e.detail;
    if (action === 'resize') this.onResize(key, size);
    else if (action === 'remove') void this.removeItem(key);
    else if (action === 'earlier' || action === 'later') {
      const order = moveBy(this.shownKeys(), key, action === 'earlier' ? -1 : 1);
      if (!order) return;
      this.grabbed = key;
      this.rememberPlaces();
      this.onReorder(order);
    }
  };

  // An item at another size: saved for every screen like a drop, and said ("Thermostat, wide").
  protected onResize(key: string, to?: Size): void {
    const {env} = this;
    if (!env || !this.editing) return;
    const cls = this.layoutClass;
    const {defaults, known, saved, items, units} = this.layoutOf(env, cls);
    const kind = itemKind(key, env);
    const current = items.find(item => item.key === key);
    // a unit has the one size
    if (!kind || !current || units.some(unit => unit.includes(key))) return;
    const size = to && kind.sizes.includes(to) ? to : nextSize(kind.sizes, current.size);
    if (size === current.size) return;
    this.rememberPlaces();
    void this.change(resize(materialise(defaults, saved, keepingSaved(known, saved)), key, size), cls);
    const {t} = this.storeController.store;
    this.dispatchEvent(
      new EditAnnounceEvent(
        t('arrange.resized', {name: itemName(key, env), size: t(`arrange.size.${size}`).toLowerCase()}),
      ),
    );
  }

  // The items' places before the grid reflows, for the slide that follows the draw.
  protected rememberPlaces(): void {
    const boxes = new Map<string, Box>();
    for (const el of this.querySelectorAll<HTMLElement>(`${this.gridSelector} > [data-key]:not([hidden])`))
      boxes.set(el.dataset.key!, boxOf(el));
    this.flipFrom = {boxes, until: Date.now() + FLIP_WAIT_MS};
  }

  // The grid has reflowed: each item that stands elsewhere or at another size slides (and grows or shrinks) from where it was, measured in the grid's own pixels as the layout has it. The layout may change
  // on a later draw than the action's, so the places are kept until something moved or a second has passed. The controls are gone while the items slide. Reduce Motion: the grid just reflows.
  protected slide(): void {
    const from = this.flipFrom;
    if (!from) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || Date.now() > from.until) {
      this.flipFrom = null;
      return;
    }
    const slides: Animation[] = [];
    for (const el of this.querySelectorAll<HTMLElement>(`${this.gridSelector} > [data-key]:not([hidden])`)) {
      const before = from.boxes.get(el.dataset.key!);
      if (!before) continue;
      const now = boxOf(el);
      const dx = before.x - now.x;
      const dy = before.y - now.y;
      const sx = before.w / now.w;
      const sy = before.h / now.h;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) continue;
      slides.push(
        el.animate(
          [
            {transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`},
            {transformOrigin: '0 0', transform: 'none'},
          ],
          {duration: FLIP_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)'},
        ),
      );
    }
    if (slides.length === 0) return;
    this.flipFrom = null;
    const controls = this.querySelector('hp-item-controls');
    if (!controls) return;
    controls.sliding = true;
    void Promise.allSettled(slides.map(slide => slide.finished)).then(() => {
      controls.sliding = false;
    });
  }

  // Writes the layout, or, for null, takes the page's saved layout away (the key removed); the raw value is what a save merges into, so another page's or a newer panel's keys stay. A refusal puts the old one
  // back and says why, until dismissed. The controller sends the saves one at a time; the shell hears when one is waiting (Undo is off meanwhile). Never rejects: whether it was saved is the answer.
  protected async save(snapshot: LayoutSnapshot): Promise<boolean> {
    const {page, cls, layout, owner = 'house'} = snapshot;
    // the house's layouts are the system data's, the person's own their user data's (spec 41, D10)
    const patch = (fresh: PanelUserData | PanelSystemData | null | undefined) =>
      layout ? withLayout(fresh, page, cls, layout) : withoutLayout(fresh, page, cls);
    this.dispatchEvent(new EditBusyEvent(true));
    try {
      await (owner === 'person' ? this.userData.set(patch) : this.systemData.set(patch));
      return true;
    } catch (error) {
      const {t} = this.storeController.store;
      this.dispatchEvent(new ToastEvent(t('arrange.notSaved', {reason: rejectionReason(error)}), true));
      return false;
    } finally {
      this.dispatchEvent(new EditBusyEvent(this.systemData.busy || this.userData.busy));
    }
  }

  // What is saved for a class now by the owner an edit writes (not what the page shows): what Undo gives back. The person's first edit of a page has none of theirs before it, so Undo takes theirs away.
  protected savedFor(cls: LayoutClass): LayoutSnapshot {
    const {owner} = this;
    const byClass = owner === 'person' ? this.personByClass : this.systemData.parsed.layouts?.[this.page];
    return {page: this.page, cls, layout: byClass?.[cls] ?? null, owner};
  }

  // A change the household made: saved, and, once Home Assistant has it, told to the shell with what was saved before, which is what Undo gives back.
  protected async change(layout: SavedLayout | null, cls: LayoutClass, removed = false): Promise<boolean> {
    const before = this.savedFor(cls);
    const saved = await this.save({page: this.page, cls, layout, owner: before.owner});
    if (saved) this.dispatchEvent(new EditSavedEvent(before, removed));
    return saved;
  }

  /** Undo: puts a saved layout back (null: none was saved). Not a change of its own, so the shell's stack does not grow. Whether Home Assistant accepted it. */
  restore(snapshot: LayoutSnapshot): Promise<boolean> {
    return this.save(snapshot);
  }

  /**
   * Reset this page: the page shows what the panel composes. What is written depends on what the page shows now, not on this class's own key (`resetPlan`): `none` when it shows that already, and
   * nothing is written. Resolves `none`, `done` or `failed`.
   */
  async resetPage(): Promise<'none' | 'done' | 'failed'> {
    const cls = this.layoutClass;
    // Use the house's (spec 41, D10): the person's own layout of this page and class is taken away, and the house's is shown
    if (this.owner === 'person') {
      if (!this.personByClass?.[cls]) return 'none';
      return (await this.change(null, cls)) ? 'done' : 'failed';
    }
    const plan = this.resetPlanFor(cls);
    if (plan === 'none') return 'none';
    return (await this.change(plan === 'remove' ? null : {items: [], hidden: []}, cls)) ? 'done' : 'failed';
  }

  /** What Reset this page writes for a class (`resetPlan` over this page's saved layouts); a page whose defaults read more of the house's saved data says so (a dashboard's `resetPlan`). */
  protected resetPlanFor(cls: LayoutClass): 'none' | 'remove' | 'shadow' {
    return resetPlan(this.savedByClass, cls);
  }

  /** What the library offers this page: every item the house has, by group, with those the page shows marked. Asked while the library is open, so it follows each add. */
  libraryGroups(): LibraryGroup[] {
    const {env} = this;
    if (!env) return [];
    const cls = this.layoutClass;
    const {t, language, names} = this.storeController.store;
    return library(
      libraryKinds(env, cls),
      itemKnown(env, cls),
      this.layoutOf(env, cls).items,
      key => itemName(key, env),
      t,
      language,
      env.rooms,
      {areaName: id => names.name(id), drawn: new Set(this.drawnApart(env, cls))},
    );
  }

  /** The keys the page draws as a part of its own, not as items of its layout (Home's pinned sensors): the library marks them as on the page and an add of one is refused. None, but for a page that has such parts. */
  protected readonly drawnApart: (env: FeatureEnv, cls: LayoutClass) => readonly string[] = () => [];

  /**
   * Puts an item of the library on the page: at the end, in its kind's default size, saved for every screen like any change (so Undo takes it back) and said ("Added Kitchen") once Home Assistant has
   * it. An item the page shows already, or one the house does not have, is left alone. Resolves whether it was added.
   */
  async addItem(key: string): Promise<boolean> {
    const {env} = this;
    if (!env || !this.editing) return false;
    const cls = this.layoutClass;
    const {defaults, known, saved, items} = this.layoutOf(env, cls);
    const rules = known(key);
    if (!rules || items.some(item => item.key === key) || this.drawnApart(env, cls).includes(key)) return false;
    const layout = add(materialise(defaults, saved, keepingSaved(known, saved)), key, rules.default);
    const adding = (this.adding = {key, empty: false});
    const wasSaved = await this.change(layout, cls);
    // the item is drawn by now and has said whether it has anything to show: if not, nothing appears on the page, and the household is told why
    await this.updateComplete;
    await Promise.resolve();
    if (this.adding === adding) this.adding = undefined;
    if (!wasSaved) return false;
    const {t} = this.storeController.store;
    const name = itemName(key, env);
    this.dispatchEvent(new EditAnnounceEvent(t(adding.empty ? 'arrange.addedEmpty' : 'arrange.added', {name})));
    return true;
  }

  /** Takes an item off the page: out of the layout, and, being one the panel composes, hidden so that it stays removed. It fades out first (not under Reduce Motion), its controls gone. */
  async removeItem(key: string): Promise<void> {
    const {env} = this;
    if (!env || !this.editing || this.leaving.has(key)) return;
    const unit = this.unitOfKey(key);
    const fade = unit && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.leaving = new Set([...this.leaving, key]);
    try {
      if (fade) {
        unit.setAttribute('data-leaving', '');
        await new Promise(done => setTimeout(done, FADE_MS));
      }
      // edit mode ended during the fade (Done, a section, the idle clock): the item stays
      if (!this.editing) return;
      const cls = this.layoutClass;
      const {defaults, known, saved, units} = this.layoutOf(env, cls);
      const order = this.shownKeys();
      const layout = removedLayout(materialise(defaults, saved, keepingSaved(known, saved)), key, defaults, units);
      // focus was on the item or its controls, which are gone: it goes to the item that takes the place
      const at = order.indexOf(key);
      const next = order[at + 1] ?? order[at - 1];
      if (await this.change(layout, cls, true)) {
        await this.updateComplete;
        if (next !== undefined) this.unitOfKey(next)?.focus();
      }
    } finally {
      unit?.removeAttribute('data-leaving');
      this.leaving = new Set([...this.leaving].filter(k => k !== key));
    }
  }

  // the grid's child that is the item of a key
  protected unitOfKey(key: string): HTMLElement | undefined {
    return [...(this.querySelector(this.gridSelector)?.children ?? [])].find(
      (c): c is HTMLElement => c instanceof HTMLElement && c.dataset.key === key,
    );
  }

  // the drag's start and its end are told to the shell, whose edit state has a `dragging` between them
  protected readonly onPointerDown = (e: PointerEvent): void => {
    this.reorder.onPointerDown(e);
    this.grabbed = this.reorder.lifted ?? undefined;
    if (this.reorder.lifted !== null) this.dispatchEvent(new EditDragEvent('start'));
  };

  // the key the hand is on, which a swap of two neighbours is named for: the item under a finger, or the one an arrow key is pressed on
  protected readonly onKeyDown = (e: KeyboardEvent): void => {
    const unit = e
      .composedPath()
      .find((n): n is HTMLElement => n instanceof HTMLElement && n.parentElement === e.currentTarget);
    this.grabbed = unit && this.unitKey(unit);
    // Enter or Space on an item opens its menu, so that the menu is a key from the item and not a Tab through every item first. Space opens it when the key is let go (`onKeyUp`): opened on the press, the
    // release would press the entry that took the focus.
    if ((e.key === 'Enter' || e.key === ' ') && this.editing && unit && this.grabbed && e.composedPath()[0] === unit) {
      e.preventDefault();
      if (e.key === 'Enter') this.querySelector('hp-item-controls')?.openMenu(this.grabbed, unit);
      return;
    }
    this.reorder.onKeyDown(e);
  };

  protected readonly onKeyUp = (e: KeyboardEvent): void => {
    const item = e.composedPath()[0];
    const key = item instanceof HTMLElement && item.parentElement === e.currentTarget ? this.unitKey(item) : undefined;
    if (e.key === ' ' && this.editing && key !== undefined) {
      e.preventDefault();
      this.querySelector('hp-item-controls')?.openMenu(key, item as HTMLElement);
    }
  };

  // A click that stops here is the start of a drag that did not move. A click with no pointer (`detail` 0) is not: a screen reader's activation of the focused item, which a browse mode's Enter is, opens the
  // item's menu as the Enter key does.
  protected readonly onClick = {
    handleEvent: (e: MouseEvent): void => {
      this.reorder.onClickCapture.handleEvent(e);
      if (e.detail !== 0 || !this.editing) return;
      const unit = e
        .composedPath()
        .find((n): n is HTMLElement => n instanceof HTMLElement && n.parentElement === e.currentTarget);
      const key = unit && this.unitKey(unit);
      if (unit && key !== undefined) this.querySelector('hp-item-controls')?.openMenu(key, unit);
    },
    capture: true,
  };

  // The words every item is described by while the page is edited (`aria-describedby`), here in the grid so that the id is in the tree the items are in. The sighted keyboard user reads the same words above the bar.
  protected renderItemHint() {
    if (!this.editing) return nothing;
    return html`<span id="${this.gridId}-hint" hidden>${this.storeController.store.t('arrange.itemHint')}</span>`;
  }

  protected readonly onPointerUp = (e: PointerEvent): void => {
    const lifted = this.reorder.lifted !== null;
    this.reorder.onPointerUp(e);
    if (lifted) this.dispatchEvent(new EditDragEvent('drop'));
  };

  // Each item is, in edit mode, one stop of the keyboard with its own name, and its content is `inert`: nothing in it takes a tap, a key or a slide. Leaving takes back what was given.
  protected markUnits(): void {
    const grid = this.querySelector(this.gridSelector);
    const {env} = this;
    if (!grid || !env) return;
    // the names of the units are asked only while the page is edited, which is when they are given
    const units = this.editing ? this.layoutOf(env, this.layoutClass).units : [];
    const released: HTMLElement[] = [];
    for (const unit of grid.children) {
      if (!(unit instanceof HTMLElement)) continue;
      const key = this.unitKey(unit);
      const on = this.editing && key !== undefined;
      if (on) {
        unit.tabIndex = 0;
        unit.setAttribute('role', 'group');
        unit.setAttribute('aria-label', this.nameOf(key, env, units));
        unit.setAttribute('aria-describedby', `${this.gridId}-hint`);
        unit.toggleAttribute('data-lifted', this.reorder.lifted === key);
        this.marked.add(unit);
      } else if (this.marked.delete(unit)) {
        unit.removeAttribute('tabindex');
        unit.removeAttribute('role');
        unit.removeAttribute('aria-label');
        unit.removeAttribute('aria-describedby');
        unit.removeAttribute('data-lifted');
        released.push(unit);
      }
      for (const part of [...unit.children, ...(unit.shadowRoot?.children ?? [])]) {
        if (on) {
          if (!part.hasAttribute('inert')) {
            part.setAttribute('inert', '');
            this.inerted.add(part);
          }
        } else if (this.inerted.delete(part)) part.removeAttribute('inert');
      }
    }
    stopWobble(released, grid);
  }

  /** The selector of this pane's grid. */
  protected get gridSelector(): string {
    return `#${this.gridId}`;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.waited = false;
    this.waitTimer = setTimeout(() => {
      this.waited = true;
      this.requestUpdate();
    }, SETTLE_MS);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.waitTimer);
  }

  protected override updated(): void {
    // WebKit takes the document to the top when the grid's children change as edit mode begins or ends (the controls and the hint come and go): the page is put back where it was, and where Chromium has left it nothing moves (#999)
    const from = this.scrolledFrom;
    this.scrolledFrom = undefined;
    if (from !== undefined && window.scrollY !== from) window.scrollTo({top: from, behavior: 'instant'});
    this.markUnits();
    this.slide();
    // the shell keeps what this page holds of the house's system data, for the next page it builds
    const {settled, value} = this.systemData;
    if (settled && value !== this.announced) {
      this.announced = value;
      this.dispatchEvent(new SystemDataEvent(value));
    }
  }
}

/**
 * The items let go of edit mode stop wobbling. WebKit (Safari, the Home Assistant app on an iPhone or an iPad) keeps an item's wobble running once the grid's `data-arranging` is gone, although its computed
 * `animation-name` is `none` already: the tiles went on jiggling after Done. Only a change of the `animation` shorthand that is resolved drops it there, so each item is given `animation: none` for one style
 * pass and the rules have it back after (Chromium had stopped it already, and nothing changes there). The next entry into edit mode starts the wobble over, as it should.
 */
function stopWobble(units: readonly HTMLElement[], grid: Element): void {
  const kicked = units.filter(unit => unit.style.getPropertyValue('animation') === '');
  if (kicked.length === 0) return;
  for (const unit of kicked) unit.style.setProperty('animation', 'none');
  // one style and layout pass for all of them, then the inline value goes again
  void (grid as HTMLElement).offsetWidth;
  for (const unit of kicked) unit.style.removeProperty('animation');
}
