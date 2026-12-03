// <hp-lights-pane>: the sheets of the Lights dashboard (spec 44), the only thing of the old pane that stays: a room's sheet (power and Done, the two pills, the colour row, the Adaptive Lighting rows, the bulbs, Linked with), which under
// Liquid Glass fills the screen with the room's history below its controls, and the history sheet of a lamp or of Adaptive Lighting's day (the chart first, then the lamp's power and level, or the strip). The page itself is the shell's: a header
// bar over the page grid of `<hp-light-item>`s and `<hp-al-card>`; a tile or a card asks for a sheet and this element, which the descriptor's `dashboard.sheets` draws after the grid, answers (ADR 0021).
// Pattern: humble object (Meszaros, xUnit Test Patterns) over view models: `sheetModel` and `historyView` run in `willUpdate`; a store controller on `lightIds` paused while no sheet is open (ADR 0012) and held under a slider's finger; the on-time loaded
// through the panel's cache (`LightsHistory`, ADR 0028) over the range the page chose (`dashboardRangeContext`); the commands run by the kit's `CommandRunner` (ADR 0023). The links are the system data's `light_links` and the types of the lights (an admin's gear in the sheet) its `light_types`, saved here through `SystemDataController`.
// Must not: draw the page or a tile (the shell and `<hp-light-item>` do), call the API but through its controllers, read an entity itself (`readLights` does), import the shell, hold a string the household reads, open a sheet (a tile asks), or hold the range (the dashboard pane does).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues, type TemplateResult} from 'lit';
import {
  isAdapting,
  isNight,
  link,
  pairOf,
  setAdapt,
  setBrightness,
  setColorTemp,
  setColour,
  setNight,
  toggleOne,
  type LightServices,
} from './commands.ts';
import {alChartOptions, litChartOptions, type LightsTokens} from './history.ts';
import {historyView, type HistorySheetView} from './history-view.ts';
import {lightIds} from './ids.ts';
import {readLights, type LightsInputs, type LightTile as Room} from './inputs.ts';
import {LightsHistory} from './loader.ts';
import {LightsCommands, lightServices} from './lights-commands.ts';
import {sheetModel, type SheetView} from './model.ts';
import type {ColourPickEvent, ColourStopEvent} from './colour-row.ts';
import type {SheetIntentEvent, SliderWords} from './light-sheet.ts';
import type {SliderChangeEvent} from './light-slider.ts';
import type {LinkPickEvent} from './link-picker.ts';
import {HISTORY_SHEET, ROOM_SHEET, type HistorySubject} from './sheets.ts';
import './light-sheet.ts'; // defines <hp-light-sheet>
import './al-strip.ts'; // defines <hp-al-strip>
import paneOwn from './lights-pane.element.css?inline';
import {rejectionReason, type PanelApi} from '../../core/api.ts';
import type {MessageKey} from '../../core/i18n/en.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {layoutClass} from '../../core/layout.ts';
import {registriesOf} from '../../core/registry.ts';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import {SYSTEM_DATA_KEY, isLightType, withLightType} from '../../core/system-data.ts';
import type {GearPick} from '../../ui/gear-menu.ts';
import {sunToday} from '../../providers/sun.ts';
import '../../ui/chart.ts'; // defines <hp-chart>
import {apiContext, dashboardRangeContext, statisticsCacheContext} from '../../ui/contexts.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SystemDataController} from '../../ui/controllers/system-data.ts';
import {SystemDataEvent} from '../../ui/edit-events.ts';
import {SheetDismissEvent, ToastEvent} from '../../ui/events.ts';
import {ico} from '../../ui/icons.ts';
import '../../ui/range-tabs.ts'; // defines <hp-range-tabs>
import type {RangeChangeDetail, RangeTab} from '../../ui/range-tabs.ts';
import {RANGES, type Range} from '../../ui/ranges.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import '../../ui/slider.ts'; // defines <hp-slider>
import type {SliderDetail} from '../../ui/slider.ts';
import '../../ui/switch-row.ts'; // defines <hp-switch-row>
import {chart, common, inner} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import type {ChartOptions} from '../../ui/chart-options.ts';

