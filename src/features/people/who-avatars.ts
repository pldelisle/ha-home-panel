// <hp-who-avatars>: Who's home as a row of round avatars, a letter each, with a green ring around those who are home: the header bar's people (spec 30 ticket A6).
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `peopleModel`, run in `willUpdate` on the provider's `presence`, with a store controller on
// `peopleIds` (ADR 0012), as `<hp-who-chips>` is: one model, two drawings. A person is a letter in a circle and a name for a screen reader, with where they are
// ("Alex, home"), so the ring never carries the state alone.
// Must not: read an entity itself (`presence` does), word anything (the model does), open a tab, or draw anything when no one is tracked.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import avatarsOwn from './who-avatars.element.css?inline';
import {peopleIds} from './ids.ts';
import {peopleModel, type PeopleViewModel} from './model.ts';
import {registriesOf} from '../../core/registry.ts';
import {presence} from '../../providers/people.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class WhoAvatars extends LitElement {
  // The element's own rules, its `:host` and the avatars, are in who-avatars.element.css.
  static override styles = [common, unsafeCSS(forShadow(avatarsOwn))];

  private readonly storeController = new StoreController(this, {ids: store => peopleIds(store)});
  private view: PeopleViewModel | undefined;

  constructor() {
    super();
    // `data-theme` and `glass` come from the shell as host attributes the avatars' rules test
    new AppearanceConsumer(this);
  }

  protected override willUpdate(): void {
    const {hass, config, t} = this.storeController.store;
    this.view = hass ? peopleModel(presence(hass.states, registriesOf(hass), config.people), {t}) : undefined;
  }

  protected override render() {
    const view = this.view;
    if (!view?.chips.length) return nothing;
    return html`<div class="avs" role="group" aria-label=${view.label}>
      ${repeat(
        view.chips,
        chip => chip.name,
        chip =>
          html`<span
            class=${chip.home ? 'av home' : 'av'}
            role="img"
            aria-label="${chip.name}, ${chip.state}"
            title="${chip.name}"
            ><span aria-hidden="true">${chip.initial}</span></span
          >`,
      )}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-who-avatars': WhoAvatars;
  }
}

if (!customElements.get('hp-who-avatars')) customElements.define('hp-who-avatars', WhoAvatars);
