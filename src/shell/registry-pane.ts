// RegistryPane: an arranged page whose grid is drawn from the item registry and which listens while it is on screen: what a dashboard pane (spec 44) and a page under a pane's own header (`body-page.ts`, spec 40, C12) share.
// Pattern: template method (Gamma et al., Design Patterns) on `ArrangedPane` (arranged-pane.ts): the page's items are asked of the registry (`items.ts`), a kind draws each, and a unit of items (a linked pair of lights) is one block of
// the grid, wide, which holds its items side by side and is the one thing a drag lifts. The page listens to every change while it is the page on screen and to none while it is not (ADR 0012): what it reads is the registry's, whose
// entities it does not know; a subclass narrows `storeIds` when it does.
// Must not: draw a header, know a subject, read an entity, or word anything the catalog does not.
import {html} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import type {PanelStore} from '../core/store.ts';
import {ArrangedPane} from './arranged-pane.ts';
import {itemKind} from './items.ts';
import type {FeatureEnv} from '../ui/feature.ts';

export abstract class RegistryPane extends ArrangedPane {
  // the items are read from the registry, which this page does not know the entities of: it draws again on any change while it is on screen
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the argument is the override's
  protected storeIds(_store: PanelStore): readonly string[] | '*' {
    return '*';
  }

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    super.willUpdate(changed);
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
  }

  /** The grid's children: each item as its kind draws it, a unit as one wide block of its items. */
  protected renderItems(env: FeatureEnv) {
    const ctx = Object.assign(this.context, {
      compact: this.compact,
      active: this.active,
      pictures: this.systemData.parsed.pictures,
      lightTypes: this.systemData.parsed.light_types,
      systemData: this.systemData.parsed,
    });
    const {units} = this.layoutOf(env, this.layoutClass);
    const draw = (key: string) => itemKind(key, env)!.template(key, 's', env, ctx);
    return repeat(
      this.arranged(env),
      item => item.key,
      item => {
        const unit = units.find(u => u[0] === item.key);
        return unit
          ? html`<div class="hunit" data-key=${item.key} data-size="w">${unit.map(draw)}</div>`
          : itemKind(item.key, env)!.template(item.key, item.size, env, ctx);
      },
    );
  }
}
