// <hp-devices-home>: the Devices part of the Home pane (spec 31, "Where a tile shows"): the house's calendar tile, today's next event and the count after it,
// as the device layer's tile; a tap asks for the agenda sheet, which the Devices pane draws over the screen; then `<hp-todo-tiles>`, the to-do lists' tiles, `<hp-battery-tiles>`, the house's battery tile while a battery is low, and last `<hp-pin-tiles>`, the sensors pinned to Home.
// It is Home's one container for device tiles: the shell places it and nothing else of the devices. It says it is empty (`EmptyEvent`) while none of its parts has drawn anything, and its container hides.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `calendarTile`, with a store controller on the calendars' ids (ADR 0012), paused while Home is
// not the tab shown, as the pane's glance tiles are (the to-do, battery and pin tiles are paused with the same `active`); a minute's tick moves "now", so an event that ended leaves the tile.
// Must not: read an entity but through the device layer's readers, ask Home Assistant for events (the sheet does), draw a sheet, or draw anything for a house with no calendar.
import {LitElement, html, unsafeCSS, type PropertyValues} from 'lit';
import {calendarIds, calendarTile, readToday, type CalendarTile} from '../../devices/calendars.ts';
import '../../devices/calendar-tile.ts'; // defines <hp-calendar-tile>
import '../../devices/battery-tiles.ts'; // defines <hp-battery-tiles>
import '../../devices/todo-tiles.ts'; // defines <hp-todo-tiles>
import '../../devices/pin-tiles.ts'; // defines <hp-pin-tiles>
import {homeCalendars} from './inputs.ts';
import own from './devices-home.element.css?inline';
import {EmptyEvent} from '../../ui/events.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {TickController} from '../../ui/controllers/tick.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class DevicesHome extends LitElement {
  static override styles = [common, unsafeCSS(forShadow(own))];
  static override properties = {active: {type: Boolean}};
  /** Set by the Home pane: Home is the tab on screen. A hidden part listens to no entity and keeps what it drew. */
  declare active: boolean;

  private readonly storeController = new StoreController(this, {
    ids: store => calendarIds(homeCalendars(store)),
  });
  private tile: CalendarTile | null = null;

  constructor() {
    super();
    this.active = false;
    new AppearanceConsumer(this);
    // each minute "now" moves on: an event that has ended leaves the tile, one that began says Until
    new TickController(this, 60_000, () => this.active);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const {hass, fmt, t} = store;
    const now = Date.now();
    const calendars = homeCalendars(store);
    this.tile = hass ? calendarTile(calendars, readToday(hass, calendars, now, fmt), now, fmt, t) : null;
  }

  protected override render() {
    return html`<hp-calendar-tile .tile=${this.tile}></hp-calendar-tile
      ><hp-todo-tiles .active=${this.active}></hp-todo-tiles><hp-battery-tiles .active=${this.active}></hp-battery-tiles
      ><hp-pin-tiles .areaId=${null} .active=${this.active}></hp-pin-tiles>`;
  }

  // A part with nothing to say draws nothing, so the host is empty when none of its parts has drawn a node: it says so (`EmptyEvent`), and its container hides, as the stack's does.
  private readonly observer = new MutationObserver(() => this.report());
  private empty: boolean | null = null;

  protected override firstUpdated(): void {
    this.watch();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) this.watch();
  }

  private watch(): void {
    for (const part of this.renderRoot.children) {
      if (part.shadowRoot) this.observer.observe(part.shadowRoot, {childList: true, subtree: true});
    }
    this.report();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.observer.disconnect();
  }

  private report(): void {
    const drawn = [...this.renderRoot.children].some(part =>
      [...(part.shadowRoot?.children ?? [])].some(node => node.localName !== 'style'),
    );
    if (this.empty === !drawn) return;
    this.empty = !drawn;
    this.dispatchEvent(new EmptyEvent(this.empty));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-devices-home': DevicesHome;
  }
}

if (!customElements.get('hp-devices-home')) customElements.define('hp-devices-home', DevicesHome);
