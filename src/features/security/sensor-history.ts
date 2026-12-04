// <hp-sensor-history>: the history of one door, motion sensor, leak sensor, lock, garage door or alarm: the strip of its on-periods (open, motion, wet, unlocked, armed), the last events and four tiles, over Day and Week. It is a sheet of its own
// (a door's, a motion sensor's, a leak sensor's, and the Last motion card's), or, with `bare`, only those cards, slotted as the `history` of a lock's, a garage door's or an alarm's sheet, which lead with it and keep their controls under it.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the pure history.ts: `segments`, `stripBars`, `axisLabels`, `eventRows` and
// `statTiles` make what it places; the history comes through the pane's cache (read-through, spec 17). It exists only while its sheet is
// open: a reply on its way is dropped unless the sheet is still connected on the same subject and range. The pane says what the subject is (`subject`), which it found; the element reads nothing to find it.
// Must not: read an entity, call the API client but through the cache, mutate a cached reply, or open or close a sheet itself.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {StaleReply} from '../../core/api.ts';
import type {HistoryPoint} from '../../core/ha.ts';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import {
  axisLabels,
  eventRows,
  isOn,
  periodStats,
  segments,
  sheetTexts,
  statTiles,
  stripBars,
  type PeriodKind,
  type Segment,
  type SheetRange,
  type SheetTexts,
} from './history.ts';
import {HISTORY_SHEET} from './sheets.ts';
import sheetOwn from './sensor-history.element.css?inline';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import {figureCell} from '../../ui/figure-cell.ts';
import {type IconName} from '../../ui/icons.ts';
import {lens} from '../../ui/lens.ts';
import '../../ui/range-tabs.ts'; // defines <hp-range-tabs>
import type {RangeChangeDetail, RangeTab} from '../../ui/range-tabs.ts';
import {RANGES} from '../../ui/ranges.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import '../../ui/ask-about.ts'; // defines <hp-ask-about>
import {TABS_BESIDE_ASK} from '../../ui/ask-about-view.ts';
import {common, inner, tiles} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

/** What the history is of: the pane found it, so the element reads no entity. */
export interface PeriodSubject {
  id: string;
  kind: PeriodKind;
  name: string;
}

/** The colour a kind is drawn in, for the badge and the strip: a door open is amber, motion is the home colour, a leak is red, the rest of the security things are the subject's purple. */
const TONE: Record<PeriodKind, string> = {
  door: 'var(--t-warn)',
  motion: 'var(--t-home)',
  leak: 'var(--tile-glow-bad)',
  lock: 'var(--m-purple)',
  garage: 'var(--t-warn)',
  alarm: 'var(--m-purple)',
};

/** The kinds the Ask sheet's catalog holds, whose sheet offers Ask about (spec 36): a door and a motion sensor. */
const ASKABLE: ReadonlySet<PeriodKind> = new Set(['door', 'motion']);

/** The badge's icon for a kind. */
const ICON: Record<PeriodKind, IconName> = {
  door: 'door',
  motion: 'walk',
  leak: 'drop',
  lock: 'lock',
  garage: 'door',
  alarm: 'shield',
};

/** The config generation each cache last served, so the first request under a new one empties it. */
const generations = new WeakMap<StatisticsCache, number>();

/** What a request brought back, with what it was for. */
interface Loaded {
  range: SheetRange;
  points: readonly HistoryPoint[];
}

export class SensorHistory extends LitElement {
  static override properties = {
    subject: {attribute: false},
    cache: {attribute: false},
    range: {},
    bare: {type: Boolean},
  };
  /** What the history is of, which the pane found from the id the tap asked for; undefined while no history is asked for. */
  declare subject: PeriodSubject | undefined;
  /** The pane's history cache, whose replies are shared: nothing here changes one. */
  declare cache: StatisticsCache | undefined;
  /** The range chosen: the pane keeps the last choice for the panel's life and passes it in, as the legacy sheet kept its own; told by `range-chosen`. */
  declare range: SheetRange;
  /** Only the history's cards, with the range's tabs in the first of them: the element is the `history` of a device's sheet, which is the sheet. */
  declare bare: boolean;

