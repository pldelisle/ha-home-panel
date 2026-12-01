// <hp-home-pane>: the Home tab: the config card above a grid of items (`<hp-page-grid>`, 4 columns on a tablet and 2 on a phone) that today's status view lists (`homeDefaults`): the weather card,
// Who's home, on a tablet the smart stack, the six tiles, the Rooms row, the Security card, the device tiles Home places (spec 31: the calendar, the to-do lists, the batteries and the pinned sensors, all in `<hp-devices-home>`), the scenes row and the room cards. The shell imports features; a feature never imports the shell or another feature (ADR 0017).
// Pattern: a humble composition (Meszaros, xUnit Test Patterns), the composition root's child: the layout is `resolveLayout` over the defaults and the item registry (`items.ts`, spec 40), and each item is its feature's element on its
// own ids (ADR 0012), drawn in light DOM (ADR 0032) so the pane's parts are the grid's children, styled by home-pane.css.
// On a phone the weather card carries a button over it, named by `weatherCardLabel`, that shows the Weather tab, rather than being a button around its words. It loads the Energy and Water heater tiles' history (`HomeHistory`) and hands it down. Where the rooms are not cards (the phone, Material), the Rooms row of chips shows a room
// (the descriptor's env says which, `roomCards`); where they are (the Liquid Glass tablet, which has no room list in its dock), a card for each room under the scenes row, read once for all of them (spec 30 A6), and the Rooms title ahead of the first. It has no heading: the header's greeting is Home's one title (#426). Must not: read
// an entity but through `weatherCardLabelIds` and the room cards' views, word anything (the cards and the readers do), or hold logic beyond placing them and that load.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import './config-card.ts'; // defines <hp-config-card>
import {HomeHistory} from './home-history.ts';
import {homeColumns, homeDefaults} from './home-defaults.ts';
import {itemKind, itemKnown, type HomeItemContext} from './items.ts';
import {roomCardViews, type RoomCardView} from './room-card-view.ts';
import paneCss from './home-pane.css?inline';
import {resolveLayout} from '../core/layout.ts';
import type {StatisticsCache} from '../core/statistics-cache.ts';
import {registriesOf} from '../core/registry.ts';
import {climateIds} from '../features/climate/index.ts';
import {lightIds} from '../features/lights/index.ts';
import {blindIds} from '../providers/blinds.ts';
import {weatherCardLabelIds} from '../features/weather/index.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {TickController} from '../ui/controllers/tick.ts';
import {appearanceContext, statisticsCacheContext} from '../ui/contexts.ts';
import '../ui/page-grid.ts'; // defines <hp-page-grid>
import type {FeatureEnv} from '../ui/feature.ts';

/** The pane's rules, joined after the legacy sheet in the shell's root, where the pane draws (ADR 0032). */
export const homePaneStyles = unsafeCSS(paneCss);

export class HomePane extends LitElement {
  static override properties = {
    active: {type: Boolean, reflect: true},
    env: {attribute: false},
    filled: {state: true},
  };
  /** Set by the shell: this pane is the tab on screen. */
  declare active: boolean;
  /** What a descriptor may read, from the shell: the rooms, and the subjects the room cards ask for their chips and capsules. */
  declare env: FeatureEnv | undefined;
  /** The keys of the cards (the stack, the scenes row) that said they have something: a card that has not is hidden, as the legacy panel hid it. */
  declare private filled: ReadonlySet<string>;

  // the phone's weather card's name, which the weather entities move
  private readonly storeController = new StoreController(this, {ids: store => weatherCardLabelIds(store)});
  // the room cards' entities (the lights, the thermostats and the blinds), heard by the pane once for all the cards, and only while Home is on screen and shows them
  private readonly roomsController = new StoreController(this, {
    ids: store =>
      this.roomsShown ? [...lightIds(store), ...climateIds(store), ...blindIds(store.hass?.states ?? {})] : [],
  });
  private readonly appearance = new ContextConsumer(this, {context: appearanceContext, subscribe: true});
  private cache: StatisticsCache | undefined;
  private readonly history: HomeHistory;

  constructor() {
    super();
    this.active = false;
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

  private get roomsShown(): boolean {
    return !this.compact && !!this.env?.roomCards;
  }

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('active')) {
      if (this.active) this.roomsController.resume();
      else this.roomsController.pause();
    }
  }

  // What a template asks of the pane: its live state, what the cards say upward, and the room cards' views.
  private readonly context: HomeItemContext = {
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
    roomView: () => undefined,
  };

  // The room cards' views, for every room at once: each subject is asked once, not once for each card.
  private roomViews(env: FeatureEnv): ReadonlyMap<string, RoomCardView> {
    const {hass, config} = this.storeController.store;
    if (!this.roomsShown || !hass || !env.rooms.length) return new Map();
    const views = roomCardViews(env.rooms, env.features, env, config.rooms, registriesOf(hass));
    return new Map(views.map(view => [view.areaId, view]));
  }

  // The items, in the grid's order, with the title of the room cards once, ahead of the first.
  private renderItems(env: FeatureEnv, compact: boolean) {
    const cls = compact ? 'phone' : 'tablet';
    const absent = new Set(['card:stack'].filter(key => this.context.empty(key)));
    const items = resolveLayout(homeDefaults(env, cls, absent), null, itemKnown(env, cls));
    const views = this.roomViews(env);
    const ctx = Object.assign(this.context, {
      compact,
      active: this.active,
      deps: {history: this.history.data, now: Date.now()},
      roomView: (areaId: string) => views.get(areaId),
    });
    const {t} = this.storeController.store;
    const parts: {id: string; tpl: unknown}[] = [];
    for (const item of items) {
      if (item.key.startsWith('room:') && !parts.some(part => part.id === 'heading:rooms'))
        parts.push({
          id: 'heading:rooms',
          tpl: html`<h2 id="hroomcards-h" class="hrc-title" data-key="heading:rooms" data-size="row" data-fit>
            ${t('nav.rooms')}
          </h2>`,
        });
      parts.push({id: item.key, tpl: itemKind(item.key, env)!.template(item.key, item.size, env, ctx)});
    }
    return repeat(
      parts,
      part => part.id,
      part => part.tpl,
    );
  }

  protected override render() {
    const {env} = this;
    // the grid is the pane's: 4 columns on a tablet and 2 on a phone, 16 px apart as the status view was; it brings no roles, as its parts are cards and a landmark of their own
    const columns = homeColumns(this.compact ? 'phone' : 'tablet');
    return html`<hp-config-card></hp-config-card>${
        env
          ? html`<hp-page-grid id="hhome" plain .columns=${columns}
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
