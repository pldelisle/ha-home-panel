// <hp-subject-page>: the page grid of a subject's pane that is arranged under its own header (spec 40, ticket C12): today the Devices pane, whose descriptor says it is `arranged` and lists its default items (every counted device by room, then by kind).
// Pattern: a `BodyPage` (body-page.ts) on the subject's own key (`layouts.devices`, ADR 0046), slotted into the subject's pane (`grid`), which keeps its header and, while this page says `sections`, its sections as it always drew them. A subject adds one with
// `arranged` on its descriptor; the shell asks, a feature never imports the shell (ADR 0017).
// Must not: draw the pane's header, know a subject (the descriptor does), read an entity, or word anything the catalog does not.
import type {Item, LayoutClass, PageId} from '../core/layout.ts';
import type {PanelStore} from '../core/store.ts';
import type {FeatureDescriptor, FeatureEnv} from '../ui/feature.ts';
import {BodyPage} from './body-page.ts';
import {arrangedDefaults} from './page-layout.ts';

export class SubjectPage extends BodyPage {
  static override properties = {
    feature: {attribute: false},
  };
  /** The subject whose pane this page is slotted into: its descriptor is `arranged`. */
  declare feature: FeatureDescriptor | undefined;

  constructor() {
    super();
    this.feature = undefined;
  }

  // the page is the subject's: it has none until it is given its descriptor, and draws nothing meanwhile
  protected override get ready(): boolean {
    return this.feature !== undefined;
  }

  protected get page(): PageId {
    // the descriptor's key is the page's key (`lights` and `devices` are pages of their own)
    if (!this.feature) throw new Error('A subject page has no page until it is given its subject');
    return this.feature.key;
  }

  protected get gridId(): string {
    return `hsubject-${this.feature?.key ?? ''}`;
  }

  // what the subject says its default items depend on, else every change (ADR 0012): the Devices page lists the counted devices, so a state change that touches none of them does not draw it again
  protected override storeIds(store: PanelStore): readonly string[] | '*' {
    return this.feature?.arranged?.ids?.(store) ?? '*';
  }

  protected compose(env: FeatureEnv, cls: LayoutClass): Item[] {
    return this.feature ? arrangedDefaults(this.feature, env, cls) : [];
  }
}

if (!customElements.get('hp-subject-page')) customElements.define('hp-subject-page', SubjectPage);

declare global {
  interface HTMLElementTagNameMap {
    'hp-subject-page': SubjectPage;
  }
}
