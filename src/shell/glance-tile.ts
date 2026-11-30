// <hp-glance-tile>: one at-a-glance tile of the Home pane, a summary of one subject: its icon and name, a big figure and a line, as the feature's `glance`
// reader worded them, drawn by the kit's `<hp-device-tile>` (spec 30 ticket A6, ADR 0044); a tap shows the feature's tab, or on a phone opens the sheet the tile names.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over a `GlanceView` (spec 24) and `glanceTileModel`: six readers, one tile, so the tiles stay alike;
// each tile subscribes to its own source's ids (ADR 0012), so a thermostat draws the Climate tile again and no other. Draws nothing where its reader says null.
// Must not: word anything (the reader does), load (the pane hands the history), style the device tile (it passes a model), or open a sheet or a tab itself (it asks, with an event).
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import tileOwn from './glance-tile.element.css?inline';
import {glanceTileModel} from './glance-tile-model.ts';
import type {GlanceDeps, GlanceSource} from './home-tiles.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetRequestEvent, TabSelectEvent} from '../ui/events.ts';
import type {GlanceView} from '../ui/glance.ts';
import '../ui/device-tile.ts'; // defines <hp-device-tile>
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';

export class GlanceTile extends LitElement {
  // The element's own rules, its `:host` and the box the tile fills, are in glance-tile.element.css.
  static override styles = [common, unsafeCSS(forShadow(tileOwn))];
  static override properties = {
    source: {attribute: false},
    deps: {attribute: false},
    active: {type: Boolean},
  };
  declare source: GlanceSource | undefined;
  /** The history the Energy and Water heater readers word, from the pane; the others ignore it. */
  declare deps: GlanceDeps;
  /** Set by the pane: the Home tab is on screen. A hidden tile listens to no entity and keeps what it drew. */
  declare active: boolean;

  private readonly storeController = new StoreController(this, {
    ids: store => this.source?.ids(store) ?? [],
  });
  private readonly appearance = new AppearanceConsumer(this);
  private view: GlanceView | null = null;

  constructor() {
    super();
    this.deps = {history: null, now: 0};
    this.active = false;
  }

  /** On a phone the tile opens its sheet straight away, where it names one; else it shows the tab. */
  private get phoneSheet(): string | undefined {
    return this.appearance.value?.compact ? this.view?.go.sheet : undefined;
  }

  private readonly onTap = (): void => {
    const view = this.view;
    if (!view) return;
    const sheet = this.phoneSheet;
    this.dispatchEvent(sheet ? new SheetRequestEvent(sheet) : new TabSelectEvent(view.go.tab));
  };

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {source} = this;
    if (source) this.dataset.key = source.key; // the tile's subject on its host, for a reader of the page
    this.view = source
      ? source.read(this.storeController.store, this.deps, {compact: this.appearance.value?.compact ?? false})
      : null;
  }

  protected override render() {
    const view = this.view;
    if (!view) return nothing;
    const m = glanceTileModel(view);
    // the device tile's own tap is the button; the tap it says is caught here, the one place that knows where a tile leads
    return html`<hp-device-tile
      class="htile"
      .name=${m.name}
      .state=${m.state}
      ?summary=${m.summary}
      .line=${m.line}
      .icon=${m.icon}
      .tone=${m.tone ?? 'neutral'}
      .object=${m.object}
      ?washed=${m.washed}
      ?active=${m.active}
      ?acts=${m.acts}
      ?chevron=${m.chevron}
      data-pane=${view.go.tab}
      data-opens=${this.phoneSheet ?? nothing}
      @tile-tap=${this.onTap}
    ></hp-device-tile>`;
  }
}

if (!customElements.get('hp-glance-tile')) customElements.define('hp-glance-tile', GlanceTile);
