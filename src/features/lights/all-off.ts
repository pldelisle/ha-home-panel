// <hp-lights-all-off>: the All off pill of the Lights bar (spec 44): one button that turns off every light that is on, drawn only while one is.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `allOff`, the commands' own table (ADR 0023), switched through the same `LightsCommands` the tiles use; the shell slots it in the bar (`HeaderBarView.pills`, which the Lights
// `header` fills), so it is its own element with its own store controller on `lightIds` (ADR 0012): the bar is asked again only when what the bar says changes, and this pill draws again only when a light does.
// Must not: read an entity but through `inputs.ts`, build a command (`allOff` does), hold a string the household reads, or know the bar it sits in.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {allOff} from './commands.ts';
import {lightIds} from './ids.ts';
import {houseLightTiles} from './inputs.ts';
import {LightsCommands} from './lights-commands.ts';
import allOffOwn from './all-off.element.css?inline';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {button, common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class LightsAllOff extends LitElement {
  // The element's own rules, its `:host` and the pill's size, are in all-off.element.css.
  static override styles = [common, button, unsafeCSS(forShadow(allOffOwn))];

  private readonly storeController = new StoreController(this, {ids: store => lightIds(store)});
  private readonly commands = new LightsCommands(this, () => this.storeController.store.t);

  constructor() {
    super();
    // `design` and `glass` come from the shell as host attributes the pill's rules test
    new AppearanceConsumer(this);
  }

  protected override render() {
    const {store} = this.storeController;
    const tiles = houseLightTiles(store);
    if (!allOff(tiles).length) return nothing;
    return html`<button type="button" class="pill btn-clear" data-l="alloff" @click=${this.onPress}>
      ${store.t('lights.allOff')}
    </button>`;
  }

  private readonly onPress = (): void => {
    void this.commands.runAll(allOff(houseLightTiles(this.storeController.store)));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-lights-all-off': LightsAllOff;
  }
}

if (!customElements.get('hp-lights-all-off')) customElements.define('hp-lights-all-off', LightsAllOff);
