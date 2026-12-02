// <hp-home-pane>: the Home tab: the config card above a grid of items (`<hp-page-grid>`, 4 columns on a tablet and 2 on a phone) that today's status view lists (`homeDefaults`): the weather card,
// Who's home, on a tablet the smart stack, the six tiles, the Rooms row, the Security card, the device tiles Home places (spec 31: the calendar, the to-do lists and the batteries, in `<hp-devices-home>`), the sensors pinned in the config (one item each, `sensor:<entity_id>`), the scenes row and the room cards. The shell imports features; a feature never imports the shell or another feature (ADR 0017).
// Pattern: a humble composition (Meszaros, xUnit Test Patterns), the composition root's child: the layout is `resolveLayout` over the defaults and the item registry (`items.ts`, spec 40), and each item is its feature's element on its
// own ids (ADR 0012), drawn in light DOM (ADR 0032) so the pane's parts are the grid's children, styled by home-pane.css.
// On a phone the weather card carries a button over it, named by `weatherCardLabel`, that shows the Weather tab, rather than being a button around its words. It loads the Energy and Water heater tiles' history (`HomeHistory`) and hands it down. Where the rooms are not cards (the phone, Material), the Rooms row of chips shows a room
// (the descriptor's env says which, `roomCards`); where they are (the Liquid Glass tablet, which has no room list in its dock), a card for each room under the scenes row, read once for all of them (spec 30 A6), and the Rooms title ahead of the first. It has no heading: the header's greeting is Home's one title (#426). Must not: read
// an entity but through `weatherCardLabelIds` and the room cards' views, word anything (the cards and the readers do), or hold logic beyond placing them and that load.
// Home is arrangeable (spec 40, #694): with a layout saved for the house (`layouts.home.<class>` of the system data, ADR 0046) the items are `resolveLayout`'s, and while the shell says `editing` an item
// is lifted by the kit's `DragReorderController` and a drop is saved through `SystemDataController` (a refusal puts the old order back and toasts). The items' own taps are stopped and their content is `inert`; the shell owns the
// edit state and the words a screen reader hears.
// Each item also wears, in edit mode, one overlay of controls (`<hp-item-controls>`, a child of the grid that is no item): the size handle (a tap goes to the next size the kind allows, `nextSize`) and the menu (Move earlier,
// Move later, a size, and Remove, which the page does not offer yet). Both save as a drop does and say what they did; the grid reflows with a short slide of each item from where it was (none under Reduce Motion). `heading:rooms` is not an item: it is drawn ahead of the first room card, so it follows that card wherever the drag puts it, and it is not a drag unit itself.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import './config-card.ts'; // defines <hp-config-card>
import {movedItem, removedLayout, reorderedLayout, resetPlan, type LayoutSnapshot} from '../core/arrange.ts';
import {EditAnnounceEvent, EditBusyEvent, EditDragEvent, EditSavedEvent} from '../ui/edit-events.ts';
import {HomeHistory} from './home-history.ts';
import {homeColumns, homeDefaults} from './home-defaults.ts';
import {itemKind, itemKnown, itemName, libraryKinds, type HomeItemContext} from './items.ts';
import {library, type LibraryGroup} from './library.ts';
import {roomCardViews, type RoomCardView} from './room-card-view.ts';
import paneCss from './home-pane.css?inline';
import {rejectionReason, type PanelApi} from '../core/api.ts';
import {
  add,
  keepingSaved,
  layoutClass,
  materialise,
  nextSize,
  pickSaved,
  resize,
  resolveLayout,
  type Item,
  type LayoutClass,
  type SavedLayout,
  type Size,
} from '../core/layout.ts';
import {SYSTEM_DATA_KEY, withLayout, withoutLayout} from '../core/system-data.ts';
import type {StatisticsCache} from '../core/statistics-cache.ts';
import {registriesOf} from '../core/registry.ts';
import {climateIds} from '../features/climate/index.ts';
import {lightIds} from '../features/lights/index.ts';
import {blindIds} from '../providers/blinds.ts';
import {weatherCardLabelIds} from '../features/weather/index.ts';
import {DragReorderController, moveBy} from '../ui/controllers/drag-reorder.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SystemDataController} from '../ui/controllers/system-data.ts';
import {TickController} from '../ui/controllers/tick.ts';
import {apiContext, appearanceContext, statisticsCacheContext} from '../ui/contexts.ts';
import {ToastEvent, type ItemControlEvent} from '../ui/events.ts';
import '../ui/item-controls.ts'; // defines <hp-item-controls>
import type {ItemControl, ItemControlLabels} from '../ui/item-controls.ts';
import '../ui/page-grid.ts'; // defines <hp-page-grid>
import type {FeatureEnv} from '../ui/feature.ts';

