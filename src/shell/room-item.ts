// <hp-room-item>: one room's card on Home, the item `room:<area_id>` of the item registry (spec 40): an `<hp-room-card>` for the room it is given (spec 30 ticket A6).
// Pattern: a humble composition (Meszaros, xUnit Test Patterns) over `roomCardViews`: the shell hands it the descriptors' environment and the room's area, the config's rooms and the
// registries are read here (`store.config.rooms`, `registriesOf(hass)`) and the view says what the card draws; drawn in light DOM (ADR 0032) so the page grid's item is the host. It
// listens to what the card says (the lights, the thermostats and the blinds), not to every entity (ADR 0012).
// Must not: decide what a card says (the view does), open a room (the card's `TabSelectEvent` does), or draw when the room is not the house's.
import {LitElement, html, nothing} from 'lit';
import {registriesOf} from '../core/registry.ts';
import {climateIds} from '../features/climate/index.ts';
import {lightIds} from '../features/lights/index.ts';
import {blindIds} from '../providers/blinds.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import type {FeatureEnv} from '../ui/feature.ts';
import '../ui/room-card.ts'; // defines <hp-room-card>
import {roomCardViews} from './room-card-view.ts';

export class RoomItem extends LitElement {
  static override properties = {env: {attribute: false}, areaId: {type: String}, active: {type: Boolean}};
  /** What a descriptor may read (the shell's): the rooms, the subjects and the store. Set by the Home pane. */
  declare env: FeatureEnv | undefined;
  /** The room's area in Home Assistant. */
  declare areaId: string;
  /** Set by the pane: the Home tab is on screen. A hidden card listens to no entity and keeps what it drew. */
  declare active: boolean;

  private readonly storeController = new StoreController(this, {
    ids: store => [...lightIds(store), ...climateIds(store), ...blindIds(store.hass?.states ?? {})],
  });

  constructor() {
    super();
    this.areaId = '';
    this.active = false;
  }

  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
  }

  protected override render() {
    const {env} = this;
    const {hass, config} = this.storeController.store;
    const room = env?.rooms.find(r => r.areaId === this.areaId);
    if (!env || !hass || !room) return nothing;
    const [view] = roomCardViews([room], env.features, env, config.rooms, registriesOf(hass));
    return html`<hp-room-card
      .areaId=${view.areaId}
      .name=${view.name}
      .icon=${view.icon}
      .image=${view.image}
      .figures=${view.figures}
      .capsules=${view.capsules}
    ></hp-room-card>`;
  }
}

if (!customElements.get('hp-room-item')) customElements.define('hp-room-item', RoomItem);

declare global {
  interface HTMLElementTagNameMap {
    'hp-room-item': RoomItem;
  }
}
