// <hp-home-pane>: the Home tab: the config card above a grid of items (`<hp-page-grid>`, 4 columns on a tablet and 2 on a phone) that today's status view lists (`homeDefaults`): the weather card,
// Who's home, on a tablet the smart stack, the six tiles, the Security card and, under it, the device tiles Home places (spec 31: the calendar, the to-do lists, the batteries and the pinned sensors, all in `<hp-devices-home>`), the scenes row and the room cards. The shell imports features; a feature never imports the shell or another feature (ADR 0017).
// Pattern: a humble composition (Meszaros, xUnit Test Patterns), the composition root's child: the layout is `resolveLayout` over the defaults and the item registry (`items.ts`, spec 40), and each item is its feature's element on its
// own ids (ADR 0012), drawn in light DOM (ADR 0032) so the pane's parts are the grid's children, styled by home-pane.css.
// On a phone the weather card carries a button over it, named by `weatherCardLabel`, that shows the Weather tab, rather than being a button around its words. It loads the Energy and Water heater tiles' history (`HomeHistory`) and hands it down. Where the rooms are not cards (the phone, Material), a Rooms row of chips right under the tiles shows a room (the descriptor's env says which, `roomCards`); where they are (the Liquid Glass tablet, which has no room list in its dock), a Rooms title and a card for each room under the scenes row (spec 30 A6). The chips, the device tiles and the title are not items yet: they sit where they did, and the tickets that arrange them make them so. It has no heading: the header's greeting is Home's one title (#426). Must not: read
// an entity but through `weatherCardLabelIds`, word anything (the cards and the readers do), or hold logic beyond placing them and that load.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import './config-card.ts'; // defines <hp-config-card>
import {HomeHistory} from './home-history.ts';
import {homeDefaults} from './home-defaults.ts';
import {itemKind, itemKnown, type ItemContext} from './items.ts';
import {roomIcon, type Room} from './room.ts';
import paneCss from './home-pane.css?inline';
import {resolveLayout} from '../core/layout.ts';
import type {StatisticsCache} from '../core/statistics-cache.ts';
import '../features/devices/index.ts'; // defines <hp-devices-home>, Home's device tiles (spec 31: the calendar, the to-do lists and the batteries)
import {weatherCardLabelIds, weatherFeature} from '../features/weather/index.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {ico} from '../ui/icons.ts';
import {TickController} from '../ui/controllers/tick.ts';
import {appearanceContext, statisticsCacheContext} from '../ui/contexts.ts';
import {TabSelectEvent} from '../ui/events.ts';
import '../ui/page-grid.ts'; // defines <hp-page-grid>
import type {FeatureEnv} from '../ui/feature.ts';

/** The pane's rules, joined after the legacy sheet in the shell's root, where the pane draws (ADR 0032). */
export const homePaneStyles = unsafeCSS(paneCss);

export class HomePane extends LitElement {
  static override properties = {
    active: {type: Boolean, reflect: true},
    rooms: {attribute: false},
    roomCards: {type: Boolean},
    env: {attribute: false},
    filled: {state: true},
  };
  /** Set by the shell: this pane is the tab on screen. */
  declare active: boolean;
  /** The rooms of the house, from the shell (`roomList`): the Rooms row's chips. */
  declare rooms: readonly Room[];
  /** Set by the shell (`FeatureEnv.roomCards`): the Liquid Glass design on a screen wider than a phone, where the rooms are cards under the scenes row and no chips row. */
  declare roomCards: boolean;
  /** What a descriptor may read, from the shell: the room cards ask the subjects for their chips and capsules through it. */
  declare env: FeatureEnv | undefined;
  /** The keys of the cards (the stack, the scenes row) that said they have something: a card that has not is hidden, as the legacy panel hid it. */
  declare private filled: ReadonlySet<string>;

  // the phone's weather card's name, which the weather entities move
  private readonly storeController = new StoreController(this, {ids: store => weatherCardLabelIds(store)});
  private readonly appearance = new ContextConsumer(this, {context: appearanceContext, subscribe: true});
  private cache: StatisticsCache | undefined;
  private readonly history: HomeHistory;

