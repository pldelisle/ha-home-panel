// <hp-room-page>: the page grid of a room view (spec 40, ticket C12): the room's items in the saved order and sizes, with no subject headings, once an admin has arranged the room; and the grid edit mode works on, from the room's default items.
// Pattern: a humble composition (Meszaros, xUnit Test Patterns) and an `ArrangedPane` (arranged-pane.ts), as Home's and the dashboards' are: the layout is `resolveLayout` over `roomDefaults` (the descriptors' `room.items` in registry order, ADR 0039)
// and the item registry, saved under `layouts["room:<area_id>"]` (ADR 0046); edit mode and its saves are the base's. It is a child of `<hp-room-pane>` (slot `grid`), which draws the header, the readings and, while this page says `sections`, the
// subjects under their headings as ADR 0039 has it: this page tells it which, with `room-layout` (`pending` until the house's layout has answered, so that the headings do not flash before the grid; `grid` when a layout was saved or the
// page is edited; `sections` otherwise). Reset this page removes the saved layout, so the headings are back when edit mode ends. Light DOM (ADR 0032): the items are the grid's children, styled by home-pane.css (the grid is `.hdash`).
// Must not: draw the room's header (it is not an item and does not move), know a subject (the descriptors and the registry do), read an entity, or word anything the catalog does not.
import {nothing} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {pickSaved, type Item, type LayoutClass, type PageId} from '../core/layout.ts';
import type {FeatureEnv} from '../ui/feature.ts';
import {ArrangedPane} from './arranged-pane.ts';
import {itemKind} from './items.ts';
import type {LibraryGroup} from './library.ts';
import {roomDefaults} from './page-layout.ts';
import {hasLayout, leadWithRoom, roomItemKeys} from './room-parts.ts';

/** What the room view draws below its header: nothing while the house's layout is awaited, this page's grid, or the subjects under their headings. */
export type RoomLayoutState = 'pending' | 'grid' | 'sections';

/** The page's state changed: the room view draws what it says. */
export class RoomLayoutEvent extends CustomEvent<{state: RoomLayoutState}> {
  constructor(state: RoomLayoutState) {
    super('room-layout', {bubbles: true, detail: {state}});
  }
}

declare global {
  interface HTMLElementEventMap {
    'room-layout': RoomLayoutEvent;
  }
}

export class RoomPage extends ArrangedPane {
  static override properties = {
    areaId: {},
  };
  /** The area of the room shown, set by the shell: the page's key is `room:<area_id>`. */
  declare areaId: string;

  /** What the last draw said, and what the room view was last told. */
  private drawn: RoomLayoutState = 'pending';
  private told: RoomLayoutState | undefined;

  constructor() {
    super();
    this.areaId = '';
  }

  protected get page(): PageId {
    return `room:${this.areaId}`;
  }

  protected get gridId(): string {
    return 'hroom';
  }

  // the dashboards' rules lay it out, wobble its items and place the controls over them
  protected override get gridClass(): string {
    return 'hdash';
  }

  // the items are read from the descriptors and the registry, which this page does not know the entities of: it draws again on any change while it is on screen
  protected storeIds(): '*' {
    return '*';
  }

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    super.willUpdate(changed);
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
  }

  protected defaults(env: FeatureEnv, cls: LayoutClass): Item[] {
    return roomDefaults(env, this.areaId, cls);
  }

  /** Whether the grid is drawn: the page is edited, or a layout was saved for this screen's class (the tablet's, lent to a wide screen). */
  private get state(): RoomLayoutState {
    const {env} = this;
    if (!env || (!this.systemData.settled && !this.waited)) return 'pending';
    if (this.editing) return 'grid';
    const cls = this.layoutClass;
    return hasLayout(pickSaved(this.savedByClass, cls, this.defaults(env, cls))) ? 'grid' : 'sections';
  }

  /** The library of this room: its own items first, under its name (`leadWithRoom`), then everything else. */
  override libraryGroups(): LibraryGroup[] {
    const {env} = this;
    if (!env) return [];
    const name = env.rooms.find(room => room.areaId === this.areaId)?.name ?? this.areaId;
    return leadWithRoom(super.libraryGroups(), roomItemKeys(env.features, env, this.areaId, this.layoutClass), name);
  }

  private renderItems(env: FeatureEnv) {
    const ctx = Object.assign(this.context, {compact: this.compact, active: this.active});
    return repeat(
      this.arranged(env),
      item => item.key,
      item => itemKind(item.key, env)!.template(item.key, item.size, env, ctx),
    );
  }

  protected override render() {
    const {env} = this;
    const state = (this.drawn = this.state);
    return env && state === 'grid' ? this.renderGrid(this.renderItems(env), env) : nothing;
  }

  protected override updated(): void {
    super.updated();
    if (this.drawn === this.told) return;
    this.told = this.drawn;
    this.dispatchEvent(new RoomLayoutEvent(this.drawn));
  }
}

if (!customElements.get('hp-room-page')) customElements.define('hp-room-page', RoomPage);

declare global {
  interface HTMLElementTagNameMap {
    'hp-room-page': RoomPage;
  }
}