/** After a slider's release the pills settle this long before the house's state draws them again, as the legacy sheet let them. */
const SETTLE_MS = 60;
/** The range a sheet shows when its page has no range choice to give it. */
const DEFAULT_RANGE: Range = 'day';
/** The sheets' range tabs, worded by `t`. */
const rangeTabs = (t: Translate): RangeTab[] =>
  (Object.keys(RANGES) as Range[]).map(range => ({range, label: t(RANGES[range].tabKey)}));

/** A chart's options as last built, with what they were built from: the same objects are handed to `<hp-chart>` until one of them changes. */
interface Built {
  from: unknown;
  key: string;
  options: ChartOptions;
}

export class LightsPane extends LitElement {
  static override properties = {
    roomKey: {},
    history: {attribute: false},
    leaving: {state: true},
  };
  /** The room whose sheet is open, bound by the descriptor from the sheet host's detail; undefined while none is. */
  declare roomKey: string | undefined;
  /** What the open history sheet was asked to show (a lamp, or Adaptive Lighting's day), bound by the descriptor; undefined while none is open. */
  declare history: HistorySubject | undefined;

  // The element's own rules, its `:host` and what only its tree has, are in lights-pane.element.css.
  static override styles = [common, inner, chart, unsafeCSS(forShadow(paneOwn))];

