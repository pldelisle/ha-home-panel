// <hp-air-detail>: the Air detail: a card per purifier (its tiles open their reading's history, which the pane draws), the outside air and its history.
// Pattern: humble object (Meszaros, xUnit Test Patterns) placing the view model the pane hands down; the station's card is `<hp-air-station>` and the outdoor charts `<hp-air-outdoor>`, which load their own statistics through the pane's cache
// (read-through, spec 15) and draw them through <hp-chart> (ADR 0022). The range is the pane's (controlled component): the sheet's tabs choose it.
// It is the sheet Home's tile and a room view's button open (`air.detail`, whose header holds the title, the sub-line and the range tabs); the dashboard's own page is the items (`<hp-air-item>`).
// Must not: read an entity (the pane's model did), call the API client for statistics, mutate a cached reply, or open a sheet itself.
import {LitElement, html, nothing, svg, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import './air-outdoor.ts'; // defines <hp-air-outdoor>
import './air-station.ts'; // defines <hp-air-station>
import './room-card.ts'; // defines <hp-air-room>
import detailOwn from './air-detail.element.css?inline';
import type {AirInputs} from './inputs.ts';
import type {AirViewModel} from './model.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {lens} from '../../ui/lens.ts';
import type {Range} from '../../ui/ranges.ts';
import {common, inner} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

type Detail = AirViewModel['detail'];

/** The detail's badge, the legacy sheet's own art (the wind's three lines), where the rail and the phone's header draw the `aq` icon. */
export const detailIcon = svg`<svg
  width="26"
  height="26"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  aria-hidden="true"
>
  <path d="M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7" />
</svg>`;

export class AirDetail extends LitElement {
  static override properties = {
    view: {attribute: false},
    inputs: {attribute: false},
    cache: {attribute: false},
    range: {},
  };
  /** The pane's view model of the detail: the rooms, the history's words, the outside block. */
  declare view: Detail | undefined;
  /** What the pane read: the rooms' and the station's sensor ids, which the statistics are asked for. */
  declare inputs: AirInputs | undefined;
  /** The pane's statistics cache. */
  declare cache: StatisticsCache | undefined;
  /** The range chosen: the pane keeps the last choice for the panel's life and passes it in, as the legacy sheet kept its own. */
  declare range: Range;

  // The kit's inner card; the element's own rules last.
  static override styles = [common, inner, unsafeCSS(forShadow(detailOwn))];

  constructor() {
    super();
    // `glass` and `compact` come from the shell as host attributes the rules test
    new AppearanceConsumer(this);
    this.view = undefined;
    this.inputs = undefined;
    this.cache = undefined;
    this.range = 'day';
  }

  protected override render() {
    const {view} = this;
    if (!view) return nothing;
    return html`<div class="blocks">
        <div class="aqrooms">
          ${repeat(
            view.rooms,
            room => room.id,
            room => html`<hp-air-room .room=${room}></hp-air-room>`,
          )}
        </div>
        ${view.outside ? html`<hp-air-station .outside=${view.outside}></hp-air-station>` : nothing}
        ${
          view.outdoorChart
            ? html`<div class="inner">
                <h3>${view.outdoorChart.title}</h3>
                <hp-air-outdoor
                  .words=${view.outdoorChart}
                  .inputs=${this.inputs}
                  .cache=${this.cache}
                  .range=${this.range}
                ></hp-air-outdoor>
              </div>`
            : nothing
        }
      </div>
      ${lens}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-air-detail': AirDetail;
  }
}

if (!customElements.get('hp-air-detail')) customElements.define('hp-air-detail', AirDetail);
