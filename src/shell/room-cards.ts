// <hp-room-cards>: Home's Rooms section, one `<hp-room-card>` for each room of the house (spec 30 ticket A6; the owner's status view keeps these under the scenes row).
// Pattern: a humble composition (Meszaros, xUnit Test Patterns) over `roomCardView`: the shell hands it the descriptors' environment, the config's rooms and the
// registries are read here (`store.config.rooms`, `registriesOf(hass)`) and the view says what each card draws; drawn in light DOM (ADR 0032) so the grid is the
// Home pane's. It listens to what the cards say (the lights, the thermostats and the blinds), not to every entity (ADR 0012).
// Must not: decide what a card says (the view does), open a room (the card's `TabSelectEvent` does), or draw when the house has no room.
import {LitElement, html, nothing} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {registriesOf} from '../core/registry.ts';
import {climateIds} from '../features/climate/index.ts';
import {lightIds} from '../features/lights/index.ts';
import {blindIds} from '../providers/blinds.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import type {FeatureEnv} from '../ui/feature.ts';
import '../ui/room-card.ts'; // defines <hp-room-card>
import {roomCardView} from './room-card-view.ts';

export class RoomCards extends LitElement {
  static override properties = {env: {attribute: false}, active: {type: Boolean}};
  /** What a descriptor may read (the shell's): the rooms, the subjects and the store. Set by the Home pane. */
  declare env: FeatureEnv | undefined;
  /** Set by the pane: the Home tab is on screen. A hidden row listens to no entity and keeps what it drew. */
  declare active: boolean;

  private readonly storeController = new StoreController(this, {
    ids: store => [...lightIds(store), ...climateIds(store), ...blindIds(store.hass?.states ?? {})],
  });

  constructor() {
    super();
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
    if (!env || !hass || !env.rooms.length) return nothing;
    const registries = registriesOf(hass);
    return repeat(
      env.rooms,
      room => room.areaId,
      room => {
        const view = roomCardView(room, env.features, env, config.rooms, registries);
        return html`<hp-room-card
          .areaId=${view.areaId}
          .name=${view.name}
          .icon=${view.icon}
          .image=${view.image}
          .figures=${view.figures}
          .capsules=${view.capsules}
        ></hp-room-card>`;
      },
    );
  }
}

if (!customElements.get('hp-room-cards')) customElements.define('hp-room-cards', RoomCards);

declare global {
  interface HTMLElementTagNameMap {
    'hp-room-cards': RoomCards;
  }
}