  // held while a finger is on a slider: a change of the house then waits for the release, so the pill stays under the finger
  private readonly storeController = new StoreController(this, {
    ids: store => lightIds(store),
    held: () => this.sliding,
  });
  private readonly appearance = new AppearanceConsumer(this);
  // the optimistic values and the runner, which the tiles share (ADR 0039)
  private readonly commands = new LightsCommands(this, () => this.storeController.store.t);
  // the dashboard's range: the page's tabs choose it, and so do the sheets' own
  private readonly rangeContext = new ContextConsumer(this, {context: dashboardRangeContext, subscribe: true});
  private cache: StatisticsCache | undefined;
  private api: PanelApi | undefined;
  // the api arrives with the connection; the system data is read once the pane has both
  private readonly apiConsumer = new ContextConsumer(this, {
    context: apiContext,
    subscribe: false,
    callback: api => {
      this.api = api;
    },
  });
  private readonly systemData = new SystemDataController(
    this,
    () => (this.api ? {api: this.api, store: this.storeController.store} : null),
    SYSTEM_DATA_KEY,
  );
  private readonly onTime: LightsHistory;
  private inputs: LightsInputs | undefined;
  private sheet: SheetView | null = null;
  /** The room's sheet that has closed and is still going back into its tile: drawn, `leaving`, until it says `sheet-left`. */
  private leavingSheet: SheetView | null = null;
  private subject: HistorySheetView | null = null;
  private built: {room?: Built; lamp?: Built; al?: Built} = {};
  /** A finger is on a slider of the sheet, or it was released less than `SETTLE_MS` ago. */
  private sliding = false;
  private settle: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    super();
    this.roomKey = undefined;
    this.history = undefined;
    // the panel's one cache is the shell's (ADR 0028); the consumer is made before the controller, so the cache is there when the controller's first update asks
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
    this.onTime = new LightsHistory(this, () =>
      this.shown && this.litIds.length
        ? {cache: this.cache, store: this.storeController.store, range: this.range, ids: this.litIds}
        : null,
    );
  }

  /** The sheet open reads the pictures and the house: the element is not a pane, so it is shown whenever a sheet is (what the system data's host asks). */
  get active(): boolean {
    return this.shown;
  }

  /** A sheet of the element is on screen. */
  private get shown(): boolean {
    return !!this.roomKey || !!this.history;
  }

  /** The range the page chose, a day when it has no choice. */
  private get range(): Range {
    return this.rangeContext.value?.value ?? DEFAULT_RANGE;
  }

  /** The lights whose on-time the open sheet charts: the room's, or the lamp's. */
  private get litIds(): readonly string[] {
    if (this.subject?.kind === 'lamp') return this.subject.ids;
    return this.inputs?.tiles.find(tile => tile.key === this.roomKey)?.ids ?? [];
  }

  /**
   * "Link with": the pairs are saved for every screen and said once Home Assistant accepts them, and a new partner's lights are set at
   * once, as the legacy panel did, whether or not the save is accepted.
   */
  private link(key: string, partnerKey: string): void {
    const rooms = this.read()?.tiles ?? [];
    const tile = rooms.find(room => room.key === key);
    const change = tile && link(tile, partnerKey, rooms);
    if (!change) return;
    // the save goes out first and the copy right after it, without waiting for the answer, as the legacy panel sent them
    void this.save({light_links: change.pairs}, change.toast, 'lights.linkNotSaved');
    void this.commands.runAll(change.commands);
  }

  // The pause and the resume sit in willUpdate: a resume asks for an update, and one asked for here is this one.
  protected override willUpdate(changed: PropertyValues<this>): void {
    // the pane listens while a sheet of its own is open (a room view's tile or the dashboard's asks for it, ADR 0039): the sheet's sliders and switches read the house as it changes
    if (changed.has('roomKey') || changed.has('history')) {
      if (this.shown) this.storeController.resume();
      else this.storeController.pause();
    }
    // a sheet closed under the finger (Escape, the scrim, a room gone) says no `drag-end`: the hold ends with it
    if (changed.has('roomKey') && !this.roomKey && this.sliding) {
      clearTimeout(this.settle);
      this.sliding = false;
      this.storeController.release();
    }
    // the sheet that closes stays drawn while it leaves (its element says when it has); one that opens takes its place
    if (changed.has('roomKey') && !this.roomKey && this.sheet) {
      this.leavingSheet = this.sheet;
      this.sheet = null;
    }
    // the history sheet is drawn only while it is asked for (the sheet's own leave has run before it says it closed)
    if (!this.history) this.subject = null;
    if (!this.shown && !this.leavingSheet) return;
    const inputs = this.read();
    if (!inputs) return;
    const {store} = this.storeController;
    this.inputs = inputs;
    this.sheet = this.roomKey ? sheetModel(this.roomKey, inputs, {t: store.t, isAdmin: store.isAdmin}) : null;
    if (this.sheet) this.leavingSheet = null;
    this.subject = this.history ? this.readSubject(inputs, this.history) : null;
  }

  // the lamp's or the day's sheet, for the house as it is now; null when the house no longer has it
  private readSubject(inputs: LightsInputs, subject: HistorySubject): HistorySheetView | null {
    const {store} = this.storeController;
    const {hass, fmt} = store;
    if (!hass) return null;
    const now = Date.now();
    // the one pair every tab says; a noon is only drawn between a rise and a set, so a house with neither has none to give
    const today = sunToday(hass.states, store.config, {
      latitude: hass.config.latitude,
      longitude: hass.config.longitude,
      day: fmt.isoDay(now),
    });
    const sun = {rise: today.rise, set: today.set, noon: today.noon ?? now};
    return historyView(subject, inputs, hass.states, {
      t: store.t,
      fmt,
      now,
      sun,
      compact: this.appearance.value?.compact === true,
      isAdmin: store.isAdmin,
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.settle);
    this.sliding = false;
  }

  // a room Home Assistant no longer lists, or a lamp it no longer has, has no sheet to show: the host is asked to close it
  protected override updated(): void {
    if (this.roomKey && this.inputs && !this.sheet) this.dispatchEvent(new SheetDismissEvent(ROOM_SHEET));
    if (this.history && this.inputs && !this.subject) this.dispatchEvent(new SheetDismissEvent(HISTORY_SHEET));
  }

  private read(): LightsInputs | undefined {
    const {store} = this.storeController;
    const {hass} = store;
    if (!hass) return undefined;
    return readLights(
      hass.states,
      registriesOf(hass),
      store.names,
      store.config,
      this.systemData.value,
      layoutClass({compact: this.appearance.value?.compact === true, wide: this.appearance.value?.wide === true}),
    );
  }

  protected override render() {
    if (this.subject) return this.renderHistory(this.subject);
    return this.renderSheet();
  }

  // ---- the room's sheet ----

  // the room's sheet, over the page while it is open and while it leaves; what it asks comes back here
  private renderSheet() {
    const view = this.sheet ?? this.leavingSheet;
    if (!view) return nothing;
    const {t} = this.storeController.store;
    const words: SliderWords = {
      br: v => (v ? t('lights.percent', {n: String(v)}) : t('lights.off')),
      ct: k => t('lights.kelvin', {k: String(k)}),
    };
    return html`<hp-light-sheet
      .view=${view}
      .leaving=${!this.sheet}
      @sheet-left=${this.onSheetLeft}
      .words=${words}
      .doneLabel=${t('lights.done')}
      .gearLabel=${t('settings.title')}
      @gear-pick=${this.onType}
      @area-toggle=${this.onToggle}
      @slider-change=${this.onSlider}
      @sheet-intent=${this.onIntent}
      @colour-pick=${this.onColour}
      @colour-stop=${this.onColourStop}
      @link-pick=${this.onLinkPick}
      @drag-start=${this.onSlideStart}
      @drag-end=${this.onSlideEnd}
      >${this.sheet ? this.renderRoomHistory() : nothing}</hp-light-sheet
    >`;
  }

  // under the room's controls, its history: how much of the range its lights were on
  private renderRoomHistory(): TemplateResult | typeof nothing {
    const tile = this.inputs?.tiles.find(room => room.key === this.roomKey);
    if (!tile) return nothing;
    const {t} = this.storeController.store;
    return html`<div slot="history" class="inner hist" aria-live="polite">
      <h3>${t('lights.history.title')}</h3>
      ${this.renderTabs(t)}${this.chartPlace(
        'room',
        tile.ids,
        `${tile.name || t('lights.otherLights')}. ${t('lights.history.title')}`,
      )}
    </div>`;
  }

  // ---- the history sheet ----

  private renderHistory(view: HistorySheetView) {
    const {t} = this.storeController.store;
    return html`<hp-sheet
      .open=${true}
      .icon=${'bulb'}
      .color=${'var(--warn)'}
      .heading=${view.title}
      .closeLabel=${t('lights.done')}
      @sheet-close=${this.dismissHistory}
    >
      <span slot="icon" style="display:contents">${ico('bulb', 22)}</span>
      <div slot="sub">${view.sub}</div>
      ${view.kind === 'lamp' ? this.renderTabs(t, 'tabs') : nothing}
      ${view.kind === 'lamp' ? this.renderLamp(view) : this.renderAl(view)}
    </hp-sheet>`;
  }

  // a lamp: the chart of its on-time first, then its power and its level
  private renderLamp(view: Extract<HistorySheetView, {kind: 'lamp'}>) {
    const {t} = this.storeController.store;
    const {power, brightness} = view;
    return html`<div class="inner hist" aria-live="polite">
        <h3>${t('lights.history.title')}</h3>
        ${this.chartPlace('lamp', view.ids, `${view.title}. ${t('lights.history.title')}`)}
      </div>
      <div class="inner lamp">
        <hp-switch-row
          data-l="lamp-power"
          .heading=${power.label}
          .line=${power.line}
          .checked=${power.on}
          .disabled=${!power.available}
          .label=${power.label}
          @change=${(e: Event) => this.onLampPower(e, power.id)}
        ></hp-switch-row>
        <div class="lamp-level">
          <span class="lamp-name">${brightness.label}</span>
          <hp-slider
            data-l="lamp-level"
            .value=${brightness.value}
            .min=${0}
            .max=${100}
            .step=${1}
            .tone=${'var(--warn)'}
            .label=${brightness.label}
            .valueText=${brightness.text}
            ?disabled=${brightness.disabled}
            @slider-change=${(e: CustomEvent<SliderDetail>) => this.onLampLevel(e, view)}
          ></hp-slider>
        </div>
      </div>`;
  }

  // Adaptive Lighting's day: the curve first, then the strip with the sun's marks and the hours
  private renderAl(view: Extract<HistorySheetView, {kind: 'al'}>) {
    const {t} = this.storeController.store;
    return html`<div class="inner hist">
        <h3>${t('lights.colourTemperature')}</h3>
        ${this.alChart(view)}
      </div>
      ${view.strip ? html`<div class="inner"><hp-al-strip .strip=${view.strip}></hp-al-strip></div>` : nothing}`;
  }

  /** The range tabs, for a sheet's header or its history block: the page's range, which a tap here chooses for the page. */
  private renderTabs(t: Translate, slot?: string) {
    return html`<hp-range-tabs
      slot=${slot ?? nothing}
      .ranges=${rangeTabs(t)}
      .value=${this.range}
      @range-change=${this.onRange}
    ></hp-range-tabs>`;
  }

  // ---- the charts ----

  private tokens(): LightsTokens {
    const style = getComputedStyle(this);
    return {light: style.getPropertyValue('--warn').trim(), now: style.getPropertyValue('--fg2').trim()};
  }

  /** The chart of what the lights were doing over the range, or the word that stands in its place while it loads, when it failed or when nothing was recorded. */
  private chartPlace(slot: 'room' | 'lamp', ids: readonly string[], label: string) {
    const {store} = this.storeController;
    const {t} = store;
    const {range} = this;
    const points = this.onTime.data(range, ids, store.generation);
    if (!points) {
      return this.onTime.failed(range, ids, store.generation)
        ? html`<p>${t('lights.history.failed')}</p>`
        : html`<p class="loading">${t('weather.history.loading')}</p>`;
    }
    if (!points.length) return html`<p class="loading">${t('chart.empty')}</p>`;
    const dark = this.appearance.value?.theme === 'dark';
    const key = `${range}/${dark}/${store.language}`;
    const previous = this.built[slot];
    const built =
      previous?.from === points && previous.key === key
        ? previous
        : {
            from: points,
            key,
            options: litChartOptions(t('lights.history.series'), points, range, {
              fmt: store.fmt,
              tokens: this.tokens(),
              now: Date.now(),
            }),
          };
    this.built[slot] = built;
    return html`<hp-chart .height=${230} .label=${label} .options=${built.options}></hp-chart>`;
  }

  private alChart(view: Extract<HistorySheetView, {kind: 'al'}>) {
    const {store} = this.storeController;
    const dark = this.appearance.value?.theme === 'dark';
    const key = `${dark}/${store.language}/${view.card.nowK}`;
    const previous = this.built.al;
    const built =
      previous?.from === view.card.adaptive.configurations && previous.key === key
        ? previous
        : {
            from: view.card.adaptive.configurations,
            key,
            options: alChartOptions(view.card.points, view.card.curve, {
              fmt: store.fmt,
              t: store.t,
              tokens: this.tokens(),
              now: Date.now(),
            }),
          };
    this.built.al = built;
    return html`<hp-chart
      .height=${230}
      .label=${`${view.title}. ${store.t('lights.colourTemperature')}`}
      .options=${built.options}
    ></hp-chart>`;
  }

  // ---- what a tap asks ----

  // the sheet's own tabs choose the page's range: the bar and the items follow, and the history is loaded for it
  private readonly onRange = (e: CustomEvent<RangeChangeDetail>): void => {
    e.stopPropagation();
    this.rangeContext.value?.set(e.detail.range);
    this.requestUpdate();
  };

  private readonly dismissHistory = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(HISTORY_SHEET));
  };

  private readonly onToggle = (e: Event): void => {
    e.stopPropagation();
    const key = (e as CustomEvent<{key: string}>).detail.key;
    void this.commands.toggleArea(this.read()?.tiles ?? [], key);
  };

  /** The sheet's room and its partner, which act as one room; empty when the room is gone. */
  private sheetPair(): Room[] {
    // the house as it is now, not as the last draw read it: a release follows a hold that drew nothing
    const rooms = this.read()?.tiles ?? [];
    const room = rooms.find(r => r.key === this.roomKey);
    return room ? pairOf(room, rooms) : [];
  }

  private services(): LightServices {
    return lightServices(this.storeController.store.hass?.services);
  }

  // a release or an arrow key: the level by hand, which takes the room off Auto
  private readonly onSlider = (e: SliderChangeEvent): void => {
    e.stopPropagation();
    const pair = this.sheetPair();
    if (!pair.length) return;
    const {kind, value} = e.detail;
    const set = kind === 'br' ? setBrightness : setColorTemp;
    void this.commands.runAll(set(pair, value, this.services()));
  };

  // Auto brightness, Auto colour or Night the other way from what the pair is in, or one bulb switched
  private readonly onIntent = (e: SheetIntentEvent): void => {
    e.stopPropagation();
    const intent = e.detail;
    if (intent.kind === 'bulb') {
      void this.commands.runAll(toggleOne(intent.id));
      return;
    }
    const pair = this.sheetPair();
    if (!pair.length) return;
    const commands =
      intent.kind === 'night'
        ? setNight(pair, !isNight(pair[0]), this.services())
        : setAdapt(pair, intent.kind, !isAdapting(pair, intent.kind), this.services());
    void this.commands.runAll(commands);
  };

  // a swatch, the wheel or one of its sliders: the colour by hand, which takes the room off Auto
  private readonly onColour = (e: ColourPickEvent): void => {
    e.stopPropagation();
    const pair = this.sheetPair();
    if (pair.length) void this.commands.runAll(setColour(pair, e.detail.hs, this.services(), e.detail.kelvin));
  };

  // the switch of the line that says Adaptive Lighting sets the colour: it stops adapting the colour, which brings the swatches
  private readonly onColourStop = (e: ColourStopEvent): void => {
    e.stopPropagation();
    const pair = this.sheetPair();
    if (pair.length) void this.commands.runAll(setAdapt(pair, 'colour', false, this.services()));
  };

  private readonly onLinkPick = (e: LinkPickEvent): void => {
    e.stopPropagation();
    if (this.roomKey) this.link(this.roomKey, e.detail.key);
  };

  // the lamp's power switch: the button is toggled on its own
  private onLampPower(e: Event, id: string): void {
    e.stopPropagation();
    void this.commands.toggleLamp(id);
  }

  // the lamp's level slider, once released: its lights are set by hand
  private onLampLevel(e: CustomEvent<SliderDetail>, view: Extract<HistorySheetView, {kind: 'lamp'}>): void {
    e.stopPropagation();
    const value = e.detail.value;
    if (typeof value === 'number') void this.commands.dimLamp(view.tile, Math.round(value), this.services());
  }

  // the closed sheet has gone back into its tile: it is taken away (unless it was opened again meanwhile, when it is the open one)
  private readonly onSheetLeft = (): void => {
    this.leavingSheet = null;
    this.requestUpdate();
  };

  private readonly onSlideStart = (): void => {
    clearTimeout(this.settle);
    this.sliding = true;
  };

  // the pills settle a moment, then the sheet is drawn again from the house, in one update, as the legacy sheet's tick drew it: what
  // came meanwhile, or the state as it was when the call was refused or changed nothing
  private readonly onSlideEnd = (): void => {
    clearTimeout(this.settle);
    this.settle = setTimeout(() => {
      this.sliding = false;
      this.storeController.release();
      this.requestUpdate();
    }, SETTLE_MS);
  };

  // an admin's choice in the gear's menu: shown here at once, then merged into what the house has now (a choice another screen made meanwhile stays) and saved for every screen
  private readonly onType = (e: CustomEvent<GearPick>): void => {
    e.stopPropagation();
    const {key, value} = e.detail;
    if (!isLightType(value) || !this.storeController.store.isAdmin) return;
    const {t} = this.storeController.store;
    const saving = this.systemData.set(fresh => withLightType(fresh, key, value));
    // the page's tiles draw the type from their own read of the house's data: tell them what this one holds, now and once it is saved or put back
    this.tellData();
    saving.then(
      () => {
        this.tellData();
        this.dispatchEvent(new ToastEvent(t('lights.typeSaved')));
      },
      (error: unknown) => {
        this.tellData();
        this.dispatchEvent(new ToastEvent(t('lights.typeNotSaved', {reason: rejectionReason(error)}), true));
      },
    );
  };

  /** Writes the system data, then says `done`; a refusal puts the old value back and says why, until dismissed. Never rejects. */
  private save(patch: {light_links: string[][]}, done: MessageKey, failed: MessageKey): Promise<void> {
    const {t} = this.storeController.store;
    const saving = this.systemData.set(patch);
    // the page's tiles read the links from their own read of the house's data: tell them what this one holds, now and once it is saved or put back
    this.tellData();
    return saving.then(
      () => {
        this.tellData();
        this.dispatchEvent(new ToastEvent(t(done)));
      },
      (e: unknown) => {
        this.tellData();
        this.dispatchEvent(new ToastEvent(t(failed, {reason: rejectionReason(e)}), true));
      },
    );
  }

  // what this pane holds of the house's system data, for the page it is a sheet of and for the shell
  private tellData(): void {
    this.dispatchEvent(new SystemDataEvent(this.systemData.value));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-lights-pane': LightsPane;
  }
}

if (!customElements.get('hp-lights-pane')) customElements.define('hp-lights-pane', LightsPane);