  // The host is `display: contents`: the sheet it holds is fixed to the screen, so it takes no room. The legacy sheet's rule for the inner cards
  // on a phone (`.app.cp .sheet .inner`) is in sensor-history.element.css by hand, a known copy, as weather-history.ts has it.
  // The element's own rules, its `:host`, the strip, the axis and the events, are in sensor-history.element.css.
  static override styles = [common, inner, tiles, unsafeCSS(forShadow(sheetOwn))];

  private readonly storeController = new StoreController(this, {ids: () => (this.subject ? [this.subject.id] : [])});

  /** The instant this opening reads the window from: fixed, so a range chosen again is the cache's hit and the axis does not move under the reader. */
  private now = 0;
  private loaded: Loaded | undefined;
  private failed = false;
  /** What the last request was for: `subject/range/generation`, answered, failed or in flight. */
  private asked: string | undefined;

  constructor() {
    super();
    this.subject = undefined;
    this.cache = undefined;
    this.range = 'day';
    this.bare = false;
    // `compact` and `glass` come from the shell as host attributes the element's rules test
    new AppearanceConsumer(this);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    // another subject is a new opening
    if (changed.has('subject') && changed.get('subject')?.id !== this.subject?.id) {
      this.now = Date.now();
      this.loaded = undefined;
      this.failed = false;
      this.asked = undefined;
    }
  }

  private tabs(): RangeTab[] {
    const {t} = this.storeController.store;
    return (['day', 'week'] as const).map(range => ({range, label: t(RANGES[range].tabKey)}));
  }

  protected override render() {
    const {subject} = this;
    if (!subject) return nothing;
    const {t, fmt} = this.storeController.store;
    const texts = sheetTexts(subject.kind, subject.name, t(RANGES[this.range].labelKey), t);
    const {loaded} = this;
    // a range chosen while the last one is drawn keeps it until the new points arrive, as the legacy sheet did
    const on = (state: string): boolean => isOn(subject.kind, state);
    const segs = loaded ? segments(loaded.points, this.start(loaded.range), this.now, on) : [];
    const stats = loaded ? statTiles(periodStats(segs, this.now), subject.kind, this.now, fmt, t) : [];
    const cards = html`<div class="inner">
        ${this.bare ? html`<hp-range-tabs .ranges=${this.tabs()} .value=${this.range} @range-change=${this.onRange}></hp-range-tabs>` : nothing}
        <h3>${texts.heading}</h3>
        ${this.renderBody(texts, subject, loaded, segs)}
      </div>
      <div class="inner over">
        <h3>${texts.overPeriod}</h3>
        <div class="tiles">
          ${repeat(
            stats,
            stat => stat.label,
            stat =>
              html`<div class="tile">
                <div class="k">${stat.label}</div>
                ${figureCell({value: stat.value, unit: '', missing: stat.missing})}
              </div>`,
          )}
        </div>
      </div>`;
    if (this.bare) return cards;
    return html`<hp-sheet
        .open=${true}
        .icon=${ICON[subject.kind]}
        .color=${TONE[subject.kind]}
        .heading=${texts.title}
        .closeLabel=${t('security.close')}
        @sheet-close=${this.dismiss}
      >
        <div slot="sub">${texts.kind}</div>
        <hp-range-tabs
          slot="tabs"
          style=${ASKABLE.has(subject.kind) ? TABS_BESIDE_ASK : nothing}
          .ranges=${this.tabs()}
          .value=${this.range}
          @range-change=${this.onRange}
        ></hp-range-tabs>
        ${
          ASKABLE.has(subject.kind)
            ? html`<hp-ask-about
                slot="tabs"
                .entity=${subject.id}
                .name=${subject.name}
                .kind=${'binary'}
                .range=${this.range}
              ></hp-ask-about>`
            : nothing
        }
        ${cards}
      </hp-sheet>
      ${lens}`;
  }

