// BodyPage: an arranged page that sits under a pane's own header, in the pane's `grid` slot (spec 40, ticket C12): a room view's (`<hp-room-page>`) and a subject's, such as the Devices pane's (`<hp-subject-page>`).
// Pattern: template method (Gamma et al., Design Patterns) on `RegistryPane` (registry-pane.ts): a page says which `page` it is and what it `compose`s (and which `units` of those items are one block), and this base draws the grid of the
// items of the registry (the layout is `resolveLayout` over the defaults and the item registry, saved under the page's key, ADR 0046) and tells the pane it is slotted into what to draw below its header, with `page-layout`:
// `pending` until the house's layout has answered (so the pane's own sections do not flash before the grid; a page the shell seeds with what it has read is settled from its first frame), `grid` when a layout was saved or the page is edited,
// `sections` otherwise (the pane draws its sections as it always did). Reset this page removes the saved layout, so the sections are back when edit mode ends.
// What the page composes is worked out from the house once for each state it is given (`lastOf`, one slot for each page and class), and not at all while the pane draws its sections: whether a layout was saved is decided without the defaults.
// Light DOM (ADR 0032): the items are the grid's children, styled by home-pane.css (the grid is `.hdash`).
// Must not: draw the pane's header (it is not an item and does not move), know a subject, read an entity, or word anything the catalog does not.
import {nothing} from 'lit';
import {lastOf} from '../core/memo.ts';
import {pickSaved, type Item, type LayoutClass} from '../core/layout.ts';
import {PageLayoutEvent, type PageLayoutState} from '../ui/edit-events.ts';
import type {FeatureEnv} from '../ui/feature.ts';
import {RegistryPane} from './registry-pane.ts';
import {hasLayout} from './room-parts.ts';

/** What stands for a reading the house has not given yet, so that a memo has an object to compare. */
const NONE = {};

export abstract class BodyPage extends RegistryPane {
  /** What the last draw said, and what the pane was last told. */
  private drawn: PageLayoutState = 'pending';
  private told: PageLayoutState | undefined;
  // the house's readings a page's items depend on, remembered for each slot (a page and a class) until the house sends another state
  private readonly memos = new Map<string, (...inputs: object[]) => unknown>();
  private asked: {env: FeatureEnv; compute: (env: FeatureEnv) => unknown} | undefined;

  // the dashboards' rules lay it out, wobble its items and place the controls over them
  protected override get gridClass(): string {
    return 'hdash';
  }

  /** Whether the page has what it is a page of: a page that is not ready draws nothing and tells its pane it is pending. */
  protected get ready(): boolean {
    return true;
  }

  /** The items the page shows with nothing saved, for a class, in order; answered from memory while the house is as it was. */
  protected abstract compose(env: FeatureEnv, cls: LayoutClass): Item[];

  protected defaults(env: FeatureEnv, cls: LayoutClass): Item[] {
    return this.memoised(`defaults ${cls}`, env, withData => this.compose(withData, cls)) as Item[];
  }

  protected override units(env: FeatureEnv, cls: LayoutClass): string[][] {
    return this.memoised(`units ${cls}`, env, withData => this.composeUnits(withData, cls)) as string[][];
  }

  /** The units of the page's items (`units`), asked of the house once for each state; none by default. */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the arguments are the override's
  protected composeUnits(_env: FeatureEnv, _cls: LayoutClass): string[][] {
    return [];
  }

  /**
   * `compute` over `env` with the house's system data in it (what a subject lists its items by), answered from memory while the house, its names, its words and that data are the same objects as last time. The store
   * hands out the same ones until Home Assistant sends a new state, and a page asks for its items many times a draw (the drag, the controls, the library).
   */
  private memoised(slot: string, env: FeatureEnv, compute: (env: FeatureEnv) => unknown): unknown {
    const {hass, names, config, t} = env.store;
    const withData = {...env, systemData: this.systemData.value};
    let read = this.memos.get(`${this.page} ${slot}`);
    if (!read) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the inputs are what the answer is remembered for
      read = lastOf((..._inputs: object[]) => this.asked!.compute(this.asked!.env));
      this.memos.set(`${this.page} ${slot}`, read);
    }
    this.asked = {env: withData, compute};
    return read(hass ?? NONE, names, config, t, this.systemData.value ?? NONE);
  }

  /** What the pane draws below its header: the page's grid when the page is edited or a layout was saved for this screen's class (the tablet's, lent to a wide screen). Decided without the page's items. */
  private get state(): PageLayoutState {
    const {env} = this;
    if (!env || !this.ready || !this.active || (!this.systemData.settled && !this.waited)) return 'pending';
    if (this.editing) return 'grid';
    return hasLayout(pickSaved(this.savedByClass, this.layoutClass)) ? 'grid' : 'sections';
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
    this.dispatchEvent(new PageLayoutEvent(this.drawn));
  }
}
