// <hp-lights-key>: the Lights key of the bar (spec 51, ADR 0072): All off while a light is on, Back on while every light is off and there is something to bring back, nothing otherwise.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `lightsKeyView`, `allOff` and `lightsOn`, the commands' own table (ADR 0023), switched through the same `LightsCommands` the tiles use; the shell slots it in the bar (`HeaderBarView.pills`, which the Lights
// `header` fills), so it is its own element with its own store controller on `lightIds` (ADR 0012): the bar is asked again only when what the bar says changes, and this key draws again only when a light does. While dark it reads the house's memory through `KeyMemory`.
// Must not: read an entity but through `inputs.ts`, build a command (`allOff` and `lightsOn` do), hold a string the household reads, know the bar it sits in, or call any `adaptive_lighting` or `switch` service.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import {minutesOfDay} from '../../providers/automations.ts';
import {bringBack, lightsKeyView} from './bring-back.ts';
import {allOff, lightsOn} from './commands.ts';
import {lightIds} from './ids.ts';
import {houseLightTiles} from './inputs.ts';
import {KeyMemory} from './key-memory.ts';
import {LightsCommands} from './lights-commands.ts';
import keyOwn from './key.element.css?inline';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {statisticsCacheContext} from '../../ui/contexts.ts';
import {button, common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class LightsKey extends LitElement {
  // The element's own rules, its `:host` and the pill's size, are in key.element.css.
  static override styles = [common, button, unsafeCSS(forShadow(keyOwn))];

  private readonly storeController = new StoreController(this, {ids: store => lightIds(store)});
  private readonly commands = new LightsCommands(this, () => this.storeController.store.t);
  private cache: StatisticsCache | undefined;
  private readonly memory: KeyMemory;

  constructor() {
    super();
    // `design` and `glass` come from the shell as host attributes the pill's rules test
    new AppearanceConsumer(this);
    // the panel's one cache is the shell's (ADR 0028); the consumer is made before the controller, so the cache is there when the controller's first update asks
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
    this.memory = new KeyMemory(this, () => {
      const {store} = this.storeController;
      const tiles = houseLightTiles(store);
      return {
        cache: this.cache,
        store,
        ids: tiles.flatMap(tile => tile.ids),
        dark: !tiles.some(tile => tile.state.on.length),
      };
    });
  }

  /** What the key says now: the tiles, what Back on would bring back, and the face. */
  private reading(memory: ReturnType<KeyMemory['value']>) {
    const {store} = this.storeController;
    const tiles = houseLightTiles(store);
    const now = Date.now();
    const back = bringBack(
      tiles,
      store.config.lightsKey,
      memory ?? null,
      store.hass?.states ?? {},
      minutesOfDay(now, store.fmt),
    );
    return {tiles, back, view: lightsKeyView(tiles, back)};
  }

  protected override render() {
    const {store} = this.storeController;
    const memory = this.memory.value(store.hass?.states ?? {}, Date.now());
    const {view} = this.reading(memory);
    // no accessible name beyond its words: a name that does not hold the visible "All off" fails the label-in-name rule
    if (view.face === 'off')
      return html`<button type="button" class="pill btn-clear" data-l="alloff" @click=${this.onPress}>
        ${store.t('lights.allOff')}
      </button>`;
    // the first read of the memory is still on its way: nothing is drawn, so the key never flashes a fallback set
    if (view.face === 'on' && memory !== undefined)
      return html`<button
        type="button"
        class="pill btn-clear"
        data-l="backon"
        aria-label=${store.t('lights.key.backOnLabel', {n: view.count})}
        @click=${this.onPress}
      >
        ${store.t('lights.key.backOn')}
      </button>`;
    return nothing;
  }

  /** The tap is worked out again from the house as it is now, not from what was drawn. */
  private readonly onPress = (): void => {
    const {store} = this.storeController;
    const memory = this.memory.value(store.hass?.states ?? {}, Date.now());
    const {tiles, back, view} = this.reading(memory);
    void this.commands.runAll(view.face === 'off' ? allOff(tiles) : view.face === 'on' ? lightsOn(tiles, back) : []);
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-lights-key': LightsKey;
  }
}

if (!customElements.get('hp-lights-key')) customElements.define('hp-lights-key', LightsKey);
