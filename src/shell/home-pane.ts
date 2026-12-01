// <hp-home-pane>: the Home tab: the config card above a grid of items (`<hp-page-grid>`, 4 columns on a tablet and 2 on a phone) that today's status view lists (`homeDefaults`): the weather card,
// Who's home, on a tablet the smart stack, the six tiles, the Rooms row, the Security card, the device tiles Home places (spec 31: the calendar, the to-do lists, the batteries and the pinned sensors, all in `<hp-devices-home>`), the scenes row and the room cards. The shell imports features; a feature never imports the shell or another feature (ADR 0017).
// Pattern: a humble composition (Meszaros, xUnit Test Patterns), the composition root's child: the layout is `resolveLayout` over the defaults and the item registry (`items.ts`, spec 40), and each item is its feature's element on its
// own ids (ADR 0012), drawn in light DOM (ADR 0032) so the pane's parts are the grid's children, styled by home-pane.css.
// On a phone the weather card carries a button over it, named by `weatherCardLabel`, that shows the Weather tab, rather than being a button around its words. It loads the Energy and Water heater tiles' history (`HomeHistory`) and hands it down. Where the rooms are not cards (the phone, Material), the Rooms row of chips shows a room
// (the descriptor's env says which, `roomCards`); where they are (the Liquid Glass tablet, which has no room list in its dock), a card for each room under the scenes row, read once for all of them (spec 30 A6), and the Rooms title ahead of the first. It has no heading: the header's greeting is Home's one title (#426). Must not: read
// an entity but through `weatherCardLabelIds` and the room cards' views, word anything (the cards and the readers do), or hold logic beyond placing them and that load.
// Home is arrangeable (spec 40, #694): with a layout saved for the house (`layouts.home.<class>` of the system data, ADR 0046) the items are `resolveLayout`'s, and while the shell says `editing` an item
// is lifted by the kit's `DragReorderController` and a drop is saved through `SystemDataController` (a refusal puts the old order back and toasts). The items' own taps are stopped and their content is `inert`; the shell owns the
// edit state and the words a screen reader hears. A remove badge on each item (a tap fades it out and saves it removed, `removeItem`, which the item menu's Remove calls too), Undo (`restore`) and Reset this page
// (`resetPage`, which saves the class with no layout) are the shell's buttons, calling the pane; each change that was saved is told to the shell with the layout that was saved before it (`EditSavedEvent`). `heading:rooms` is not an item: it is drawn ahead of the first room card, so it follows that card wherever the drag puts it, and it is not a drag unit itself.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import './config-card.ts'; // defines <hp-config-card>
import {movedItem, removedLayout, reorderedLayout, type LayoutSnapshot} from './arrange.ts';
import {EditAnnounceEvent, EditDragEvent, EditSavedEvent} from './edit-events.ts';
import {HomeHistory} from './home-history.ts';
import {homeColumns, homeDefaults} from './home-defaults.ts';
import {itemKind, itemKnown, itemName, type HomeItemContext} from './items.ts';
import {roomCardViews, type RoomCardView} from './room-card-view.ts';
import paneCss from './home-pane.css?inline';
import {rejectionReason, type PanelApi} from '../core/api.ts';
import {
  keepingSaved,
  materialise,
  pickSaved,
  resolveLayout,
  type Item,
  type LayoutClass,
  type SavedLayout,
} from '../core/layout.ts';
import {SYSTEM_DATA_KEY, withLayout, withoutLayout} from '../core/system-data.ts';
import type {StatisticsCache} from '../core/statistics-cache.ts';
import {registriesOf} from '../core/registry.ts';
import {climateIds} from '../features/climate/index.ts';
import {lightIds} from '../features/lights/index.ts';
import {blindIds} from '../providers/blinds.ts';
import {weatherCardLabelIds} from '../features/weather/index.ts';
import {DragReorderController} from '../ui/controllers/drag-reorder.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SystemDataController} from '../ui/controllers/system-data.ts';
import {TickController} from '../ui/controllers/tick.ts';
import {apiContext, appearanceContext, statisticsCacheContext} from '../ui/contexts.ts';
import {ToastEvent} from '../ui/events.ts';
import {ico} from '../ui/icons.ts';
import '../ui/page-grid.ts'; // defines <hp-page-grid>
import type {FeatureEnv} from '../ui/feature.ts';

