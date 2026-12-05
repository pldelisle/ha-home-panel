// <hp-people-settings>: People, an admin's part of the settings popup (spec 41): the people Home Assistant knows, each with a Look-only switch, the Hide sensitive switch (D16),
// and the sentence that says neither is a lock.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the API client's `listUsers` (ADR 0014): it reads the people once it is drawn, draws who is look-only as its owner says
// (`lookOnly`, the house's `look_only`) and tells a switch's change by `look-only-change`, and Hide sensitive's by `hide-sensitive-change` (Lit docs, Events); the shell writes
// the house's system data (ADR 0052).
// An admin is listed with the switch off and disabled: an admin is never look-only. The popup draws it in its own grid (`display: contents`), with the popup's stylesheet.
// Must not: write the system data, decide who is look-only (core/system-data.ts does), or be drawn for a person who is not an admin (the popup decides).
import {ContextConsumer} from '@lit/context';
import {LitElement, css, html, nothing} from 'lit';
import {rejectionReason, type PanelApi} from '../core/api.ts';
import type {PanelUser} from '../core/ha.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {apiContext} from '../ui/contexts.ts';
import type {SwitchChangeDetail} from '../ui/switch.ts';
import '../ui/switch.ts'; // defines <hp-switch>
import {common, settings} from '../ui/styles/index.ts';

/** An admin turned one person's Look-only switch: the shell names them look-only in the house's system data, or no longer. */
export class LookOnlyChangeEvent extends CustomEvent<{userId: string; on: boolean}> {
  constructor(userId: string, on: boolean) {
    super('look-only-change', {bubbles: true, composed: true, detail: {userId, on}});
  }
}

/** An admin turned Hide sensitive: the shell writes the house's `hide_sensitive` (spec 41, D16). */
export class HideSensitiveChangeEvent extends CustomEvent<{on: boolean}> {
  constructor(on: boolean) {
    super('hide-sensitive-change', {bubbles: true, composed: true, detail: {on}});
  }
}

export class PeopleSettings extends LitElement {
  static override properties = {
    lookOnly: {attribute: false},
    hideSensitive: {attribute: false},
    users: {state: true},
    failed: {state: true},
  };
  /** The ids the house names look-only, as the shell read them. */
  declare lookOnly: readonly string[];
  /** The house's `hide_sensitive`, as the shell read it. */
  declare hideSensitive: boolean;
  /** The people, once read; null while they are read. */
  declare private users: PanelUser[] | null;
  /** Why the people could not be read, in Home Assistant's words; null when they could. */
  declare private failed: string | null;

  // the host has no box: its rows are the popup's grid items, styled by the popup's own sheet
  static override styles = [
    common,
    settings,
    css`
      :host {
        display: contents;
      }
      /* the switch's sentence is long, in French above all: it wraps rather than ends in an ellipsis */
      [data-hide-sensitive] b {
        white-space: normal;
        overflow: visible;
      }
    `,
  ];

  // `t` comes from the store, which this part reads no entity of
  private readonly store = new StoreController(this, {ids: () => []});

  constructor() {
    super();
    this.lookOnly = [];
    this.hideSensitive = false;
    this.users = null;
    this.failed = null;
    // `glass` and `design` come from the shell as host attributes the popup's rules test
    new AppearanceConsumer(this);
    // the client never changes for a given tree: the people are read once it is known, each time the part is drawn
    new ContextConsumer(this, {context: apiContext, subscribe: false, callback: api => void this.read(api)});
  }

  private async read(api: PanelApi): Promise<void> {
    try {
      this.users = await api.listUsers();
      this.failed = null;
    } catch (error) {
      this.failed = rejectionReason(error);
    }
  }

  protected override render() {
    const {t} = this.store.store;
    const users = this.users;
    return html`${
        this.failed !== null
          ? html`<div class="ccv" role="alert">${t('settings.people.failed', {reason: this.failed})}</div>`
          : users === null
            ? html`<div class="ccv" role="status">${t('settings.people.loading')}</div>`
            : html`<div class="ccm wide list" role="group" aria-label=${t('settings.people.lookOnly')}>
                ${users.map(
                  user =>
                    html`<div class="ccm wide row" data-user=${user.id}>
                      <span class="ccrt"
                        ><b>${user.name}</b
                        >${user.admin ? html`<small>${t('settings.people.admin')}</small>` : nothing}</span
                      >
                      <hp-switch
                        .checked=${!user.admin && this.lookOnly.includes(user.id)}
                        .disabled=${user.admin}
                        .label=${t('settings.people.switch', {name: user.name})}
                        @change=${(e: CustomEvent<SwitchChangeDetail>) =>
                          this.dispatchEvent(new LookOnlyChangeEvent(user.id, e.detail.checked))}
                      ></hp-switch>
                    </div>`,
                )}
              </div>`
      }
      <div class="ccm wide row" data-hide-sensitive>
        <span class="ccrt"><b>${t('settings.people.hideSensitive')}</b></span>
        <hp-switch
          .checked=${this.hideSensitive}
          .label=${t('settings.people.hideSensitive')}
          @change=${(e: CustomEvent<SwitchChangeDetail>) =>
            this.dispatchEvent(new HideSensitiveChangeEvent(e.detail.checked))}
        ></hp-switch>
      </div>
      <p class="ccv">${t('settings.people.note')}</p>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-people-settings': PeopleSettings;
  }
  interface HTMLElementEventMap {
    'look-only-change': LookOnlyChangeEvent;
    'hide-sensitive-change': HideSensitiveChangeEvent;
  }
}

if (!customElements.get('hp-people-settings')) customElements.define('hp-people-settings', PeopleSettings);
