// <hp-media-pane>: the sheets of the Media dashboard (spec 44), the only thing of the old pane that stays: the sheet a speaker's or the television's tile or card opens, which leads with when it played (or was on) over the range its tabs
// chose and then holds its controls, the speaker's pod or the television's box. The page itself is the shell's: a header bar and the page grid of `<hp-media-item>`s; an item asks for its sheet (`CONTROLS_SHEET`) and this element, which the
// descriptor's `dashboard.sheets` draws after the grid, answers (ADR 0021). It stays in the page behind a room view's tile too, as the sheet's one owner (`overSheets`).
// Pattern: humble object (Meszaros, xUnit Test Patterns) over a view model: `mediaModel` runs in `willUpdate` with the panel's held values, `activityOf` and `activityOptions` (history.ts) make what the chart draws from the states `MediaHistory`
// loaded through the panel's cache (ADR 0028); a store controller on `mediaIds` (ADR 0012), paused while no sheet is open, and an optimistic controller (ADR 0023) so a tap in the box or the pod draws the sheet again at once.
// The range is the dashboard's (`dashboardRangeContext`), which the sheet's own tabs choose, a day when the page has none. Day, Week and Month: a year of states is not a chart of when the music played.
// Must not: draw the page or a tile (the shell and `<hp-media-item>` do), call the API but through its controllers, read an entity itself (`mediaOf` does), hold a string the household reads, send a command (the box and the pod do), or open a sheet.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import '../../ui/chart.ts'; // defines <hp-chart>
import type {ChartOptions} from '../../ui/chart-options.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {dashboardRangeContext, statisticsCacheContext} from '../../ui/contexts.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import {lens} from '../../ui/lens.ts';
import type {Overlay} from '../../ui/overlay-store.ts';
import '../../ui/range-tabs.ts'; // defines <hp-range-tabs>
import type {RangeChangeDetail, RangeTab} from '../../ui/range-tabs.ts';
import {RANGES, type Range} from '../../ui/ranges.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {chart, common, inner} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {ACTIVITY_RANGES, activityOf, activityOptions, speakerActive, tvActive, type Activity} from './history.ts';
import {mediaIds} from './ids.ts';
import {mediaOf} from './inputs.ts';
import {MediaHistory, type MediaHistoryData} from './loader.ts';
import paneOwn from './media-pane.element.css?inline';
import {mediaModel, type MediaTileView, type MediaViewModel} from './model.ts';
import {CONTROLS_SHEET} from './sheets.ts';
import './speaker-pod.ts'; // defines <hp-speaker-pod>
import './tv-box.ts'; // defines <hp-tv-box>

/** The range a sheet shows when its page has no range choice to give it. */
const DEFAULT_RANGE: Range = 'day';

/** What the chart was last made for: the states it was derived from, by identity, and the rest as text. */
interface Drawn {
  data: MediaHistoryData;
  key: string;
  activity: Activity;
  options: ChartOptions;
}

export class MediaPane extends LitElement {
  static override properties = {
    controlsKey: {},
    localRange: {state: true},
  };
  /** Bound by the registry's template to the tile whose sheet the host has open (`tv`, or a speaker's id), or undefined. */
  declare controlsKey: string | undefined;
  /** The range the sheet's tabs chose when no page provides one (a room view's tile opens the sheet over a room). */
  declare private localRange: Range;

  // The element's own rules, its `:host` and the sheet's body, are in media-pane.element.css.
  static override styles = [common, inner, chart, unsafeCSS(forShadow(paneOwn))];

  private cache: StatisticsCache | undefined;
  private readonly storeController = new StoreController(this, {ids: store => mediaIds(store)});
  private readonly appearance = new AppearanceConsumer(this);
  private readonly optimistic = new OptimisticController(this);
  private readonly overlay: Overlay = (key, current) => this.optimistic.read(key, current);
  // the dashboard's range: the sheet's tabs choose it for the page
  private readonly rangeContext = new ContextConsumer(this, {context: dashboardRangeContext, subscribe: true});
  private readonly history: MediaHistory;
  private view: MediaViewModel | undefined;
  private drawn: Drawn | undefined;

  constructor() {
    super();
    this.controlsKey = undefined;
    this.localRange = DEFAULT_RANGE;
    // the panel's one cache is the shell's (ADR 0028); the consumer is made before the controller, so the cache is there when the controller's first update asks
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
    this.history = new MediaHistory(this, () =>
      this.controlsKey
        ? {
            cache: this.cache,
            store: this.storeController.store,
            id: this.controlsKey === 'tv' ? this.tvId : this.controlsKey,
            range: this.range,
          }
        : null,
    );
  }

  /** The range the page chose, when it has the context; the sheet's own choice otherwise. A range the sheet does not offer (the page's year) is the day. */
  private get range(): Range {
    const chosen = this.rangeContext.value?.value ?? this.localRange;
    return ACTIVITY_RANGES.includes(chosen) ? chosen : DEFAULT_RANGE;
  }

  /** The television's entity id, which its tile is keyed `tv` by. */
  private get tvId(): string {
    return mediaOf(this.storeController.store)?.tv?.id ?? '';
  }