/** The pane's rules, joined after the legacy sheet in the shell's root, where the pane draws (ADR 0032). */
export const homePaneStyles = unsafeCSS(paneCss);

/** The Rooms title is a child of the grid that is no item: it is drawn ahead of the first room card, and never dragged. */
/** How long Home waits for the saved layout before it draws the default one. */
const SETTLE_MS = 500;
const HEADING_KEY = 'heading:rooms';
/** An item takes this long to fade out before it is saved as removed (none under Reduce Motion). */
const FADE_MS = 180;

export class HomePane extends LitElement {
  static override properties = {
    active: {type: Boolean, reflect: true},
    editing: {type: Boolean, reflect: true},
    env: {attribute: false},
    filled: {state: true},
  };
  /** Set by the shell: this pane is the tab on screen. */
  declare active: boolean;
  /** Set by the shell: edit mode is on. The items take no taps of their own, wobble, and a drag or an arrow key moves one. */
  declare editing: boolean;
  /** What a descriptor may read, from the shell: the rooms, and the subjects the room cards ask for their chips and capsules. */
  declare env: FeatureEnv | undefined;
  /** The keys of the cards (the stack, the scenes row) that said they have something: a card that has not is hidden, as the legacy panel hid it. */
  declare private filled: ReadonlySet<string>;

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
  // the items fading out on their way to being removed: a second tap on one's badge does nothing
  private readonly leaving = new Set<string>();
  // the remove badges follow their items as the grid reflows (a resize, a card that loads and grows)
  private readonly watch = new ResizeObserver(() => this.placeBadges());

