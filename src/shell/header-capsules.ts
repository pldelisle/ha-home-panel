// <hp-header-capsules>: the header bar's two capsules, how many lights are on and the house's power, each a button that shows its tab (spec 30 ticket A6).
// Pattern: a humble object (Meszaros, xUnit Test Patterns) over `headerCapsules`, drawn in light DOM (ADR 0033) so the header's own rules lay it out; it listens to
// the lights and the grid only (ADR 0012), and asks for a tab with an event.
// Must not: decide what a capsule says (the model does), read an entity itself, or open a tab itself (it asks, with an event).
import {LitElement, html, nothing} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {headerCapsuleIds, headerCapsules, type HeaderCapsule} from './header-capsules-model.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {TabSelectEvent} from '../ui/events.ts';
import {ico} from '../ui/icons.ts';

export class HeaderCapsules extends LitElement {
  private readonly storeController = new StoreController(this, {ids: store => headerCapsuleIds(store)});

  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  private readonly open = (e: Event): void => {
    const tab = (e.currentTarget as HTMLElement).dataset.go;
    if (tab) this.dispatchEvent(new TabSelectEvent(tab as HeaderCapsule['tab']));
  };

  protected override render() {
    const capsules = headerCapsules(this.storeController.store);
    if (!capsules.length) return nothing;
    return html`${repeat(
      capsules,
      capsule => capsule.key,
      capsule =>
        html`<button
          type="button"
          class="hcap"
          aria-label=${capsule.name}
          data-key=${capsule.key}
          data-go=${capsule.tab}
          @click=${this.open}
        >
          ${ico(capsule.icon, 16)}<span>${capsule.label}</span>
        </button>`,
    )}`;
  }
}

if (!customElements.get('hp-header-capsules')) customElements.define('hp-header-capsules', HeaderCapsules);

declare global {
  interface HTMLElementTagNameMap {
    'hp-header-capsules': HeaderCapsules;
  }
}
