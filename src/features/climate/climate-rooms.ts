// <hp-climate-rooms>: the Climate page's rooms as one list (the person's list view of the page, `dashboard.list`): a row for each room, its comfort dot, its name, its temperature and humidity with their trend over the hour, and its setpoint, lit while it heats.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `roomRows` (room-list.ts): the rows' words, tones and sentences are the model's, this places them on a glass card whose rows share their columns (a subgrid) and scroll sideways together when
// they do not fit. A store controller on `climateIds` (ADR 0012), only while the page is on screen, and `ClimateTrends`, the five-minute means an hour back, through the panel's cache (ADR 0028). A row is a button: a tap asks for the detail sheet of its room (ADR 0021),
// the sheet a thermostat's tile opens.
// Must not: read an entity but through `inputs.ts`, word a string the model does not, compute a trend or a judgement (the model does), send a command, or open a sheet itself (it asks).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {classMap} from 'lit/directives/class-map.js';
import {repeat} from 'lit/directives/repeat.js';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import {statisticsCacheContext} from '../../ui/contexts.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetRequestEvent} from '../../ui/events.ts';
import {ico, type IconName} from '../../ui/icons.ts';
import {common, glass} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import roomsOwn from './climate-rooms.element.css?inline';
import {climateIds} from './ids.ts';
import {climateOf, type ClimateInputs} from './inputs.ts';
import {roomRows, type RoomRow, type RowReading} from './room-list.ts';
import {DETAIL_SHEET} from './sheets.ts';
import {roomTrends, type TrendSources} from './trends.ts';
import {ClimateTrends} from './trends-loader.ts';

/** The sensors each room's trends read: its temperature sensor and the first sensor its humidity comes from. */
const sourcesOf = (inputs: ClimateInputs | null): TrendSources[] =>
  (inputs?.rooms ?? []).map(room => ({
    key: room.key,
    temperature: room.temp || null,
    humidity: inputs?.readings.get(room.key)?.humidityIds[0] ?? null,
  }));

export class ClimateRooms extends LitElement {
  static override properties = {
    active: {type: Boolean},
  };
  /** The page is on screen: a hidden one listens to no entity and asks for no trend. */
  declare active: boolean;

  // The element's own rules, its `:host`, the card, the rows' columns and their tones, are in climate-rooms.element.css.
  static override styles = [common, glass, unsafeCSS(forShadow(roomsOwn))];

  private readonly storeController = new StoreController(this, {ids: store => climateIds(store)});
  // reflects the design, the theme and the glass onto the host, which the rules read
  private readonly appearance = new AppearanceConsumer(this);
  private cache: StatisticsCache | undefined;
  private readonly trends: ClimateTrends;
  private rows: RoomRow[] = [];

  constructor() {
    super();
    this.active = false;
    // the consumer is made before the controller, so the cache is there when the controller's first update asks
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
    this.trends = new ClimateTrends(
      this,
      () => {
        const {store} = this.storeController;
        if (!this.cache) throw new Error('ClimateRooms: the cache arrives when the list connects.');
        return {cache: this.cache, store, fmt: undefined};
      },
      () => sourcesOf(climateOf(this.storeController.store)),
    );
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const inputs = climateOf(store);
    if (!inputs) {
      this.rows = [];
      return;
    }
    const {t, fmt, names, language} = store;
    const loaded = this.trends.data;
    const sources = sourcesOf(inputs);
    const trends = loaded
      ? roomTrends(
          inputs.rooms.map((room, index) => ({
            source: sources[index],
            temperature: room.temperature,
            humidity: inputs.readings.get(room.key)?.humidity ?? null,
          })),
          loaded.rows,
          loaded.at,
          inputs.unit,
        )
      : new Map();
    this.rows = roomRows(inputs, trends, {t, fmt, names, language});
  }

  protected override render() {
    if (!this.rows.length) return nothing;
    const {t} = this.storeController.store;
    return html`<section class="rooms hp-glass" aria-label=${t('climate.rooms.name')}>
      <div class="scroll" data-no-swipe>
        <ul class="rows" role="list">
          ${repeat(
            this.rows,
            row => row.id,
            row =>
              html`<li class="item">
                <button type="button" class="row" @click=${() => this.open(row.id)}>
                  <span class="sr">${row.label}</span>
                  <span class=${classMap({dot: true, [row.dot]: true})} aria-hidden="true"></span>
                  <span class="name" aria-hidden="true">${row.name}</span>
                  ${this.reading(row.temperature, 'therm')} ${this.reading(row.humidity, 'drop')}
                  <span
                    class=${classMap({cell: true, set: true, chip: row.setpoint !== null, [row.lit ?? 'idle']: true})}
                    aria-hidden="true"
                    >${row.setpoint === null ? nothing : html`${ico('dial', 18)}<span>${row.setpoint}</span>`}</span
                  >
                </button>
              </li>`,
          )}
        </ul>
      </div>
    </section>`;
  }

  // a reading's cell: its trend's arrow, else its own glyph, and its figure; an empty cell keeps the column
  private reading(reading: RowReading | null, glyph: IconName) {
    if (!reading) return html`<span class="cell" aria-hidden="true"></span>`;
    const icon: IconName = reading.trend === 'up' ? 'rising' : reading.trend === 'down' ? 'falling' : glyph;
    return html`<span
      class=${classMap({cell: true, out: reading.out, trend: reading.trend !== null})}
      aria-hidden="true"
      >${ico(icon, 18)}<span>${reading.text}</span></span
    >`;
  }

  // a row's tap: the detail sheet of its room, as its tile opens it
  private open(id: string): void {
    this.dispatchEvent(new SheetRequestEvent(DETAIL_SHEET, {sel: id}));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-climate-rooms': ClimateRooms;
  }
}

if (!customElements.get('hp-climate-rooms')) customElements.define('hp-climate-rooms', ClimateRooms);