  constructor() {
    super();
    this.active = false;
    this.editing = false;
    this.env = undefined;
    this.filled = new Set();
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

  /** The layout class of this screen: a phone's, else a tablet's (the wide one comes with the wide layout). */
  private get layoutClass(): LayoutClass {
    return this.compact ? 'phone' : 'tablet';
  }

  // What the page shows: today's status view, with the house's saved layout on top of it.
  private layoutOf(env: FeatureEnv, cls: LayoutClass) {
    const absent = new Set(['card:stack'].filter(key => this.context.empty(key)));
    const defaults = homeDefaults(env, cls, absent);
    const known = itemKnown(env, cls);
    const saved = pickSaved(this.systemData.parsed.layouts?.home, cls);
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

  // Writes the layout, or, for null, takes the page's saved layout away (the key removed); the raw value is what a save merges into, so another page's or a newer panel's keys stay. A refusal puts the old one back
  // and says why, until dismissed. Never rejects: whether it was saved is the answer.
  private async save(layout: SavedLayout | null, cls: LayoutClass): Promise<boolean> {
    try {
      await this.systemData.set(fresh =>
        layout ? withLayout(fresh, 'home', cls, layout) : withoutLayout(fresh, 'home', cls),
      );
      return true;
    } catch (error) {
      const {t} = this.storeController.store;
      this.dispatchEvent(new ToastEvent(t('arrange.notSaved', {reason: rejectionReason(error)}), true));
      return false;
    }
  }

  // What is saved for a class now, as the pane reads it (not what the page shows): what Undo gives back.
  private savedFor(cls: LayoutClass): LayoutSnapshot {
    return {cls, layout: this.systemData.parsed.layouts?.home?.[cls] ?? null};
  }

  // A change the household made: saved, and, once Home Assistant has it, told to the shell with what was saved before, which is what Undo gives back.
  private async change(layout: SavedLayout | null, cls: LayoutClass, removed = false): Promise<boolean> {
    const before = this.savedFor(cls);
    const saved = await this.save(layout, cls);
    if (saved) this.dispatchEvent(new EditSavedEvent(before, removed));
    return saved;
  }

  /** Undo: puts a saved layout back (null: none was saved). Not a change of its own, so the shell's stack does not grow. Whether Home Assistant accepted it. */
  restore(snapshot: LayoutSnapshot): Promise<boolean> {
    return this.save(snapshot.layout, snapshot.cls);
  }

  /** Reset this page: the saved layout of this screen's class is taken away, and the page shows what the panel composes. True when it is done (also when nothing was saved). */
  resetPage(): Promise<boolean> {
    const cls = this.layoutClass;
    return this.savedFor(cls).layout === null ? Promise.resolve(true) : this.change(null, cls);
  }

  /** Takes an item off the page: out of the layout, and, being one the panel composes, hidden so that it stays removed. It fades out first (not under Reduce Motion). */
  async removeItem(key: string): Promise<void> {
    const {env} = this;
    if (!env || !this.editing || this.leaving.has(key)) return;
    this.leaving.add(key);
    try {
      const unit = this.unitOfKey(key);
      if (unit && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        unit.setAttribute('data-leaving', '');
        await new Promise(done => setTimeout(done, FADE_MS));
      }
      // edit mode ended during the fade (Done, a section, the idle clock): the item stays
      if (!this.editing) {
        unit?.removeAttribute('data-leaving');
        return;
      }
      const cls = this.layoutClass;
      const {defaults, known, saved} = this.layoutOf(env, cls);
      const order = this.shownKeys();
      const layout = removedLayout(materialise(defaults, saved, keepingSaved(known, saved)), key, defaults);
      // focus was on the item or its badge, which are gone: it goes to the item that takes the place
      const at = order.indexOf(key);
      const next = order[at + 1] ?? order[at - 1];
      if (await this.change(layout, cls, true)) {
        await this.updateComplete;
        if (next !== undefined) this.unitOfKey(next)?.focus();
      } else unit?.removeAttribute('data-leaving');
    } finally {
      this.leaving.delete(key);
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
    this.reorder.onKeyDown(e);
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

  // One remove badge for each item while the page is edited, at its top left. They are children of the grid and no items (no `data-key`, and out of the flow: `position: absolute`), so the items' own elements,
  // a feature's among them, are not touched; each is put where its item is by `placeBadges`.
  private renderBadges(env: FeatureEnv) {
    const {t} = this.storeController.store;
    const keys = this.reorder.arrange(this.layoutOf(env, this.layoutClass).items, item => item.key).map(i => i.key);
    return repeat(
      keys,
      key => key,
      key =>
        html`<button
          type="button"
          class="hbadge"
          data-badge=${key}
          aria-label=${t('arrange.remove', {name: itemName(key, env)})}
          @click=${() => void this.removeItem(key)}
        >
          ${ico('minus', 14)}
        </button>`,
    );
  }

  // Each badge is put at its item's top left (a 44 px target around a 24 px disc, 6 px in from the corner) and hidden with an item that is not drawn.
  private placeBadges(): void {
    const grid = this.querySelector<HTMLElement>('#hhome');
    if (!grid) return;
    const origin = grid.getBoundingClientRect();
    for (const badge of grid.querySelectorAll<HTMLElement>(':scope > [data-badge]')) {
      const unit = this.unitOfKey(badge.dataset.badge!);
      badge.hidden = !unit || unit.hidden;
      if (!unit || unit.hidden) continue;
      const box = unit.getBoundingClientRect();
      badge.style.left = `${box.left - origin.left - 4}px`;
      badge.style.top = `${box.top - origin.top - 4}px`;
    }
  }

  // The badges follow the items when the grid reflows: a resize, or a card that has loaded and grown.
  private watchBadges(): void {
    this.watch.disconnect();
    const grid = this.querySelector<HTMLElement>('#hhome');
    if (!grid || !this.editing) return;
    this.watch.observe(grid);
    for (const child of grid.children) if (child instanceof HTMLElement && child.dataset.key) this.watch.observe(child);
    this.placeBadges();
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
    this.watch.disconnect();
  }

  protected override updated(): void {
    this.markUnits();
    this.watchBadges();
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
              ?data-dragging=${this.reorder.lifted !== null}
              ?data-unsettled=${!this.systemData.settled && !this.waited}
              @pointerdown=${this.onPointerDown}
              @pointermove=${this.reorder.onPointerMove}
              @pointerup=${this.onPointerUp}
              @pointercancel=${this.onPointerUp}
              @keydown=${this.onKeyDown}
              @click=${this.reorder.onClickCapture}
              >${this.renderItems(env, this.compact)}${this.editing ? this.renderBadges(env) : nothing}</hp-page-grid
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