  // The pause and the resume sit in willUpdate: a resume asks for an update, and one asked for here is this one.
  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('controlsKey')) {
      if (this.controlsKey) this.storeController.resume();
      else this.storeController.pause();
    }
    if (!this.controlsKey) return;
    const {store} = this.storeController;
    const inputs = mediaOf(store);
    if (!inputs) return;
    this.view = mediaModel(inputs, {t: store.t, names: store.names, overlay: this.overlay});
  }

  // a player Home Assistant no longer lists has no controls to show: the host is asked to close the sheet
  protected override updated(): void {
    if (this.controlsKey && this.view && !this.view.tiles.some(tile => tile.key === this.controlsKey)) {
      this.dispatchEvent(new SheetDismissEvent(CONTROLS_SHEET));
    }
  }

  protected override render() {
    const view = this.view;
    if (!view) return nothing;
    const {t} = this.storeController.store;
    const tile: MediaTileView | undefined = this.controlsKey
      ? view.tiles.find(candidate => candidate.key === this.controlsKey)
      : undefined;
    // a sheet exists only while it is open, so a closed one holds no chart, no box and no pod
    return html`<hp-sheet
        .open=${tile !== undefined}
        .icon=${tile?.icon ?? 'tv'}
        .color=${'var(--c-home)'}
        .heading=${tile?.title ?? ''}
        .closeLabel=${t('media.close')}
        @sheet-close=${this.dismiss}
      >
        ${tile ? this.sheetBody(tile, view) : nothing} </hp-sheet
      >${lens}`;
  }

  /** The range tabs, for the sheet's header: Day, Week and Month, the page's range, which a tap here chooses for the page. */
  private tabs(): RangeTab[] {
    const {t} = this.storeController.store;
    return ACTIVITY_RANGES.map(range => ({range, label: t(RANGES[range].tabKey)}));
  }

  // what a sheet holds: the history first (when the player was active over the range), then the television's box or the speaker's pod
  private sheetBody(tile: MediaTileView, view: MediaViewModel) {
    const {t, fmt} = this.storeController.store;
    const {range} = this;
    const tv = tile.kind === 'tv';
    const speaker = view.speakers.find(candidate => candidate.id === tile.key);
    const chart = this.chartFor(tile, tv, range);
    const on = t(tv ? 'media.on' : 'media.state.playing');
    return html`<div slot="sub">${t(RANGES[range].labelKey)}</div>
      <hp-range-tabs slot="tabs" .ranges=${this.tabs()} .value=${range} @range-change=${this.onRange}></hp-range-tabs>
      <div class="inner hist" aria-live="polite">
        <h3>${tile.title}</h3>
        <div class="legend">
          <span><b style="background: var(--c-home)"></b>${on}</span>
          ${
            chart.activity && chart.activity.activeMs > 0
              ? html`<span class="muted"
                  >${t(tv ? 'media.history.onFor' : 'media.history.playedFor', {
                    duration: fmt.durationShort(chart.activity.activeMs),
                  })}</span
                >`
              : nothing
          }
        </div>
        ${chart.place}
      </div>
      <div class="inner controls">
        ${
          tv && view.tv
            ? html`<hp-tv-box .tv=${view.tv}></hp-tv-box>`
            : speaker
              ? html`<hp-speaker-pod .speaker=${speaker}></hp-speaker-pod>`
              : nothing
        }
      </div>`;
  }

  // the chart's place: the notice while the range loads or when it failed, else the chart of the states, its options made again only when the states, the range, the theme or the language changed
  private chartFor(tile: MediaTileView, tv: boolean, range: Range) {
    const {store} = this.storeController;
    const {t, fmt, generation} = store;
    const id = tv ? this.tvId : tile.key;
    const data = this.history.data(id, range, generation);
    if (!data) {
      return {
        activity: undefined,
        place: html`<p class="loading">
          ${t(this.history.failed(id, range, generation) ? 'media.history.failed' : 'media.history.loading')}
        </p>`,
      };
    }
    const dark = this.appearance.value?.theme === 'dark';
    const key = `${id}/${range}/${dark}/${store.language}`;
    if (this.drawn?.data !== data || this.drawn.key !== key) {
      const activity = activityOf(data.points, tv ? tvActive : speakerActive, data.start, data.at);
      const style = getComputedStyle(this);
      this.drawn = {
        data,
        key,
        activity,
        options: activityOptions(activity, range, {
          fmt,
          name: t(tv ? 'media.on' : 'media.state.playing'),
          off: t(tv ? 'media.off' : 'media.history.notPlaying'),
          color: style.getPropertyValue('--c-home').trim(),
          now: data.at,
        }),
      };
    }
    const {activity, options} = this.drawn;
    return {
      activity,
      place: html`<hp-chart
        .height=${200}
        .label=${`${tile.title}, ${t(RANGES[range].labelKey)}`}
        .options=${options}
      ></hp-chart>`,
    };
  }

  // arrow fields, so the template hands the same functions at every render

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the pane only says so
  private readonly dismiss = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(CONTROLS_SHEET));
  };

  // the sheet's own tabs choose the page's range: its items follow, and the history is loaded for it
  private readonly onRange = (e: CustomEvent<RangeChangeDetail>): void => {
    e.stopPropagation();
    this.localRange = e.detail.range;
    this.rangeContext.value?.set(e.detail.range);
    this.requestUpdate();
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-media-pane': MediaPane;
  }
}

if (!customElements.get('hp-media-pane')) customElements.define('hp-media-pane', MediaPane);
