// <hp-energy-pane>: the sheets of the Energy dashboard (spec 44), the only thing of the old pane that stays: the history's detail (the main chart, the Sankey and the donut, with the range tabs in the sheet's header), the water heater's card, Hilo's card,
// the energy rings (spec 38, the Today tile's sheet) and a load's own history.
// The page itself is the shell's: a header bar and the page grid of `<hp-energy-item>`s; a tile or a card asks for a sheet, which this element, drawn after the grid by the descriptor's `dashboard.sheets`, answers (ADR 0021). It keeps the selection the load's sheet
// was asked for; the range is the page's one (`SharedRange`), which the chart card's chips choose and the sheets' own tabs choose too.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over a view model: `energyModel` runs in `willUpdate` and the template places what it returns; a store controller on `energyIds` (ADR 0012), paused while no sheet is open, and `EnergyHistory`, which loads
// the history while a sheet is on screen (ADR 0028). A sheet exists only while open, so a closed sheet holds no chart. The water heater's sheet leads with its On and Off when the house has
// its switch: the device layer's `DeviceAsker` asks before turning it off (no hot water until it is back on), turns it on at once, and holds the asked-for state (ADR 0023), which the model reads. The sheets open over any tab: Home's Energy and Water heater tiles ask for the detail and the water heater's card.
// Must not: draw the page or a tile (the shell and `<hp-energy-item>` do), read an entity itself (`readEnergy` does), hold a string the household reads, call the API (the history controller asks the cache and the asker sends the switch's command), or open a sheet (it asks).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues, type TemplateResult} from 'lit';
import './energy-detail.ts'; // defines <hp-energy-detail>
import {isEnergyRange} from './charts.ts';
import {detailIcon} from './energy-detail.ts';
import './energy-load.ts'; // defines <hp-energy-load>
import './energy-rings.ts'; // defines <hp-energy-rings>
import './hilo-card.ts'; // defines <hp-hilo-card>
import './water-card.ts'; // defines <hp-water-card>
import {loadOf, type LoadId} from './dashboard.ts';
import paneOwn from './energy-pane.element.css?inline';
import {energyIds} from './ids.ts';
import {readEnergy} from './inputs.ts';
import {EnergyHistory, type EnergyHistoryHost} from './loader.ts';
import {loadView} from './load-view.ts';
import {energyModel, type EnergyViewModel} from './model.ts';
import {SharedRange} from './range.ts';
import {DETAIL_SHEET, HILO_SHEET, LOAD_SHEET, RINGS_SHEET, WATER_SHEET} from './sheets.ts';
import {loadIcon} from './loads.ts';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {statisticsCacheContext} from '../../ui/contexts.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import '../../ui/range-tabs.ts'; // defines <hp-range-tabs>
import type {RangeChangeDetail} from '../../ui/range-tabs.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import '../../ui/ask-about.ts'; // defines <hp-ask-about>
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import type {IconName} from '../../ui/icons.ts';
import {registriesOf} from '../../core/registry.ts';
import {DeviceAsker} from '../../devices/ask.ts';
import {deviceKeys, switchCommands} from '../../providers/device-commands.ts';
import type {SwitchChangeDetail} from '../../ui/switch.ts';
import '../../ui/switch-row.ts'; // defines <hp-switch-row>
import type {EnergyInputs} from './inputs.ts';

/** The cards' sheets: the sheet each opens, the icon and the badge's colour (the legacy card sheet's; the rings' is heating's, their outermost ring's). */
const SECTIONS = {
  water: {sheet: WATER_SHEET, icon: 'drop', color: 'var(--c-wh)'},
  hilo: {sheet: HILO_SHEET, icon: 'bolt', color: 'var(--c-grid)'},
  rings: {sheet: RINGS_SHEET, icon: 'cal', color: 'var(--c-heat)'},
} as const satisfies Record<string, {sheet: string; icon: IconName; color: string}>;
type SectionKey = keyof typeof SECTIONS;
/** A sheet's key names one of the sections (a stale tile of Home may name another). */
const isSection = (key: string | undefined): key is SectionKey => key !== undefined && Object.hasOwn(SECTIONS, key);

/** What a sheet was asked to show: the load a tile chose; nothing from Home's tiles. */
const selectionOf = (detail: unknown): string | undefined =>
  typeof detail === 'object' && detail !== null && 'sel' in detail && typeof detail.sel === 'string'
    ? detail.sel
    : undefined;

