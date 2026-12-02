// BodyPage: an arranged page that sits under a pane's own header, in the pane's `grid` slot (spec 40, ticket C12): a room view's (`<hp-room-page>`) and a subject's, such as the Devices pane's (`<hp-subject-page>`).
// Pattern: template method (Gamma et al., Design Patterns) on `ArrangedPane` (arranged-pane.ts): a page says which `page` it is and its `defaults`, and this base draws the grid of the items of the registry (the layout is `resolveLayout` over the defaults
// and the item registry, saved under the page's key, ADR 0046) and tells the pane it is slotted into what to draw below its header, with `page-layout`: `pending` until the house's layout has answered (so the pane's own sections do not flash
// before the grid), `grid` when a layout was saved or the page is edited, `sections` otherwise (the pane draws its sections as it always did). Reset this page removes the saved layout, so the sections are back when edit mode ends.
// Light DOM (ADR 0032): the items are the grid's children, styled by home-pane.css (the grid is `.hdash`).
// Must not: draw the pane's header (it is not an item and does not move), know a subject, read an entity, or word anything the catalog does not.
import {nothing} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {pickSaved} from '../core/layout.ts';
import {PageLayoutEvent, type PageLayoutState} from '../ui/edit-events.ts';
import type {FeatureEnv} from '../ui/feature.ts';
import {ArrangedPane} from './arranged-pane.ts';
import {itemKind} from './items.ts';
import {hasLayout} from './room-parts.ts';

export abstract class BodyPage extends ArrangedPane {
  /** What the last draw said, and what the pane was last told. */
  private drawn: PageLayoutState = 'pending';
  private told: PageLayoutState | undefined;

  // the dashboards' rules lay it out, wobble its items and place the controls over them
  protected override get gridClass(): string {
    return 'hdash';
  }

  // the items are read from the registry, which this page does not know the entities of: it draws again on any change while it is on screen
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

  /** What the pane draws below its header: the page's grid when the page is edited or a layout was saved for this screen's class (the tablet's, lent to a wide screen). */
  private get state(): PageLayoutState {
    const {env} = this;
    if (!env || !this.active || (!this.systemData.settled && !this.waited)) return 'pending';
    if (this.editing) return 'grid';
    const cls = this.layoutClass;
    return hasLayout(pickSaved(this.savedByClass, cls, this.defaults(env, cls))) ? 'grid' : 'sections';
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
    this.dispatchEvent(new PageLayoutEvent(this.drawn));
  }
}
