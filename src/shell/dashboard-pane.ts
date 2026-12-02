// <hp-dashboard-pane>: a subject's pane drawn as a dashboard (spec 44, ADR 0047): its header bar (`<hp-header-bar>`) over a page grid of the items of the item registry, laid out by the feature's default layout with what the admin saved on top.
// Pattern: a humble composition (Meszaros, xUnit Test Patterns) and a `RegistryPane` (registry-pane.ts, an `ArrangedPane`, arranged-pane.ts): the descriptor's `dashboard` says the bar (`header(env)`) and the default items (`defaultLayout(cls)`), the registry (`items.ts`)
// says what each key is, and the page is `resolveLayout` over them, exactly as Home's is; edit mode and its saves (under the feature's own key, `layouts.<feature key>`, ADR 0046) are the base's and are Home's unchanged.
// The bar is drawn above the grid and is no item: an admin cannot move it or remove it. The shell slots its own header row's parts into the bar (the weather chip and the live pill with its chips, the clock and Settings at its end, the popups at its foot: `end`), only on the pane that is on
// screen, so one header is in the page and one `h1` (the bar's name, ADR 0047); a pane that is not shown draws its bar with nothing at the end. Light DOM (ADR 0032), as Home's pane: the items are the grid's children, styled by home-pane.css.
// A subject's element sheets (`dashboard.sheets`) are drawn after the grid, on the pane on screen or not: a sheet a tile opens stays over whichever tab is shown. The bar is asked again when a card says what it reads has changed (`bar-change`), and the pane
// listens to the subject's own entities only when the descriptor names them (`dashboard.ids`), every change otherwise.
// Must not: know a subject (the descriptor does), read an entity but through the descriptor's `header` and the items' own elements, word anything, or hold the shell's header state (the shell passes the end slotted).
import {html, nothing, type TemplateResult} from 'lit';
import {RegistryPane} from './registry-pane.ts';
import {dashboardDefaults} from './page-layout.ts';
import type {Item, LayoutClass, PageId} from '../core/layout.ts';
import type {PanelStore} from '../core/store.ts';
import '../ui/header-bar.ts'; // defines <hp-header-bar>
import type {FeatureDescriptor, FeatureEnv, FeatureKey} from '../ui/feature.ts';

// every subject's key is a page of the layouts: a subject added to `FeatureKey` and not to `PageId` stops the build here
type SubjectsArePages = FeatureKey extends PageId ? true : never;
const subjectsArePages: SubjectsArePages = true;
void subjectsArePages;

export class DashboardPane extends RegistryPane {
  static override properties = {
    feature: {attribute: false},
    end: {attribute: false},
    shown: {type: Boolean},
  };
  /** The subject this pane draws: its descriptor has a `dashboard`. */
  declare feature: FeatureDescriptor | undefined;
  /** What the shell puts at the bar's end (its header row's parts, slotted `end`): nothing on a pane that is not on screen. */
  declare end: TemplateResult | typeof nothing;
  /** This pane's tab is on screen. A subject that says `shownOnly` draws its bar and grid only then. */
  declare shown: boolean;

  constructor() {
    super();
    this.feature = undefined;
    this.end = nothing;
    this.shown = true;
    // a card read what the bar says (the runs it counts): the bar is asked again, the grid is not touched
    this.addEventListener('bar-change', e => {
      e.stopPropagation();
      this.requestUpdate();
    });
  }

  protected override storeIds(store: PanelStore): readonly string[] | '*' {
    return this.feature?.dashboard?.ids?.(store) ?? '*';
  }

  protected get page(): PageId {
    // the descriptor's key is the page's key (`SubjectsArePages` says every one is a page)
    return this.feature?.key ?? 'home';
  }

  protected get gridId(): string {
    return `hdash-${this.feature?.key ?? ''}`;
  }

  protected override get gridClass(): string {
    return 'hdash';
  }

  protected defaults(env: FeatureEnv, cls: LayoutClass): Item[] {
    return this.feature ? dashboardDefaults(this.feature, env, cls) : [];
  }

  protected override render() {
    const {env, feature} = this;
    if (!env || !feature?.dashboard) return nothing;
    const sheets = feature.dashboard.sheets?.(env) ?? nothing;
    if (feature.dashboard.shownOnly && !this.shown) return sheets;
    const bar = feature.dashboard.header(env);
    return html`<hp-header-bar
        .icon=${bar.icon}
        .color=${bar.color}
        .heading=${bar.heading}
        .sub=${bar.sub}
        .chips=${bar.chips}
        >${this.end}</hp-header-bar
      >${this.renderGrid(this.renderItems(env), env)}${sheets}`;
  }
}

if (!customElements.get('hp-dashboard-pane')) customElements.define('hp-dashboard-pane', DashboardPane);

declare global {
  interface HTMLElementTagNameMap {
    'hp-dashboard-pane': DashboardPane;
  }
}