export class EnergyPane extends LitElement {
  static override properties = {
    detailOpen: {type: Boolean},
    detail: {attribute: false},
    waterOpen: {type: Boolean},
    hiloOpen: {type: Boolean},
    loadOpen: {type: Boolean},
    loadDetail: {attribute: false},
    ringsOpen: {type: Boolean},
  };
  /** Bound by the descriptor to the sheet host's `isOpen('energy.detail')`: the history's sheet is on screen. */
  declare detailOpen: boolean;
  /** Bound by the descriptor to what the open detail sheet was asked to show: `{sel}` from a tile, nothing from Home's. */
  declare detail: unknown;
  /** Bound by the descriptor to the sheet host's `isOpen('energy.water')`: the water heater's sheet is on screen. */
  declare waterOpen: boolean;
  /** Bound by the descriptor to the sheet host's `isOpen('energy.hilo')`: the Hilo sheet is on screen. */
  declare hiloOpen: boolean;
  /** Bound by the descriptor to the sheet host's `isOpen('energy.load')`: a load's sheet is on screen. */
  declare loadOpen: boolean;
  /** Bound by the descriptor to what the open load sheet was asked to show: `{sel}`, the load a tile names. */
  declare loadDetail: unknown;
  /** Bound by the descriptor to the sheet host's `isOpen('energy.rings')`: the energy rings' sheet is on screen. */
  declare ringsOpen: boolean;

  // The element's own rules, its `:host`, are in energy-pane.element.css.
  static override styles = [common, unsafeCSS(forShadow(paneOwn))];

  private readonly storeController = new StoreController(this, {ids: store => energyIds(store)});
  private readonly appearance = new AppearanceConsumer(this);
  // the water heater's switch: Off asks first, and the asked-for state is held until Home Assistant agrees
  private readonly asker = new DeviceAsker(this, () => this.storeController.store.t, 'water-heater-switch');
  // after the store controller: it reads the store the controller resolved
  private readonly range = new SharedRange(this, () => this.storeController.store);
  private cache: StatisticsCache | undefined;
  private readonly history: EnergyHistory;
  private view: EnergyViewModel | undefined;
  private loadSheet: ReturnType<typeof loadView> | undefined;

  constructor() {
    super();
    this.detailOpen = false;
    this.detail = undefined;
    this.waterOpen = false;
    this.hiloOpen = false;
    this.loadOpen = false;
    this.loadDetail = undefined;
    this.ringsOpen = false;
    // the panel's one cache is the shell's (ADR 0028): the page's chart card and the legacy history ask it, so each window is read once; the
    // consumer is made before the controller, so the cache is there when the controller's first update asks
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
    // The history is wanted while a sheet is on screen: the controller's host says `active` for that, and the rest is the pane's own.
    const shown = (): boolean => this.shown;
    const settled = (): Promise<boolean> => this.updateComplete;
    const host: EnergyHistoryHost = {
      addController: controller => this.addController(controller),
      removeController: controller => this.removeController(controller),
      requestUpdate: () => this.requestUpdate(),
      get updateComplete() {
        return settled();
      },
      get active() {
        return shown();
      },
    };
    this.history = new EnergyHistory(host, () => {
      const {store} = this.storeController;
      if (!this.cache) throw new Error('EnergyPane: the cache arrives when the pane connects.');
      return {cache: this.cache, store, fmt: store.fmt};
    });
  }

  /** One of the pane's sheets is on screen. */
  private get shown(): boolean {
    return this.detailOpen || this.waterOpen || this.hiloOpen || this.loadOpen || this.ringsOpen;
  }

  /** The load the open load sheet was asked for. */
  private get load(): LoadId | undefined {
    const sel = selectionOf(this.loadDetail);
    return sel === undefined ? undefined : loadOf(`energy:load:${sel}`);
  }

