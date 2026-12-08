// <hp-sensor-card>: the Security tab's doors and motion: a device tile per sensor, doors first, and the doors' line.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model's `sensors` view, tiles keyed by id (Lit docs, repeat), each one a use of the
// kit's `<hp-device-tile>` over `sensorTile` (ADR 0044: the card passes a model and never styles the tile); a tap asks the shell for the sensor's history sheet (ADR 0021). A tile held half a second,
// right-clicked or given the menu key asks about its sensor instead (`AskAboutPress`, spec 36): the card's one controller reads which tile from the event's path.
// Must not: read an entity or the clock, word a string, style the tile, or open the sheet (it asks).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import type {SecurityViewModel, SensorRow} from './model.ts';
import {sensorTile} from './sensor-tile.ts';
import {HISTORY_SHEET} from './sheets.ts';
import cardOwn from './sensor-card.element.css?inline';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {askAboutDetail} from '../../ui/ask-about-view.ts';
import {AskAboutPress} from '../../ui/controllers/ask-about-press.ts';
import '../../ui/device-tile.ts'; // defines <hp-device-tile>
import {SheetRequestEvent, type AskAboutDetail} from '../../ui/events.ts';
import {lens} from '../../ui/lens.ts';
import {common, glass} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class SensorCard extends LitElement {
  static override properties = {
    view: {attribute: false},
    plain: {type: Boolean, reflect: true},
  };
  /** The model's sensors: the title, the doors' line and the rows. The pane places the card only when there is a sensor (`hidden`): the card does not test it again. */
  declare view: SecurityViewModel['sensors'] | undefined;
  /** A room view's section rather than a card: no box, the title line a heading row on the background, the tiles under it (the room's category headings, ADR 0075). */
  declare plain: boolean;

  // The element's own rules, the card's chrome as the host's and what only its tree has, are in sensor-card.element.css.
  static override styles = [common, glass, unsafeCSS(forShadow(cardOwn))];

  constructor() {
    super();
    this.plain = false;
    // `glass` and `compact` come from the shell as host attributes the element's rules test
    new AppearanceConsumer(this);
    new AskAboutPress(this, e => this.askTarget(e));
  }

  /** What a long press asks about: the sensor of the tile the event began on. */
  private askTarget(e: Event): AskAboutDetail | null {
    const tile = e
      .composedPath()
      .find((node): node is HTMLElement => node instanceof HTMLElement && 'id' in node.dataset);
    const row = tile && this.view?.rows.find(candidate => candidate.id === tile.dataset.id);
    return row ? askAboutDetail(row.id, row.name, 'binary') : null;
  }

  protected override render() {
    const view = this.view;
    if (!view) return nothing;
    const {line} = view;
    // the box is an inner element: the glass's lens is looked up from the root the rule's element is in, and a host is in the pane's
    // plain, the title is a heading of the room view, which names its sections with `h3` under the room's `h1` and the page's `h2`
    const title = this.plain ? html`<h3 class="lbl">${view.title}</h3>` : html`<span class="lbl">${view.title}</span>`;
    return html`<div class=${this.plain ? 'sencard' : 'sencard hp-glass'}>
        <div class="top">
          ${title}<span class="right"
            >${line ? (line.warn ? html`<b class="warn">${line.text}</b>` : line.text) : nothing}</span
          >
        </div>
        <div class="sgrid">
          ${repeat(
            view.rows,
            row => row.id,
            row => this.renderTile(row),
          )}
        </div>
      </div>
      ${this.plain ? nothing : lens}`;
  }

  // a sensor that is off the air says Offline and wears no wash; the tile is a button (`acts`), named by its name and its word, and its kind line says the rest
  private renderTile(row: SensorRow) {
    const tile = sensorTile(row);
    return html`<hp-device-tile
      .kind=${tile.kind}
      .name=${tile.name}
      .state=${tile.state}
      .tone=${tile.tone ?? 'neutral'}
      .active=${tile.active ?? false}
      .attention=${tile.attention ?? false}
      .washed=${tile.washed ?? false}
      .object=${tile.object}
      .icon=${tile.icon}
      acts
      data-id=${row.id}
      @tile-tap=${this.open}
    ></hp-device-tile>`;
  }

  // an arrow field, so the template hands the same function at every render
  private readonly open = (e: Event): void => {
    const id = (e.currentTarget as HTMLElement).dataset.id;
    if (id) this.dispatchEvent(new SheetRequestEvent(HISTORY_SHEET, {id}));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-sensor-card': SensorCard;
  }
}

if (!customElements.get('hp-sensor-card')) customElements.define('hp-sensor-card', SensorCard);
