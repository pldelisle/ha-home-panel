// <hp-air-station>: the outdoor station's card: its name and what it is, its state line (the rating, the index, the AQHI, the station's PM2.5 and distance) and its four pollen tiles.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model's `OutsideDetail`, moved out of `<hp-air-detail>` so the detail and the dashboard's outside sheet draw the same block.
// Must not: read an entity or the store's state (the owner hands it `outside`), word a string, or open a sheet.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import stationOwn from './air-station.element.css?inline';
import airShared from './styles.css?inline';
import {toneClass, type OutsideDetail} from './model.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {figureCell} from '../../ui/figure-cell.ts';
import {common, inner, status, tiles} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class AirStation extends LitElement {
  static override properties = {
    outside: {attribute: false},
  };
  /** The station's block as the owner's model says it. */
  declare outside: OutsideDetail | undefined;

  // The kit's inner card, status text and tiles; the feature's `.aqsum` state line (styles.css); the element's own rules last.
  static override styles = [
    common,
    inner,
    status,
    tiles,
    unsafeCSS(forShadow(airShared)),
    unsafeCSS(forShadow(stationOwn)),
  ];

  constructor() {
    super();
    this.outside = undefined;
    // `glass` and `compact` come from the shell as host attributes the rules test
    new AppearanceConsumer(this);
  }

  protected override render() {
    const {outside} = this;
    if (!outside) return nothing;
    const {title, hint, tone, state, reading, more, pollen, pollenHint} = outside;
    return html`<div class="inner">
      <h3>${title}</h3>
      <p>${hint}</p>
      <div class="aqsum">
        <span class=${`status ${toneClass(tone)}`}><i aria-hidden="true"></i>${state}</span
        ><span class="why"
          >${reading.label}
          <b class=${reading.missing ? 'na' : 'num'}>${reading.value}</b>${more ? ` · ${more}` : ''}</span
        >
      </div>
      ${
        pollen
          ? html`<div class="tiles pollen">
              ${repeat(
                pollen,
                tile => tile.label,
                tile =>
                  html`<div class="tile">
                    <div class="k">${tile.label}</div>
                    ${figureCell(tile)}
                  </div>`,
              )}
            </div>`
          : html`<p class="hint">${pollenHint}</p>`
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-air-station': AirStation;
  }
}

if (!customElements.get('hp-air-station')) customElements.define('hp-air-station', AirStation);