  // The pause and the resume sit in willUpdate: a resume asks for an update, and one asked for here is this one.
  protected override willUpdate(changed: PropertyValues<this>): void {
    if (
      changed.has('detailOpen') ||
      changed.has('waterOpen') ||
      changed.has('hiloOpen') ||
      changed.has('loadOpen') ||
      changed.has('ringsOpen')
    ) {
      if (this.shown) this.storeController.resume();
      else this.storeController.pause();
    }
    // a tile asked for the history: it opens on a range that draws a chart (Now is the live flow alone), the tabs say the rest; Home's tile opens on the range the page holds
    if (
      changed.has('detailOpen') &&
      this.detailOpen &&
      selectionOf(this.detail) !== undefined &&
      this.range.value === 'now'
    )
      this.range.set('today');
    if (!this.shown) return;
    const {store} = this.storeController;
    const {hass} = store;
    if (!hass) return;
    const inputs = this.held(readEnergy(hass.states, store.config, store.names, registriesOf(hass)));
    this.asker.check(() => inputs.water.switch?.available === true);
    const deps = {now: Date.now(), t: store.t, fmt: store.fmt, names: store.names, language: store.language};
    this.view = energyModel(inputs, this.history.data, {...deps, error: this.history.error, range: this.range.value});
    const load = this.load;
    this.loadSheet =
      this.loadOpen && load ? loadView(inputs, this.history.data, load, this.range.value, deps) : undefined;
  }

  protected override render() {
    const view = this.view;
    if (!view || !this.shown) return nothing;
    return html`${this.renderDetailSheet(view)}${this.renderSheets(view)}${this.renderLoadSheet()}${this.asker.render()}`;
  }

  // the water heater's switch as the person last asked for it, while Home Assistant has not reported it yet
  private held(inputs: EnergyInputs): EnergyInputs {
    const sw = inputs.water.switch;
    if (!sw) return inputs;
    const on = this.asker.overlay(deviceKeys.state(sw.id), sw.on ? 'on' : 'off') === 'on';
    return on === sw.on ? inputs : {...inputs, water: {...inputs.water, switch: {...sw, on}}};
  }

  // the switch's row at the head of the water heater's sheet: On runs at once, Off asks first
  private renderWaterSwitch(view: EnergyViewModel) {
    const sw = view.water.switch;
    if (!sw) return nothing;
    return html`<hp-switch-row
      class="wswitch"
      data-control="water-switch"
      .heading=${sw.heading}
      .line=${sw.line}
      .checked=${sw.on}
      .disabled=${!sw.enabled}
      .label=${sw.label}
      @change=${this.onWaterSwitch}
    ></hp-switch-row>`;
  }

  // The history's detail in a sheet: it exists only while open, so a closed sheet holds no chart. The tabs are in the sheet's header, and the chart is its first block.
  private renderDetailSheet(view: EnergyViewModel) {
    const {t} = this.storeController.store;
    const {detail} = view;
    return html`<hp-sheet
      .open=${this.detailOpen}
      .icon=${'bolt'}
      .color=${'var(--c-grid)'}
      .heading=${detail.title}
      .closeLabel=${t('energy.close')}
      @sheet-close=${this.dismissDetail}
    >
      ${
        this.detailOpen
          ? html`<span slot="icon" style="display:contents">${detailIcon}</span>
              <div slot="sub">${detail.sub}</div>
              <hp-range-tabs
                slot="tabs"
                .ranges=${detail.ranges}
                .value=${this.range.value}
                @range-change=${this.onRange}
              ></hp-range-tabs>
              ${
                // five tabs fill a phone's row at the largest text, so the button takes the next row there rather than cut a tab's word
                detail.ask
                  ? html`<hp-ask-about
                      slot="tabs"
                      .entity=${detail.ask.entity}
                      .name=${detail.title}
                      .kind=${'meter'}
                      .range=${detail.ask.range ?? null}
                    ></hp-ask-about>`
                  : nothing
              }
              <hp-energy-detail
                .inSheet=${true}
                .view=${detail}
                .history=${this.history.data}
                .range=${this.range.value}
              ></hp-energy-detail>`
          : nothing
      }
    </hp-sheet>`;
  }