  // the strip, its axis and the events, or the line that says why there are none
  private renderBody(texts: SheetTexts, subject: PeriodSubject, loaded: Loaded | undefined, segs: readonly Segment[]) {
    if (this.failed) return html`<p>${texts.unavailable}</p>`;
    if (!loaded) return html`<p class="loading">${texts.loading}</p>`;
    const {t, fmt} = this.storeController.store;
    const t0 = this.start(loaded.range);
    const rows = eventRows(segs, subject.kind, loaded.range, fmt, t);
    return html`<div class="sstrip" style=${`--acc:${TONE[subject.kind]}`} role="img" aria-label=${texts.strip}>
        ${stripBars(segs, t0, this.now).map(bar => html`<i style=${`left:${bar.left}%;width:${bar.width}%`}></i>`)}
      </div>
      <div class="saxis">${axisLabels(loaded.range, t0, this.now, fmt).map(label => html`<span>${label}</span>`)}</div>
      ${
        rows.length
          ? html`<ul class="sevents">
              ${repeat(
                rows,
                row => row.key,
                row => html`<li><b>${row.when}</b><span>${row.text}</span></li>`,
              )}
            </ul>`
          : html`<p class="hint">${texts.empty}</p>`
      }`;
  }

  // the window's start for a range, from this opening's instant
  private start(range: SheetRange): number {
    return this.now - RANGES[range].days * 864e5;
  }

  private readonly onRange = (event: CustomEvent<RangeChangeDetail>): void => {
    const range = event.detail.range;
    if (range !== 'day' && range !== 'week') return;
    this.range = range;
    this.dispatchEvent(new CustomEvent<RangeChangeDetail>('range-chosen', {detail: {range}}));
    // a range that failed is asked again when it is chosen again, as the legacy sheet asked at every tab
    this.failed = false;
    this.asked = undefined;
  };

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the element only says so
  private readonly dismiss = (event: Event): void => {
    event.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(HISTORY_SHEET));
  };

  protected override updated(): void {
    this.loadIfDue();
  }

  // The history is asked for when the sheet first shows and for each range chosen; a range seen before is the cache's hit, since the
  // window's start is this opening's and does not move.
  private loadIfDue(): void {
    const {cache, subject, range} = this;
    if (!cache || !subject) return;
    const sensorId = subject.id;
    const {generation} = this.storeController.store;
    // cached replies belong to the config they were asked under; the pane may be paused behind this sheet, so the check is made here
    if (generations.get(cache) !== generation) {
      if (generations.has(cache)) cache.clear();
      generations.set(cache, generation);
    }
    const key = `${sensorId}/${range}/${generation}`;
    if (this.asked === key) return;
    this.asked = key;
    void this.load(cache, sensorId, range);
  }

  // a reply is stale when the sheet left, or another range or subject was asked for meanwhile
  private isStale(r: SheetRange, id: string): boolean {
    return !this.isConnected || this.range !== r || this.subject?.id !== id;
  }

  private async load(cache: StatisticsCache, id: string, r: SheetRange): Promise<void> {
    try {
      const rows = await cache.history([id], new Date(this.start(r)), {minimal: true, attributes: false});
      if (this.isStale(r, id)) return;
      this.loaded = {range: r, points: rows[id] ?? []};
      this.failed = false;
    } catch (error) {
      if (this.isStale(r, id)) return;
      // the config changed under the request: it is asked again under the new one
      if (error instanceof StaleReply) {
        this.asked = undefined;
      } else {
        console.error('home-panel sensor history', error);
        this.failed = true;
      }
    }
    this.requestUpdate();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-sensor-history': SensorHistory;
  }
}

if (!customElements.get('hp-sensor-history')) customElements.define('hp-sensor-history', SensorHistory);