/** The pane's rules, joined after the legacy sheet in the shell's root, where the pane draws (ADR 0032). */
export const homePaneStyles = unsafeCSS(paneCss);

/** The Rooms title is a child of the grid that is no item: it is drawn ahead of the first room card, and never dragged. */
/** How long Home waits for the saved layout before it draws the default one. */
const SETTLE_MS = 500;
const HEADING_KEY = 'heading:rooms';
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

export class HomePane extends LitElement {
  static override properties = {
    active: {type: Boolean, reflect: true},
    editing: {type: Boolean, reflect: true},
    env: {attribute: false},
    filled: {state: true},
    leaving: {state: true},
  };
  /** Set by the shell: this pane is the tab on screen. */
  declare active: boolean;
  /** Set by the shell: edit mode is on. The items take no taps of their own, wobble, and a drag or an arrow key moves one. */
  declare editing: boolean;
  /** What a descriptor may read, from the shell: the rooms, and the subjects the room cards ask for their chips and capsules. */
  declare env: FeatureEnv | undefined;
  /** The keys of the cards (the stack, the scenes row) that said they have something: a card that has not is hidden, as the legacy panel hid it. */
  declare private filled: ReadonlySet<string>;
  /** The items fading out on their way to being removed: their controls are gone, and a second press on one does nothing. */
  declare private leaving: ReadonlySet<string>;

  // the phone's weather card's name, which the weather entities move
  private readonly storeController = new StoreController(this, {ids: store => weatherCardLabelIds(store)});
  // the room cards' entities (the lights, the thermostats and the blinds), heard by the pane once for all the cards, and only while Home is on screen and shows them
  private readonly roomsController = new StoreController(this, {
    ids: store =>
      this.roomsShown ? [...lightIds(store), ...climateIds(store), ...blindIds(store.hass?.states ?? {})] : [],
  });
  private readonly appearance = new ContextConsumer(this, {context: appearanceContext, subscribe: true});
  private cache: StatisticsCache | undefined;
  private readonly history: HomeHistory;
  private api: PanelApi | undefined;
  // the api arrives with the connection; the layout is read once the pane has both it and `hass`
  private readonly apiConsumer = new ContextConsumer(this, {
    context: apiContext,
    subscribe: false,
    callback: api => {
      this.api = api;
    },
  });
  // the house's layouts: one value for every screen, read when Home is shown and written through by an admin's drop
  private readonly systemData = new SystemDataController(
    this,
    () => (this.api && this.storeController.store.hass ? {api: this.api, store: this.storeController.store} : null),
    SYSTEM_DATA_KEY,
  );
  private readonly reorder = new DragReorderController(this, {
    enabled: () => this.editing,
    keys: () => this.shownKeys(),
    keyOf: unit => this.unitKey(unit),
    onReorder: keys => this.onReorder(keys),
  });
  // the items this pane has given a focus stop, a name and an `inert` content in edit mode, so that leaving it takes back only those
  private readonly marked = new WeakSet<HTMLElement>();
  // the house's layout is awaited for at most this long before Home is drawn with what it has: it would otherwise flash the default order first
  private waited = false;
  private waitTimer: ReturnType<typeof setTimeout> | undefined;
  // the parts of an item's content this pane made `inert`, so that leaving takes back no `inert` that was there before
  private readonly inerted = new WeakSet<Element>();
  // the item the hand is on: the one lifted by a finger, or the one an arrow key was pressed on
  private grabbed: string | undefined;
  // where each item stood before an action that reflows the grid (a resize, a move from the menu), and until when the slide may still start: the grid reflows on the next draw
  private flipFrom: {boxes: Map<string, Box>; until: number} | null = null;
  // the item the library is adding, and whether it said it has nothing to show once drawn (a card that hides itself: the smart stack, the scenes row)
  private adding: {key: string; empty: boolean} | undefined;
  // the layout class the page had when editing began, kept until it ends
  private editedClass: LayoutClass | undefined;

  constructor() {
    super();
    this.active = false;
    this.editing = false;
    this.env = undefined;
    this.filled = new Set();
    this.leaving = new Set();
    // the panel's one cache (ADR 0028), asked for before the history's controller so its first update finds it
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
    this.history = new HomeHistory(this, () => {
      const {store} = this.storeController;
      return {cache: this.cache as StatisticsCache, store, fmt: store.fmt};
    });
    // each minute the tiles' "today" moves on and, once the cache would have let it go, the history is asked again (the legacy panel's every fifteen minutes)
    new TickController(this, 60_000, () => this.active);
  }

  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  private get compact(): boolean {
    return this.appearance.value?.compact ?? false;
  }