  // The cards' sheets exist only for the sections the house has and hold their card only while open, so a closed sheet holds no chart.
  private renderSheets(view: EnergyViewModel) {
    const {water, hilo, rings} = view;
    const {t} = this.storeController.store;
    const sheet = (key: SectionKey, open: boolean, heading: string, card: TemplateResult) =>
      html`<hp-sheet
        data-key=${key}
        .open=${open}
        .icon=${SECTIONS[key].icon}
        .color=${SECTIONS[key].color}
        .heading=${heading}
        .closeLabel=${t('energy.close')}
        @sheet-close=${this.dismiss}
      >
        ${open ? card : nothing}
      </hp-sheet>`;
    return html`${
      water.present
        ? sheet(
            'water',
            this.waterOpen,
            water.title,
            html`${
                water.ask
                  ? html`<hp-ask-about
                      slot="actions"
                      .entity=${water.ask.entity}
                      .name=${water.title}
                      .kind=${water.ask.kind}
                    ></hp-ask-about>`
                  : nothing
              }${this.renderWaterSwitch(view)}<hp-water-card .view=${water} .framed=${true}></hp-water-card>`,
          )
        : nothing
    }${
      hilo.present
        ? sheet('hilo', this.hiloOpen, hilo.title, html`<hp-hilo-card .view=${hilo} .framed=${true}></hp-hilo-card>`)
        : nothing
    }${
      rings.present
        ? sheet(
            'rings',
            this.ringsOpen,
            rings.title,
            html`<hp-energy-rings .view=${rings} .framed=${true}></hp-energy-rings>`,
          )
        : nothing
    }`;
  }

  // a load's own history: the name and what it draws now in the header, the tabs of the history's ranges, and the chart of that one use
  private renderLoadSheet() {
    const load = this.load;
    const view = this.loadSheet;
    if (!this.loadOpen || !load || !view) return nothing;
    const {t} = this.storeController.store;
    return html`<hp-sheet
      .open=${true}
      .icon=${loadIcon(load)}
      .color=${'var(--c-grid)'}
      .heading=${view.name}
      .closeLabel=${t('energy.close')}
      @sheet-close=${this.dismissLoad}
    >
      <div slot="sub">${view.sub}</div>
      <hp-range-tabs
        slot="tabs"
        .ranges=${view.ranges}
        .value=${view.range}
        @range-change=${this.onRange}
      ></hp-range-tabs>
      <hp-energy-load .load=${load} .view=${view} .history=${this.history.data}></hp-energy-load>
    </hp-sheet>`;
  }

  // a sheet asked for a section this house does not have (a stale tile of Home) has nothing to show: the host is asked to close it
  protected override updated(): void {
    const view = this.view;
    if (!view || !this.storeController.store.hass) return;
    if (this.waterOpen && !view.water.present) this.dispatchEvent(new SheetDismissEvent(WATER_SHEET));
    if (this.hiloOpen && !view.hilo.present) this.dispatchEvent(new SheetDismissEvent(HILO_SHEET));
    if (this.ringsOpen && !view.rings.present) this.dispatchEvent(new SheetDismissEvent(RINGS_SHEET));
  }

  // arrow fields, so the template hands the same functions at every render

  // the water heater's switch: On at once; Off after the dialog, since the water cools until it is back on
  private readonly onWaterSwitch = (e: CustomEvent<SwitchChangeDetail>): void => {
    e.stopPropagation();
    const sw = this.view?.water.switch;
    if (!sw) return;
    const {t} = this.storeController.store;
    if (e.detail.checked) {
      this.asker.send(switchCommands.turn(sw.id, true));
      return;
    }
    this.asker.ask(
      sw.id,
      {
        heading: t('energy.water.offAsk'),
        line: t('energy.water.offAskLine'),
        confirm: t('energy.water.offConfirm'),
        cancel: t('energy.water.offCancel'),
      },
      () => switchCommands.turn(sw.id, false),
    );
  };

  // the detail sheet's Close button, its backdrop and its swipe: the host closes it, the pane only says so
  private readonly dismissDetail = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(DETAIL_SHEET));
  };

  // the load sheet's Close button, its backdrop and its swipe
  private readonly dismissLoad = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(LOAD_SHEET));
  };

  // the sheets' tabs: the page's one range, which the chart card's chips follow; the choice goes to the shared range
  private readonly onRange = (e: CustomEvent<RangeChangeDetail<string>>): void => {
    e.stopPropagation();
    if (isEnergyRange(e.detail.range)) this.range.set(e.detail.range);
  };

  // a section sheet's Close button, its backdrop and its swipe: the host closes it, the pane only says so; the sheet's `data-key` names its section
  private readonly dismiss = (e: Event): void => {
    e.stopPropagation();
    const key = (e.currentTarget as HTMLElement).dataset.key;
    if (isSection(key)) this.dispatchEvent(new SheetDismissEvent(SECTIONS[key].sheet));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-energy-pane': EnergyPane;
  }
}

if (!customElements.get('hp-energy-pane')) customElements.define('hp-energy-pane', EnergyPane);
