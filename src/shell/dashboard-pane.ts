// <hp-dashboard-pane>: a subject's pane drawn as a dashboard (spec 44, ADR 0047): its header bar (`<hp-header-bar>`) over a page grid of the items of the item registry, laid out by the feature's default layout with what the admin saved on top.
// Pattern: a humble composition (Meszaros, xUnit Test Patterns) and a `RegistryPane` (registry-pane.ts, an `ArrangedPane`, arranged-pane.ts): the descriptor's `dashboard` says the bar (`header(env)`) and the default items (`defaultLayout(cls)`), the registry (`items.ts`)
// says what each key is, and the page is `resolveLayout` over them, exactly as Home's is; edit mode and its saves (under the feature's own key, `layouts.<feature key>`, ADR 0046) are the base's and are Home's unchanged.
// The pane holds the range its bar's range tabs choose (a pane whose bar has none, none) and gives it to its items and sheets as a context (`dashboardRangeContext`), so an item draws the range the bar says and a sheet's own tabs choose it too;
// a subject that holds its range itself (the Review's Month or Year: `HeaderBarView.range`) has its own shown chosen and is told the tap (`onRange`). The bar's period stepper (`period`) is the bar's to draw.
// The bar is drawn above the grid and is no item: an admin cannot move it or remove it. The shell slots its own header row's parts into the bar (the weather chip and the live pill with its chips, the clock and Settings at its end, the popups at its foot: `end`), only on the pane that is on
// screen, so one header is in the page and one `h1` (the bar's name, ADR 0047); a pane that is not shown draws its bar with nothing at the end. Light DOM (ADR 0032), as Home's pane: the items are the grid's children, styled by home-pane.css.
// A subject's element sheets (`dashboard.sheets`) are drawn after the grid, on the pane on screen or not: a sheet a tile opens stays over whichever tab is shown. The bar is asked again when a card says what it reads has changed (`bar-change`), and the pane
// listens to the subject's own entities only when the descriptor names them (`dashboard.ids`), every change otherwise.
// A subject with a second view (`dashboard.list`: Climate's rooms as one list) has the person's choice in its bar, a round toggle at the bar's end before the shell's parts, saved in their user data (`views`, core/page-view.ts); while it is `list` and the page is not
// being arranged, the items the list replaces are drawn as its one row (`listed`), and the layout saved is never touched by the choice.
// Must not: know a subject (the descriptor does), read an entity but through the descriptor's `header` and the items' own elements, word anything, or hold the shell's header state (the shell passes the end slotted).
import {ContextProvider} from '@lit/context';
import {html, nothing, type TemplateResult} from 'lit';
import {RegistryPane} from './registry-pane.ts';
import {dashboardDefaults, type PageLayout} from './page-layout.ts';
import type {Item, LayoutClass, PageId} from '../core/layout.ts';
import {rejectionReason} from '../core/api.ts';
import {listed, viewOf, withView, type PageView} from '../core/page-view.ts';
import {ToastEvent} from '../ui/events.ts';
import {dashboardRangeContext, type DashboardRange} from '../ui/contexts.ts';
import type {PanelStore} from '../core/store.ts';
import '../ui/header-bar.ts'; // defines <hp-header-bar>
import '../ui/range-tabs.ts'; // defines <hp-range-tabs>
import type {SystemDataEvent} from '../ui/edit-events.ts';
import type {RangeChangeDetail} from '../ui/range-tabs.ts';
import '../ui/view-toggle.ts'; // defines <hp-view-toggle>
import type {ViewChangeDetail} from '../ui/view-toggle.ts';
import type {Range} from '../ui/ranges.ts';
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

  // the range the bar's tabs chose, a day until they do; kept for the panel's life, as the tabs' choice was in the panes it replaces
  private range: Range = 'day';
  private readonly rangeProvider = new ContextProvider(this, {
    context: dashboardRangeContext,
    initialValue: this.rangeValue(),
  });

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
    this.addEventListener('system-data', this.onSheetData);
  }

  protected override storeIds(store: PanelStore): readonly string[] | '*' {
    return this.feature?.dashboard?.ids?.(store) ?? '*';
  }

  // a sheet of the subject saved something of the house's system data (a picture): this page reads it too, so its items draw it at once; the page's own announcement (`target` is the pane) is not a sheet's
  private readonly onSheetData = (e: SystemDataEvent): void => {
    if (e.target !== this) this.systemData.adopt(e.detail.value);
  };

  private rangeValue(): DashboardRange {
    return {value: this.range, set: range => this.chooseRange(range)};
  }

  private chooseRange(range: Range): void {
    if (range === this.range) return;
    this.range = range;
    this.rangeProvider.setValue(this.rangeValue());
    this.requestUpdate();
  }

  private readonly onRange = (e: CustomEvent<RangeChangeDetail>): void => {
    e.stopPropagation();
    // a subject that holds its range is told, and its bar asked again
    const held = this.feature && this.env ? this.feature.dashboard?.header(this.env).onRange : undefined;
    if (held) {
      held(e.detail.range);
      this.requestUpdate();
      return;
    }
    this.chooseRange(e.detail.range);
  };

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

  // a subject whose defaults read an older saved order than its layout (Lights' `light_order`) says what a reset must write so that the default comes back
  protected override resetPlanFor(cls: LayoutClass): 'none' | 'remove' | 'shadow' {
    return this.feature?.dashboard?.resetPlan?.(this.systemData.parsed, cls) ?? super.resetPlanFor(cls);
  }

  /** The page's view as the person chose it: `tiles` for a subject with no list. */
  private get view(): PageView {
    return this.feature?.dashboard?.list ? viewOf(this.userData.parsed.views, this.page) : 'tiles';
  }

  // While the person sees the list and the page is not arranged, its things are one row where the first was; edit mode always arranges the tiles, so a move or a removal is of a tile the layout knows.
  protected override layoutOf(env: FeatureEnv, cls: LayoutClass): PageLayout {
    const layout = super.layoutOf(env, cls);
    const list = this.feature?.dashboard?.list;
    if (!list || this.editing || this.view !== 'list') return layout;
    return {...layout, items: listed(layout.items, list.prefix, list.key)};
  }

  private readonly onView = (e: CustomEvent<ViewChangeDetail>): void => {
    e.stopPropagation();
    const {view} = e.detail;
    if (view === this.view) return;
    const {page} = this;
    // shown at once; a refusal puts the view back and says why
    this.userData
      .set(fresh => withView(fresh, page, view))
      .catch((error: unknown) => {
        const {t} = this.storeController.store;
        this.dispatchEvent(new ToastEvent(t('view.notSaved', {reason: rejectionReason(error)}), true));
      });
  };

  // the view choice: a round toggle at the bar's end, pressed while the list is shown; none while the page is arranged, which arranges the tiles
  private viewToggle(env: FeatureEnv): TemplateResult | typeof nothing {
    if (!this.feature?.dashboard?.list || this.editing) return nothing;
    const list = this.view === 'list';
    return html`<hp-view-toggle
      slot="end"
      .list=${list}
      .label=${env.store.t('view.list')}
      @view-change=${this.onView}
    ></hp-view-toggle>`;
  }

  protected defaults(env: FeatureEnv, cls: LayoutClass): Item[] {
    // the defaults may read what the house saved (an old order, a link): the page's own read of the system data, once for every item
    return this.feature ? dashboardDefaults(this.feature, {...env, systemData: this.systemData.parsed}, cls) : [];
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
        .chipsLabel=${env.store.t('bar.chips')}
        .period=${bar.period}
        >${bar.pills ?? nothing}${this.viewToggle(env)}${
          bar.ranges
            ? html`<hp-range-tabs
                slot="range"
                .ranges=${bar.ranges}
                .value=${bar.range ?? this.range}
                @range-change=${this.onRange}
              ></hp-range-tabs>`
            : nothing
        }${this.end}</hp-header-bar
      >${this.renderGrid(this.renderItems(env), env)}${sheets}`;
  }
}

if (!customElements.get('hp-dashboard-pane')) customElements.define('hp-dashboard-pane', DashboardPane);

declare global {
  interface HTMLElementTagNameMap {
    'hp-dashboard-pane': DashboardPane;
  }
}