  private get roomsShown(): boolean {
    return !this.compact && !!this.env?.roomCards;
  }

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    // the class is taken as editing begins and let go as it ends, when it is read again
    if (changed.has('editing')) this.editedClass = undefined;
    if (changed.has('editing') && this.editing) this.editedClass = this.layoutClass;
    if (changed.has('active')) {
      if (this.active) this.roomsController.resume();
      else this.roomsController.pause();
    }
  }

  // What a template asks of the pane: its live state, what the cards say upward, and the room cards' views.
  private readonly context: HomeItemContext = {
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

  // The room cards' views, for every room at once: each subject is asked once, not once for each card.
  private roomViews(env: FeatureEnv): ReadonlyMap<string, RoomCardView> {
    const {hass, config} = this.storeController.store;
    if (!this.roomsShown || !hass || !env.rooms.length) return new Map();
    const views = roomCardViews(env.rooms, env.features, env, config.rooms, registriesOf(hass));
    return new Map(views.map(view => [view.areaId, view]));
  }

  /** The layout class of this screen: a phone's, a tablet's or, from 1500 px of the panel, a wide screen's; fixed for as long as the page is edited, so a resize never changes what is being arranged. */
  private get layoutClass(): LayoutClass {
    return this.editedClass ?? layoutClass({compact: this.compact, wide: this.appearance.value?.wide ?? false});
  }

  // What the page shows: today's status view, with the house's saved layout on top of it.
  private layoutOf(env: FeatureEnv, cls: LayoutClass) {
    const absent = new Set(['card:stack'].filter(key => this.context.empty(key)));
    const defaults = homeDefaults(env, cls, absent);
    const known = itemKnown(env, cls);
    const saved = pickSaved(this.systemData.parsed.layouts?.home, cls, defaults);
    return {defaults, known, saved, items: resolveLayout(defaults, saved, known)};
  }

  // The items, in the grid's order (a drag's while one is under way), with the title of the room cards once, ahead of the first.
  private renderItems(env: FeatureEnv, compact: boolean) {
    const items: Item[] = this.reorder.arrange(this.layoutOf(env, this.layoutClass).items, item => item.key);
    const views = this.roomViews(env);
    const ctx = Object.assign(this.context, {
      compact,
      active: this.active,
      deps: {history: this.history.data, now: Date.now()},
      roomView: (areaId: string) => views.get(areaId),
    });
    const {t} = this.storeController.store;
    const parts: {id: string; tpl: unknown}[] = [];
    for (const item of items) {
      if (item.key.startsWith('room:') && !parts.some(part => part.id === HEADING_KEY))
        parts.push({
          id: HEADING_KEY,
          tpl: html`<h2 id="hroomcards-h" class="hrc-title" data-key=${HEADING_KEY} data-size="row" data-fit>
            ${t('nav.rooms')}
          </h2>`,
        });
      parts.push({id: item.key, tpl: itemKind(item.key, env)!.template(item.key, item.size, env, ctx)});
    }
    return repeat(
      parts,
      part => part.id,
      part => part.tpl,
    );
  }

  // ---- edit mode ----

  // The controls of every item, one overlay over the grid, while the page is edited; it steps aside while a finger holds an item.
  private renderControls(env: FeatureEnv) {
    if (!this.editing) return nothing;
    return html`<hp-item-controls
      .items=${this.controlsOf(env)}
      .labels=${this.controlLabels}
      ?hidden=${this.reorder.lifted !== null}
      @item-control=${this.onItemControl}
    ></hp-item-controls>`;
  }

  // The key of a child of the grid that is an item a drag may lift: not the Rooms title, not a card that is hidden for having nothing to say.
  private unitKey(unit: HTMLElement): string | undefined {
    const key = unit.dataset.key;
    return key === undefined || key === HEADING_KEY || unit.hidden ? undefined : key;
  }

  // The keys of the items drawn, in the layout's order: what a drag or an arrow key reorders. A card with nothing to say (its item is `hidden`) is not one of them, so a key never steps over what is not there.
  private shownKeys(): string[] {
    const {env} = this;
    if (!env) return [];
    const hidden = new Set(
      [...this.querySelectorAll('#hhome > [data-key][hidden]')].map(el => el.getAttribute('data-key')),
    );
    return this.layoutOf(env, this.layoutClass)
      .items.map(item => item.key)
      .filter(key => !hidden.has(key));
  }

  // The kit's drag asks its host's render root for the element under the pointer; this pane draws in the light DOM, so its root is the shell's shadow root it sits in.
  elementFromPoint(x: number, y: number): Element | null {
    return (this.getRootNode() as ShadowRoot | Document).elementFromPoint(x, y);
  }

  // A drop or an arrow key: the layout the page shows, with the item placed where the drag left it, is saved for every screen, and the move is said.
  private onReorder(order: string[]): void {
    const {env} = this;
    // a drop that lands after edit mode ended (a Done, an idle or a section change while a finger was down) is not saved and not said: the page is no longer being arranged
    if (!env || !this.editing) return;
    const cls = this.layoutClass;
    const {defaults, known, saved} = this.layoutOf(env, cls);
    const shown = this.shownKeys();
    const layout = reorderedLayout(
      materialise(defaults, saved, keepingSaved(known, saved)),
      shown,
      order,
      this.grabbed,
    );
    const moved = movedItem(shown, order, this.grabbed);
    if (!layout || !moved) return;
    void this.change(layout, cls);
    const {t} = this.storeController.store;
    const position = order.indexOf(moved.key) + 1;
    this.dispatchEvent(
      new EditAnnounceEvent(t('arrange.moved', {name: itemName(moved.key, env), position, total: order.length})),
    );
  }

  // ---- sizes and the menu ----

  // The overlay's items: each one of the layout, with its names, its size and the sizes its kind allows. Which of them are drawn, and so whether one can go earlier or later, the overlay sees for itself.
  private controlsOf(env: FeatureEnv): ItemControl[] {
    const {t} = this.storeController.store;
    return this.layoutOf(env, this.layoutClass).items.map(item => {
      const name = itemName(item.key, env);
      return {
        key: item.key,
        menuLabel: t('arrange.itemMenu', {name}),
        resizeLabel: t('arrange.resize', {name, size: t(`arrange.size.${item.size}`)}),
        size: item.size,
        sizes: itemKind(item.key, env)?.sizes ?? [item.size],
        canRemove: true,
        removeLabel: t('arrange.remove', {name}),
        leaving: this.leaving.has(item.key),
      };
    });
  }

  private get controlLabels(): ItemControlLabels {
    const {t} = this.storeController.store;
    return {
      earlier: t('arrange.moveEarlier'),
      later: t('arrange.moveLater'),
      remove: t('arrange.menu.remove'),
      sizes: {s: t('arrange.size.s'), w: t('arrange.size.w'), l: t('arrange.size.l'), row: t('arrange.size.row')},
    };
  }

  // A press on an item's controls: a move of one place (the menu's), or a size (the handle's, the next one; the menu's, the one chosen).
  private readonly onItemControl = (e: ItemControlEvent): void => {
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
  private onResize(key: string, to?: Size): void {
    const {env} = this;
    if (!env || !this.editing) return;
    const cls = this.layoutClass;
    const {defaults, known, saved, items} = this.layoutOf(env, cls);
    const kind = itemKind(key, env);
    const current = items.find(item => item.key === key);
    if (!kind || !current) return;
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
  private rememberPlaces(): void {
    const boxes = new Map<string, Box>();
    for (const el of this.querySelectorAll<HTMLElement>('#hhome > [data-key]:not([hidden])'))
      boxes.set(el.dataset.key!, boxOf(el));
    this.flipFrom = {boxes, until: Date.now() + FLIP_WAIT_MS};
  }

  // The grid has reflowed: each item that stands elsewhere or at another size slides (and grows or shrinks) from where it was, measured in the grid's own pixels as the layout has it. The layout may change
  // on a later draw than the action's, so the places are kept until something moved or a second has passed. The controls are gone while the items slide. Reduce Motion: the grid just reflows.
  private slide(): void {
    const from = this.flipFrom;
    if (!from) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || Date.now() > from.until) {
      this.flipFrom = null;
      return;
    }
    const slides: Animation[] = [];
    for (const el of this.querySelectorAll<HTMLElement>('#hhome > [data-key]:not([hidden])')) {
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
  private async save(snapshot: LayoutSnapshot): Promise<boolean> {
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

  // What is saved for a class now, as the pane reads it (not what the page shows): what Undo gives back.
  private savedFor(cls: LayoutClass): LayoutSnapshot {
    return {page: 'home', cls, layout: this.systemData.parsed.layouts?.home?.[cls] ?? null};
  }

  // A change the household made: saved, and, once Home Assistant has it, told to the shell with what was saved before, which is what Undo gives back.
  private async change(layout: SavedLayout | null, cls: LayoutClass, removed = false): Promise<boolean> {
    const before = this.savedFor(cls);
    const saved = await this.save({page: 'home', cls, layout});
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
    const plan = resetPlan(this.systemData.parsed.layouts?.home, cls);
    if (plan === 'none') return 'none';
    return (await this.change(plan === 'remove' ? null : {items: [], hidden: []}, cls)) ? 'done' : 'failed';
  }

  /** What the library offers this page: every item the house has, by group, with those the page shows marked. Asked while the library is open, so it follows each add. */
  libraryGroups(): LibraryGroup[] {
    const {env} = this;
    if (!env) return [];
    const cls = this.layoutClass;
    const {t, language} = this.storeController.store;
    return library(
      libraryKinds(env, cls),
      itemKnown(env, cls),
      this.layoutOf(env, cls).items,
      key => itemName(key, env),
      t,
      language,
      env.rooms,
    );
  }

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
    if (!rules || items.some(item => item.key === key)) return false;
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
      const {defaults, known, saved} = this.layoutOf(env, cls);
      const order = this.shownKeys();
      const layout = removedLayout(materialise(defaults, saved, keepingSaved(known, saved)), key, defaults);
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
  private unitOfKey(key: string): HTMLElement | undefined {
    return [...(this.querySelector('#hhome')?.children ?? [])].find(
      (c): c is HTMLElement => c instanceof HTMLElement && c.dataset.key === key,
    );
  }

  // the drag's start and its end are told to the shell, whose edit state has a `dragging` between them
  private readonly onPointerDown = (e: PointerEvent): void => {
    this.reorder.onPointerDown(e);
    this.grabbed = this.reorder.lifted ?? undefined;
    if (this.reorder.lifted !== null) this.dispatchEvent(new EditDragEvent('start'));
  };

  // the key the hand is on, which a swap of two neighbours is named for: the item under a finger, or the one an arrow key is pressed on
  private readonly onKeyDown = (e: KeyboardEvent): void => {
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

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    const item = e.composedPath()[0];
    const key = item instanceof HTMLElement && item.parentElement === e.currentTarget ? this.unitKey(item) : undefined;
    if (e.key === ' ' && this.editing && key !== undefined) {
      e.preventDefault();
      this.querySelector('hp-item-controls')?.openMenu(key, item as HTMLElement);
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    const lifted = this.reorder.lifted !== null;
    this.reorder.onPointerUp(e);
    if (lifted) this.dispatchEvent(new EditDragEvent('drop'));
  };

  // Each item is, in edit mode, one stop of the keyboard with its own name, and its content is `inert`: nothing in it takes a tap, a key or a slide. Leaving takes back what was given.
  private markUnits(): void {
    const grid = this.querySelector('#hhome');
    const {env} = this;
    if (!grid || !env) return;
    for (const unit of grid.children) {
      if (!(unit instanceof HTMLElement)) continue;
      const key = this.unitKey(unit);
      const on = this.editing && key !== undefined;
      if (on) {
        unit.tabIndex = 0;
        unit.setAttribute('role', 'group');
        unit.setAttribute('aria-label', itemName(key, env));
        unit.toggleAttribute('data-lifted', this.reorder.lifted === key);
        this.marked.add(unit);
      } else if (this.marked.delete(unit)) {
        unit.removeAttribute('tabindex');
        unit.removeAttribute('role');
        unit.removeAttribute('aria-label');
        unit.removeAttribute('data-lifted');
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
    this.markUnits();
    this.slide();
  }

  protected override render() {
    const {env} = this;
    // the grid is the pane's: 4 columns on a tablet and 2 on a phone, 16 px apart as the status view was; it brings no roles, as its parts are cards and a landmark of their own
    const columns = homeColumns(this.layoutClass);
    return html`<hp-config-card></hp-config-card>${
        env
          ? html`<hp-page-grid
              id="hhome"
              plain
              .columns=${columns}
              ?data-arranging=${this.editing}
              ?data-unsettled=${!this.systemData.settled && !this.waited}
              @pointerdown=${this.onPointerDown}
              @pointermove=${this.reorder.onPointerMove}
              @pointerup=${this.onPointerUp}
              @pointercancel=${this.onPointerUp}
              @keydown=${this.onKeyDown}
              @keyup=${this.onKeyUp}
              @click=${this.reorder.onClickCapture}
              >${this.renderItems(env, this.compact)}${this.renderControls(env)}</hp-page-grid
            >`
          : nothing
      }`;
  }
}

if (!customElements.get('hp-home-pane')) customElements.define('hp-home-pane', HomePane);

declare global {
  interface HTMLElementTagNameMap {
    'hp-home-pane': HomePane;
  }
}