  constructor() {
    super();
    this.active = false;
    this.rooms = [];
    this.roomCards = false;
    this.env = undefined;
    this.filled = new Set();
    // the panel's one cache (ADR 0028), asked for before the history's controller so its first update finds it
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
    this.history = new HomeHistory(this, () => {
      const {store} = this.storeController;
      return {cache: this.cache as StatisticsCache, store, fmt: store.fmt};
    });
    // each minute the tiles' "today" moves on and, once the cache would have let it go, the history is asked again (the legacy panel's every fifteen minutes)
    new TickController(this, 60_000, () => this.active);
  }

  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  private get compact(): boolean {
    return this.appearance.value?.compact ?? false;
  }

  // on a phone the card shows the Weather tab, whose detail is inline there
  private readonly openWeather = (): void => {
    if (this.compact) this.dispatchEvent(new TabSelectEvent(weatherFeature.key));
  };

  // a chip asks the shell for its room, as a card does
  private readonly openRoom = (areaId: string): void => {
    this.dispatchEvent(new TabSelectEvent({room: areaId}));
  };

  // The Rooms row (ADR 0039): where the rooms are not cards (the phone, Material's rail), one chip for each, in a row that scrolls sideways.
  private renderRooms() {
    if (this.roomCards || !this.rooms.length) return nothing;
    const {t} = this.storeController.store;
    return html`<nav class="hrooms" id="hrooms" data-size="row" data-fit aria-label=${t('nav.rooms')}>
      ${repeat(
        this.rooms,
        room => room.areaId,
        room =>
          html`<button type="button" class="hroom" data-room=${room.areaId} @click=${() => this.openRoom(room.areaId)}>
            ${ico(roomIcon(room.name), 18)}<span>${room.name}</span>
          </button>`,
      )}
    </nav>`;
  }

  // What a template asks of the pane (the item registry's `ItemContext`): the pane's live state and what the cards say upward.
  private readonly context: ItemContext = {
    compact: false,
    active: false,
    deps: {history: null, now: 0},
    // a card is hidden until it says it has something, as the stack and the scenes row were
    empty: key => !this.filled.has(key),
    setEmpty: (key, empty) => {
      if (this.filled.has(key) === !empty) return;
      const next = new Set(this.filled);
      if (empty) next.delete(key);
      else next.add(key);
      this.filled = next;
    },
    openWeather: () => this.openWeather(),
  };

  // The items, in the grid's order, each with the parts that are no item yet: the title of the room cards ahead of the first, the Rooms row's chips after the last tile, the device tiles after the Security card.
  private renderItems(env: FeatureEnv, compact: boolean) {
    const cls = compact ? 'phone' : 'tablet';
    const items = resolveLayout(homeDefaults(env, cls), null, itemKnown(env, cls));
    const ctx = Object.assign(this.context, {
      compact,
      active: this.active,
      deps: {history: this.history.data, now: Date.now()},
    });
    const isTile = (key: string | undefined) => !!key?.startsWith('card:glance.');
    const {t} = this.storeController.store;
    const parts: {id: string; tpl: unknown}[] = [];
    items.forEach((item, i) => {
      if (item.key.startsWith('room:') && !items[i - 1]?.key.startsWith('room:'))
        parts.push({
          id: 'rooms-title',
          tpl: html`<h2 id="hroomcards-h" class="hrc-title" data-size="row" data-fit>${t('nav.rooms')}</h2>`,
        });
      parts.push({id: item.key, tpl: itemKind(item.key)!.template(item.key, item.size, env, ctx)});
      if (isTile(item.key) && !isTile(items[i + 1]?.key)) {
        const chips = this.renderRooms();
        if (chips !== nothing) parts.push({id: 'rooms-row', tpl: chips});
      }
      if (item.key === 'card:security')
        parts.push({
          id: 'devices',
          tpl: html`<hp-devices-home data-size="row" data-fit .active=${this.active}></hp-devices-home>`,
        });
    });
    return repeat(
      parts,
      part => part.id,
      part => part.tpl,
    );
  }

  protected override render() {
    const {env} = this;
    // the grid is the pane's: 4 columns on a tablet and 2 on a phone, 16 px apart as the status view was; it brings no roles, as its parts are cards and a landmark of their own
    return html`<hp-config-card></hp-config-card>${
        env
          ? html`<hp-page-grid id="hhome" plain .columns=${this.compact ? 2 : 4}
              >${this.renderItems(env, this.compact)}</hp-page-grid
            >`
          : nothing
      }`;
  }
}

if (!customElements.get('hp-home-pane')) customElements.define('hp-home-pane', HomePane);

declare global {
  interface HTMLElementTagNameMap {
    'hp-home-pane': HomePane;
  }
}
