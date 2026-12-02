// <hp-car-map>: the map of where the car is parked, in the Car's map card and in the car's sheet: Home Assistant's own map element in a box with the panel's corner, or the line that says the map is unavailable.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `mountMap` (map.ts), as the weather detail holds the radar: the box is a container Lit binds nothing in (ADR 0016); a new map is made only when the theme, the tracker
// or the interaction changes, and a new `hass` is handed to the one on screen. The map is made while the element is connected and gone when it leaves, so a page or a sheet that is not on screen holds none.
// Must not: read an entity (the owner passes the hass and the tracker's id), word a string (the owner passes the failure's line and the label), or load the map but through `mountMap`.
import {LitElement, html, unsafeCSS, type PropertyValues} from 'lit';
import type {PanelHass} from '../../core/hass.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import ownCss from './car-map.element.css?inline';
import {mountMap, type MapMount} from './map.ts';

export class CarMap extends LitElement {
  static override properties = {
    hass: {attribute: false},
    trackerId: {},
    dark: {type: Boolean},
    interactive: {type: Boolean},
    failed: {},
    label: {},
  };
  /** The house the map reads the tracker's and the home zone's coordinates from. */
  declare hass: PanelHass | null;
  /** The car's tracker. */
  declare trackerId: string;
  /** The panel's theme is dark. */
  declare dark: boolean;
  /** The map takes a drag and a pinch (a sheet's); a tile's is a picture under the tile's tap. */
  declare interactive: boolean;
  /** The line shown when the map did not load. */
  declare failed: string;
  /** What a screen reader hears for the map. */
  declare label: string;

  static override styles = [common, unsafeCSS(forShadow(ownCss))];

  private mount: MapMount | null = null;
  // what the map on screen was made for: a change of any of them makes a new one
  private madeFor = '';

  constructor() {
    super();
    this.hass = null;
    this.trackerId = '';
    this.dark = false;
    this.interactive = false;
    this.failed = '';
    this.label = '';
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // back on the page after a move (a layout edit puts the cell elsewhere): the map went with the disconnect, so a new one is made
    if (this.hasUpdated && !this.mount) this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.mount?.destroy();
    this.mount = null;
    this.madeFor = '';
  }

  protected override updated(changed: PropertyValues<this>): void {
    const box = this.renderRoot.querySelector<HTMLElement>('.box');
    if (!box || !this.trackerId) return;
    const key = `${this.trackerId}/${this.dark}/${this.interactive}`;
    if (key !== this.madeFor) {
      this.mount?.destroy();
      this.madeFor = key;
      this.mount = mountMap(box, {
        hass: this.hass,
        trackerId: this.trackerId,
        dark: this.dark,
        interactive: this.interactive,
        failed: this.failed,
      });
    } else if (changed.has('hass') && this.hass) this.mount?.update(this.hass);
  }

  protected override render() {
    // a sheet's map has the frontend's own zoom buttons, so it is a region a screen reader can enter; a tile's is a picture
    return html`<div class="box" role=${this.interactive ? 'region' : 'img'} aria-label=${this.label}></div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-car-map': CarMap;
  }
}

if (!customElements.get('hp-car-map')) customElements.define('hp-car-map', CarMap);
